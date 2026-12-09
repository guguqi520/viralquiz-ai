'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createGoogleSubscriptionReader}=require('./google-subscription-reader.cjs');
const USER='b7d5b245-12de-4fd4-8b09-4a58da2098d3';
const OTHER='54ac19ee-7226-457b-a7df-1c38f0516081';
const TOKEN='opaque-test-purchase-token';
const now=Date.parse('2026-12-10T00:00:00Z');
function fixture(){
  let body,calls=[];
  const reader=createGoogleSubscriptionReader({
    getAccessToken:async()=> 'test-oauth-credential',
    bindingSecret:Buffer.alloc(32,29),clock:()=>now,
    fetchImpl:async(url,opts)=>{
      calls.push({url,opts});return {ok:true,status:200,json:async()=>body};
    }
  });
  body={kind:'androidpublisher#subscriptionPurchaseV2',
    startTime:'2026-12-01T00:00:00Z',subscriptionState:'SUBSCRIPTION_STATE_ACTIVE',
    externalAccountIdentifiers:{obfuscatedExternalAccountId:reader.accountBindingForAuthenticatedUser(USER)},
    acknowledgementState:'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
    lineItems:[{productId:'general_premium_monthly_google',
      expiryTime:'2027-01-01T00:00:00Z',latestSuccessfulOrderId:'GPA.1234-5678-9012-34567',
      autoRenewingPlan:{autoRenewEnabled:true}}]};
  return {reader,body,calls,read:(overrides={})=>reader.read({authenticatedUserId:USER,plan:'monthly',token:TOKEN,...overrides})};
}
test('queries fixed provider endpoint and returns evidence, not authorization',async()=>{
  const f=fixture(),e=await f.read();
  assert.equal(e.verified,true);assert.equal(e.entitlementGranted,false);
  assert.equal(e.adultAccess,false);assert.equal(e.requiresDurableReconciliation,true);
  assert.equal(e.periodEnd,'2027-01-01T00:00:00.000Z');
  assert.equal(f.calls.length,1);
  const {url,opts}=f.calls[0];
  assert.equal(url,'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.playviralquiz.mobile/purchases/subscriptionsv2/tokens/'+TOKEN);
  assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');
  assert.equal(opts.headers.Authorization,'Bearer test-oauth-credential');
  assert.ok(!JSON.stringify(e).includes(TOKEN));
  assert.ok(!JSON.stringify(e).includes('test-oauth-credential'));
  assert.ok(!JSON.stringify(e).includes(USER));
});
test('same secret yields stable pseudonym; different users and secrets do not',()=>{
  const f=fixture(),g=fixture();
  assert.equal(f.reader.accountBindingForAuthenticatedUser(USER),g.reader.accountBindingForAuthenticatedUser(USER));
  assert.notEqual(f.reader.accountBindingForAuthenticatedUser(USER),g.reader.accountBindingForAuthenticatedUser(OTHER));
  assert.equal(f.reader.accountBindingForAuthenticatedUser(USER).length,64);
  assert.throws(()=>f.reader.accountBindingForAuthenticatedUser('not-uuid'));
  assert.throws(()=>createGoogleSubscriptionReader({getAccessToken:async()=>'',bindingSecret:Buffer.alloc(8)}));
});
test('rejects wrong user, malformed token, unsupported three-day and wrong plan',async()=>{
  const f=fixture();
  for(const overrides of [{authenticatedUserId:OTHER},{token:'../../evil'},{plan:'three_day'},{plan:'annual'},{plan:'__proto__'},{authenticatedUserId:'nope'}]){
    const e=await f.read(overrides);assert.equal(e.verified,false);assert.equal(e.entitlementGranted,false);
  }
  assert.equal(f.calls.length,2);
});
test('rejects tests, expired periods, pending, held, revoked, malformed and replaced subscriptions',async()=>{
  const mutations=[
    b=>b.testPurchase={},
    b=>b.lineItems[0].expiryTime='2026-12-10T00:00:00Z',
    b=>b.startTime='2027-01-01T00:00:00Z',
    b=>b.subscriptionState='SUBSCRIPTION_STATE_PENDING',
    b=>b.subscriptionState='SUBSCRIPTION_STATE_ON_HOLD',
    b=>b.subscriptionState='SUBSCRIPTION_STATE_IN_GRACE_PERIOD',
    b=>b.subscriptionState='SUBSCRIPTION_STATE_EXPIRED',
    b=>b.subscriptionState='SUBSCRIPTION_STATE_REVOKED',
    b=>b.kind='forged',
    b=>b.externalAccountIdentifiers={},
    b=>b.lineItems.push({...b.lineItems[0]}),
    b=>b.lineItems[0].deferredItemReplacement={productId:'another'},
    b=>delete b.lineItems[0].latestSuccessfulOrderId,
    b=>b.acknowledgementState='UNKNOWN',
    b=>b.lineItems[0].expiryTime='not-time',
    b=>b.lineItems[0].prepaidPlan={},
    b=>b.lineItems[0].productId='general_premium_monthly_apple'
  ];
  for(const mutate of mutations){
    const f=fixture();mutate(f.body);
    const e=await f.read();assert.equal(e.verified,false);assert.equal(e.adultAccess,false);
  }
});
test('ordinary cancellation preserves current evidence only, developer revocation denies',async()=>{
  const f=fixture();f.body.subscriptionState='SUBSCRIPTION_STATE_CANCELED';
  f.body.lineItems[0].autoRenewingPlan.autoRenewEnabled=false;
  f.body.canceledStateContext={userInitiatedCancellation:{}};
  const e=await f.read();assert.equal(e.verified,true);assert.equal(e.autoRenewEnabled,false);
  assert.equal(e.entitlementGranted,false);
  f.body.canceledStateContext={developerInitiatedCancellation:{}};
  assert.equal((await f.read()).verified,false);
});
test('provider failures do not leak token, credentials or error payload',async()=>{
  for(const fetchImpl of [async()=>{throw Error(TOKEN)},async()=>({status:403,ok:false}),async()=>({status:200,ok:true,json:async()=>{throw Error(TOKEN)}})]){
    const r=createGoogleSubscriptionReader({getAccessToken:async()=> 'test-oauth-credential',bindingSecret:Buffer.alloc(32),fetchImpl});
    const e=await r.read({authenticatedUserId:USER,plan:'monthly',token:TOKEN});
    assert.equal(e.verified,false);assert.equal(e.reason,'provider_lookup_failed');
    assert.ok(!JSON.stringify(e).includes(TOKEN));
  }
});


