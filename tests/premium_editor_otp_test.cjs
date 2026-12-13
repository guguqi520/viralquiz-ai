"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("premium-editor.js","utf8");
const html=fs.readFileSync("premium-editor.html","utf8");
const SESSION_KEY="viralquiz_auth_tab_session";

function fixture({editorAllowed=true}={}){
 const calls=[],nodes=new Map(),storage=new Map(),inboxEvents=[],pageEvents=new Map();
 function element(id){
  if(!nodes.has(id)){
   const listeners=new Map(),classes=new Set();
   nodes.set(id,{id,value:"",textContent:"",checked:false,disabled:false,hidden:false,
    listeners,classList:{toggle(name,state){if(state)classes.add(name);else classes.delete(name)}},
    addEventListener(name,handler){listeners.set(name,handler)},
    append(){},replaceChildren(){},setAttribute(){}});
  }
  return nodes.get(id);
 }
 element("dashboard").hidden=true;
 const response=(status,body)=>({ok:status>=200&&status<300,status,json:async()=>body});
 const ctx={AbortController,URL,setTimeout,clearTimeout,
  document:{getElementById:element,querySelector:element,createElement:tag=>element("created:"+tag)},
  sessionStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)},
  window:{confirm(){throw Error("OTP login must not request a content change")},
   addEventListener:(name,fn)=>pageEvents.set(name,fn),
   VQFeedbackInbox:{mount:()=>({enable:()=>inboxEvents.push("enable"),clear:()=>inboxEvents.push("clear")})}},
  fetch:async(url,options)=>{
   const body=options.body?JSON.parse(options.body):null;calls.push({url,body});
   if(url.endsWith("/auth/v1/otp"))return response(200,{});
   if(url.endsWith("/auth/v1/verify"))return response(200,{
    access_token:"synthetic-editor-token",refresh_token:"synthetic-editor-refresh",
    user:{email:"editor@example.com"}
   });
   if(url.endsWith("/functions/v1/general-premium-editor")){
    if(!editorAllowed)return response(403,{ok:false,reason:"editor_permission_or_review_denied"});
    if(body.action==="status")return response(200,{ok:true,stats:{}});
    if(body.action==="list")return response(200,{ok:true,items:[],stats:{}});
    if(body.action==="release_status")return response(200,{ok:true,mode:"read_only_release_preflight",can_publish:false,publication_executed:false,blockers:[]});
   }
   throw Error("Unexpected request in editor OTP login");
  }
 };
 vm.runInNewContext(source,ctx);
 return {calls,storage,get:element,inboxEvents,pageEvents};
}
const submit=async(f,id)=>f.get(id).listeners.get("submit")({preventDefault(){}});
async function requestCode(f){f.get("email").value=" Editor@example.com ";await submit(f,"email-form")}

(async()=>{
 for(const code of ["001234","00123456"]){
  const f=fixture();assert.equal(f.calls.length,0,"Opening the editor must not send an OTP");
  await requestCode(f);
  assert.deepEqual(f.calls[0].body,{email:"editor@example.com",create_user:false},"Only an existing editor account may request a code");
  f.get("otp-code").value=code;await submit(f,"otp-form");
  const verify=f.calls.find(call=>call.url.endsWith("/auth/v1/verify"));
  assert(verify,code.length+"-digit OTP must reach verification");
  assert.deepEqual(verify.body,{email:"editor@example.com",token:code,type:"email"},"Preserve leading zeroes in the code");
  assert(f.storage.has(SESSION_KEY));assert.equal(f.get("dashboard").hidden,false);
  assert.deepEqual(f.inboxEvents,["enable"],"Inbox is enabled only after the editor role is verified");
  assert.deepEqual(f.calls.filter(call=>call.url.includes("/functions/")).map(call=>call.body.action),["status","list","release_status"],"Login must only read editorial state, never write age, consent or permissions");
 }
 const invalid=fixture();await requestCode(invalid);
 for(const code of ["","12345","1234567","123456789","12345a","１２３４５６"]){
  invalid.get("otp-code").value=code;await submit(invalid,"otp-form");
  assert.match(invalid.get("login-status").textContent,/6.*8/);
 }
 assert.equal(invalid.calls.filter(call=>call.url.endsWith("/auth/v1/verify")).length,0,"Invalid code formats must never reach Auth");
 const denied=fixture({editorAllowed:false});await requestCode(denied);
 denied.get("otp-code").value="001234";await submit(denied,"otp-form");
 assert.equal(denied.storage.has(SESSION_KEY),false,"An OTP cannot bypass the server editor permission check");
 assert.equal(denied.get("dashboard").hidden,true);
 assert(!denied.inboxEvents.includes("enable"),"An account without editor permission never enables the private inbox");
 assert.deepEqual(denied.calls.filter(call=>call.url.includes("/functions/")).map(call=>call.body.action),["status"]);
 const input=html.match(/<input\b[^>]*id="otp-code"[^>]*>/)?.[0];assert(input);
 const pattern=new RegExp("^(?:"+input.match(/pattern="([^"]+)"/)[1]+")$");
 for(const code of ["001234","00123456"])assert(pattern.test(code),"Native HTML validation must accept "+code.length+" digits");
 for(const code of ["12345","1234567","123456789","12345a"])assert(!pattern.test(code));
 assert.match(input,/maxlength="8"/);
 console.log("PASS: editor six/eight-digit OTP, invalid lengths, existing-account-only login and server permission check.");
})().catch(error=>{console.error(error);process.exitCode=1});
