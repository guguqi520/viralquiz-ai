"use strict";
// Real browser client in an isolated DOM/network fixture. Never calls Stripe.
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("general-live-plans.js","utf8");
const SESSION="viralquiz_auth_tab_session";
const ids=["general_pass_3d","general_premium_monthly","general_premium_annual"];
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture({loggedIn=true,query="",authStatuses=[],checkoutStatus=200,response={},url="https://checkout.stripe.com/c/pay/cs_live_example123#opaque",networkError=false,locale=null,code=undefined}={}){
 const nodes=new Map(),storage=new Map(),calls=[],navigations=[];
 if(loggedIn)storage.set(SESSION,JSON.stringify({token:"old.jwt.token",refresh:"stored-refresh-token"}));
 function element(id){
  if(!nodes.has(id))nodes.set(id,{id,textContent:"",checked:false,disabled:false,hidden:false,dataset:{},events:{},attrs:{},href:"",
   addEventListener(name,handler){this.events[name]=handler},setAttribute(name,value){this.attrs[name]=value},scrollIntoView(){},onsubmit:null});
  return nodes.get(id);
 }
 const choices=ids.map(id=>{const node=element(id);node.dataset.plan=id;return node});
 const document={getElementById:element,querySelectorAll:selector=>selector===".plan-choice"?choices:[]};
 let authCount=0;
 const fetch=async(address,options)=>{
  calls.push({url:address,options});
  assert.equal(options.redirect,"error");assert.equal(options.cache,"no-store");
  assert.equal(options.credentials,"omit");assert.equal(options.referrerPolicy,"no-referrer");
  if(address.endsWith("/auth/v1/user")){
   assert.equal(options.method,"GET");
   const status=authStatuses[authCount++]??200;
   return {ok:status===200,status,json:async()=>status===200?{id:"user-123",email:"member@example.com"}:{reason:"expired"}};
  }
  if(address.includes("/auth/v1/token?grant_type=refresh_token")){
   assert.equal(JSON.parse(options.body).refresh_token,"stored-refresh-token");
   return {ok:true,status:200,json:async()=>({access_token:"new.jwt.token",refresh_token:"renewed-refresh-token"})};
  }
  assert(address.endsWith("/functions/v1/general-live-checkout"));
  if(networkError)throw Error("network unavailable");
  return {ok:checkoutStatus===200,status:checkoutStatus,json:async()=>checkoutStatus===200?
   {ok:true,reason:"checkout_created",liveCheckoutCreated:true,adultAccess:false,url,...response}:
   {ok:false,reason:"blocked",...response}};
 };
 const context=vm.createContext({document,fetch,URL,AbortController,setTimeout,clearTimeout,console,
  ...(locale?{VQLocale:{get:()=>locale,message:key=>key,t:en=>en}}:{}),
  window:{location:{href:"https://playviralquiz.com/plans.html"+query,assign:url=>navigations.push(url)},
   ...(code!==undefined?{VQVoucher:{mount:()=>({value:()=>code,disable:()=>{},notice:key=>element('voucher-status').textContent=key}),message:key=>key}}:{})},
  sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}});
 vm.runInContext(source,context,{timeout:2000});
 return {calls,navigations,storage,el:element,ready:tick,select:plan=>element(plan).events.click(),
  accept(){element("checkout-terms").checked=true;element("checkout-terms").events.change()},
  submit:()=>element("checkout-form").onsubmit({preventDefault(){}}),
  checkoutCalls:()=>calls.filter(call=>call.url.includes("general-live-checkout"))};
}
(async()=>{
 {
  const f=fixture({loggedIn:false,query:"?plan=general_premium_annual&checkout=success"});await f.ready();
  assert.equal(f.calls.length,0);assert.equal(f.checkoutCalls().length,0);
  assert.match(f.el("selected-plan").textContent,/A\$79\.99/);
  assert.equal(f.el("checkout-terms").checked,false);
  assert.equal(f.el("checkout-submit").disabled,true);
  f.accept();await f.submit();assert.equal(f.calls.length,0);
  assert.equal(f.el("sign-in-link").href,"member-login.html?plan=general_premium_annual");
 }
 for(const locale of ["en","zh-CN","es","pt-BR","ja","de","fr"]){
  const f=fixture({locale});await f.ready();f.accept();await f.submit();
  assert.equal(f.checkoutCalls().length,1);
  assert.equal(f.checkoutCalls()[0].options.headers["Accept-Language"],undefined,"Checkout creation stays independent of presentation language");
  assert.deepEqual(JSON.parse(f.checkoutCalls()[0].options.body),{plan_id:ids[0]});
  assert(f.calls.filter(call=>call.url.endsWith("/auth/v1/user")).every(call=>call.options.headers["Accept-Language"]===undefined));
 }
 for(const plan of ids){
  const f=fixture();await f.ready();
  assert.equal(f.checkoutCalls().length,0,"restoring login must not create checkout");
  f.select(plan);await f.submit();assert.equal(f.checkoutCalls().length,0,"consent is required");
  f.accept();await f.submit();
  assert.equal(f.checkoutCalls().length,1);
  const request=f.checkoutCalls()[0].options;
  assert.deepEqual(JSON.parse(request.body),{plan_id:plan});
  assert.equal(request.headers.Authorization,"Bearer old.jwt.token");
  assert.equal(f.navigations.length,1);assert.match(f.navigations[0],/^https:\/\/checkout\.stripe\.com\/c\/pay\/cs_live_/);
  assert.deepEqual([...f.storage.keys()],[SESSION],"checkout creates no browser membership flag");
 }
 {
  const f=fixture();await f.ready();f.accept();f.select(ids[1]);
  assert.equal(f.el("checkout-terms").checked,false,"new price/renewal requires fresh review");
  await f.submit();assert.equal(f.checkoutCalls().length,0);
 }
 {
  const f=fixture();await f.ready();f.accept();
  await Promise.all([f.submit(),f.submit()]);assert.equal(f.checkoutCalls().length,1,"double click stays single request");
 }
 {
  const f=fixture({authStatuses:[200,401,200]});await f.ready();f.accept();await f.submit();
  assert.equal(f.calls.filter(call=>call.url.includes("grant_type=refresh_token")).length,1);
  assert.equal(f.checkoutCalls().length,1);assert.equal(f.checkoutCalls()[0].options.headers.Authorization,"Bearer new.jwt.token");
 }
 for(const checkoutStatus of [401,403,409,500]){
  const f=fixture({checkoutStatus});await f.ready();f.accept();await f.submit();
  assert.equal(f.checkoutCalls().length,1,"failed stateful request is never retried");
  assert.equal(f.navigations.length,0);assert.equal(f.calls.filter(call=>call.url.includes("grant_type=refresh_token")).length,0);
 }
 {
  const f=fixture({checkoutStatus:409,response:{reason:"pending_checkout",pendingPlan:ids[1]}});
  await f.ready();f.select(ids[2]);f.accept();await f.submit();
  assert.equal(f.checkoutCalls().length,1);
  assert.equal(f.el("pending-checkout-action").hidden,false);
  assert.match(f.el("review-pending-checkout").textContent,/A\$9\.99 per month/);
  f.el("review-pending-checkout").onclick();
  assert.equal(f.checkoutCalls().length,1,"reviewing the pending plan must not automatically resume payment");
  assert.match(f.el("selected-plan").textContent,/A\$9\.99 per month/);
  assert.equal(f.el("checkout-terms").checked,false);
  assert.equal(f.el("pending-checkout-action").hidden,true);
  await f.submit();assert.equal(f.checkoutCalls().length,1,"pending plan needs fresh consent");
  f.accept();await f.submit();
  assert.equal(f.checkoutCalls().length,2);
  assert.deepEqual(JSON.parse(f.checkoutCalls()[1].options.body),{plan_id:ids[1]});
 }
 for(const pendingPlan of ["https://evil.example/","__proto__",{},null]){
  const f=fixture({checkoutStatus:409,response:{reason:"pending_checkout",pendingPlan}});
  await f.ready();f.accept();await f.submit();
  assert.equal(f.el("pending-checkout-action").hidden,true);
  assert.equal(f.checkoutCalls().length,1);assert.equal(f.navigations.length,0);
 }
 for(const url of ["https://bad.example/c/pay/cs_live_x","http://checkout.stripe.com/c/pay/cs_live_x","https://checkout.stripe.com/c/pay/cs_test_x","https://checkout.stripe.com.evil.example/c/pay/cs_live_x","https://evil@checkout.stripe.com/c/pay/cs_live_x","https://checkout.stripe.com:444/c/pay/cs_live_x","https://checkout.stripe.com/c/pay/not-a-session"]){
  const f=fixture({url});await f.ready();f.accept();await f.submit();
  assert.equal(f.navigations.length,0);assert.match(f.el("checkout-status").textContent,/could not be verified/);
 }
 for(const response of [{ok:false},{adultAccess:true},{liveCheckoutCreated:false},{reason:"checkout_unverified"}]){
  const f=fixture({response});await f.ready();f.accept();await f.submit();assert.equal(f.navigations.length,0);
 }
 {
  const f=fixture({code:'SYNTHETIC-CODE'});await f.ready();await f.submit();
  assert.equal(f.checkoutCalls().length,0,'A code never bypasses consent');
  f.accept();await f.submit();assert.deepEqual(JSON.parse(f.checkoutCalls()[0].options.body),{plan_id:ids[0],promotion_code:'SYNTHETIC-CODE'});
  assert.deepEqual([...f.storage.keys()],[SESSION],'The code and membership state are never persisted');
 }
 {
  const f=fixture({code:null});await f.ready();f.accept();await f.submit();
  assert.equal(f.checkoutCalls().length,0,'Malformed code cannot be submitted as an empty, full-price choice');
 }
 for(const [reason,key] of [['invalid_plan','unavailable'],['promotion_code_invalid','notFound'],['promotion_code_expired','expired'],
  ['promotion_code_not_applicable','rejected'],['promotion_code_unavailable','unavailable'],['promotion_code_conflict','pending'],['promotion_code_pending','processing']]){
  const f=fixture({code:'SYNTHETIC-CODE',checkoutStatus:400,response:{reason}});await f.ready();f.accept();await f.submit();
  assert.equal(f.checkoutCalls().length,1,'Old or new server rejection never falls back to full price');
  assert.equal(f.navigations.length,0);assert.equal(f.el('checkout-status').textContent,key);
 }
 {
  const f=fixture({networkError:true});await f.ready();f.accept();await f.submit();
  assert.equal(f.checkoutCalls().length,1);assert.equal(f.navigations.length,0);
 }
 {
  const f=fixture({loggedIn:false,query:"?plan=__proto__&checkout=cancelled"});await f.ready();
  assert.match(f.el("selected-plan").textContent,/A\$2\.99/);
  assert.match(f.el("checkout-status").textContent,/Checkout was closed/);assert.equal(f.calls.length,0);
 }
 console.log("PASS: authenticated explicit three-plan Checkout, consent, session renewal before one POST, unsafe URL rejection, cancellation and no fake access.");
})().catch(error=>{console.error(error);process.exitCode=1});
