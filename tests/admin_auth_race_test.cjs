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

const {aiForTests:ai}=require("../admin.js");
function fakeDocument(){
  const elements=new Map();
  class Node {
    constructor(tag="div"){this.tag=tag;this.textContent="";this.value="";this.children=[];this.hidden=false;this.disabled=false;this.attributes={};}
    append(...nodes){this.children.push(...nodes);for(const node of nodes)if(node.id)elements.set(node.id,node);}
    replaceChildren(...nodes){this.children=[];this.append(...nodes);}
    setAttribute(name,value){this.attributes[name]=value;}
    addEventListener(){}
    remove(){if(this.id)elements.delete(this.id);}
  }
  for(const id of ["chat-input","days","platform","environment","chat-messages","chat-status","chat-form","send-message","new-thread","chat-title","thread-list","ai-state","ai-usage","ai-last-success","ai-reset","ai-output-limit","ai-provider-limits","chat-input-limit"]){const node=new Node();node.id=id;elements.set(id,node);}
  return {getElementById:id=>elements.get(id)||null,createElement:tag=>new Node(tag),elements};
}
const quotaStatus={ok:true,configured:true,connection_verified:false,model:"gpt-6-luna",daily_limit_usd:0.1,usage:{requests:1,reserved_usd:0,estimated_used_usd:0.00037},limits:{max_requests:20,daily_tokens:250000,message_bytes:4000,output_tokens:2048,reset_at:"2026-12-14T00:00:00Z"},last_success:{completed_at:"2026-12-13T12:17:00Z",model:"gpt-6-luna"}};
async function chatSandbox(run){
  const previousDocument=global.document;
  const doc=fakeDocument();global.document=doc;
  ai.reset({data:{},ai:{configured:true},aiBusy:false,pendingAI:null,thread:null,messages:[],threads:[],privacyEpoch:0});
  doc.getElementById("days").value="7";doc.getElementById("platform").value="android";doc.getElementById("environment").value="test";doc.getElementById("chat-input").value="分析测试订单的情况";
  try{await sandbox(async(session)=>run({...session,doc}));}
  finally{global.document=previousDocument;ai.reset({data:null,ai:null,aiBusy:false,pendingAI:null,thread:null,messages:[],threads:[]});}
}

test("AI uses selected platform/environment and refreshes quota without another paid request",async()=>chatSandbox(async({doc})=>{
  const calls=[];global.fetch=async(url,options)=>{const body=JSON.parse(options.body);calls.push({url,body});
    if(body.action==="chat")return response(200,{ok:true,thread_id:"new-thread",message:{role:"assistant",content:"测试订单属于测试环境。"},usage:{estimated_cost_usd:0.00037}});
    if(body.action==="threads")return response(200,{ok:true,threads:[]});
    if(body.action==="status")return response(200,quotaStatus);
    throw Error("unexpected request");
  };
  await ai.sendAI();
  assert.equal(calls.filter(c=>c.body.action==="chat").length,1);
  assert.deepEqual({days:calls[0].body.days,platform:calls[0].body.platform,environment:calls[0].body.environment},{days:7,platform:"android",environment:"test"});
  assert.equal(calls.at(-1).body.action,"status");
  assert.match(doc.getElementById("ai-usage").textContent,/1 \/ 20/);
  assert.match(doc.getElementById("ai-last-success").textContent,/最近成功调用/);
  assert.match(doc.getElementById("chat-status").textContent,/建议已生成/);
  assert.equal(ai.getState().pendingAI,null);
}));

test("quota exhaustion preserves actionable billing error after status refresh",async()=>chatSandbox(async({doc})=>{
  const calls=[];global.fetch=async(_url,options)=>{const body=JSON.parse(options.body);calls.push(body);return body.action==="chat"?response(503,{ok:false,error:"ai_provider_quota"}):response(200,quotaStatus);};
  await ai.sendAI();
  assert.deepEqual(calls.map(c=>c.action),["chat","status"]);
  assert.match(doc.getElementById("chat-status").textContent,/账户额度或账单/);
  assert.match(doc.getElementById("chat-status").textContent,/不会自动补充额度/);
  assert.equal(doc.getElementById("chat-input").value,"分析测试订单的情况");
  assert.equal(ai.getState().pendingAI,null);
}));

test("partial AI answer stays visible with length notice when history refresh fails",async()=>chatSandbox(async({doc})=>{
  global.fetch=async(_url,options)=>{const body=JSON.parse(options.body);
    if(body.action==="chat")return response(200,{ok:true,thread_id:"new-thread",truncated:true,message:{role:"assistant",content:"可读部分。\n回答达到长度上限，可以继续。"}});
    if(body.action==="threads")return response(503,{ok:false,error:"service_unavailable"});
    return response(200,quotaStatus);
  };
  await ai.sendAI();
  assert.equal(ai.getState().messages.at(-1).content,"可读部分。\n回答达到长度上限，可以继续。");
  assert.match(doc.getElementById("chat-status").textContent,/已保存可读部分/);
}));

test("quota refresh after logout cannot render prior administrator usage",async()=>chatSandbox(async({doc,setSession})=>{
  const pendingResponse=deferred();global.fetch=async()=>pendingResponse.promise;
  doc.getElementById("ai-usage").textContent="";
  const pending=ai.refreshAIStatus();auth.invalidate();ai.reset({data:null});setSession(null);
  pendingResponse.resolve(response(200,quotaStatus));await pending;
  assert.equal(doc.getElementById("ai-usage").textContent,"");
}));

test("long Chinese input is rejected locally with byte-length guidance",async()=>chatSandbox(async({doc})=>{
  let calls=0;global.fetch=async()=>{calls++;throw Error("must not send oversized message");};
  doc.getElementById("chat-input").value="中".repeat(1334);
  await ai.sendAI();assert.equal(calls,0);
  assert.match(doc.getElementById("chat-status").textContent,/4,000 字节/);
  assert.equal(doc.getElementById("chat-input").attributes["aria-invalid"],"true");
}));
