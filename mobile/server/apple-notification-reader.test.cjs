'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {_testOnlyCreateReader:create,createAppleNotificationReader}=require('./apple-notification-reader.cjs');
const now=1796840000000, appAppleId=123456789;
const user='01234567-89ab-4cde-8123-456789abcdef';
const event='a1234567-89ab-4cde-8123-456789abcdef';
const jws='outer.payload.signature';
const bundle='com.playviralquiz.mobile';
function fixture(){
 const tx={bundleId:bundle,environment:'Production',productId:'general_premium_monthly_apple',
 type:'Auto-Renewable Subscription',transactionId:'1000000002',originalTransactionId:'1000000001',
 inAppOwnershipType:'PURCHASED',appAccountToken:user,signedDate:now-1000,purchaseDate:now-50000};
 const renewal={environment:'Production',originalTransactionId:tx.originalTransactionId,
 productId:tx.productId,signedDate:now-1000};
 const n={version:'2.0',notificationUUID:event,notificationType:'DID_RENEW',signedDate:now-1000,
 data:{bundleId:bundle,appAppleId,environment:'Production',signedTransactionInfo:'tx.payload.signature',
 signedRenewalInfo:'renewal.payload.signature'}};
 const calls=[];
 const verifier={
 async verifyAndDecodeNotification(s){calls.push('outer');assert.equal(s,jws);return n},
 async verifyAndDecodeTransaction(s){calls.push('tx');assert.equal(s,'tx.payload.signature');return tx},
 async verifyAndDecodeRenewalInfo(s){calls.push('renewal');assert.equal(s,'renewal.payload.signature');return renewal}
 };
 return {n,tx,renewal,verifier,calls,reader:create({verifier,appAppleId,clock:()=>now})};
}
function locked(r){
 assert.equal(r.acknowledge,false);assert.equal(r.entitlementGranted,false);assert.equal(r.adultAccess,false);
}
test('verified renewal is only reconciliation evidence; outer plus nested JWS checked',async()=>{
 const f=fixture(),r=await f.reader.read(jws);locked(r);
 assert.equal(r.verified,true);assert.equal(r.action,'reconcile_transaction_chain');
 assert.equal(r.notificationId,event);assert.equal(r.signedUserId,user);
 assert.equal(r.originalTransactionId,'1000000001');assert.equal(r.requiresExistingOwnerBinding,true);
 assert.deepEqual(f.calls,['outer','tx','renewal']);
});
test('refund, revoke, expiry and failed payment prioritize exact chain, never directly grant or revoke user',async()=>{
 for(const type of ['REFUND','REVOKE','EXPIRED','GRACE_PERIOD_EXPIRED','DID_FAIL_TO_RENEW']){
  const f=fixture();f.n.notificationType=type;delete f.tx.appAccountToken;
  const r=await f.reader.read(jws);locked(r);assert.equal(r.verified,true);
  assert.equal(r.action,'priority_reconcile_transaction_chain');assert.equal(r.signedUserId,null);
  assert.equal(r.transactionId,f.tx.transactionId);
 }
 const f=fixture();f.tx.revocationPercentage=25000;const r=await f.reader.read(jws);
 assert.equal(r.action,'priority_reconcile_transaction_chain');locked(r);
});
test('refund reversal and delayed/duplicate notifications cannot extend period or acknowledge delivery',async()=>{
 const f=fixture();f.n.notificationType='REFUND_REVERSED';f.n.signedDate=now-864000000;
 const first=await f.reader.read(jws),second=await f.reader.read(jws);
 assert.equal(first.verified,true);assert.deepEqual(first,second);
 assert.equal(first.action,'reconcile_transaction_chain');locked(first);
 assert.equal(first.periodEnd,undefined);
});
test('reject cross-environment, merchant, bundle, unknown product, family sharing and conflicting signed chains',async()=>{
 for(const change of [
  f=>f.n.data.environment='Sandbox',f=>f.n.data.appAppleId=987654321,
  f=>f.n.data.bundleId='other.bundle',f=>f.tx.environment='Sandbox',
  f=>f.tx.bundleId='other.bundle',f=>f.tx.productId='adult_premium_apple',
  f=>f.tx.inAppOwnershipType='FAMILY_SHARED',f=>f.tx.appAccountToken='fake',
  f=>f.renewal.originalTransactionId='999',f=>f.renewal.productId='general_premium_annual_apple',
  f=>f.n.notificationUUID='invalid',f=>f.n.signedDate=now+600000,
  f=>f.n.notificationType='UNKNOWN',f=>f.n.data.signedTransactionInfo='unsigned',
  f=>f.n.summary={}
 ]){const f=fixture();change(f);const r=await f.reader.read(jws);assert.equal(r.verified,false);locked(r)}
});
test('nonrenewing pass notifications use only original transaction and disallow renewal info',async()=>{
 const f=fixture();f.n.notificationType='ONE_TIME_CHARGE';f.tx.productId='general_pass_3d_apple';
 f.tx.type='Non-Renewing Subscription';f.tx.originalTransactionId=f.tx.transactionId;
 delete f.n.data.signedRenewalInfo;
 const r=await f.reader.read(jws);assert.equal(r.verified,true);assert.equal(r.plan,'three_day');locked(r);
 f.n.data.signedRenewalInfo='renewal.payload.signature';assert.equal((await f.reader.read(jws)).verified,false);
});
test('verified transport TEST is not an order; invalid nested signature is denied',async()=>{
 const f=fixture();f.n.notificationType='TEST';delete f.n.data.signedTransactionInfo;
 delete f.n.data.signedRenewalInfo;const r=await f.reader.read(jws);
 assert.equal(r.verified,true);assert.equal(r.action,'record_transport_test');locked(r);
 assert.deepEqual(f.calls,['outer']);
 for(const key of ['verifyAndDecodeNotification','verifyAndDecodeTransaction','verifyAndDecodeRenewalInfo']){
  const g=fixture();g.verifier[key]=async()=>{throw Error('invalid signature')};
  const x=await g.reader.read(jws);assert.equal(x.verified,false);locked(x);
 }
});
test('invalid JWS and missing server roots fail closed',async()=>{
 const f=fixture();
 for(const bad of [null,{},'not-jws','a.b.'+'c'.repeat(262145)]){
  const r=await f.reader.read(bad);assert.equal(r.verified,false);locked(r)
 }
 assert.equal(f.calls.length,0);
 assert.throws(()=>createAppleNotificationReader({appAppleId,appleRootCAs:[]}),/configuration/);
});
