'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const modules=Promise.all([
 import('../supabase/functions/google-play-billing/policy.ts'),
 import('../supabase/functions/google-play-billing/handler.ts'),
 import('../supabase/functions/google-play-billing/provider.ts')
]);
const user='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',other='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const lease='cccccccc-cccc-4ccc-cccc-cccccccccccc',secret='12'.repeat(32),hash='ab'.repeat(32);
const now=Date.parse('2026-12-11T04:00:00.000Z'),iso=t=>new Date(t).toISOString();
const catalog={monthly:{productId:'general_premium_monthly_google',basePlanId:'monthly-fixture'},annual:{productId:'general_premium_annual_google',basePlanId:'annual-fixture'},three_day:{productId:'general_pass_3d_google',purchaseOptionId:'pass-fixture'}};
const jwt='eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmaXh0dXJlIn0.fixture-signature';
const token='purchase-token-private-fixture';
async function subscription(overrides={}){
 const [p]=await modules;
 return {kind:'androidpublisher#subscriptionPurchaseV2',subscriptionState:'SUBSCRIPTION_STATE_ACTIVE',startTime:iso(now-86400000),acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',externalAccountIdentifiers:{obfuscatedExternalAccountId:await p.accountBinding(user,secret)},lineItems:[{productId:catalog.monthly.productId,expiryTime:iso(now+86400000),latestSuccessfulOrderId:'GPA.fixture-order-1',autoRenewingPlan:{autoRenewEnabled:true},offerDetails:{basePlanId:catalog.monthly.basePlanId}}],...overrides};
}
async function pass(overrides={}){
 const [p]=await modules;
 return {purchaseStateContext:{purchaseState:'PURCHASED'},purchaseCompletionTime:iso(now-3600000),acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',orderId:'GPA.fixture-pass-1',obfuscatedExternalAccountId:await p.accountBinding(user,secret),productLineItem:[{productId:catalog.three_day.productId,productOfferDetails:{purchaseOptionId:catalog.three_day.purchaseOptionId,quantity:1,refundableQuantity:1,consumptionState:'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}],...overrides};
}
async function assess(body,product=catalog.monthly.productId){const [p]=await modules;return p.assessReceipt(body,product,await p.accountBinding(user,secret),catalog,now);}
test('binding is stable, non-PII, secret-bound and account-specific',async()=>{const [p]=await modules;const value=await p.accountBinding(user,secret);assert.match(value,/^[a-f0-9]{64}$/);assert.notEqual(value,await p.accountBinding(other,secret));assert.notEqual(value,await p.accountBinding(user,'34'.repeat(32)));assert.equal(value,await p.accountBinding(user.toUpperCase(),secret));});
test('catalog requires fixed products and reviewed specific offers',async()=>{const [p]=await modules;assert.deepEqual(p.catalogFrom(catalog),catalog);for(const change of [{monthly:{...catalog.monthly,productId:'attacker-sku'}},{monthly:{...catalog.monthly,basePlanId:''}},{extra:{productId:'x'}}])assert.equal(p.catalogFrom({...catalog,...change}),null);});
test('opaque colon/base64 purchase tokens are accepted without allowing controls',async()=>{const [p]=await modules;assert.ok(p.TOKEN.test('opaque-token:AO-example+/=='));assert.ok(!p.TOKEN.test('opaque token\n'));assert.ok(!p.TOKEN.test('x'.repeat(4097)));});
test('current provider-paid subscription is accepted as evidence, never a client grant',async()=>{const r=await assess(await subscription());assert.equal(r.decision,'verified');assert.equal(r.environment,'production');assert.equal(r.acknowledged,false);assert.equal(r.active,undefined);assert.equal(r.entitlementGranted,undefined);});
test('wrong account, product, base plan and promotional offer are rejected',async()=>{const [p]=await modules;let s=await subscription({externalAccountIdentifiers:{obfuscatedExternalAccountId:await p.accountBinding(other,secret)}});assert.equal((await assess(s)).reason,'account_binding_mismatch');for(const mutation of [i=>i.productId='another-sku',i=>i.offerDetails.basePlanId='unknown',i=>i.offerDetails.offerId='not-approved',i=>i.prepaidPlan={}]){s=await subscription();mutation(s.lineItems[0]);assert.equal((await assess(s)).decision,'denied');}});
test('unpaid pending purchase never becomes verified',async()=>{assert.equal((await assess(await subscription({subscriptionState:'SUBSCRIPTION_STATE_PENDING'}))).decision,'pending');assert.equal((await assess(await pass({purchaseStateContext:{purchaseState:'PENDING'}}),catalog.three_day.productId)).decision,'pending');});
test('expiration, on-hold, pause and ambiguous cancellation close access',async()=>{for(const state of ['SUBSCRIPTION_STATE_EXPIRED','SUBSCRIPTION_STATE_ON_HOLD','SUBSCRIPTION_STATE_PAUSED','SUBSCRIPTION_STATE_CANCELED'])assert.equal((await assess(await subscription({subscriptionState:state}))).decision,'revoked');const s=await subscription();s.lineItems[0].expiryTime=iso(now-1);assert.equal((await assess(s)).reason,'period_expired');});
test('user, system and developer cancellations retain only the remaining paid period',async()=>{
 for(const kind of ['userInitiatedCancellation','systemInitiatedCancellation','developerInitiatedCancellation']){
  const s=await subscription({subscriptionState:'SUBSCRIPTION_STATE_CANCELED',canceledStateContext:{[kind]:{}}});
  s.lineItems[0].autoRenewingPlan.autoRenewEnabled=false;
  const r=await assess(s);assert.equal(r.decision,'verified');assert.equal(r.autoRenew,false);assert.equal(r.periodEnd,s.lineItems[0].expiryTime);
  s.lineItems[0].expiryTime=iso(now);assert.equal((await assess(s)).decision,'revoked');
 }
 assert.equal((await assess(await subscription({subscriptionState:'SUBSCRIPTION_STATE_IN_GRACE_PERIOD'}))).decision,'verified');
});
for(const kind of ['userInitiatedCancellation','systemInitiatedCancellation','developerInitiatedCancellation']){
 test(kind+' accepts omitted default false exactly like explicit false',async()=>{
  const explicit=await subscription({subscriptionState:'SUBSCRIPTION_STATE_CANCELED',canceledStateContext:{[kind]:{}},acknowledgementState:'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'});
  explicit.lineItems[0].autoRenewingPlan.autoRenewEnabled=false;
  const omitted=structuredClone(explicit);delete omitted.lineItems[0].autoRenewingPlan.autoRenewEnabled;
  const expected=await assess(explicit),actual=await assess(omitted);
  assert.equal(expected.decision,'verified');assert.equal(expected.autoRenew,false);
  assert.deepEqual(actual,expected);
 });
}
test('canceled default false normalization rejects explicit invalid values and missing plans',async()=>{
 for(const value of [null,undefined,'false',0,1,true]){
  const s=await subscription({subscriptionState:'SUBSCRIPTION_STATE_CANCELED',canceledStateContext:{developerInitiatedCancellation:{}}});
  s.lineItems[0].autoRenewingPlan.autoRenewEnabled=value;
  assert.equal(Object.hasOwn(s.lineItems[0].autoRenewingPlan,'autoRenewEnabled'),true);
  assert.equal((await assess(s)).reason,'unapproved_subscription_offer');
 }
 for(const plan of [undefined,null,[],false,'auto-renewing']){
  const s=await subscription({subscriptionState:'SUBSCRIPTION_STATE_CANCELED',canceledStateContext:{developerInitiatedCancellation:{}}});
  if(plan===undefined)delete s.lineItems[0].autoRenewingPlan;else s.lineItems[0].autoRenewingPlan=plan;
  assert.equal((await assess(s)).reason,'unapproved_subscription_offer');
 }
});
test('omitted auto-renew is still rejected for active and grace-period subscriptions',async()=>{
 for(const state of ['SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_IN_GRACE_PERIOD']){
  const s=await subscription({subscriptionState:state});delete s.lineItems[0].autoRenewingPlan.autoRenewEnabled;
  const result=await assess(s);assert.equal(result.decision,'denied');assert.equal(result.reason,'unapproved_subscription_offer');
 }
});
test('omitted canceled auto-renew never bypasses owner, expiry, offer or replacement checks',async()=>{
 for(const [mutate,decision,reason] of [
  [s=>s.externalAccountIdentifiers.obfuscatedExternalAccountId='ff'.repeat(32),'denied','account_binding_mismatch'],
  [s=>s.lineItems[0].expiryTime=iso(now),'revoked','period_expired'],
  [s=>s.subscriptionState='SUBSCRIPTION_STATE_EXPIRED','revoked','subscription_not_current'],
  [s=>s.canceledStateContext={replacementCancellation:{}},'revoked','subscription_revoked_or_replaced'],
  [s=>s.canceledStateContext.userInitiatedCancellation={},'revoked','subscription_revoked_or_replaced'],
  [s=>s.lineItems[0].deferredItemReplacement={},'denied','unapproved_subscription_offer'],
  [s=>s.lineItems[0].offerDetails.basePlanId='other','denied','unapproved_subscription_offer'],
  [s=>s.lineItems[0].offerDetails.offerId='promotion','denied','unapproved_subscription_offer'],
 ]){
  const s=await subscription({subscriptionState:'SUBSCRIPTION_STATE_CANCELED',canceledStateContext:{developerInitiatedCancellation:{}}});
  delete s.lineItems[0].autoRenewingPlan.autoRenewEnabled;mutate(s);
  const result=await assess(s);assert.equal(result.decision,decision);assert.equal(result.reason,reason);
 }
});
test('replacement and malformed cancellation evidence cannot preserve access',async()=>{
 for(const context of [{replacementCancellation:{}},{developerInitiatedCancellation:{},userInitiatedCancellation:{}},{systemInitiatedCancellation:'invalid'},{unknownCancellation:{}}]){
  const s=await subscription({subscriptionState:'SUBSCRIPTION_STATE_CANCELED',canceledStateContext:context});s.lineItems[0].autoRenewingPlan.autoRenewEnabled=false;assert.equal((await assess(s)).decision,'revoked');
 }
 const s=await subscription({subscriptionState:'SUBSCRIPTION_STATE_CANCELED',canceledStateContext:{developerInitiatedCancellation:{}}});assert.equal((await assess(s)).decision,'denied');
});
test('three-day time is anchored to Google completion, with exact quantity and unconsumed offer',async()=>{const r=await assess(await pass(),catalog.three_day.productId);assert.equal(r.decision,'verified');assert.equal(Date.parse(r.periodEnd)-Date.parse(r.periodStart),72*3600000);for(const mutation of [x=>x.quantity=2,x=>x.refundableQuantity=-1,x=>x.consumptionState='CONSUMPTION_STATE_CONSUMED',x=>x.purchaseOptionId='other']){const s=await pass();mutation(s.productLineItem[0].productOfferDetails);assert.equal((await assess(s,catalog.three_day.productId)).decision,'denied');}});
test('provider-confirmed fully refunded pass becomes a revocation with its exact order',async()=>{const s=await pass();s.productLineItem[0].productOfferDetails.refundableQuantity=0;const r=await assess(s,catalog.three_day.productId);assert.equal(r.decision,'revoked');assert.equal(r.reason,'pass_refunded');assert.equal(r.orderId,s.orderId);});
test('license tests remain explicitly distinguishable from production',async()=>{assert.equal((await assess(await subscription({testPurchase:{}}))).environment,'test');assert.equal((await assess(await pass({testPurchaseContext:{fopType:'TEST'}}),catalog.three_day.productId)).environment,'test');});

