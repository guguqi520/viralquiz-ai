/* Real portal handler in offline provider/auth fixtures. No Stripe requests. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const ROOT=path.resolve(__dirname,'../supabase/functions/general-live-customer-portal');
const ORIGIN='https://playviralquiz.com',BASE='https://trfnodkchvztuomvvtkm.supabase.co';
const USER='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',CUSTOMER='cus_OfflineOwner123';
const CONFIG='bpc_1Ul6FD6Y3OnFo1tHbZFVvrke';
const META={viralquiz_user_id:USER,viralquiz_plan_id:'general_premium_monthly',content_bank:'general_content',environment:'live',adult_access:'false'};
async function fixture({locale,body={action:'manage_subscription'},wrongOwner=false}={}){
 let handler;const created=[],requests=[];
 const provider={
  accounts:{retrieve:async()=>({id:'acct_1Ujciy6Y3OnFo1tH',country:'AU'})},
  customers:{retrieve:async()=>({object:'customer',id:CUSTOMER,livemode:true,metadata:{...META,...(wrongOwner?{viralquiz_user_id:'someone-else'}:{})}})},
  subscriptions:{list:async()=>({object:'list',has_more:false,data:[{
   object:'subscription',id:'sub_Offline123',customer:CUSTOMER,livemode:true,status:'active',metadata:META,
   items:{has_more:false,data:[{quantity:1,price:{id:'price_1Ukjbn6Y3OnFo1tHtILgD77t',product:'prod_VmIBKMsCRI59Iw',currency:'aud',unit_amount:999}}]}
  }]})},
  billingPortal:{configurations:{retrieve:async()=>({
   object:'billing_portal.configuration',id:CONFIG,active:true,livemode:true,default_return_url:ORIGIN+'/member-login.html',
   business_profile:{privacy_policy_url:ORIGIN+'/privacy.html',terms_of_service_url:ORIGIN+'/premium-billing-terms.html'},
   features:{invoice_history:{enabled:true},payment_method_update:{enabled:true},subscription_cancel:{enabled:true,mode:'at_period_end'},subscription_update:{enabled:false}}
  })},sessions:{create:async params=>{
   created.push(params);
   return {object:'billing_portal.session',livemode:true,customer:CUSTOMER,configuration:CONFIG,locale:params.locale??null,
    url:'https://billing.stripe.com/p/session/live_Offline123'};
  }}}
 };
 const context=vm.createContext({URL,Request,Response,Headers,TextDecoder,Uint8Array,console,
  Deno:{env:{get:key=>({GENERAL_STRIPE_LIVE_SECRET_KEY:'sk_live_offline_fixture',SUPABASE_SECRET_KEYS:'{"default":"sb_secret_offline_fixture"}'})[key]},serve:fn=>{handler=fn;}},
  fetch:async(url,options)=>{
   requests.push({url,options});
   if(url===BASE+'/auth/v1/user')return Response.json({id:USER});
   if(url===BASE+'/rest/v1/rpc/vq_live_public_launch_status_v1')return Response.json({ok:true,customer_self_service_authorized:true});
   assert.equal(url,BASE+'/rest/v1/rpc/vq_general_live_portal_customer_lookup_v1');
   assert.deepEqual(JSON.parse(options.body),{p_user_id:USER});return Response.json({ok:true,customer_id:CUSTOMER});
  }
 });
 const stripe=new vm.SyntheticModule(['default'],function(){this.setExport('default',function(){return provider;});},{context});
 const modules=new Map();
 async function load(file){
  if(modules.has(file))return modules.get(file);assert(file.startsWith(ROOT+path.sep));
  const mod=new vm.SourceTextModule(stripTypeScriptTypes(fs.readFileSync(file,'utf8'),{mode:'strip'}),{context,identifier:file});modules.set(file,mod);
  await mod.link((spec,parent)=>spec==='npm:stripe@22.0.0'?stripe:load(path.resolve(path.dirname(parent.identifier),spec)));return mod;
 }
 await(await load(path.join(ROOT,'index.ts'))).evaluate();
 const response=await handler(new Request(BASE+'/functions/v1/general-live-customer-portal',{
  method:'POST',headers:{origin:ORIGIN,authorization:'Bearer offline.fixture.token','content-type':'application/json',...(locale?{'Accept-Language':locale}:{})},body:JSON.stringify(body)
 }));
 return {status:response.status,data:await response.json(),created,requests};
}
(async()=>{
 let cases=0;
 for(const [site,stripe] of Object.entries({en:'en','zh-CN':'zh',es:'es','pt-BR':'pt-BR',ja:'ja',de:'de',fr:'fr'})){
  const f=await fixture({locale:site});assert.equal(f.status,200);assert.equal(f.created.length,1);
  assert.equal(f.created[0].locale,stripe);assert.equal(f.created[0].customer,CUSTOMER);
  assert.equal(f.created[0].configuration,CONFIG);assert.equal(f.created[0].return_url,ORIGIN+'/member-login.html');
  assert.equal(f.data.chargeCreated,false);assert.equal(f.data.membershipGranted,false);cases++;
 }
 for(const locale of [undefined,'en-US,en;q=0.9','__proto__']){
  const f=await fixture({locale});assert.equal(f.status,200);assert.equal(f.created[0].locale,undefined);cases++;
 }
 for(const extra of [{customer:'cus_Other123'},{user_id:USER},{price_id:'price_Unknown'},{return_url:'https://evil.example/'},{locale:'fr'}]){
  const f=await fixture({locale:'fr',body:{action:'manage_subscription',...extra}});assert.equal(f.status,400);
  assert.equal(f.created.length,0);assert.equal(f.requests.length,0);cases++;
 }
 const wrong=await fixture({locale:'ja',wrongOwner:true});assert.equal(wrong.status,403);assert.equal(wrong.created.length,0);cases++;
 console.log('PASS '+cases+' portal handler locale/strict-body/ownership scenarios (offline only).');
})().catch(error=>{console.error(error);process.exitCode=1});
