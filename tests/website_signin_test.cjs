"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const code=fs.readFileSync(require.resolve("../website-signin.js"),"utf8");
function setup(overrides={}){
 const calls=[],data=new Map([["vq_traffic_tab_v1","11111111-1111-4111-8111-111111111111"]]);
 const window={location:{origin:"https://playviralquiz.com"},navigator:{},crypto:{randomUUID:()=>"22222222-2222-4222-8222-222222222222"},sessionStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},fetch:(url,options)=>{calls.push({url,options});return Promise.resolve({ok:true});},...overrides};
 vm.runInNewContext(code,{window,AbortSignal,Set,Object,Promise});return {window,calls};
}
test("successful web email sign-in records only bounded first-party measurement",()=>{
 const {window,calls}=setup();window.VQWebsiteSignin.record("abc.def.ghi");assert.equal(calls.length,1);
 const {url,options}=calls[0],body=JSON.parse(options.body);
 assert.equal(url,"https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/admin-analytics");assert.equal(options.headers.Authorization,"Bearer abc.def.ghi");
 assert.equal(body.referrer,"email-signin.invalid");assert.equal(body.session_id,"11111111-1111-4111-8111-111111111111");
 assert.deepEqual(Object.keys(body).sort(),["action","device","event_id","language","page","platform","referrer","session_id"]);
 assert(!options.body.includes("abc.def.ghi"));assert(!options.body.includes("@"));
});
test("privacy preferences, automation, native app and untrusted origin disable measurement",()=>{
 for(const overrides of [{navigator:{globalPrivacyControl:true}},{navigator:{doNotTrack:"1"}},{navigator:{webdriver:true}},{location:{origin:"https://evil.example"}},{Capacitor:{getPlatform:()=>"android"}}]){
  const {window,calls}=setup(overrides);window.VQWebsiteSignin.record("abc.def.ghi");assert.equal(calls.length,0);
 }
});
test("invalid tokens and unavailable storage never break sign-in",()=>{
 let x=setup();x.window.VQWebsiteSignin.record("invalid");assert.equal(x.calls.length,0);
 x=setup({sessionStorage:{getItem:()=>{throw Error("blocked")}}});assert.doesNotThrow(()=>x.window.VQWebsiteSignin.record("abc.def.ghi"));assert.equal(x.calls.length,0);
});
