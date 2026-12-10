"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.resolve(__dirname,"..");
const html=fs.readFileSync(path.join(root,"live-first-money-pilot.html"),"utf8");
const source=fs.readFileSync(path.join(root,"live-first-money-pilot.js"),"utf8");
assert(html.includes('name="robots" content="noindex,nofollow,noarchive"'));
assert(html.includes('id="request-pilot"'));
assert(html.includes('id="checkout-link"'));
assert(html.includes('id="status"'));
assert(html.includes('script defer src="live-first-money-pilot.js"'));
assert(!html.includes('type="password"'));
assert(!html.includes('type="number"'));
assert(!html.includes("sk_live_"));
assert(!html.includes("whsec_"));
function mock({jwt="valid.jwt.token",http=200,data=null,url="https://checkout.stripe.com/c/pay/cs_live_EXAMPLE123#example"}={}){
 const requests=[],byId=new Map();
 function element(id){
  if(!byId.has(id))byId.set(id,{id,disabled:false,textContent:"",children:[],
    onclick:null,replaceChildren(...v){this.children=v}});
  return byId.get(id);
 }
 const document={
  getElementById:element,
  createElement(tag){return {tag,href:"",rel:"",target:"",textContent:"",referrerPolicy:""}}
 };
 const json=data??{ok:true,reason:"checkout_created",liveCheckoutCreated:true,
     adultAccess:false,url};
 async function fetch(endpoint,options){
  requests.push({endpoint,options});
  assert.equal(endpoint,"https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/general-live-checkout");
  assert.equal(options.method,"POST");
  assert.equal(options.headers.Authorization,"Bearer "+jwt);
  assert.deepEqual(JSON.parse(options.body),{plan_id:"general_pass_3d"});
  assert.equal(options.credentials,"omit");
  return {ok:http===200,status:http,json:async()=>json};
 }
 const context=vm.createContext({
  document,fetch,URL,AbortController,setTimeout,clearTimeout,
  sessionStorage:{getItem:()=>jwt?JSON.stringify({token:jwt}):null}
 });
 vm.runInContext(source,context,{timeout:2000});
 return {requests,element,click:()=>element("request-pilot").onclick()};
}
(async()=>{
 {
  const x=mock();
  assert.equal(x.requests.length,0,"must never create live session on page load");
  await x.click();
  assert.equal(x.requests.length,1,"at most one stateful Checkout creation per click");
  assert.equal(x.element("request-pilot").disabled,false);
  assert.equal(x.element("checkout-link").children.length,1);
  const a=x.element("checkout-link").children[0];
  assert.equal(a.href,"https://checkout.stripe.com/c/pay/cs_live_EXAMPLE123#example");
  assert.equal(a.target,"_self");
  assert.equal(a.rel,"noreferrer");
  assert.match(x.element("status").textContent,/No payment has been made/);
 }
 {
  const x=mock({jwt:null});await x.click();
  assert.equal(x.requests.length,0,"no token must not initiate paid Checkout");
  assert.equal(x.element("checkout-link").children.length,0);
 }
 for(const url of [
  "https://evil.example/c/pay/cs_live_EXAMPLE123",
  "http://checkout.stripe.com/c/pay/cs_live_EXAMPLE123",
  "https://checkout.stripe.com/c/pay/cs_test_EXAMPLE123",
  "https://checkout.stripe.com.evil.example/c/pay/cs_live_EXAMPLE123",
  "https://evil@checkout.stripe.com/c/pay/cs_live_EXAMPLE123",
  "https://checkout.stripe.com:444/c/pay/cs_live_EXAMPLE123",
  "javascript:alert(1)"
 ]){
  const x=mock({url});await x.click();
  assert.equal(x.element("checkout-link").children.length,0,url);
  assert.match(x.element("status").textContent,/failed origin\/mode validation/);
 }
 for(const code of [401,403,503]){
  const x=mock({http:code});await x.click();
  assert.equal(x.requests.length,1,"no retry after stateful Checkout request");
  assert.equal(x.element("checkout-link").children.length,0);
 }
 const unsafe=mock({data:{ok:true,reason:"checkout_created",
   liveCheckoutCreated:true,adultAccess:true,
   url:"https://checkout.stripe.com/c/pay/cs_live_EXAMPLE123"}});
 await unsafe.click();assert.equal(unsafe.element("checkout-link").children.length,0);
 console.log("PASS: Live first-payment page requires editor token, one click, secure Stripe Live URL and no automatic charge or retry.");
})().catch(e=>{console.error(e);process.exitCode=1});