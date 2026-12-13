"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {authForTests:auth}=require("../admin.js");
const token=(subject,revision)=>"header."+Buffer.from(JSON.stringify({sub:subject,revision})).toString("base64url")+".signature";
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const response=(status,data)=>({ok:status>=200&&status<300,status,json:async()=>data});

async function sandbox(run){
  const previousFetch=global.fetch,previousStorage=global.sessionStorage;
  let session={token:token("admin-a",1),refresh:"refresh-a"};
  global.sessionStorage={getItem:()=>session?JSON.stringify(session):null,setItem:(_key,value)=>{session=JSON.parse(value);},removeItem:()=>{session=null;}};
  auth.reset();
  try{await run({setSession:s=>{session=s;},getSession:()=>session});}
  finally{global.fetch=previousFetch;global.sessionStorage=previousStorage;auth.reset();}
}

test("late401 after logout cannot refresh or replay old mutation",async()=>sandbox(async({setSession})=>{
  const first=deferred(),calls=[];global.fetch=async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return first.promise;};
  const pending=auth.authenticated({action:"strategy_save",title:"Original admin task",description:"Original"});
  auth.invalidate();setSession({token:token("admin-b",1),refresh:"refresh-b"});
  first.resolve(response(401,{error:"invalid_session"}));
  await assert.rejects(pending,/session_changed/);assert.equal(calls.length,1);
}));

test("same-tab replacement identity cannot receive retry without epoch change",async()=>sandbox(async({setSession})=>{
  const first=deferred(),calls=[];global.fetch=async(url)=>{calls.push(url);return first.promise;};
  const pending=auth.authenticated({action:"import_store",rows:[]});
  setSession({token:token("admin-b",1),refresh:"refresh-b"});first.resolve(response(401,{error:"invalid_session"}));
  await assert.rejects(pending,/session_changed/);assert.equal(calls.length,1);
}));

test("logout while refresh awaits prevents token overwrite and mutation retry",async()=>sandbox(async({setSession,getSession})=>{
  const refreshing=deferred(),calls=[];global.fetch=async(url)=>{calls.push(url);if(url.includes("grant_type"))return refreshing.promise;return response(401,{error:"invalid_session"});};
  const pending=auth.authenticated({action:"context_save",title:"Private",content:"A context"});
  await new Promise(resolve=>setImmediate(resolve));assert.equal(calls.length,2);
  auth.invalidate();setSession({token:token("admin-b",1),refresh:"refresh-b"});
  refreshing.resolve(response(200,{access_token:token("admin-a",2),refresh_token:"refresh-a2"}));
  await assert.rejects(pending,/session_changed/);assert.equal(calls.length,2);assert.equal(getSession().refresh,"refresh-b");
}));

test("same identity token refresh still retries once successfully",async()=>sandbox(async({getSession})=>{
  const calls=[];global.fetch=async(url,options)=>{calls.push({url,authorization:options.headers.Authorization});if(calls.length===1)return response(401,{error:"invalid_session"});if(url.includes("grant_type"))return response(200,{access_token:token("admin-a",2),refresh_token:"refresh-a2"});return response(200,{ok:true,saved:true});};
  const result=await auth.authenticated({action:"strategy_save",title:"Allowed",description:"Allowed"});
  assert.equal(result.saved,true);assert.equal(calls.length,3);assert.equal(getSession().refresh,"refresh-a2");assert.equal(calls[2].authorization,"Bearer "+token("admin-a",2));
}));
