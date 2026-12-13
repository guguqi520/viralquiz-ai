const test=require('node:test');
const assert=require('node:assert/strict');
const originalFetch=globalThis.fetch;
globalThis.fetch=async()=>{throw new Error('External network is forbidden in ad-entitlement tests');};
test.after(()=>{globalThis.fetch=originalFetch;});
const modules=Promise.all([
 import('../../supabase/functions/google-play-billing/policy.ts'),
 import('../../supabase/functions/google-play-billing/handler.ts'),
 import('../../supabase/functions/google-play-billing/provider.ts'),
 import('../../supabase/functions/google-play-billing/worker.ts'),
]);
const user='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',lease='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const now=Date.parse('2026-12-13T10:00:00Z'),iso=t=>new Date(t).toISOString();
const key='12'.repeat(32),token='fixture:non-consumable-token+/=';
const catalog={monthly:{productId:'general_premium_monthly_google',basePlanId:'monthly'},
 annual:{productId:'general_premium_annual_google',basePlanId:'annual'},
 three_day:{productId:'general_pass_3d_google',purchaseOptionId:'three-day'}};
const remove={productId:'general_remove_ads_google',purchaseOptionId:'remove-ads-lifetime'};
const jwt='eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmaXh0dXJlIn0.fixture-signature';
async function receipt(extra={}){
 const [p]=await modules;
 return {purchaseStateContext:{purchaseState:'PURCHASED'},purchaseCompletionTime:iso(now-3*365*86400000),
  acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',orderId:'GPA.fixture-lifetime',
  obfuscatedExternalAccountId:await p.accountBinding(user,key),productLineItem:[{productId:remove.productId,
   productOfferDetails:{purchaseOptionId:remove.purchaseOptionId,quantity:1,refundableQuantity:1,consumptionState:'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}],...extra};
}
async function harness(options={}){
 const [,h]=await modules,events=[],bodies=[];
 const env={SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_synthetic_server_only'}),
  GOOGLE_PLAY_ACCOUNT_BINDING_SECRET:key,GOOGLE_PLAY_TOKEN_KEYRING_JSON:JSON.stringify({active:'fixture',keys:{fixture:'34'.repeat(32)}}),
  GOOGLE_PLAY_SERVICE_ACCOUNT_JSON:JSON.stringify({type:'service_account',client_email:'billing@fixture.iam.gserviceaccount.com',
   private_key:'-----BEGIN PRIVATE KEY-----\nnot-a-real-key\n-----END PRIVATE KEY-----'}),GOOGLE_PLAY_BILLING_ENABLED:'true',...options.env};
 const provider={read:async()=>{events.push('provider_read');return options.receipt??await receipt();},
  acknowledge:async()=>{events.push('provider_ack');if(options.ackFail)throw Error('unavailable');},
  consume:async()=>{throw Error('must never consume lifetime product');}};
 const fetchImpl=async(url,init={})=>{
  if(url.endsWith('/auth/v1/user')){events.push('auth');return Response.json(options.user??{id:user,email_confirmed_at:iso(now-1000)});}
  const body=JSON.parse(init.body);bodies.push(body);
  if(url.endsWith('/rpc/vq_ad_entitlement_v1')){
   events.push('ad_status');if(options.statusFailure)return Response.json({error:'offline'},{status:500});
   return Response.json(options.state??{ok:true,verified:true,isAdFree:false,activeMembership:false,reason:'none',expiresAt:null,environment:'production',checkedAt:iso(now)});
  }
  assert.ok(url.endsWith('/rpc/vq_google_play_billing_v1'));events.push('rpc_'+body.p_action);
  if(body.p_action==='context')return Response.json({ok:true,mode:'production',active:false,purchasesEnabled:true,catalog:{...catalog,remove_ads:remove},
   catalogHash:'a'.repeat(64),removeAdsCatalogHash:'b'.repeat(64),removeAdsPurchasesEnabled:true,...options.settings});
  if(body.p_action==='claim')return Response.json({ok:true,leaseId:lease});
  if(body.p_action==='commit')return Response.json(options.commit??{ok:true,durablyCommitted:true});
  if(body.p_action==='acknowledged')return Response.json({ok:true,active:false,isAdFree:true});
  return Response.json({ok:true});
 };
 const handler=h.createHandler({env:k=>env[k],fetchImpl,clock:()=>now,providerFactory:()=>provider});
 const request=(data={action:'ad_entitlement'},origin='https://localhost')=>handler(new Request('https://fixture.supabase.co/functions/v1/google-play-billing',
  {method:'POST',headers:{origin,Authorization:'Bearer '+jwt,'content-type':'application/json'},body:JSON.stringify(data)}));
 return {request,events,bodies};
}
test('authenticated ad status is server-bound, no-store, read without checkout credentials, and does not expose receipt ids',async()=>{
 const h=await harness({env:{GOOGLE_PLAY_SERVICE_ACCOUNT_JSON:undefined}}),r=await h.request();
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(h.events,['auth','ad_status']);assert.deepEqual(h.bodies,[{p_user_id:user,p_test_mode_enabled:false}]);
 assert.equal((await r.json()).isAdFree,false);
});
test('clients cannot assert account, mode, membership, expiry or isAdFree in status requests',async()=>{
 for(const extra of [{userId:user},{environment:'test'},{isAdFree:true},{activeMembership:true},{expiresAt:null}]){
  const h=await harness();assert.equal((await h.request({action:'ad_entitlement',...extra})).status,400);assert.deepEqual(h.events,[]);
 }
});
test('unknown, unavailable, malformed and stale state never returns an affirmative free decision',async()=>{
 for(const state of [{ok:false,verified:false},{ok:true,verified:true,isAdFree:false},
  {ok:true,verified:true,isAdFree:false,activeMembership:true,reason:'none',expiresAt:null,environment:'production',checkedAt:iso(now)},
  {ok:true,verified:true,isAdFree:false,activeMembership:false,reason:'none',expiresAt:null,environment:'production',checkedAt:iso(now-300001)}]){
  const h=await harness({state}),r=await h.request();assert.equal(r.status,503);assert.deepEqual(await r.json(),{ok:false,verified:false,reason:'entitlement_unavailable'});
 }
 const h=await harness({statusFailure:true});assert.equal((await h.request()).status,503);
});
test('banned, deleted, anonymous and unconfirmed users cannot get status; iOS can read but cannot enter Play purchase',async()=>{
 for(const value of [{id:user,is_anonymous:true,email_confirmed_at:iso(now)},{id:user},{id:user,email_confirmed_at:iso(now),deleted_at:iso(now)},
  {id:user,email_confirmed_at:iso(now),banned_until:iso(now+1000)}]){
  const h=await harness({user:value});assert.equal((await h.request()).status,401);assert.deepEqual(h.events,['auth']);
 }
 const h=await harness();assert.equal((await h.request({action:'ad_entitlement'},'capacitor://localhost')).status,200);
 assert.equal((await h.request({action:'context'},'capacitor://localhost')).status,403);
});
test('optional non-consumable catalog is unavailable until the reviewed server catalog and independent gate are present',async()=>{
 const [p]=await modules;assert.ok(p.catalogFrom(catalog));assert.ok(p.catalogFrom({...catalog,remove_ads:remove}));
 assert.equal(p.catalogFrom({...catalog,remove_ads:{...remove,purchaseOptionId:'unreviewed_invalid'}}),null);
 for(const settings of [{catalog},{removeAdsPurchasesEnabled:false},{removeAdsCatalogHash:null}]){
  const h=await harness({settings});const r=await h.request({action:'context'});assert.equal((await r.json()).removeAdsPurchasesEnabled,false);
  assert.equal((await h.request({action:'verify',productId:remove.productId,purchaseToken:token})).status,503);
  assert.ok(!h.events.includes('provider_read'));
 }
});
test('permanent purchase does not expire, uses its own seal, commits before ack, and grants no Premium',async()=>{
 const [p]=await modules,evidence=p.assessReceipt(await receipt(),remove.productId,await p.accountBinding(user,key),{...catalog,remove_ads:remove},now);
 assert.equal(evidence.decision,'verified');assert.equal(evidence.periodEnd,undefined);
 const h=await harness(),r=await h.request({action:'verify',productId:remove.productId,purchaseToken:token}),v=await r.json();
 assert.equal(r.status,200);assert.equal(v.isAdFree,true);assert.equal(v.active,false);
 assert.ok(h.events.indexOf('rpc_commit')<h.events.indexOf('provider_ack'));assert.ok(h.events.indexOf('provider_ack')<h.events.indexOf('rpc_acknowledged'));
 assert.equal(h.bodies.find(x=>x.p_action==='claim').p_catalog_hash,'b'.repeat(64));
 assert.ok(!JSON.stringify(h.bodies).includes(token));
});
test('three-day pass ends exactly 72 hours after provider completion and restore cannot restart its clock',async()=>{
 const [p]=await modules,b=await receipt(),product=catalog.three_day;
 const completed=now-72*3600000+1,binding=await p.accountBinding(user,key);
 b.purchaseCompletionTime=iso(completed);
 b.productLineItem[0].productId=product.productId;
 b.productLineItem[0].productOfferDetails.purchaseOptionId=product.purchaseOptionId;
 const current=p.assessReceipt(b,product.productId,binding,catalog,now);
 assert.equal(current.decision,'verified');
 assert.equal(Date.parse(current.periodEnd)-Date.parse(current.periodStart),259200000);
 assert.equal(current.periodStart,iso(completed));
 assert.equal(current.periodEnd,iso(now+1));
 for(const checked of [now+1,now+86400000]){
  const restored=p.assessReceipt(b,product.productId,binding,catalog,checked);
  assert.equal(restored.decision,'revoked');assert.equal(restored.reason,'period_expired');
  assert.equal(restored.periodEnd,undefined);
 }
});
test('only server test configuration is forwarded to the entitlement RPC; a production receipt is rejected in test billing',async()=>{
 const h=await harness({env:{GOOGLE_PLAY_TEST_MODE:'true'},state:{ok:true,verified:true,isAdFree:true,
  activeMembership:false,reason:'permanent_monthly',expiresAt:null,environment:'test',checkedAt:iso(now)},
  settings:{mode:'test'}});
 assert.equal((await(await h.request()).json()).environment,'test');
 assert.deepEqual(h.bodies[0],{p_user_id:user,p_test_mode_enabled:true});
 const result=await h.request({action:'verify',productId:remove.productId,purchaseToken:token});
 assert.equal(result.status,403);assert.equal((await result.json()).reason,'purchase_environment_mismatch');
 assert.ok(!h.events.includes('provider_ack'));assert.ok(!h.events.includes('rpc_commit'));
});
test('owned permanent benefit is not sold again while internal metadata still allows receipt restoration',async()=>{
 const h=await harness({settings:{catalog,removeAdsPurchasesEnabled:false,removeAdsOwned:true,removeAdsRestoreCatalog:remove}});
 const context=await(await h.request({action:'context'})).json();
 assert.equal(context.removeAdsPurchasesEnabled,false);assert.equal(context.catalog.remove_ads,undefined);
 assert.equal(context.purchasesEnabled,true);assert.equal(context.removeAdsOwned,undefined);assert.equal(context.removeAdsRestoreCatalog,undefined);
 const restored=await(await h.request({action:'verify',productId:remove.productId,purchaseToken:token})).json();
 assert.equal(restored.status,'verified');assert.equal(restored.isAdFree,true);assert.equal(restored.active,false);
});
test('pending, refunded, consumed, wrong-account and cross-environment one-time evidence cannot grant',async()=>{
 const [p]=await modules;
 for(const mutate of [b=>b.purchaseStateContext.purchaseState='PENDING',b=>b.productLineItem[0].productOfferDetails.refundableQuantity=0,
  b=>b.productLineItem[0].productOfferDetails.consumptionState='CONSUMPTION_STATE_CONSUMED',
  b=>b.obfuscatedExternalAccountId='f'.repeat(64),b=>b.testPurchaseContext={}]){
  const b=await receipt();mutate(b);const h=await harness({receipt:b});const r=await h.request({action:'verify',productId:remove.productId,purchaseToken:token});
  assert.notEqual((await r.json()).isAdFree,true);assert.ok(!h.events.includes('provider_ack'));
 }
 const b=await receipt();b.productLineItem[0].productOfferDetails.refundableQuantity=0;
 assert.equal(p.assessReceipt(b,remove.productId,await p.accountBinding(user,key),{...catalog,remove_ads:remove},now).reason,'purchase_refunded');
});
test('unacknowledged storage or lost acknowledgement is retryable and never claims the benefit',async()=>{
 for(const options of [{commit:{ok:false,reason:'order_owner_mismatch'}},{ackFail:true}]){
  const h=await harness(options),r=await h.request({action:'verify',productId:remove.productId,purchaseToken:token});
  assert.notEqual((await r.json()).isAdFree,true);assert.ok(!h.events.includes('rpc_acknowledged'));
 }
});
test('explicit revocation requires a provider-confirmed expired exact order at the RTDN revocation time',async()=>{
 const [,,,w]=await modules;
 const message={kind:'subscription',notificationType:12,eventAt:iso(now)};
 const body={subscriptionState:'SUBSCRIPTION_STATE_EXPIRED',lineItems:[{latestSuccessfulOrderId:'GPA.fixture-revoked',expiryTime:iso(now)}]};
 assert.equal(w.explicitRevokedOrder(message,body),'GPA.fixture-revoked');
 assert.equal(w.explicitRevokedOrder({...message,notificationType:13},body),null,'natural expiry is not revocation');
 assert.equal(w.explicitRevokedOrder({...message,notificationType:3},body),null,'cancel renewal is not revocation');
 assert.equal(w.explicitRevokedOrder(message,{...body,subscriptionState:'SUBSCRIPTION_STATE_ACTIVE'}),null);
 assert.equal(w.explicitRevokedOrder({...message,eventAt:iso(now-60000)},body),null,'late old revocation must not revoke a later renewal');
});
