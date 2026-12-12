'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createAppleSubscriptionReader,createAppleSandboxSubscriptionReader,_testOnlyCreateReader}=require('./apple-subscription-reader.cjs');
const USER='b7d5b245-12de-4fd4-8b09-4a58da2098d3',OTHER='54ac19ee-7226-457b-a7df-1c38f0516081';
const now=Date.parse('2026-12-10T00:00:00Z'), appAppleId=123456789;
const product='general_premium_monthly_apple';
// All decoded payloads below are explicit offline verifier doubles, not Apple receipts.
function fixture(environment='Production',configuredAppAppleId=environment==='Sandbox'?undefined:appAppleId){
 const seed={environment,bundleId:'com.playviralquiz.mobile',productId:product,
  type:'Auto-Renewable Subscription',inAppOwnershipType:'PURCHASED',appAccountToken:USER,
  transactionId:'10001',originalTransactionId:'10000',purchaseDate:now-86400000*35,
  expiresDate:now-86400000*5,signedDate:now-86400000*35};
 const current={...seed,transactionId:'10002',purchaseDate:now-86400000*5,expiresDate:now+86400000*25,signedDate:now-86400000*5};
 const renewal={environment,originalTransactionId:'10000',productId:product,autoRenewStatus:1,signedDate:now-1000};
 const item={originalTransactionId:'10000',status:1,signedTransactionInfo:'current.payload.sig',signedRenewalInfo:'renewal.payload.sig'};
 const status={environment,bundleId:seed.bundleId,appAppleId:configuredAppAppleId,data:[{lastTransactions:[item]}]};
 let calls=[];
 const client={async getTransactionInfo(id){calls.push(['transaction',id]);return {signedTransactionInfo:'seed.payload.sig'}},
  async getAllSubscriptionStatuses(id){calls.push(['statuses',id]);return status}};
 const verifier={async verifyAndDecodeTransaction(jws){calls.push(['verify',jws]);if(jws==='seed.payload.sig')return seed;if(jws==='current.payload.sig')return current;throw Error('bad signature')},
  async verifyAndDecodeRenewalInfo(jws){calls.push(['renewal',jws]);if(jws!=='renewal.payload.sig')throw Error('bad signature');return renewal}};
 const reader=_testOnlyCreateReader({client,verifier,appAppleId:configuredAppAppleId,environment,clock:()=>now});
 return {seed,current,renewal,item,status,client,verifier,calls,read:(x={})=>reader.read({authenticatedUserId:USER,plan:'monthly',transactionId:'10001',...x})};
}
test('old authentic receipt locates latest signed active subscription; no grant',async()=>{
 const f=fixture(),e=await f.read();
 assert.equal(e.verified,true);assert.equal(e.transactionId,'10002');
 assert.equal(e.entitlementGranted,false);assert.equal(e.adultAccess,false);
 assert.equal(e.requiresDurableReconciliation,true);
 assert.equal(e.environment,'Production');
 assert.deepEqual(f.calls.map(x=>x[0]),['transaction','verify','statuses','verify','renewal']);
 assert.deepEqual(f.calls[2],['statuses','10000']);
 assert.ok(!JSON.stringify(e).includes(USER));
});
test('cancellation of automatic renewal retains only paid current evidence',async()=>{
 const f=fixture();f.renewal.autoRenewStatus=0;
 const e=await f.read();assert.equal(e.verified,true);assert.equal(e.autoRenewEnabled,false);
});
test('rejects wrong account, wrong three-day product, unsafe ID and wrong product',async()=>{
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
  f=>f.current.revocationPercentage=50000,f=>f.seed.revocationType='REFUND_FULL',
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

function passFixture(environment='Production',configuredAppAppleId=environment==='Sandbox'?undefined:appAppleId){
 const f=fixture(environment,configuredAppAppleId),paid=now-24*60*60*1000;
 Object.assign(f.seed,{productId:'general_pass_3d_apple',type:'Non-Renewing Subscription',
  originalTransactionId:'10001',purchaseDate:paid,originalPurchaseDate:paid,
  signedDate:paid,transactionReason:'PURCHASE',quantity:1});
 delete f.seed.expiresDate;
 const reader=_testOnlyCreateReader({client:f.client,verifier:f.verifier,appAppleId:configuredAppAppleId,environment,clock:()=>now});
 return {...f,read:(req={})=>reader.read({authenticatedUserId:USER,plan:'three_day',transactionId:'10001',...req})};
}
test('Apple non-renewing pass reads authoritative signed purchase; exact 72h and no subscription lookup',async()=>{
 const f=passFixture(),e=await f.read(),again=await f.read();
 assert.equal(e.verified,true);assert.equal(e.plan,'three_day');
 assert.equal(e.environment,'Production');
 assert.equal(e.autoRenewEnabled,false);
 assert.equal(Date.parse(e.periodEnd)-Date.parse(e.periodStart),72*60*60*1000);
 assert.equal(e.periodStart,new Date(f.seed.purchaseDate).toISOString());
 assert.deepEqual(e,again);
 assert.deepEqual(f.calls.map(c=>c[0]),['transaction','verify','transaction','verify']);
 assert.equal(e.requiresDurableReconciliation,true);
 assert.equal(e.entitlementGranted,false);assert.equal(e.adultAccess,false);
});
test('Apple non-renewing pass exact expiry and original purchase binding',async()=>{
 const f=passFixture();
 f.seed.purchaseDate=now-72*60*60*1000;f.seed.originalPurchaseDate=f.seed.purchaseDate;
 f.seed.signedDate=f.seed.purchaseDate;
 assert.equal((await f.read()).verified,false);
 f.seed.purchaseDate++;f.seed.originalPurchaseDate++;f.seed.signedDate++;
 assert.equal((await f.read()).verified,true);
 f.seed.originalPurchaseDate--;
 assert.equal((await f.read()).verified,false);
});
test('Apple pass denies foreign, restored, refunded, sandbox, stacked and malformed payment evidence',async()=>{
 for(const mutate of [
  f=>f.seed.appAccountToken=OTHER,f=>delete f.seed.appAccountToken,
  f=>f.seed.bundleId='foreign',f=>f.seed.environment='Sandbox',
  f=>f.seed.productId='general_premium_monthly_apple',f=>f.seed.type='Consumable',
  f=>f.seed.inAppOwnershipType='FAMILY_SHARED',f=>f.seed.originalTransactionId='10000',
  f=>f.seed.transactionId='999',f=>f.seed.transactionReason='RENEWAL',
  f=>delete f.seed.transactionReason,f=>f.seed.revocationDate=now-1,
  f=>f.seed.revocationReason=0,f=>f.seed.revocationType='REFUND_PRORATED',
  f=>f.seed.revocationPercentage=1000,f=>f.seed.quantity=2,
  f=>f.seed.expiresDate=now+999999,f=>f.seed.isUpgraded=true,
  f=>f.seed.originalPurchaseDate='invalid',f=>f.seed.signedDate=f.seed.purchaseDate-1,
  f=>f.seed.signedDate=now+300001,f=>f.seed.purchaseDate=now+1,
  f=>f.verifier.verifyAndDecodeTransaction=async()=>{throw Error('bad signature')}
 ]){
  const f=passFixture();mutate(f);const e=await f.read();
  assert.equal(e.verified,false);assert.equal(e.entitlementGranted,false);
  assert.equal(e.adultAccess,false);
 }
});
test('Apple pass ignores client timestamps and client JWS',async()=>{
 const f=passFixture(),expected=await f.read();
 assert.deepEqual(await f.read({purchaseDate:now,periodEnd:now+999999999,
  signedTransactionInfo:'forged.payload.sig',environment:'Sandbox'}),expected);
});

test('explicit Sandbox readers return scoped monthly and annual evidence without requiring appAppleId',async()=>{
 for(const plan of ['monthly','annual']){
  const f=fixture('Sandbox'),expectedProduct=`general_premium_${plan}_apple`;
  delete f.status.appAppleId;
  for(const payload of [f.seed,f.current,f.renewal])payload.productId=expectedProduct;
  const e=await f.read({plan});
  assert.equal(e.verified,true);assert.equal(e.environment,'Sandbox');assert.equal(e.plan,plan);
  assert.equal(e.productId,expectedProduct);assert.equal(e.transactionId,f.current.transactionId);
  assert.equal(e.requiresDurableReconciliation,true);
  assert.equal(e.entitlementGranted,false);assert.equal(e.adultAccess,false);
 }
});
test('Sandbox rejects a foreign environment at every authoritative subscription layer',async()=>{
 for(const layer of ['seed','status','current','renewal']){
  for(const environment of ['Production','Xcode','LocalTesting','sandbox',null,undefined]){
   const f=fixture('Sandbox');f[layer].environment=environment;
   const e=await f.read({environment:'Sandbox'});
   assert.equal(e.verified,false,`${layer}: ${environment}`);
   assert.equal(e.entitlementGranted,false);assert.equal(e.adultAccess,false);
  }
 }
});
test('Sandbox preserves owner, family, app, product, current-period and chain restrictions',async()=>{
 for(const mutate of [
  f=>delete f.seed.appAccountToken,f=>f.seed.appAccountToken=OTHER,
  f=>f.current.appAccountToken=OTHER,f=>f.current.inAppOwnershipType='FAMILY_SHARED',
  f=>f.seed.bundleId='other.bundle',f=>f.status.bundleId='other.bundle',
  f=>f.current.bundleId='other.bundle',f=>f.current.productId='general_premium_annual_apple',
  f=>f.seed.revocationReason=0,f=>f.current.revocationPercentage=1000,
  f=>f.current.expiresDate=now,f=>f.current.isUpgraded=true,
  f=>f.current.originalTransactionId='999',f=>f.renewal.originalTransactionId='999',
  f=>f.item.status=4,f=>f.status.data.push({lastTransactions:[f.item]})
 ]){
  const f=fixture('Sandbox');mutate(f);const e=await f.read();
  assert.equal(e.verified,false);assert.equal(e.entitlementGranted,false);
 }
 assert.equal((await fixture('Sandbox').read({authenticatedUserId:OTHER})).verified,false);
});
test('reader scope is fixed by trusted construction and never by purchase request fields',async()=>{
 for(const environment of ['Production','Sandbox']){
  const f=fixture(environment),expected=await f.read();
  assert.deepEqual(await f.read({environment:environment==='Sandbox'?'Production':'Sandbox',
   appAppleId:987654321,signedTransactionInfo:'client.payload.sig'}),expected);
  const foreign=environment==='Sandbox'?'Production':'Sandbox';
  for(const payload of [f.seed,f.status,f.current,f.renewal])payload.environment=foreign;
  assert.equal((await f.read({environment:foreign})).verified,false);
 }
});
test('Sandbox pass replay keeps original 72-hour period and stays separate from Production evidence',async()=>{
 const f=passFixture('Sandbox'),first=await f.read(),again=await f.read({purchaseDate:now,environment:'Production'});
 assert.equal(first.verified,true);assert.equal(first.environment,'Sandbox');assert.deepEqual(first,again);
 assert.equal(Date.parse(first.periodEnd)-Date.parse(first.periodStart),72*60*60*1000);
 assert.equal(first.entitlementGranted,false);assert.equal(first.adultAccess,false);
 const production=await passFixture().read();
 assert.equal(production.transactionId,first.transactionId);
 assert.equal(production.environment,'Production');assert.notDeepEqual(first,production);
 for(const mutate of [
  g=>g.seed.environment='Production',g=>g.seed.environment='Xcode',
  g=>g.seed.environment='LocalTesting',g=>g.seed.appAccountToken=OTHER,
  g=>g.seed.inAppOwnershipType='FAMILY_SHARED',g=>g.seed.originalTransactionId='999',
  g=>g.seed.transactionReason='RESTORE',g=>g.seed.quantity=2,g=>g.seed.revocationReason=0,
  g=>{g.seed.purchaseDate=now-72*60*60*1000;g.seed.originalPurchaseDate=g.seed.purchaseDate;g.seed.signedDate=g.seed.purchaseDate}
 ]){
  const g=passFixture('Sandbox');mutate(g);assert.equal((await g.read()).verified,false);
 }
});
test('configured app identity stays mandatory in Production and optional but pinned in Sandbox',async()=>{
 const f=fixture('Sandbox',appAppleId);
 assert.equal((await f.read()).verified,true);
 for(const wrong of [undefined,987654321]){
  f.status.appAppleId=wrong;assert.equal((await f.read()).verified,false);
 }
 const config={client:f.client,verifier:f.verifier,clock:()=>now};
 assert.throws(()=>_testOnlyCreateReader(config),/configuration/);
 for(const environment of ['Xcode','LocalTesting','sandbox',null,'']){
  assert.throws(()=>_testOnlyCreateReader({...config,environment,appAppleId}),/configuration/);
 }
 for(const invalidId of [null,0,-1,1.5,'123',NaN]){
  assert.throws(()=>_testOnlyCreateReader({...config,environment:'Sandbox',appAppleId:invalidId}),/configuration/);
 }
});
test('Sandbox provider failure is redacted and never retries another environment',async()=>{
 const f=fixture('Sandbox');let requests=0;
 f.client.getTransactionInfo=async()=>{requests++;throw Error('private key or account data')};
 const e=await f.read();assert.equal(requests,1);assert.equal(e.verified,false);
 assert.equal(e.reason,'provider_or_signature_verification_failed');
 assert.ok(!JSON.stringify(e).includes('private key'));
 assert.equal(f.calls.length,0);
});
test('public factories wire official SDK to one fixed environment with online verification',()=>{
 // Constructor spies test trusted wiring only; no network, certificates or signed receipts are fabricated.
 const calls=[],sdk={Environment:{PRODUCTION:'sdk-production',SANDBOX:'sdk-sandbox'}};
 sdk.AppStoreServerAPIClient=class{
  constructor(...args){calls.push(['client',args])}
  async getTransactionInfo(){} async getAllSubscriptionStatuses(){}
 };
 sdk.SignedDataVerifier=class{
  constructor(...args){calls.push(['verifier',args])}
  async verifyAndDecodeTransaction(){} async verifyAndDecodeRenewalInfo(){}
 };
 const loaded={exports:{}};
 require('node:vm').runInNewContext(require('node:fs').readFileSync(__filename.replace('.test.cjs','.cjs'),'utf8'),
  {module:loaded,Buffer,require:name=>{assert.equal(name,'@apple/app-store-server-library');return sdk}});
 const config={signingKey:'-----BEGIN PRIVATE KEY-----\noffline-constructor-spy-only',keyId:'ABCDE12345',
  issuerId:USER,appleRootCAs:[Buffer.from('offline-constructor-spy-only')],appAppleId};
 loaded.exports.createAppleSubscriptionReader({...config,environment:'Sandbox'});
 loaded.exports.createAppleSandboxSubscriptionReader({...config,appAppleId:undefined,environment:'Xcode'});
 assert.deepEqual(calls.map(c=>[c[0],c[1][c[0]==='client'?4:2]]),
  [['client','sdk-production'],['verifier','sdk-production'],['client','sdk-sandbox'],['verifier','sdk-sandbox']]);
 for(const [,args] of calls.filter(c=>c[0]==='verifier')){
  assert.equal(args[1],true);assert.equal(args[3],'com.playviralquiz.mobile');
  assert.notEqual(args[0][0],config.appleRootCAs[0]);
 }
 assert.equal(calls[1][1][4],appAppleId);assert.equal(calls[3][1][4],undefined);
 assert.throws(()=>loaded.exports.createAppleSubscriptionReader({...config,appAppleId:undefined}),/configuration/);
 assert.equal(calls.length,4);
 assert.throws(()=>createAppleSandboxSubscriptionReader({}),/configuration/);
});
