'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createAppleSubscriptionReader,_testOnlyCreateReader}=require('./apple-subscription-reader.cjs');
const USER='b7d5b245-12de-4fd4-8b09-4a58da2098d3',OTHER='54ac19ee-7226-457b-a7df-1c38f0516081';
const now=Date.parse('2026-12-10T00:00:00Z'), appAppleId=123456789;
const product='general_premium_monthly_apple';
function fixture(){
 const seed={environment:'Production',bundleId:'com.playviralquiz.mobile',productId:product,
  type:'Auto-Renewable Subscription',inAppOwnershipType:'PURCHASED',appAccountToken:USER,
  transactionId:'10001',originalTransactionId:'10000',purchaseDate:now-86400000*35,
  expiresDate:now-86400000*5,signedDate:now-86400000*35};
 const current={...seed,transactionId:'10002',purchaseDate:now-86400000*5,expiresDate:now+86400000*25,signedDate:now-86400000*5};
 const renewal={environment:'Production',originalTransactionId:'10000',productId:product,autoRenewStatus:1,signedDate:now-1000};
 const item={originalTransactionId:'10000',status:1,signedTransactionInfo:'current.payload.sig',signedRenewalInfo:'renewal.payload.sig'};
 const status={environment:'Production',bundleId:seed.bundleId,appAppleId,data:[{lastTransactions:[item]}]};
 let calls=[];
 const client={async getTransactionInfo(id){calls.push(['transaction',id]);return {signedTransactionInfo:'seed.payload.sig'}},
  async getAllSubscriptionStatuses(id){calls.push(['statuses',id]);return status}};
 const verifier={async verifyAndDecodeTransaction(jws){calls.push(['verify',jws]);if(jws==='seed.payload.sig')return seed;if(jws==='current.payload.sig')return current;throw Error('bad signature')},
  async verifyAndDecodeRenewalInfo(jws){calls.push(['renewal',jws]);if(jws!=='renewal.payload.sig')throw Error('bad signature');return renewal}};
 const reader=_testOnlyCreateReader({client,verifier,appAppleId,clock:()=>now});
 return {seed,current,renewal,item,status,client,verifier,calls,read:(x={})=>reader.read({authenticatedUserId:USER,plan:'monthly',transactionId:'10001',...x})};
}
test('old authentic receipt locates latest signed active subscription; no grant',async()=>{
 const f=fixture(),e=await f.read();
 assert.equal(e.verified,true);assert.equal(e.transactionId,'10002');
 assert.equal(e.entitlementGranted,false);assert.equal(e.adultAccess,false);
 assert.equal(e.requiresDurableReconciliation,true);
 assert.deepEqual(f.calls.map(x=>x[0]),['transaction','verify','statuses','verify','renewal']);
 assert.deepEqual(f.calls[2],['statuses','10000']);
 assert.ok(!JSON.stringify(e).includes(USER));
});
test('cancellation of automatic renewal retains only paid current evidence',async()=>{
 const f=fixture();f.renewal.autoRenewStatus=0;
 const e=await f.read();assert.equal(e.verified,true);assert.equal(e.autoRenewEnabled,false);
});
test('rejects wrong account, unsupported three-day, unsafe ID and wrong product',async()=>{
 for(const req of [{authenticatedUserId:OTHER},{transactionId:'../10001'},{transactionId:10001},{plan:'three_day'},{plan:'annual'},{plan:'__proto__'}]){
  const f=fixture(),e=await f.read(req);assert.equal(e.verified,false);assert.equal(e.entitlementGranted,false);
 }
});
test('fail closed for stale, foreign, shared, sandbox, revoked or ambiguous receipts',async()=>{
 const mutations=[
  f=>f.seed.environment='Sandbox',f=>f.current.environment='Sandbox',
  f=>f.current.appAccountToken=OTHER,f=>f.current.productId='general_premium_annual_apple',
  f=>f.current.inAppOwnershipType='FAMILY_SHARED',f=>f.current.bundleId='wrong.bundle',
  f=>f.seed.revocationDate=now-1000,f=>f.current.revocationDate=now-1000,
  f=>f.current.isUpgraded=true,f=>f.current.expiresDate=now,f=>f.current.purchaseDate=now+1000,
  f=>f.item.status=2,f=>f.item.status=3,f=>f.item.status=4,f=>f.item.status=5,
  f=>f.status.appAppleId=1,f=>f.status.data.push({lastTransactions:[f.item]}),
  f=>f.item.signedTransactionInfo='fake.payload.sig',f=>f.item.signedRenewalInfo='invalid',
  f=>f.renewal.originalTransactionId='99',f=>f.renewal.isInBillingRetryPeriod=true,
  f=>f.renewal.environment='Sandbox',f=>f.current.originalTransactionId='99'
 ];
 for(const mutate of mutations){const f=fixture();mutate(f);const e=await f.read();assert.equal(e.verified,false);assert.equal(e.adultAccess,false);}
});
test('provider and verifier errors return redacted denial',async()=>{
 for(const change of [f=>f.client.getTransactionInfo=async()=>{throw Error('sensitive')},
   f=>f.verifier.verifyAndDecodeTransaction=async()=>{throw Error('sensitive')} ]){
  const f=fixture();change(f);const e=await f.read();assert.equal(e.verified,false);
  assert.ok(!JSON.stringify(e).includes('sensitive'));
 }
});
test('missing trusted production credentials rejected before SDK usage',()=>{
 assert.throws(()=>createAppleSubscriptionReader({}),/missing_apple_server_configuration/);
});
