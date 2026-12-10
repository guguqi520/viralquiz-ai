"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const code=fs.readFileSync("member-login.js","utf8");
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function fixture({query="?checkout=success",signedIn=true,allowed=false,confirmed=true}={}){
 const nodes=new Map(),calls=[];
 const element=id=>{
  if(!nodes.has(id))nodes.set(id,{textContent:"",href:"",disabled:false,value:"",dataset:{},hidden:false,
   classList:{toggle(){}},replaceChildren(){}});
  return nodes.get(id);
 };
 const document={documentElement:{lang:"en"},title:"",getElementById:element,querySelectorAll:()=>[]};
 const ctx=vm.createContext({document,URL,AbortController,setTimeout,clearTimeout,console,
  window:{location:{href:"https://playviralquiz.com/member-login.html"+query}},
  localStorage:{getItem:()=>null,setItem(){}},
  sessionStorage:{getItem:()=>signedIn?JSON.stringify({token:"old.jwt.token",refresh:"stored-refresh-token"}):null,setItem(){},removeItem(){}},
  fetch:async(url,options)=>{
   calls.push({url,options});
   if(url.endsWith("/auth/v1/user"))return {ok:true,status:200,json:async()=>({id:"user-123",email:"member@example.com",email_confirmed_at:confirmed?"2026-12-10T00:00:00Z":null})};
   if(url.endsWith("/functions/v1/player-analytics")){
    assert.deepEqual(JSON.parse(options.body),{action:"profile_get"},"Restoring an account only reads preferences; it must not change consent");
    return {ok:true,status:200,json:async()=>({ok:true,profile:{marketing_opt_in:false,preferred_categories:[],preferred_difficulty:"any",preferred_session_minutes:null}})};
   }
   assert(url.endsWith("/functions/v1/general-premium-game"),"return page must only read verified membership");
   assert.deepEqual(JSON.parse(options.body),{action:"list"});
   return {ok:allowed,status:allowed?200:403,json:async()=>({ok:allowed})};
  }});
 vm.runInContext(code,ctx,{timeout:2000});await tick();
 return {element,calls};
}
(async()=>{
 {
  const f=await fixture({signedIn:false});
  assert.equal(f.calls.length,0);assert.equal(f.element("membership-status").textContent,"Not active");
  assert.match(f.element("checkout-return-note").textContent,/checked with the server/);
 }
 {
  const f=await fixture();
  assert.equal(f.element("membership-status").textContent,"Not active");
  assert.match(f.element("checkout-return-note").textContent,/Do not purchase again/);
  assert.equal(f.calls.filter(x=>x.url.includes("general-premium-game")).length,1);
 }
 {
  const f=await fixture({allowed:true});
  assert.equal(f.element("membership-status").textContent,"Active");
  assert.match(f.element("checkout-return-note").textContent,/access is verified/);
 }
 {
  const f=await fixture({confirmed:false,allowed:true});
  assert.equal(f.calls.filter(x=>x.url.includes("general-premium-game")).length,0);
  assert.equal(f.element("membership-status").textContent,"Not active","An unconfirmed email session cannot use a payment-return query to bypass sign-in");
 }
 {
  const f=await fixture({query:"?plan=general_premium_annual",signedIn:false});
  assert.equal(f.element("return-to-plan").href,"plans.html?plan=general_premium_annual");
  assert.match(f.element("purchase-selection-note").textContent,/A\$79\.99 per year/);
  assert.equal(f.calls.length,0);
 }
 {
  const f=await fixture({query:"?plan=https://evil.example/&checkout=success",signedIn:false});
  assert.equal(f.element("return-to-plan").href,"");assert.equal(f.calls.length,0);
 }
 console.log("PASS: payment return and selected-plan login only present server-verified membership; no query-derived access or checkout.");
})().catch(error=>{console.error(error);process.exitCode=1});
