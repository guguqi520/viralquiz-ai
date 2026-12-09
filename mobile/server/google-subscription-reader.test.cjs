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
