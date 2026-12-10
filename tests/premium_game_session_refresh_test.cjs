"use strict";
// Offline VM-only contract for session renewal in paid Premium game.
// Never connects to Stripe, creates a Checkout, or grants member access.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync("premium-library.js","utf8");
const boot='paintLanguage();start();window.addEventListener("pagehide",stop);';
assert(source.includes(boot),"Premium bootstrap changed");
const isolated=source.replace(boot,'globalThis.__request=request;');

function fixture({first=401,second=200,renewOk=true,entitled=true}={}){
 const prior={token:"old.jwt.signature",refresh:"valid-refresh-token"};
 const data=new Map([["viralquiz_auth_tab_session",JSON.stringify(prior)]]);
 const sessionStorage={
  getItem:k=>data.get(k)??null,
  setItem:(k,v)=>data.set(k,String(v)),
  removeItem:k=>data.delete(k),
 };
 const calls=[];
 let gameCalls=0;
 async function fetch(url,params){
  calls.push({url,params});
  if(url.includes("/auth/v1/token?grant_type=refresh_token")){
   assert.equal(JSON.parse(params.body).refresh_token,prior.refresh);
   return renewOk
    ?{ok:true,status:200,json:async()=>({access_token:"new.jwt.signature",refresh_token:"next-refresh-token"})}
    :{ok:false,status:401,json:async()=>({reason:"invalid_grant"})};
  }
  if(url.includes("/functions/v1/general-premium-game")){
   gameCalls++;
   const status=gameCalls===1?first:second;
   assert.equal(params.headers.Authorization,"Bearer "+(gameCalls===1?"old.jwt.signature":"new.jwt.signature"));
   return {status,ok:status>=200&&status<300,json:async()=>(
    status===200?{ok:entitled,question_ids:["gq-sample12345"]}:{reason:"not_authorized"})};
  }
  throw Error("Unexpected URL "+url);
 }
 const box={
  document:{getElementById:()=>({onclick:null})},
  localStorage:{getItem:()=>null},sessionStorage,fetch,
  AbortController,setTimeout,clearTimeout,JSON,Set,Error,
 };
 vm.runInNewContext(isolated,box,{timeout:2000});
 return {calls,data,request:box.__request};
}

async function main(){
 {
  const f=fixture();
  const result=await f.request("list");
  assert.equal(result.ok,true);
  assert.equal(f.calls.filter(c=>c.url.includes("general-premium-game")).length,2);
  assert.equal(f.calls.filter(c=>c.url.includes("token?grant_type")).length,1);
  assert.equal(JSON.parse(f.data.get("viralquiz_auth_tab_session")).refresh,"next-refresh-token");
 }
 {
  const f=fixture({first:403});
  await assert.rejects(f.request("list"),/not_authorized/);
  assert.equal(f.calls.filter(c=>c.url.includes("token?grant_type")).length,0,
    "403 means entitlement denied; no refreshing may bypass it");
 }
 {
  const f=fixture({renewOk:false});
  await assert.rejects(f.request("get",{question_id:"gq-sample12345"}),/session_expired/);
  assert.equal(f.data.has("viralquiz_auth_tab_session"),false,
   "Failed token refresh must clear stale session");
 }
 {
  const f=fixture({second:401});
  await assert.rejects(f.request("list"));
  assert.equal(f.calls.filter(c=>c.url.includes("general-premium-game")).length,2);
  assert.equal(f.calls.filter(c=>c.url.includes("token?grant_type")).length,1);
 }
 {
  const f=fixture({first:401});
  await assert.rejects(f.request("answer",{question_id:"gq-sample12345",selected_index:2}));
  assert.equal(f.calls.filter(c=>c.url.includes("general-premium-game")).length,1);
  assert.equal(f.calls.filter(c=>c.url.includes("token?grant_type")).length,0,
   "Answer submissions must never be replayed automatically");
 }
 {
  const f=fixture({first:200,entitled:false});
  await assert.rejects(f.request("list"));
  assert.equal(f.calls.filter(c=>c.url.includes("token?grant_type")).length,0);
 }
 console.log("PASS: Premium member token renewal is read-only, bounded and fail-closed");
}
main().catch(e=>{console.error(e);process.exitCode=1});