async function harness(options={}){
 const [,h]=await modules;const events=[],rpcBodies=[];
 const env={SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_test_server_only'}),GOOGLE_PLAY_SERVICE_ACCOUNT_JSON:JSON.stringify({type:'service_account',client_email:'billing@fixture-project.iam.gserviceaccount.com',private_key:'-----BEGIN PRIVATE KEY-----\nfixture-not-a-real-key\n-----END PRIVATE KEY-----'}),GOOGLE_PLAY_TOKEN_KEYRING_JSON:JSON.stringify({active:'fixture',keys:{fixture:'56'.repeat(32)}}),GOOGLE_PLAY_ACCOUNT_BINDING_SECRET:secret,GOOGLE_PLAY_BILLING_ENABLED:'true',...options.env};
 const provider={read:async()=>{events.push('provider_read');if(options.providerError)throw Error('transient');return options.receipt??await subscription();},acknowledge:async()=>{events.push('provider_ack');if(options.ackError)throw Error('transient');}};
 const fetchImpl=async(url,init={})=>{
  if(url.endsWith('/auth/v1/user')){events.push('authenticate');assert.equal(init.headers.Authorization,'Bearer '+jwt);return Response.json(options.user??{id:user,email_confirmed_at:iso(now-1),is_anonymous:false},{status:options.authStatus??200});}
  assert.ok(url.endsWith('/rest/v1/rpc/vq_google_play_billing_v1'));assert.equal(init.headers.Authorization,'Bearer sb_secret_test_server_only');const body=JSON.parse(init.body);assert.equal(body.p_user_id,user);rpcBodies.push(body);events.push('rpc_'+body.p_action);
  if(options.rpcFail===body.p_action)return Response.json({error:'fixture'},{status:500});
  if(body.p_action==='context')return Response.json({ok:true,purchasesEnabled:true,catalog,catalogHash:hash,mode:'production',active:false,...options.settings});
  if(body.p_action==='claim')return Response.json(options.claim??{ok:true,leaseId:lease});
  if(body.p_action==='commit')return Response.json(options.commit??{ok:true,durablyCommitted:true});
  if(body.p_action==='acknowledged')return Response.json({ok:true,active:options.finalActive??options.settings?.mode!=='test'});
  return Response.json({ok:true});
 };
 const handler=h.createHandler({env:k=>env[k],fetchImpl,clock:()=>now,providerFactory:()=>provider});
 const request=(data={action:'verify',productId:catalog.monthly.productId,purchaseToken:token},extra={})=>handler(new Request('https://fixture.supabase.co/functions/v1/google-play-billing',{method:'POST',headers:{origin:'https://localhost',Authorization:'Bearer '+jwt,'content-type':'application/json',...extra.headers},body:JSON.stringify(data)}));
 return {events,rpcBodies,request};
}
test('only exact native/site origins are allowed, before any auth/provider work',async()=>{const h=await harness();const r=await h.request({action:'context'},{headers:{origin:'https://localhost.evil.example'}});assert.equal(r.status,403);assert.equal(r.headers.get('access-control-allow-origin'),null);assert.deepEqual(h.events,[]);});
test('client cannot submit its own account identity, endpoint or paid status',async()=>{for(const extra of [{userId:other},{active:true},{url:'https://evil.example'},{environment:'production'}]){const h=await harness();const r=await h.request({action:'verify',productId:catalog.monthly.productId,purchaseToken:token,...extra});assert.equal(r.status,400);assert.deepEqual(h.events,[]);}});
test('anonymous and unconfirmed accounts cannot start native verification',async()=>{for(const userObject of [{id:user,is_anonymous:true,email_confirmed_at:iso(now)},{id:user}]){const h=await harness({user:userObject});assert.equal((await h.request()).status,401);assert.deepEqual(h.events,['authenticate']);}});
test('missing credentials or disabled release returns honest unavailable context without Google calls',async()=>{for(const options of [{env:{GOOGLE_PLAY_SERVICE_ACCOUNT_JSON:undefined}},{env:{GOOGLE_PLAY_BILLING_ENABLED:'false'}},{settings:{purchasesEnabled:false}}]){const h=await harness(options);const v=await(await h.request({action:'context'})).json();assert.equal(v.purchasesEnabled,false);assert.equal(v.reason,'native_billing_not_ready');assert.ok(!h.events.includes('provider_read'));}});
test('already active membership blocks a new purchase while preserving receipt restoration',async()=>{const h=await harness({settings:{active:true}});const context=await(await h.request({action:'context'})).json();assert.equal(context.active,true);assert.equal(context.purchasesEnabled,false);assert.equal(context.reason,'membership_already_active');assert.equal((await(await h.request()).json()).status,'verified');});
test('commit precedes acknowledgment; raw tokens and secrets never enter ledger payload or response',async()=>{const h=await harness();const r=await h.request(),value=await r.json();assert.equal(value.status,'verified');assert.equal(value.active,true);assert.deepEqual(h.events,['authenticate','rpc_context','rpc_bind','rpc_claim','provider_read','rpc_commit','provider_ack','rpc_acknowledged']);assert.ok(!JSON.stringify(h.rpcBodies).includes(token));assert.ok(!JSON.stringify(value).includes(token));assert.ok(!JSON.stringify(value).includes(secret));});
test('failed durable commit never acknowledges purchase',async()=>{for(const options of [{rpcFail:'commit'},{commit:{ok:false,reason:'order_owner_mismatch'}}]){const h=await harness(options);const v=await(await h.request()).json();assert.equal(v.active,false);assert.ok(!h.events.includes('provider_ack'));}});
test('pending purchase persists pending evidence without acknowledgment or grant',async()=>{const h=await harness({receipt:await subscription({subscriptionState:'SUBSCRIPTION_STATE_PENDING'})});const v=await(await h.request()).json();assert.equal(v.status,'pending');assert.equal(v.active,false);assert.ok(h.events.includes('rpc_commit'));assert.ok(!h.events.includes('provider_ack'));});
test('revoked purchase persists negative state and closes access',async()=>{const h=await harness({receipt:await subscription({subscriptionState:'SUBSCRIPTION_STATE_EXPIRED'})});const v=await(await h.request()).json();assert.equal(v.status,'denied');assert.equal(v.active,false);assert.equal(h.rpcBodies.find(x=>x.p_action==='commit').p_receipt.decision,'revoked');assert.ok(!h.events.includes('provider_ack'));});
test('restoring a developer-canceled paid subscription retains server-authorized access until expiry',async()=>{
 for(const omitted of [false,true]){
  const receipt=await subscription({subscriptionState:'SUBSCRIPTION_STATE_CANCELED',canceledStateContext:{developerInitiatedCancellation:{}},acknowledgementState:'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'});
  if(omitted)delete receipt.lineItems[0].autoRenewingPlan.autoRenewEnabled;else receipt.lineItems[0].autoRenewingPlan.autoRenewEnabled=false;
  const h=await harness({receipt}),response=await h.request(),v=await response.json();assert.equal(response.status,200);assert.equal(v.status,'verified');assert.equal(v.active,true);
  const saved=h.rpcBodies.find(x=>x.p_action==='commit').p_receipt;assert.equal(saved.decision,'verified');assert.equal(saved.autoRenew,false);assert.equal(saved.observedAt,iso(now));assert.equal(saved.periodEnd,receipt.lineItems[0].expiryTime);assert.ok(!h.events.includes('provider_ack'));assert.ok(!h.events.includes('rpc_fail'));
 }
});
test('wrong account cannot mutate a legitimate token or acknowledge it',async()=>{const [p]=await modules;const h=await harness({receipt:await subscription({externalAccountIdentifiers:{obfuscatedExternalAccountId:await p.accountBinding(other,secret)}})});const v=await(await h.request()).json();assert.equal(v.reason,'account_binding_mismatch');assert.ok(!h.events.includes('rpc_commit'));assert.ok(!h.events.includes('provider_ack'));assert.ok(h.events.includes('rpc_fail'));});
test('test receipt rejected from production; server-denied tester access stays closed',async()=>{let h=await harness({receipt:await subscription({testPurchase:{}})});assert.equal((await(await h.request()).json()).reason,'purchase_environment_mismatch');assert.ok(!h.events.includes('rpc_commit'));h=await harness({receipt:await subscription({testPurchase:{}}),env:{GOOGLE_PLAY_TEST_MODE:'true'},settings:{mode:'test'}});const value=await(await h.request()).json();assert.equal(value.status,'verified');assert.equal(value.mode,'test');assert.equal(value.active,false);});
test('lost acknowledgment response is retryable and never reports unverified access',async()=>{const h=await harness({ackError:true});const v=await(await h.request()).json();assert.equal(v.active,false);assert.equal(v.status,'pending');assert.ok(h.events.includes('rpc_commit'));assert.ok(h.events.includes('rpc_fail'));assert.ok(!h.events.includes('rpc_acknowledged'));});
test('already acknowledged receipts are restored without duplicate acknowledgment',async()=>{const h=await harness({receipt:await subscription({acknowledgementState:'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'})});assert.equal((await(await h.request()).json()).active,true);assert.ok(!h.events.includes('provider_ack'));});
test('expired or changed lease and provider failure do not grant access',async()=>{for(const options of [{claim:{ok:false,reason:'verification_busy'}},{providerError:true}]){const h=await harness(options);assert.equal((await(await h.request()).json()).active,false);assert.ok(!h.events.includes('provider_ack'));}});
test('service-account parser rejects credential endpoint substitution',async()=>{const [,,p]=await modules;assert.equal(p.serviceAccountFrom(JSON.stringify({type:'service_account',client_email:'billing@fixture.iam.gserviceaccount.com',private_key:'-----BEGIN PRIVATE KEY-----test',token_uri:'https://evil.example/token'})),null);});
test('OAuth and receipts use only fixed Google endpoints and bounded access-token lifetime',async()=>{const [,,p]=await modules;const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);const der=await crypto.subtle.exportKey('pkcs8',keys.privateKey);const pem='-----BEGIN PRIVATE KEY-----\n'+Buffer.from(der).toString('base64')+'\n-----END PRIVATE KEY-----';const calls=[];const fetchImpl=async(url,init)=>{calls.push({url,init});if(url==='https://oauth2.googleapis.com/token')return Response.json({access_token:'fixture-access-token',token_type:'Bearer',expires_in:3600});return Response.json(await subscription());};const provider=p.createGoogleProvider({client_email:'billing@fixture.iam.gserviceaccount.com',private_key:pem},fetchImpl,()=>now);await provider.read(catalog.monthly.productId,token);await provider.read(catalog.monthly.productId,token);assert.equal(calls.filter(x=>x.url==='https://oauth2.googleapis.com/token').length,1);assert.equal(calls[1].url,'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.playviralquiz.mobile/purchases/subscriptionsv2/tokens/'+token);assert.equal(calls[1].init.redirect,'error');await assert.rejects(provider.read('arbitrary-product',token));assert.equal(calls.length,3);});

