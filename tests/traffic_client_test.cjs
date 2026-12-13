"use strict";
const assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm");
const code = fs.readFileSync("traffic.js", "utf8");
function harness(options={}) {
  const storage=new Map(), requests=[], events={}; let sequence=0;
  if(options.token)storage.set("viralquiz_auth_tab_session",JSON.stringify({token:options.token,refresh:"private-refresh"}));
  const root={location:new URL(options.url||"https://playviralquiz.com/free-library.html?email=private@example.test&token=secret"),
    navigator:{language:"en-AU",webdriver:options.automated||false,globalPrivacyControl:options.gpc||false,doNotTrack:options.dnt||null},
    document:{readyState:"loading",visibilityState:"visible",documentElement:{lang:"en"},referrer:"https://www.example.org/search?private=do-not-send",addEventListener:(name,fn)=>{events[name]=fn;}},
    VQLocale:{get:()=>"zh-CN"}, crypto:{randomUUID:()=>"10000000-0000-4000-8000-"+String(++sequence).padStart(12,"0")},
    sessionStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>{if(options.storageFailure)throw Error("blocked");storage.set(key,value);}},
    matchMedia:()=>({matches:false}),addEventListener:(name,fn)=>{events[name]=fn;},
    fetch:async(url,init)=>{requests.push({url,init,body:JSON.parse(init.body)});if(options.fail)throw Error("offline");return{status:options.expired&&requests.length===1?401:200};}};
  const context={window:root,module:{exports:{}},URL,AbortSignal};vm.runInNewContext(code,context);return{root,requests,events,api:context.module.exports,storage};
}
(async()=>{
  let h=harness({token:"verified-access"});await h.api.observe();
  assert.equal(h.requests.length,1);assert.equal(h.requests[0].body.language,"zh-cn");assert.equal(h.requests[0].body.page,"free-library.html");
  assert.equal(h.requests[0].body.referrer,"www.example.org");assert.equal(h.requests[0].init.headers.Authorization,"Bearer verified-access");
  assert.equal(h.requests[0].init.credentials,"omit");assert.equal(h.requests[0].init.referrerPolicy,"no-referrer");
  assert.doesNotMatch(JSON.stringify(h.requests[0].body),/private@|secret|private-refresh|email|token|IP|query/);
  const first=h.requests[0].body;await h.api.observe();assert.equal(h.requests[1].body.session_id,first.session_id);assert.notEqual(h.requests[1].body.event_id,first.event_id);
  h=harness({gpc:true});await h.api.observe();assert.equal(h.requests.length,0);assert.equal(h.storage.size,0);
  h=harness({dnt:"1"});await h.api.observe();assert.equal(h.requests.length,0);
  h=harness({automated:true});await h.api.observe();assert.equal(h.requests.length,0);assert.equal(h.storage.size,0);
  for(const origin of ["https://localhost","capacitor://localhost"]){h=harness({url:origin+"/index.html"});await h.api.observe();assert.equal(h.requests.length,0);assert.equal(h.storage.size,0);}
  h=harness();h.root.Capacitor={getPlatform:()=>"android"};await h.api.observe();assert.equal(h.requests.length,0);assert.equal(h.storage.size,0);
  h=harness({url:"https://playviralquiz.com/admin.html"});await h.api.observe();assert.equal(h.requests.length,0);
  h=harness({url:"https://unrelated.example/index.html"});await h.api.observe();assert.equal(h.requests.length,0);
  h=harness({storageFailure:true});await h.api.observe();assert.equal(h.requests.length,0);
  h=harness({token:"expired-access",expired:true});await h.api.observe();assert.equal(h.requests.length,2);assert.equal(h.requests[0].body.event_id,h.requests[1].body.event_id);assert.equal(h.requests[1].init.headers.Authorization,undefined);
  h=harness({fail:true});await h.api.observe();assert.equal(h.requests.length,1);
  h=harness();h.root.document.visibilityState="hidden";await h.api.observe();assert.equal(h.requests.length,0);
  console.log("Traffic client: private payload, opt-outs, session scope, admin exclusion, expiry retry, and failure isolation passed.");
})().catch(error=>{console.error(error);process.exitCode=1;});
