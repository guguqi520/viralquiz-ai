'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createGoogleVoidedPurchasesReader}=require('./google-voided-purchases-reader.cjs');
const NOW=Date.UTC(2026,11,10),DAY=86400000;
const window={startTime:NOW-DAY,endTime:NOW-1000};
const entry=(overrides={})=>({kind:'androidpublisher#voidedPurchase',orderId:'GPA.1234-5678-9012-34567',
 purchaseToken:'secret-purchase-token-123456',purchaseTimeMillis:String(NOW-10*DAY),
 voidedTimeMillis:String(NOW-2*DAY),voidedSource:2,voidedReason:7,...overrides});
function fixture(pages){
 const calls=[];
 const reader=createGoogleVoidedPurchasesReader({clock:()=>NOW,getAccessToken:async()=>'fake-test-oauth',
 fetchImpl:async(url,opts)=>{
   calls.push({url:new URL(url),opts});
   const body=pages.shift();
   if(body instanceof Error)throw body;
   return {status:body?.status??200,ok:!body?.status,json:async()=>body};
 }});
 return {reader,calls};
}
test('reads both subscriptions and one-time refunds across pages, retaining distinct renewals',async()=>{
 const first=entry(),second=entry({orderId:first.orderId+'..1'});
 const {reader,calls}=fixture([{voidedPurchases:[first],tokenPagination:{nextPageToken:'next+page=='}},
 {voidedPurchases:[first,second,entry({voidedQuantity:1})]}]);
 const r=await reader.scan(window);
 assert.equal(r.complete,true);assert.equal(r.pages,2);assert.equal(r.records.length,3);
 assert.equal(r.records[0].tokenFingerprint,r.records[1].tokenFingerprint);
 assert.notEqual(r.records[0].orderId,r.records[1].orderId);
 assert.equal(r.advanceCursor,false);assert.equal(r.entitlementGranted,false);assert.equal(r.adultAccess,false);
 assert(!JSON.stringify(r).includes(first.purchaseToken));
 assert.equal(calls[0].url.origin,'https://androidpublisher.googleapis.com');
 assert.equal(calls[0].url.pathname,'/androidpublisher/v3/applications/com.playviralquiz.mobile/purchases/voidedpurchases');
 assert.equal(calls[0].url.searchParams.get('type'),'1');
 assert.equal(calls[0].url.searchParams.get('includeQuantityBasedPartialRefund'),'true');
 assert.equal(calls[0].url.searchParams.get('startTime'),String(window.startTime));
 assert.equal(calls[0].url.searchParams.get('pageSelection.maxResults'),'100');
 assert.equal(calls[1].url.searchParams.get('pageSelection.token'),'next+page==');
 assert.equal(calls[1].url.searchParams.has('startTime'),false);
 assert(calls.every(c=>c.opts.method==='GET'&&c.opts.redirect==='error'));
 // The actual void time predates the search window: Google uses observation time.
 assert(r.records[0].voidedTimeMillis<window.startTime);
});
test('invalid or missed retention window never queries provider',async()=>{
 const {reader,calls}=fixture([]);
 for(const w of [{startTime:NOW-31*DAY,endTime:NOW},{startTime:NOW,endTime:NOW+1},
  {startTime:NOW,endTime:NOW},{startTime:String(NOW-DAY),endTime:NOW}]){
   const r=await reader.scan(w);assert.equal(r.complete,false);assert.equal(r.advanceCursor,false);
 }
 assert.equal(calls.length,0);
});
test('any second-page failure discards partial scan and cannot advance cursor',async()=>{
 for(const page of [{status:503},new Error('contains private token'),{voidedPurchases:'bad'},
  {voidedPurchases:[entry({voidedReason:99})]},
  {tokenPagination:{nextPageToken:'next'}}]){
   const {reader}=fixture([{voidedPurchases:[entry()],tokenPagination:{nextPageToken:'next'}},page]);
   const r=await reader.scan(window);
   assert.equal(r.complete,false);assert.equal(r.advanceCursor,false);assert.equal(r.records,undefined);
   assert(!JSON.stringify(r).includes('private token'));
 }
});
test('conflicting token for same exact order is denied',async()=>{
 const {reader}=fixture([{voidedPurchases:[entry(),entry({purchaseToken:'other-purchase-token-123'})]}]);
 assert.equal((await reader.scan(window)).reason,'conflicting_order_token_binding');
});
test('indexed-only truncated response fails closed; empty response does not authorize',async()=>{
 const {reader}=fixture([{voidedPurchases:[entry()],pageInfo:{totalResults:2}},{}]);
 assert.equal((await reader.scan(window)).reason,'incomplete_or_indexed_pagination');
 const r=await reader.scan(window);
 assert.equal(r.complete,true);assert.equal(r.records.length,0);assert.equal(r.advanceCursor,false);
});
test('pagination cap fails without releasing incomplete results',async()=>{
 const pages=Array.from({length:40},(_,i)=>({tokenPagination:{nextPageToken:'page'+i}}));
 const {reader,calls}=fixture(pages);const r=await reader.scan(window);
 assert.equal(r.reason,'pagination_limit_reached');assert.equal(calls.length,40);assert.equal(r.records,undefined);
});
