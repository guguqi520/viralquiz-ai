'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {_testOnlyCreateReader:create,createAppleNotificationReader,createAppleSandboxNotificationReader}=require('./apple-notification-reader.cjs');
const now=1796840000000, appAppleId=123456789;
const user='01234567-89ab-4cde-8123-456789abcdef';
const event='a1234567-89ab-4cde-8123-456789abcdef';
const jws='outer.payload.signature';
const bundle='com.playviralquiz.mobile';
// Explicit offline verifier doubles; none of these strings are Apple-issued JWS.
function fixture(environment='Production',configuredAppAppleId=environment==='Sandbox'?undefined:appAppleId){
 const tx={bundleId:bundle,environment,productId:'general_premium_monthly_apple',
 type:'Auto-Renewable Subscription',transactionId:'1000000002',originalTransactionId:'1000000001',
 inAppOwnershipType:'PURCHASED',appAccountToken:user,signedDate:now-1000,purchaseDate:now-50000};
 const renewal={environment,originalTransactionId:tx.originalTransactionId,
 productId:tx.productId,signedDate:now-1000};
 const n={version:'2.0',notificationUUID:event,notificationType:'DID_RENEW',signedDate:now-1000,
 data:{bundleId:bundle,appAppleId:configuredAppAppleId,environment,signedTransactionInfo:'tx.payload.signature',
 signedRenewalInfo:'renewal.payload.signature'}};
 const calls=[];
 const verifier={
 async verifyAndDecodeNotification(s){calls.push('outer');assert.equal(s,jws);return n},
 async verifyAndDecodeTransaction(s){calls.push('tx');assert.equal(s,'tx.payload.signature');return tx},
 async verifyAndDecodeRenewalInfo(s){calls.push('renewal');assert.equal(s,'renewal.payload.signature');return renewal}
 };
 return {n,tx,renewal,verifier,calls,reader:create({verifier,appAppleId:configuredAppAppleId,environment,clock:()=>now})};
}
function locked(r){
 assert.equal(r.acknowledge,false);assert.equal(r.entitlementGranted,false);assert.equal(r.adultAccess,false);
}
test('verified renewal is only reconciliation evidence; outer plus nested JWS checked',async()=>{
 const f=fixture(),r=await f.reader.read(jws);locked(r);
 assert.equal(r.verified,true);assert.equal(r.action,'reconcile_transaction_chain');
 assert.equal(r.environment,'Production');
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

test('explicit Sandbox notification reader verifies every layer without requiring appAppleId',async()=>{
 const f=fixture('Sandbox');delete f.n.data.appAppleId;
 const r=await f.reader.read(jws);locked(r);
 assert.equal(r.verified,true);assert.equal(r.environment,'Sandbox');
 assert.equal(r.action,'reconcile_transaction_chain');assert.equal(r.signedUserId,user);
 assert.equal(r.requiresExistingOwnerBinding,true);assert.equal(r.requiresDurableReconciliation,true);
 assert.deepEqual(f.calls,['outer','tx','renewal']);
});
test('Sandbox rejects cross-environment outer, transaction and renewal data without fallback',async()=>{
 for(const key of ['outer','tx','renewal']){
  for(const environment of ['Production','Xcode','LocalTesting','sandbox',null,undefined]){
   const f=fixture('Sandbox');(key==='outer'?f.n.data:f[key]).environment=environment;
   const r=await f.reader.read(jws);locked(r);assert.equal(r.verified,false,`${key}: ${environment}`);
   assert.equal(f.calls.filter(x=>x==='outer').length,1);
  }
 }
});
test('Sandbox does not weaken notification scope, family or exact transaction-chain binding',async()=>{
 for(const mutate of [
  f=>f.n.data.bundleId='other.bundle',f=>f.tx.bundleId='other.bundle',
  f=>f.tx.productId='adult_premium_apple',f=>f.tx.inAppOwnershipType='FAMILY_SHARED',
  f=>f.tx.appAccountToken='not-a-uuid',f=>f.tx.type='Consumable',
  f=>f.renewal.originalTransactionId='999',f=>f.renewal.productId='general_premium_annual_apple',
  f=>f.n.summary={},f=>f.n.externalPurchaseToken={},f=>f.n.appData={},
  f=>f.n.notificationType='UNKNOWN',f=>f.n.notificationUUID='invalid',
  f=>f.n.data.signedRenewalInfo='unsigned'
 ]){
  const f=fixture('Sandbox');mutate(f);const r=await f.reader.read(jws);
  assert.equal(r.verified,false);locked(r);
 }
 const legacy=fixture('Sandbox');delete legacy.tx.appAccountToken;
 const r=await legacy.reader.read(jws);
 assert.equal(r.verified,true);assert.equal(r.signedUserId,null);assert.equal(r.requiresExistingOwnerBinding,true);locked(r);
});
test('replayed Sandbox identifiers remain scoped evidence with no acknowledgement or access',async()=>{
 const sandbox=fixture('Sandbox'),production=fixture();
 sandbox.n.notificationType='REFUND';production.n.notificationType='REFUND';
 sandbox.n.signedDate=now-864000000;production.n.signedDate=sandbox.n.signedDate;
 const first=await sandbox.reader.read(jws),again=await sandbox.reader.read(jws),paid=await production.reader.read(jws);
 assert.equal(first.verified,true);assert.deepEqual(first,again);locked(first);locked(paid);
 assert.equal(first.notificationId,paid.notificationId);assert.equal(first.transactionId,paid.transactionId);
 assert.equal(first.environment,'Sandbox');assert.equal(paid.environment,'Production');
 assert.notDeepEqual(first,paid);assert.equal(first.periodEnd,undefined);
 assert.equal(first.action,'priority_reconcile_transaction_chain');assert.equal(first.requiresExistingOwnerBinding,true);
});
test('Sandbox TEST and nonrenewing pass events keep narrow scope and never grant access',async()=>{
 const f=fixture('Sandbox');f.n.notificationType='TEST';
 delete f.n.data.signedTransactionInfo;delete f.n.data.signedRenewalInfo;
 const r=await f.reader.read(jws);locked(r);
 assert.equal(r.verified,true);assert.equal(r.environment,'Sandbox');assert.equal(r.action,'record_transport_test');
 assert.equal(r.transactionId,undefined);assert.deepEqual(f.calls,['outer']);
 f.n.data.environment='Production';assert.equal((await f.reader.read(jws)).verified,false);
 const pass=fixture('Sandbox');pass.n.notificationType='ONE_TIME_CHARGE';
 pass.tx.productId='general_pass_3d_apple';pass.tx.type='Non-Renewing Subscription';
 pass.tx.originalTransactionId=pass.tx.transactionId;delete pass.n.data.signedRenewalInfo;
 const evidence=await pass.reader.read(jws);locked(evidence);
 assert.equal(evidence.verified,true);assert.equal(evidence.environment,'Sandbox');assert.equal(evidence.plan,'three_day');
 pass.tx.originalTransactionId='999';assert.equal((await pass.reader.read(jws)).verified,false);
});
test('notification construction rejects unsupported scopes and pins any explicitly configured app ID',async()=>{
 const f=fixture('Sandbox',appAppleId);assert.equal((await f.reader.read(jws)).verified,true);
 for(const wrong of [undefined,987654321]){
  f.n.data.appAppleId=wrong;assert.equal((await f.reader.read(jws)).verified,false);
 }
 const config={verifier:f.verifier,clock:()=>now};
 assert.throws(()=>create(config),/configuration/);
 for(const environment of ['Xcode','LocalTesting','sandbox',null,'']){
  assert.throws(()=>create({...config,environment,appAppleId}),/configuration/);
 }
 for(const invalidId of [null,0,-1,1.5,'123',NaN]){
  assert.throws(()=>create({...config,environment:'Sandbox',appAppleId:invalidId}),/configuration/);
 }
});
test('notification public factories retain fixed official-SDK environment and online checks',()=>{
 // Constructor spies only, never a real signature or Apple network validation claim.
 const calls=[],sdk={Environment:{PRODUCTION:'sdk-production',SANDBOX:'sdk-sandbox'}};
 sdk.SignedDataVerifier=class{
  constructor(...args){calls.push(args)}
  async verifyAndDecodeNotification(){} async verifyAndDecodeTransaction(){} async verifyAndDecodeRenewalInfo(){}
 };
 const loaded={exports:{}};
 require('node:vm').runInNewContext(require('node:fs').readFileSync(__filename.replace('.test.cjs','.cjs'),'utf8'),
  {module:loaded,Buffer,require:name=>{assert.equal(name,'@apple/app-store-server-library');return sdk}});
 const config={appleRootCAs:[Buffer.from('offline-constructor-spy-only')],appAppleId};
 loaded.exports.createAppleNotificationReader({...config,environment:'Sandbox'});
 loaded.exports.createAppleSandboxNotificationReader({...config,appAppleId:undefined,environment:'LocalTesting'});
 assert.deepEqual(calls.map(args=>args[2]),['sdk-production','sdk-sandbox']);
 for(const args of calls){
  assert.equal(args[1],true);assert.equal(args[3],bundle);assert.notEqual(args[0][0],config.appleRootCAs[0]);
 }
 assert.equal(calls[0][4],appAppleId);assert.equal(calls[1][4],undefined);
 assert.throws(()=>loaded.exports.createAppleNotificationReader({...config,appAppleId:undefined}),/configuration/);
 assert.equal(calls.length,2);
 assert.throws(()=>createAppleSandboxNotificationReader({appleRootCAs:[]}),/configuration/);
});