const licenseEnv={GOOGLE_PLAY_TEST_MODE:'true',GOOGLE_PLAY_BILLING_ENABLED:'false'};
test('approved license context permits a test purchase without enabling production or pregranting access',async()=>{const h=await harness({env:licenseEnv,settings:{mode:'test',purchasesEnabled:true,active:false}});const c=await(await h.request({action:'context'})).json();assert.equal(c.mode,'test');assert.equal(c.purchasesEnabled,true);assert.equal(c.active,false);assert.ok(!h.events.includes('provider_read'));});
test('closed or expired server test approval prevents verification despite a test-enabled build',async()=>{const h=await harness({env:licenseEnv,settings:{mode:'test',purchasesEnabled:false}});const c=await(await h.request({action:'context'})).json();assert.equal(c.purchasesEnabled,false);assert.equal((await h.request()).status,503);assert.ok(!h.events.includes('rpc_claim'));assert.ok(!h.events.includes('provider_read'));});
test('confirmed Google license purchase can report isolated test access only after server acknowledgment decision',async()=>{const h=await harness({env:licenseEnv,settings:{mode:'test'},receipt:await subscription({testPurchase:{}}),finalActive:true});const v=await(await h.request()).json();assert.equal(v.status,'verified');assert.equal(v.mode,'test');assert.equal(v.active,true);assert.ok(h.events.indexOf('provider_read')<h.events.indexOf('rpc_commit'));assert.ok(h.events.indexOf('rpc_commit')<h.events.indexOf('provider_ack'));assert.ok(h.events.indexOf('provider_ack')<h.events.indexOf('rpc_acknowledged'));});
test('approval lost after receipt verification leaves test access false',async()=>{const h=await harness({env:licenseEnv,settings:{mode:'test'},receipt:await subscription({testPurchase:{}}),finalActive:false});const v=await(await h.request()).json();assert.equal(v.status,'verified');assert.equal(v.mode,'test');assert.equal(v.active,false);assert.ok(h.events.includes('rpc_acknowledged'));});
test('global test environment cannot enable an ordinary production-mode account',async()=>{const h=await harness({env:licenseEnv,settings:{mode:'production',purchasesEnabled:true}});const c=await(await h.request({action:'context'})).json();assert.equal(c.purchasesEnabled,false);assert.equal((await h.request()).status,503);assert.ok(!h.events.includes('provider_read'));});
test('a real-money receipt cannot become a license-test entitlement',async()=>{const h=await harness({env:licenseEnv,settings:{mode:'test'},receipt:await subscription(),finalActive:true});const v=await(await h.request()).json();assert.equal(v.active,false);assert.equal(v.reason,'purchase_environment_mismatch');assert.ok(!h.events.includes('rpc_commit'));assert.ok(!h.events.includes('provider_ack'));});
test('pending license payment cannot reach an active acknowledgment result',async()=>{const h=await harness({env:licenseEnv,settings:{mode:'test'},receipt:await subscription({testPurchase:{},subscriptionState:'SUBSCRIPTION_STATE_PENDING'}),finalActive:true});const v=await(await h.request()).json();assert.equal(v.status,'pending');assert.equal(v.active,false);assert.ok(!h.events.includes('rpc_acknowledged'));});
test('client cannot assert test approval, track, mode or email in purchase verification',async()=>{for(const fake of [{testApproved:true},{mode:'test'},{track:'internal'},{email:'approved@example.test'}]){const h=await harness({env:licenseEnv,settings:{mode:'test'},finalActive:true});assert.equal((await h.request({action:'verify',productId:catalog.monthly.productId,purchaseToken:token,...fake})).status,400);assert.deepEqual(h.events,[]);}});
