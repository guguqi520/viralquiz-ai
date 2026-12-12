"use strict";
// VM-only member authentication session refresh and authorization regression.
// No live network, billing, test purchases, or access grants.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const code=fs.readFileSync("member-login.js","utf8");

function fixture({firstStatus=401,renewOk=true,secondStatus=200,secondOk=true}={}){
 const calls=[],storage=new Map(),nodes=new Map();
 const sessionStorage={
  getItem:k=>storage.get(k)??null,
  setItem:(k,v)=>storage.set(k,String(v)),
  removeItem:k=>storage.delete(k),
 };
 const element=id=>{
  if(!nodes.has(id))nodes.set(id,{
   disabled:false,textContent:"",value:"",classList:{toggle(){}},
   dataset:{},onclick:null,onsubmit:null
  });
  return nodes.get(id);
 };
 const document={
  documentElement:{lang:"en"},title:"",
  querySelectorAll:()=>[],getElementById:element,
 };
 let gameCalls=0;
 async function fetch(url,opts){
  calls.push({url,headers:opts.headers,method:opts.method,body:opts.body});
  if(url.includes("/auth/v1/token?grant_type=refresh_token")){
   assert.equal(JSON.parse(opts.body).refresh_token,"stored-refresh-token");
   return renewOk
    ? {status:200,ok:true,json:async()=>({access_token:"new.jwt.token",refresh_token:"renewed-refresh-token"})}
    : {status:401,ok:false,json:async()=>({message:"invalid_grant"})};
  }
  if(url.includes("/functions/v1/general-premium-game")){
   gameCalls++;
   const isFirst=gameCalls===1;
   const status=isFirst?firstStatus:secondStatus;
   assert.equal(opts.headers.Authorization,"Bearer "+(isFirst?"old.jwt.token":"new.jwt.token"));
   assert.deepEqual(JSON.parse(opts.body),{action:"list"});
   return {status,ok:status>=200&&status<300,json:async()=>(
     status===200?{ok:secondOk}:{reason:"login_required"})};
  }
  throw Error("Unexpected network request "+url);
 }
 const ctx=vm.createContext({document,fetch,sessionStorage,
  localStorage:{getItem:()=>null,setItem:()=>{}},
  AbortController,setTimeout,clearTimeout,console});
 vm.runInContext(code,ctx,{timeout:2000});
 vm.runInContext('token="old.jwt.token";refresh="stored-refresh-token";',ctx);
 storage.set("viralquiz_auth_tab_session",JSON.stringify({token:"old.jwt.token",refresh:"stored-refresh-token"}));
 return {ctx,calls,nodes,storage,async click(){await nodes.get("refresh-membership").onclick()}};
}

async function main(){
 {
  const f=fixture();
  await f.click();
  assert.equal(f.nodes.get("membership-status").textContent,"Active");
  assert.equal(f.calls.filter(x=>x.url.includes("token?grant_type")).length,1);
  assert.equal(f.calls.filter(x=>x.url.includes("general-premium-game")).length,2);
  assert.equal(JSON.parse(f.storage.get("viralquiz_auth_tab_session")).token,"new.jwt.token");
 }
 {
  const f=fixture({firstStatus:403});
  await f.click();
  assert.equal(f.nodes.get("membership-status").textContent,"Not active");
  assert.equal(f.calls.filter(x=>x.url.includes("token?grant_type")).length,0,
   "Forbidden membership must not trigger session renewal");
 }
 {
  const f=fixture({renewOk:false});
  await f.click();
  assert.equal(f.nodes.get("membership-status").textContent,"Not active");
  assert.match(f.nodes.get("status").textContent,/Session expired/);
  assert.equal(f.storage.has("viralquiz_auth_tab_session"),false);
 }
 {
  const f=fixture({secondStatus:403});
  await f.click();
  assert.equal(f.nodes.get("membership-status").textContent,"Not active");
  assert.equal(f.calls.filter(x=>x.url.includes("token?grant_type")).length,1,
   "Never replay a denied membership query more than once");
 }
 {
  const f=fixture({firstStatus:200,secondOk:false});
  await f.click();
  assert.equal(f.nodes.get("membership-status").textContent,"Not active",
   "A successful HTTP response without server authorization must not grant membership");
 }
 console.log("Member session expiry, single refresh and fail-closed entitlement tests passed");
}
main().catch(e=>{console.error(e);process.exitCode=1});