function passFixture(){
 const f=fixture();
 for(const key of Object.keys(f.body))delete f.body[key];
 Object.assign(f.body,{
  kind:'androidpublisher#productPurchaseV2',purchaseStateContext:{purchaseState:'PURCHASED'},
  obfuscatedExternalAccountId:f.reader.accountBindingForAuthenticatedUser(USER),
  purchaseCompletionTime:'2026-12-08T00:00:00Z',orderId:'GPA.1234-5678-9012-34567',
  acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',
  productLineItem:[{productId:'general_pass_3d_google',productOfferDetails:{
   purchaseOptionId:'fixture-standard-option',quantity:1,refundableQuantity:1,
   consumptionState:'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'
  }}]
 });
 f.readPass=(overrides={})=>f.reader.readPass({authenticatedUserId:USER,token:TOKEN,...overrides});
 return f;
}
test('three-day pass calls official GET product API, no authorization',async()=>{
 const f=passFixture(),e=await f.readPass();
 assert.equal(e.verified,true);assert.equal(e.plan,'three_day');
 assert.equal(e.periodStart,'2026-12-08T00:00:00.000Z');
 assert.equal(e.periodEnd,'2026-12-11T00:00:00.000Z');
 assert.equal(e.autoRenewEnabled,false);assert.equal(e.acknowledged,false);
 assert.equal(e.requiresDurableReconciliation,true);
 assert.equal(e.entitlementGranted,false);assert.equal(e.adultAccess,false);
 assert.equal(f.calls.length,1);
 assert.equal(f.calls[0].url,'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.playviralquiz.mobile/purchases/productsv2/tokens/'+TOKEN);
 assert.equal(f.calls[0].opts.method,'GET');assert.equal(f.calls[0].opts.redirect,'error');
 assert.ok(!JSON.stringify(e).includes(TOKEN));assert.ok(!JSON.stringify(e).includes(USER));
});
test('pass replay has same fingerprint and expiry; client timestamps ignored',async()=>{
 const f=passFixture(),first=await f.readPass();
 const again=await f.readPass({periodStart:'2029-01-01',periodEnd:'2030-01-01',plan:'annual'});
 assert.deepEqual(again,first);assert.equal(again.entitlementGranted,false);
});
test('pass expires at exactly 72 hours after completed payment',async()=>{
 const f=passFixture();
 f.body.purchaseCompletionTime='2026-12-07T00:00:00.001Z';
 assert.equal((await f.readPass()).verified,true);
 f.body.purchaseCompletionTime='2026-12-07T00:00:00Z';
 assert.equal((await f.readPass()).verified,false);
 f.body.purchaseCompletionTime='2026-12-10T00:00:00.001Z';
 assert.equal((await f.readPass()).verified,false);
 delete f.body.purchaseCompletionTime;
 assert.equal((await f.readPass()).verified,false);
});
test('pass rejects wrong account, invalid token, test, cancelled, pending, refunded and consumed',async()=>{
 for(const req of [{authenticatedUserId:OTHER},{authenticatedUserId:'nope'},{token:'../invalid'}]){
  assert.equal((await passFixture().readPass(req)).verified,false);
 }
 const mutations=[
  b=>b.testPurchaseContext={fopType:'TEST'},
  b=>b.purchaseStateContext.purchaseState='CANCELLED',
  b=>b.purchaseStateContext.purchaseState='PENDING',
  b=>delete b.orderId,b=>delete b.obfuscatedExternalAccountId,
  b=>b.productLineItem.push({...b.productLineItem[0]}),
  b=>b.productLineItem[0].productId='general_premium_monthly_google',
  b=>b.productLineItem[0].productId='general_pass_3d_apple',
  b=>b.productLineItem[0].productOfferDetails.quantity=2,
  b=>b.productLineItem[0].productOfferDetails.refundableQuantity=0,
  b=>delete b.productLineItem[0].productOfferDetails.refundableQuantity,
  b=>b.productLineItem[0].productOfferDetails.consumptionState='CONSUMPTION_STATE_CONSUMED',
  b=>b.productLineItem[0].productOfferDetails.consumptionState='UNKNOWN',
  b=>b.productLineItem[0].productOfferDetails.rentOfferDetails={},
  b=>b.productLineItem[0].productOfferDetails.preorderOfferDetails={},
  b=>b.productLineItem[0].productOfferDetails.offerId='unreviewed-offer',
  b=>delete b.productLineItem[0].productOfferDetails.purchaseOptionId,
  b=>b.acknowledgementState='ACKNOWLEDGEMENT_STATE_UNSPECIFIED'
 ];
 for(const mutate of mutations){
  const f=passFixture();mutate(f.body);
  const e=await f.readPass();assert.equal(e.verified,false);assert.equal(e.entitlementGranted,false);assert.equal(e.adultAccess,false);
 }
});
test('pass GET failures redacted and cannot create evidence',async()=>{
 const r=createGoogleSubscriptionReader({getAccessToken:async()=> 'test-oauth-credential',
  bindingSecret:Buffer.alloc(32),fetchImpl:async()=>{throw Error(TOKEN)}});
 const e=await r.readPass({authenticatedUserId:USER,token:TOKEN});
 assert.equal(e.reason,'provider_lookup_failed');assert.equal(e.verified,false);
 assert.ok(!JSON.stringify(e).includes(TOKEN));
});
