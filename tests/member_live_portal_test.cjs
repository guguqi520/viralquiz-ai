"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const script=fs.readFileSync(path.join(__dirname,"../member-login.js"),"utf8");
const html=fs.readFileSync(path.join(__dirname,"../member-login.html"),"utf8");
assert(html.includes('id="manage-subscription"'));
assert(html.includes('id="billing-link"'));
assert(html.includes('id="billing-note"'));
assert(!html.includes("checkout.stripe.com"));
assert(!html.includes("buy.stripe.com"));
let translations;
const catalogContext={VQLocale:{register:(_namespace,catalog)=>{translations=catalog;}}};catalogContext.window=catalogContext;
vm.createContext(catalogContext);vm.runInContext(fs.readFileSync(path.join(__dirname,"../i18n-pages.js"),"utf8"),catalogContext);
function localized(locale,english){const key=Object.keys(translations.en).find(key=>translations.en[key]===english);return key?translations[locale][key]:english;}
// This fixture isolates the explicit billing action. Shared account/OAuth
// startup is exercised separately by member_social_integration_test.cjs.
const withoutBoot=script.replace("language();membership();void initialiseSocial();","");
assert(withoutBoot!==script);
function fixture({status=200,data={},url="https://billing.stripe.com/p/session/live_EXAMPLE123",locale=null}={}){
 const records=[],elements=new Map();
 const el=id=>{
  if(!elements.has(id))elements.set(id,{id,disabled:false,textContent:"",
    dataset:{},classList:{toggle(){}},setCustomValidity(value){this.validationMessage=value},
    replaceChildren(...children){this.children=children},
    children:[],onclick:null,onsubmit:null});
  return elements.get(id);
 };
 const document={
  documentElement:{lang:"en"},title:"",getElementById:el,querySelectorAll:()=>[],
  createElement:tag=>({tag,textContent:"",href:"",rel:"",target:""})
 };
 const fetch=async(addr,opts)=>{
  records.push({addr,method:opts.method,body:opts.body,headers:opts.headers});
  assert(addr.endsWith("/functions/v1/general-live-customer-portal"),
    "unexpected outbound request");
  assert.equal(opts.method,"POST");
  assert.equal(opts.headers.Authorization,"Bearer valid.jwt.token");
  assert.deepEqual(JSON.parse(opts.body),{action:"manage_subscription"});
  return {ok:status===200,status,json:async()=>status===200?
    {ok:true,reason:"subscriber_portal_ready",liveCheckoutCreated:false,
      chargeCreated:false,membershipGranted:false,portalUrl:url,...data}:
    {ok:false,reason:"subscription_management_not_released"}};
 };
 const ctx=vm.createContext({document,fetch,URL,console,
  ...(locale?{VQLocale:{get:()=>locale,t:en=>localized(locale,en),message:key=>key}}:{}),
  sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},
  localStorage:{getItem:()=>null,setItem(){}},
  AbortController,setTimeout,clearTimeout});
 vm.runInContext(withoutBoot,ctx,{timeout:1800});
 vm.runInContext('token="valid.jwt.token";',ctx);
 return {records,el,click:()=>el("manage-subscription").onclick()};
}
(async()=>{
 {
  const f=fixture();
  await f.click();
  assert.equal(f.records.length,1);
  const a=f.el("billing-link").children[0];
  assert.equal(a.href,"https://billing.stripe.com/p/session/live_EXAMPLE123");
  assert.equal(a.target,"_blank");
  assert.equal(a.rel,"noopener noreferrer");
  assert.equal(a.referrerPolicy,"no-referrer");
  assert.match(f.el("billing-note").textContent,/No new purchase/);
 }
 for(const locale of ["en","zh-CN","es","pt-BR","ja","de","fr"]){
  const f=fixture({locale});
  for(const [id,message] of [["email","Enter a valid email address."],["code","Enter the numeric code from your latest sign-in email."]]){
   f.el(id).oninvalid();assert.equal(f.el(id).validationMessage,localized(locale,message));
   f.el(id).oninput();assert.equal(f.el(id).validationMessage,"");
   f.el(id).oninvalid();f.el(id).onchange();assert.equal(f.el(id).validationMessage,"");
  }
  await f.click();
  assert.equal(f.records.length,1);assert.equal(f.records[0].headers["Accept-Language"],locale);
  assert.deepEqual(JSON.parse(f.records[0].body),{action:"manage_subscription"});
 }
 for(const url of [
  "https://bad.example/p/session/live_FAKE",
  "http://billing.stripe.com/p/session/live_FAKE",
  "https://billing.stripe.com/p/session/test_FAKE",
  "https://billing.stripe.com/p/session/live_FAKE?redirect=evil",
  "https://billing.stripe.com/p/session/live_FAKE#fragment",
 ]){
  const f=fixture({url});await f.click();
  assert.equal(f.el("billing-link").children.length,0);
  assert.match(f.el("billing-note").textContent,/not available/);
 }
 {
  const f=fixture({status:401});await f.click();
  assert.equal(f.records.length,1,"must not replay a stateful create after 401");
  assert.match(f.el("billing-note").textContent,/sign in again/);
 }
 {
  const f=fixture({data:{chargeCreated:true}});await f.click();
  assert.equal(f.el("billing-link").children.length,0);
 }
 console.log("PASS: signed-in Live portal owner UI, no cross-site links, no automatic request retry or charge.");
})().catch(e=>{console.error(e);process.exitCode=1});
