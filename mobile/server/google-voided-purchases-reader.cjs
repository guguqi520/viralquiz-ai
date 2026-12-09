'use strict';
// Trusted server only. Reads Google's voided-order feed, never grants,
// acknowledges, consumes or mutates orders. Persist the whole successful
// scan atomically before advancing a durable cursor. Do not expose to clients.
// https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.voidedpurchases/list
const {createHash}=require('node:crypto');
const endpoint='https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.playviralquiz.mobile/purchases/voidedpurchases';
const DAY=86400000, MAX_PAGES=40, PAGE_SIZE=100;
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const denied=reason=>Object.freeze({provider:'google_play',complete:false,reason,
  advanceCursor:false,entitlementGranted:false,adultAccess:false});
function millis(v){
  if(typeof v!=='string'||!/^\d{1,16}$/.test(v))return NaN;
  const n=Number(v);return Number.isSafeInteger(n)&&n>0?n:NaN;
}
function normalize(v,now){
  if(!obj(v)||v.kind!=='androidpublisher#voidedPurchase'||
     typeof v.orderId!=='string'||!/^GPA\.[A-Za-z0-9.-]{5,128}$/.test(v.orderId)||
     typeof v.purchaseToken!=='string'||!/^[A-Za-z0-9._~-]{8,4096}$/.test(v.purchaseToken)||
     ![0,1,2].includes(v.voidedSource)||
     !Number.isInteger(v.voidedReason)||v.voidedReason<0||v.voidedReason>8||
     (v.voidedQuantity!=null&&(!Number.isSafeInteger(v.voidedQuantity)||v.voidedQuantity<1)))
    return null;
  const bought=millis(v.purchaseTimeMillis),voided=millis(v.voidedTimeMillis);
  if(!Number.isFinite(bought)||!Number.isFinite(voided)||bought>voided||voided>now)return null;
  // Do NOT filter against the query's start/end: Google filters by its
  // observation time, which is different from actual voidedTimeMillis.
  return Object.freeze({orderId:v.orderId,tokenFingerprint:createHash('sha256').update(v.purchaseToken).digest('hex'),
    purchaseTimeMillis:bought,voidedTimeMillis:voided,source:v.voidedSource,reason:v.voidedReason,
    voidedQuantity:v.voidedQuantity??null,action:'priority_reconcile_exact_order'});
}
function createGoogleVoidedPurchasesReader({getAccessToken,fetchImpl=globalThis.fetch,clock=Date.now}={}){
  if(typeof getAccessToken!=='function'||typeof fetchImpl!=='function'||typeof clock!=='function')
    throw Error('missing_server_configuration');
  return Object.freeze({async scan({startTime,endTime}={}){
    const now=clock();
    // Reserve one minute at the retention boundary to accommodate clock skew.
    // Never silently clamp a missed interval: operator recovery is necessary.
    if(!Number.isSafeInteger(now)||!Number.isSafeInteger(startTime)||!Number.isSafeInteger(endTime)||
       startTime<=0||startTime<now-30*DAY+60000||endTime>now||startTime>=endTime)
      return denied('invalid_or_unrecoverable_scan_window');
    let token,oauth;
    const seen=new Set(), rows=new Map(), owners=new Map();
    try{
      oauth=await getAccessToken();
      if(typeof oauth!=='string'||!/^[A-Za-z0-9._~-]{10,8192}$/.test(oauth))
        return denied('provider_credentials_unavailable');
      for(let page=0;page<MAX_PAGES;page++){
        const url=new URL(endpoint);
        url.searchParams.set('type','1');
        url.searchParams.set('includeQuantityBasedPartialRefund','true');
        url.searchParams.set('pageSelection.maxResults',String(PAGE_SIZE));
        if(token)url.searchParams.set('pageSelection.token',token);
        else{
          url.searchParams.set('startTime',String(startTime));
          url.searchParams.set('endTime',String(endTime));
        }
        const response=await fetchImpl(url.href,{method:'GET',
          headers:{Authorization:'Bearer '+oauth,Accept:'application/json'},
          redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
        if(!response||response.status!==200||!response.ok)return denied('provider_lookup_failed');
        const body=await response.json();
        if(!obj(body)||(Object.hasOwn(body,'voidedPurchases')&&!Array.isArray(body.voidedPurchases))||
           (body.voidedPurchases?.length??0)>PAGE_SIZE||
           (body.tokenPagination!=null&&!obj(body.tokenPagination))||
           (body.pageInfo!=null&&!obj(body.pageInfo)))
          return denied('malformed_provider_response');
        for(const entry of body.voidedPurchases??[]){
          const row=normalize(entry,now);
          if(!row)return denied('malformed_voided_purchase');
          // Renewals can share tokens. Never dedupe by token alone.
          const prior=owners.get(row.orderId);
          if(prior&&prior!==row.tokenFingerprint)return denied('conflicting_order_token_binding');
          owners.set(row.orderId,row.tokenFingerprint);
          // Identical entries dedupe; distinct partial refunds must remain.
          rows.set(JSON.stringify(row),row);
        }
        const next=body.tokenPagination?.nextPageToken;
        if(next==null||next===''){
          // Indexed-only pagination is not supported: refuse apparent truncation.
          const p=body.pageInfo;
          if(p&&Number.isSafeInteger(p.totalResults)&&p.totalResults>rows.size)
            return denied('incomplete_or_indexed_pagination');
          return Object.freeze({provider:'google_play',complete:true,startTime,endTime,
            records:Object.freeze([...rows.values()]),pages:page+1,
            requiresDurableReconciliation:true,advanceCursor:false,
            entitlementGranted:false,adultAccess:false});
        }
        if(typeof next!=='string'||next.length>8192||!/^[A-Za-z0-9._~+/=-]+$/.test(next)||seen.has(next))
          return denied('invalid_or_repeated_page_token');
        seen.add(next);token=next;
      }
    }catch{return denied('provider_lookup_failed')}
    return denied('pagination_limit_reached');
  }});
}
module.exports={createGoogleVoidedPurchasesReader};
