/* Real public Checkout handler, entirely offline.
 * Provider/RPC fixtures are explicit boundaries, not payment acceptance.
 */
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve,dirname}=require('node:path');
const vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const {webcrypto}=require('node:crypto');
const ROOT=resolve(__dirname,'../supabase/functions/general-live-checkout');
const ORIGIN='https://playviralquiz.com',BASE='https://trfnodkchvztuomvvtkm.supabase.co';
const USER='11111111-1111-4111-8111-111111111111',ATTEMPT='22222222-2222-4222-8222-222222222222';
const NEXT='33333333-3333-4333-8333-333333333333';
const PLANS={
 general_pass_3d:{price:'price_1Ukjbl6Y3OnFo1tHua6zVpMY',product:'prod_VmIBZ66BrEcaJe',amount:299},
 general_premium_monthly:{price:'price_1Ukjbn6Y3OnFo1tHtILgD77t',product:'prod_VmIBKMsCRI59Iw',amount:999},
 general_premium_annual:{price:'price_1Ukjbp6Y3OnFo1tHLn93KS8w',product:'prod_VmICF9hA8gtdYN',amount:7999},
};
const scope={content_bank:'general_content',environment:'live',adult_access:'false'};
async function fixture(options={}){
 const plan=options.plan??'general_pass_3d',info=PLANS[plan],trace=[],created=[],cache=new Map(),payloads=new Map();
 const expires=Math.floor(Date.now()/1000)+23*3600;
 let attempt=ATTEMPT,known=!!options.existing,expired=false,promotionBound=false,promotionSelection=null,createToken=null;
 let releaseCalls=0,claimCount=0;
 let announceCreate;
 const creationStarted=new Promise(resolve=>{announceCreate=resolve;});
 const customer={id:'cus_Fixture',object:'customer',livemode:true,
  metadata:{viralquiz_user_id:USER,...scope}};
 const makeSession=(extra={})=>({id:'cs_live_Fixture',object:'checkout.session',livemode:true,
  customer:customer.id,client_reference_id:USER,mode:plan==='general_pass_3d'?'payment':'subscription',
  metadata:{viralquiz_user_id:USER,viralquiz_plan_id:plan,viralquiz_attempt_id:attempt,...scope},
  status:'open',payment_status:'unpaid',currency:'aud',amount_total:info.amount,amount_subtotal:info.amount,
  total_details:{amount_discount:0,amount_tax:0,amount_shipping:0},discounts:[],allow_promotion_codes:false,
  expires_at:expires,success_url:ORIGIN+'/member-login.html?checkout=success',
  cancel_url:ORIGIN+'/plans.html?checkout=cancelled&plan='+plan,
  consent_collection:{terms_of_service:'required'},automatic_tax:{enabled:true,status:null,liability:{type:'self'}},
  billing_address_collection:'required',url:'https://checkout.stripe.com/c/pay/cs_live_Fixture',
  ...extra});
 let stored=(options.existing||options.recover)?makeSession(options.session):null;
 const promo={id:'promo_Fixture',object:'promotion_code',code:'FIXTURE-CODE',active:true,livemode:true,
  customer:null,customer_account:null,expires_at:null,max_redemptions:null,times_redeemed:0,
  promotion:{type:'coupon',coupon:'fixture_coupon'},restrictions:{first_time_transaction:false,minimum_amount:null},...options.promo};
 const coupon={id:'fixture_coupon',object:'coupon',livemode:true,valid:true,duration:'once',duration_in_months:null,
  amount_off:100,percent_off:null,currency:'aud',times_redeemed:0,max_redemptions:null,redeem_by:null,...options.coupon};
 const provider={
  promotionCodes:{list:async({code})=>{trace.push('promotion.list');assert.equal(code,(options.body?.promotion_code??'FIXTURE-CODE').trim().toUpperCase());return {has_more:false,data:options.noPromotion?[]:[promo]};}},
  coupons:{retrieve:async id=>{trace.push('coupon.retrieve');assert.equal(id,coupon.id);return structuredClone(coupon);}},
  accounts:{retrieve:async()=>({id:'acct_1Ujciy6Y3OnFo1tH',country:'AU',business_type:'company',
   company:{name:'ROLY-POLIES PTY LTD'},charges_enabled:true,payouts_enabled:true,
   business_profile:{support_email:'admin@playviralquiz.com'},
   requirements:{currently_due:[],past_due:[],pending_verification:[],errors:[],disabled_reason:null},
   ...options.merchant})},
  webhookEndpoints:{list:async()=>({has_more:false,data:[{url:BASE+'/functions/v1/general-live-webhook',
   status:'enabled',enabled_events:['*']}]})},
  prices:{retrieve:async()=>({id:info.price,product:info.product,livemode:true,active:true,currency:'aud',
   unit_amount:info.amount,tax_behavior:'inclusive',type:plan==='general_pass_3d'?'one_time':'recurring',
   recurring:plan==='general_pass_3d'?null:{interval:plan==='general_premium_monthly'?'month':'year',interval_count:1,usage_type:'licensed'},
   ...options.price})},
  customers:{retrieve:async()=>({...customer,...options.customer}),
   create:async()=>{trace.push('customer.create');return structuredClone(customer);}},
  subscriptions:{list:async()=>({has_more:false,data:options.subscription?[{
   id:'sub_Fixture',livemode:true,customer:customer.id,status:options.subscription}]:[]})},
  checkout:{sessions:{
   list:async()=>{trace.push('session.list');return {has_more:!!options.truncated,data:stored&&!(options.hideFirstRecovery&&created.length===1)?[stored]:[]};},
   retrieve:async id=>{trace.push('session.retrieve');assert.equal(id,stored.id);return structuredClone(stored);},
   listLineItems:async()=>({has_more:false,data:[{quantity:1,price:{id:info.price}}]}),
   create:async(params,request)=>{
    trace.push('session.create');created.push({params,request});announceCreate();
    if(options.createWait)await options.createWait;
    const explicitFailure=()=>{
     const error=new FakeStripe.errors.StripeInvalidRequestError('Synthetic provider validation failure');
     error.statusCode=options.createStatus??400;error.rawType='invalid_request_error';error.param='discounts[0][promotion_code]';
     return error;
    };
    if(options.rejectFirstCreate&&created.length===1&&!options.rejectAfterStored)throw explicitFailure();
    const serialized=JSON.stringify(params);
    if(payloads.has(request.idempotencyKey))assert.equal(serialized,payloads.get(request.idempotencyKey),'Stripe rejects a changed creation payload under the same idempotency key');
    else payloads.set(request.idempotencyKey,serialized);
    if(!cache.has(request.idempotencyKey)){
     stored=makeSession({...options.session,id:expired?'cs_live_Next':'cs_live_Fixture',
      ...(expired?{status:'open',payment_status:'unpaid'}:{}),
      metadata:params.metadata,expires_at:params.expires_at,
      ...(params.discounts?{discounts:params.discounts,amount_total:info.amount-(coupon.percent_off==null?coupon.amount_off:Math.round(info.amount*coupon.percent_off/100)),
       total_details:{amount_discount:coupon.percent_off==null?coupon.amount_off:Math.round(info.amount*coupon.percent_off/100),amount_tax:0,amount_shipping:0}}:{}),
      url:expired?'https://checkout.stripe.com/c/pay/cs_live_Fixture':options.session?.url??'https://checkout.stripe.com/c/pay/cs_live_Fixture'});
     cache.set(request.idempotencyKey,structuredClone(stored));
    }
    if(options.rejectFirstCreate&&created.length===1&&options.rejectAfterStored)throw explicitFailure();
    if(options.loseFirstCreateResponse&&created.length===1)throw Error('Simulated lost Stripe response after successful creation');
    return structuredClone(cache.get(request.idempotencyKey));
   },
  }},
 };
 function FakeStripe(){return provider;}
 FakeStripe.errors={StripeInvalidRequestError:class extends Error{}};
 const env={GENERAL_STRIPE_LIVE_SECRET_KEY:'sk_live_offline_fixture',GENERAL_STRIPE_PROMOTION_CODES_READY:options.promotionReady===false?'false':'true',
  SUPABASE_SECRET_KEYS:'{"default":"sb_secret_offline_fixture"}'};
 let handler;
 const context=vm.createContext({console,URL,Request,Response,Headers,TextEncoder,TextDecoder,
  Uint8Array,Date,structuredClone,crypto:webcrypto,Deno:{env:{get:key=>env[key]},serve:fn=>{handler=fn;}},
  fetch:async(url,request)=>{
   if(url===BASE+'/auth/v1/user')return Response.json({id:USER,email:'owner@example.invalid',app_metadata:{}});
   const name=url.split('/').pop(),body=JSON.parse(request.body);
   assert.equal(url,BASE+'/rest/v1/rpc/'+name);
   trace.push(name+(body.p_action?':'+body.p_action:''));
   if(name==='vq_live_public_launch_status_v1')return Response.json({ok:true,operator_launch_authorized:true,
    checkout_authorized:true,fulfillment_authorized:true,consumer_terms_approved:true,terms_url:ORIGIN+'/premium-billing-terms.html',
    privacy_url:ORIGIN+'/privacy.html',live_e2e_verified:false,...options.launch});
   if(name==='vq_live_checkout_promotion_v1'){
    if(body.p_action==='status')return Response.json({ok:true,enabled:options.promotionGate!==false});
    assert.equal(body.p_user_id,USER);assert.equal(body.p_attempt_id,attempt);assert.equal(body.p_customer_id,customer.id);
    if(body.p_action==='read')return Response.json({ok:true,bound:promotionBound,selection:promotionSelection});
    if(body.p_action==='claim'){
     if(options.promotionGate===false)return Response.json({ok:false,reason:'promotion_code_unavailable'});
     if(createToken)return Response.json({ok:false,reason:'promotion_code_pending'});
     assert.ok(promotionSelection);assert.match(body.p_create_token,/^[a-f0-9-]{36}$/);
     createToken=body.p_create_token;claimCount++;return Response.json({ok:true,claimed:true});
    }
    if(body.p_action==='reject'){
     assert.equal(body.p_create_token,createToken);assert.equal(stored,null);
     releaseCalls++;expired=true;attempt=NEXT;known=false;promotionBound=false;promotionSelection=null;createToken=null;
     return Response.json({ok:true,released:true});
    }
    assert.equal(body.p_action,'reserve');
    if(promotionBound&&JSON.stringify(body.p_selection)!==JSON.stringify(promotionSelection))return Response.json({ok:false,reason:'promotion_code_conflict'});
    promotionBound=true;promotionSelection=body.p_selection;return Response.json({ok:true,bound:true,selection:promotionSelection});
   }
   assert.equal(name,'vq_live_public_checkout_control_v1');
   assert.equal(body.p_user_id,USER);assert.equal(body.p_plan_id,plan);
   if(body.p_action==='begin'&&options.denied)return Response.json({ok:false,reason:options.denied});
   if(body.p_action==='save'){
    if(options.saveFailure)return Response.json({ok:false});
    assert.equal(body.p_attempt_id,attempt);assert.equal(body.p_customer_id,customer.id);
    assert.equal(body.p_checkout_id,stored.id);known=true;
   }
   if(body.p_action==='expire'){
    assert.equal(body.p_checkout_id,stored.id);assert.equal(stored.status,'expired');
    expired=true;attempt=NEXT;known=false;promotionBound=false;promotionSelection=null;createToken=null;
   }
   return Response.json({ok:true,attempt_id:attempt,expires_at:new Date(expires*1000).toISOString(),
    bound_customer_id:customer.id,checkout_id:known?stored.id:null,price_id:info.price,amount_minor:info.amount,
    reserved:body.p_action==='save'});
  }});
 const stripe=new vm.SyntheticModule(['default'],function(){this.setExport('default',FakeStripe);},{context});
 const modules=new Map();
 async function load(file){
  if(modules.has(file))return modules.get(file);
  assert.ok(file.startsWith(ROOT+'/'));
  const mod=new vm.SourceTextModule(stripTypeScriptTypes(readFileSync(file,'utf8'),{mode:'strip'}),{context,identifier:file});
  modules.set(file,mod);
  await mod.link((spec,parent)=>spec==='npm:stripe@22.0.0'?stripe:load(resolve(dirname(parent.identifier),spec)));
  return mod;
 }
 await (await load(resolve(ROOT,'index.ts'))).evaluate();
 const call=async(extraHeaders={},requestBody=options.body??{plan_id:plan})=>{
  const result=await handler(new Request(BASE+'/functions/v1/general-live-checkout',{method:'POST',
   headers:{origin:ORIGIN,authorization:'Bearer offline.fixture.token', 'content-type':'application/json',...options.requestHeaders,...extraHeaders},
   body:JSON.stringify(requestBody)}));
  return {status:result.status,body:await result.json()};
 };
 return {call,trace,created,cache,env,creationStarted,state:()=>({promotionBound,promotionSelection,releaseCalls,claimCount})};
}
async function run(){
 let count=0;
 for(const plan of Object.keys(PLANS)){
  const f=await fixture({plan}),r=await f.call();
  assert.equal(r.status,200,JSON.stringify(r));
  assert.equal(f.created.length,1);
  const c=f.created[0],p=c.params;
  assert.equal(p.line_items[0].price,PLANS[plan].price);assert.equal(p.line_items[0].quantity,1);
  assert.equal(p.mode,plan==='general_pass_3d'?'payment':'subscription');
  assert.equal(p.automatic_tax.enabled,true);assert.equal(p.adaptive_pricing.enabled,false);
  assert.equal(p.consent_collection.terms_of_service,'required');
  assert.equal(p.metadata.viralquiz_attempt_id,ATTEMPT);
  assert.equal(c.request.idempotencyKey,'vq-public-checkout-'+ATTEMPT+'-inclusive-tax-v1');
  assert.ok(f.trace.indexOf('vq_live_public_checkout_control_v1:bind_customer')<f.trace.indexOf('session.create'));
  assert.ok(f.trace.indexOf('vq_live_public_checkout_control_v1:save')>f.trace.indexOf('session.create'));
  count++;
 }
 const localeMap={en:'en','zh-CN':'zh',es:'es','pt-BR':'pt-BR',ja:'ja',de:'de',fr:'fr'};
 for(const [site,stripe] of Object.entries(localeMap)){
  const f=await fixture({requestHeaders:{'Accept-Language':site}}),r=await f.call();
  assert.equal(r.status,200);assert.equal(f.created.length,1);
  assert.equal(f.created[0].params.locale,undefined,'Website language cannot change immutable Checkout creation parameters');
  assert.equal(f.created[0].request.idempotencyKey,'vq-public-checkout-'+ATTEMPT+'-inclusive-tax-v1');
  assert.equal(f.created[0].params.line_items[0].price,PLANS.general_pass_3d.price);count++;
 }
 for(const value of ['auto','en-US,en;q=0.9','__proto__','fr;price=1']){
  const f=await fixture({requestHeaders:{'Accept-Language':value}}),r=await f.call();
  assert.equal(r.status,200);assert.equal(f.created[0].params.locale,undefined);count++;
 }
 const unchanged=await fixture({existing:true,session:{locale:'de'},requestHeaders:{'Accept-Language':'ja'}});
 assert.equal((await unchanged.call()).status,200);assert.equal(unchanged.created.length,0,'Changing language never replaces a pending Checkout');count++;
 const uncertain=await fixture({loseFirstCreateResponse:true,hideFirstRecovery:true});
 assert.equal((await uncertain.call({'Accept-Language':'fr'})).status,503);
 const recoveredLanguageChange=await uncertain.call({'Accept-Language':'ja'});
 assert.equal(recoveredLanguageChange.status,200,'A language change after a lost response must still replay the original creation safely');
 assert.equal(uncertain.created.length,2);assert.equal(uncertain.cache.size,1);
 assert.deepEqual(uncertain.created[0],uncertain.created[1],'Creation payload and idempotency key must both stay identical');count++;
 const extraLocale=await fixture({body:{plan_id:'general_pass_3d',locale:'es'}});
 assert.equal((await extraLocale.call()).status,400);assert.equal(extraLocale.created.length,0,'The plan-only body stays strict');count++;
 const cases=[
  ['authorization revoked',{launch:{operator_launch_authorized:false}},503],
  ['sales paused',{launch:{checkout_authorized:false}},503],
  ['fulfillment paused',{launch:{fulfillment_authorized:false}},503],
  ['terms not approved',{launch:{consumer_terms_approved:false}},503],
  ['wrong terms URL',{launch:{terms_url:'https://wrong.invalid/terms'}},503],
  ['merchant verification pending',{merchant:{requirements:{currently_due:['company.owners_provided'],past_due:[],pending_verification:[],errors:[],disabled_reason:null}}},503],
  ['wrong company',{merchant:{company:{name:'Other'}}},503],
  ['old support email',{merchant:{business_profile:{support_email:'viralquizai@gmail.com'}}},503],
  ['incorrect support domain',{merchant:{business_profile:{support_email:'admin@viralquiz.com'}}},503],
  ['missing support email',{merchant:{business_profile:{support_email:null}}},503],
  ['active membership',{denied:'existing_membership'},409],
  ['other pending plan',{denied:'pending_checkout'},409],
  ['pending payment',{denied:'payment_processing'},409],
  ['existing Stripe subscription',{subscription:'active'},409],
  ['Stripe payment recovery',{subscription:'past_due'},409],
  ['truncated session history',{truncated:true},503],
  ['wrong recurrence',{plan:'general_premium_monthly',price:{recurring:{interval:'year',interval_count:1,usage_type:'licensed'}}},503],
  ['forged extra user field',{body:{plan_id:'general_pass_3d',user_id:USER}},400],
  ['wrong owner resume',{existing:true,session:{client_reference_id:'someone-else'}},503],
 ];
 for(const [label,options,status] of cases){
  const f=await fixture(options),r=await f.call();
  assert.equal(r.status,status,label+JSON.stringify(r));assert.equal(f.created.length,0,label);count++;
 }
 for(const session of [{},{amount_total:null,currency:null}]){
  const f=await fixture({existing:true,session}),r=await f.call();
  assert.equal(r.status,200,JSON.stringify(r));assert.equal(f.created.length,0);
  assert.ok(f.trace.includes('vq_live_public_checkout_control_v1:save'));count++;
 }
 const recovered=await fixture({recover:true,session:{status:'complete',payment_status:'paid'}});
 assert.equal((await recovered.call()).status,409);
 assert.equal(recovered.created.length,0);
 assert.ok(recovered.trace.includes('vq_live_public_checkout_control_v1:save'),'Recover immutable order before awaiting webhook');count++;
 const expired=await fixture({existing:true,session:{status:'expired',url:null}});
 // The provider fixture returns the expired previous session on list, then a
 // newly generated object on create with the newly durable attempt.
 const next=await expired.call();
 assert.equal(next.status,200,JSON.stringify(next));assert.equal(expired.created.length,1);
 assert.ok(expired.created[0].request.idempotencyKey.includes(NEXT));count++;
 const failed=await fixture({saveFailure:true}),fail=await failed.call();
 assert.equal(fail.status,503);assert.equal(fail.body.url,undefined);
 assert.ok(!failed.trace.includes('vq_live_public_checkout_control_v1:expire'));count++;
 const repeated=await fixture();const results=await Promise.all([repeated.call(),repeated.call()]);
 assert.ok(results.every(r=>r.status===200));assert.equal(repeated.cache.size,1);
 assert.equal(new Set(repeated.created.map(c=>c.request.idempotencyKey)).size,1);count++;
 const badUrl=await fixture({session:{url:'https://evil.example/checkout'}});
 assert.equal((await badUrl.call()).status,503);count++;
 const codeBody={plan_id:'general_pass_3d',promotion_code:'FIXTURE-CODE'};
 const withCode=await fixture({body:codeBody});
 const codeResult=await withCode.call();assert.equal(codeResult.status,200,JSON.stringify(codeResult));
 assert.equal(withCode.created[0].params.discounts[0].promotion_code,'promo_Fixture');
 assert.equal(withCode.created[0].params.allow_promotion_codes,false);
 assert.equal(withCode.created[0].params.line_items[0].price,PLANS.general_pass_3d.price);
 assert.equal(withCode.created[0].request.idempotencyKey,'vq-public-checkout-'+ATTEMPT+'-promotion-v1');
 assert.equal(withCode.created[0].request.maxNetworkRetries,0,'Definite rejection recovery cannot hide an earlier uncertain SDK retry');
 assert.ok(withCode.trace.indexOf('vq_live_checkout_promotion_v1:reserve')<withCode.trace.indexOf('session.create'));
 assert.equal((await withCode.call()).status,200);assert.equal(withCode.created.length,1);count++;
 assert.equal((await withCode.call({}, {plan_id:'general_pass_3d'})).status,200,'Existing checkout resumes without persisting or retyping its code');
 assert.equal((await withCode.call({}, {...codeBody,promotion_code:'OTHER-CODE'})).body.reason,'promotion_code_conflict');count++;
 const originalFullPrice=await fixture();assert.equal((await originalFullPrice.call()).status,200);
 assert.equal((await originalFullPrice.call({},codeBody)).body.reason,'promotion_code_conflict');count++;
 const uncertainCode=await fixture({body:codeBody,loseFirstCreateResponse:true,hideFirstRecovery:true});
 assert.equal((await uncertainCode.call()).status,503);assert.equal((await uncertainCode.call()).body.reason,'promotion_code_pending');
 assert.equal(uncertainCode.cache.size,1);assert.equal(uncertainCode.created.length,1);
 assert.equal(uncertainCode.state().releaseCalls,0,'Unknown creation result never releases a selection or issues another create');count++;
 const recoverCode=await fixture({body:codeBody,loseFirstCreateResponse:true});
 assert.equal((await recoverCode.call()).status,503);
 recoverCode.env.GENERAL_STRIPE_PROMOTION_CODES_READY='false';
 assert.equal((await recoverCode.call({}, {plan_id:'general_pass_3d'})).status,200,'A saved provider checkout remains reviewable when new promotions are paused');
 assert.equal(recoverCode.created.length,1);count++;
 for(const close of ['environment','database']){
  const opts={body:codeBody,loseFirstCreateResponse:true,hideFirstRecovery:true};
  const f=await fixture(opts);assert.equal((await f.call()).status,503);
  if(close==='environment')f.env.GENERAL_STRIPE_PROMOTION_CODES_READY='false';else opts.promotionGate=false;
  assert.equal((await f.call()).body.reason,'promotion_code_unavailable');assert.equal(f.created.length,1);count++;
 }
 const rejected=await fixture({body:codeBody,rejectFirstCreate:true});
 assert.equal((await rejected.call()).body.reason,'promotion_code_not_applicable');
 assert.equal(rejected.state().releaseCalls,1);
 assert.equal((await rejected.call({}, {plan_id:'general_pass_3d'})).status,200,'Definitive rejection permits an explicit new full-price request');
 assert.ok(rejected.created[1].request.idempotencyKey.includes(NEXT));assert.equal(rejected.created[1].params.discounts,undefined);count++;
 for(const extra of [{rejectAfterStored:true},{createStatus:500}]){
  const f=await fixture({body:codeBody,rejectFirstCreate:true,...extra});await f.call();
  assert.equal(f.state().releaseCalls,0,'Existing provider session or ambiguous error never closes the attempt');count++;
 }
 for(const extra of [{rejectFirstCreate:true},{rejectFirstCreate:true,rejectAfterStored:true},{loseFirstCreateResponse:true}]){
  let release;const wait=new Promise(resolve=>{release=resolve;});
  const f=await fixture({body:codeBody,createWait:wait,...extra});
  const first=f.call();
  await f.creationStarted;
  assert.equal(f.created.length,1,'First request owns the sole creation claim');
  const second=await f.call();assert.equal(second.body.reason,'promotion_code_pending');
  assert.equal(f.created.length,1,'Concurrent request cannot create while one result is uncertain');
  release();await first;
  assert.equal(f.state().claimCount,1);assert.equal(f.created.length,1);
  assert.equal(f.state().releaseCalls,extra.rejectFirstCreate&&!extra.rejectAfterStored?1:0);count++;
 }
 for(const [label,extra,reason] of [
  ['unreleased provider capability',{promotionReady:false},'promotion_code_unavailable'],
  ['closed persisted gate',{promotionGate:false},'promotion_code_unavailable'],
  ['unknown code',{noPromotion:true},'promotion_code_invalid'],
  ['expired code',{promo:{expires_at:1}},'promotion_code_expired'],
  ['inactive code',{promo:{active:false}},'promotion_code_invalid'],
  ['foreign customer',{promo:{customer:'cus_Other'}},'promotion_code_invalid'],
  ['wrong product',{coupon:{applies_to:{products:['prod_Other']}}},'promotion_code_not_applicable'],
  ['zero-payment code',{coupon:{amount_off:299}},'promotion_code_not_applicable'],
  ['49-cent payment',{coupon:{amount_off:250}},'promotion_code_not_applicable'],
  ['one-cent payment',{coupon:{amount_off:298}},'promotion_code_not_applicable'],
  ['percentage below minimum',{coupon:{amount_off:null,percent_off:84}},'promotion_code_not_applicable'],
  ['percentage rounds to no discount',{coupon:{amount_off:null,percent_off:0.1}},'promotion_code_not_applicable'],
  ['free percentage code',{coupon:{amount_off:null,percent_off:100}},'promotion_code_not_applicable'],
  ['test code',{promo:{livemode:false}},'promotion_code_invalid'],
 ]){
  const f=await fixture({body:codeBody,...extra}),result=await f.call();
  assert.equal(result.body.reason,reason,label+JSON.stringify(result));assert.equal(f.created.length,0,label);count++;
 }
 for(const coupon of [{amount_off:249},{amount_off:null,percent_off:83}]){
  const f=await fixture({body:codeBody,coupon});assert.equal((await f.call()).status,200);
  assert.equal(f.created.length,1,'At least 50 paid cents remain supported');count++;
 }
 const injected=await fixture({body:{...codeBody,promotion_code:'x&amount=1'}});
 assert.equal((await injected.call()).status,400);assert.equal(injected.created.length,0);count++;
 console.log('PASS '+count+' public Checkout handler scenarios (offline only; no payment evidence)');
}
run().catch(error=>{console.error(error);process.exitCode=1;});
