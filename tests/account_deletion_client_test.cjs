"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../account-deletion.js"),"utf8");
const RID="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",UID="11111111-1111-4111-8111-111111111111";
const receipt={request_id:RID,status:"requested",requested_at:"2026-12-11T00:00:00Z",target_by:"2027-01-10T00:00:00Z",locale:"en"};
class Element{
 constructor(tag="div"){this.tag=tag;this.children=[];this.events={};this.hidden=false;this.disabled=false;this.checked=false;this.textContent="";}
 append(...children){this.children.push(...children);}
 replaceChildren(...children){this.children=[...children];}
 addEventListener(type,fn){(this.events[type]??=[]).push(fn);}
 fire(type){for(const fn of this.events[type]||[])fn({preventDefault(){}});}
}
function descendants(e){return[e,...e.children.flatMap(child=>child instanceof Element?descendants(child):[])];}
const settle=async()=>{for(let i=0;i<5;i++)await new Promise(resolve=>setImmediate(resolve));};
function page({signed=true,responder=()=>({ok:true,request:null,can_manage_requests:false})}={}){
 const ids=["deletion-message","deletion-form","deletion-receipt","deletion-admin","deletion-signin","deletion-signin-link","deletion-confirm","deletion-submit","deletion-refresh","deletion-queue","deletion-previous","deletion-next"];
 const elements=Object.fromEntries(ids.map(id=>[id,new Element()]));
 elements["deletion-form"].hidden=true;elements["deletion-admin"].hidden=true;elements["deletion-signin"].hidden=true;
 const listeners={},windowListeners={},calls=[],data=new Map([["viralquiz_auth_tab_session",JSON.stringify({token:"synthetic.session.token",refresh:"synthetic-refresh"})]]);
 let catalog;
 const context={document:{readyState:"loading",getElementById:id=>elements[id]||null,createElement:tag=>new Element(tag),addEventListener:(event,fn)=>(listeners[event]??=[]).push(fn)},
  VQLocale:{register:(namespace,c)=>{assert.equal(namespace,"deletion");catalog=c;},message:key=>catalog.en[key.split(".")[1]],get:()=>"en"},
  VQPlayer:{ensure:async()=>signed,accountLink:next=>"member-login.html?next="+next},
  sessionStorage:{getItem:key=>data.get(key)||null},window:{confirm:()=>true,addEventListener:(event,fn)=>(windowListeners[event]??=[]).push(fn)},
  Intl,Date,AbortController,setTimeout,clearTimeout,
  fetch:async(url,options)=>{const body=JSON.parse(options.body);calls.push({url,options,body});const value=await responder(body,data);return{status:value.status||200,ok:!value.status||value.status<400,json:async()=>value};}};
 vm.runInNewContext(source,context);
 for(const fn of listeners.DOMContentLoaded||[])fn();
 return{elements,calls,data,text:key=>catalog.en[key],windowEvent:(name,value={})=>{for(const fn of windowListeners[name]||[])fn(value);}};
}
(async()=>{
 const anonymous=page({signed:false});await settle();
 assert.equal(anonymous.calls.length,0);assert.equal(anonymous.elements["deletion-signin"].hidden,false);
 assert.equal(anonymous.elements["deletion-form"].hidden,true);assert.match(anonymous.elements["deletion-signin-link"].href,/next=account-deletion\.html$/);

 const normal=page({responder:body=>body.action==="submit"?{ok:true,request:receipt}:{ok:true,request:null,can_manage_requests:false}});await settle();
 assert.deepEqual(normal.calls.map(c=>c.body.action),["status"],"opening a page only queries status, never submits");
 assert.equal(normal.elements["deletion-form"].hidden,false);assert.equal(normal.elements["deletion-submit"].disabled,true);
 normal.elements["deletion-form"].fire("submit");await settle();assert.equal(normal.calls.length,1,"unchecked form cannot submit");
 normal.elements["deletion-confirm"].checked=true;normal.elements["deletion-confirm"].fire("change");
 normal.elements["deletion-form"].fire("submit");await settle();
 assert.deepEqual(normal.calls[1].body,{action:"submit",confirmed:true,confirmation_version:"2026-12-11",locale:"en"});
 assert.equal(normal.calls[1].options.credentials,"omit");assert.equal(normal.calls[1].options.redirect,"error");
 assert.equal(normal.elements["deletion-message"].textContent,normal.text("queued"));
 assert.equal(normal.elements["deletion-form"].hidden,true);
 assert(descendants(normal.elements["deletion-receipt"]).some(e=>e.textContent===RID));
 assert.equal(normal.elements["deletion-admin"].hidden,true);

 const failed=page({responder:body=>body.action==="submit"?{status:503,ok:false,error:"service_unavailable"}:{ok:true,request:null,can_manage_requests:false}});await settle();
 failed.elements["deletion-confirm"].checked=true;failed.elements["deletion-form"].fire("submit");await settle();
 assert.equal(failed.elements["deletion-message"].textContent,failed.text("error"));assert.equal(failed.elements["deletion-receipt"].children.length,0);

 const changed=page({responder:(_body,data)=>{data.set("viralquiz_auth_tab_session",JSON.stringify({token:"different.session.token"}));return{ok:true,request:receipt,can_manage_requests:true};}});await settle();
 assert.equal(changed.elements["deletion-signin"].hidden,false);assert.equal(changed.elements["deletion-receipt"].children.length,0);

 let invalidated=false;
 const admin=page({responder:body=>invalidated?{status:401,ok:false,error:"verified_email_required"}:body.action==="status"?{ok:true,request:null,can_manage_requests:true}:{ok:true,requests:[{...receipt,status:"processing",user_id:UID}],total:1}});await settle();
 assert.equal(admin.elements["deletion-admin"].hidden,false);
 assert(descendants(admin.elements["deletion-queue"]).some(e=>e.textContent===UID));
 assert(!descendants(admin.elements["deletion-queue"]).some(e=>e.tag==="button"&&e.textContent===admin.text("finish")),"existing Auth account cannot show completion controls");
 invalidated=true;admin.elements["deletion-refresh"].fire("click");await settle();
 assert.equal(admin.elements["deletion-admin"].hidden,true);assert.equal(admin.elements["deletion-queue"].children.length,0,"invalid session clears old operator rows, not merely hides them");

 let revoked=false;
 const formerAdmin=page({responder:body=>body.action==="status"?{ok:true,request:null,can_manage_requests:!revoked}:{ok:true,requests:[{...receipt,user_id:UID}],total:1}});await settle();
 assert(formerAdmin.elements["deletion-queue"].children.length>0);revoked=true;
 formerAdmin.elements["deletion-refresh"].fire("click");await settle();
 assert.equal(formerAdmin.elements["deletion-queue"].children.length,0,"role revocation clears old operator rows");

 const completion=page({responder:body=>body.action==="status"?{ok:true,request:null,can_manage_requests:true}:body.action==="admin_complete"?{status:409,ok:false,error:"account_still_exists"}:{ok:true,requests:[{...receipt,status:"processing",user_id:null}],total:1}});await settle();
 const nodes=descendants(completion.elements["deletion-queue"]),checks=nodes.filter(e=>e.tag==="input"),finish=nodes.find(e=>e.tag==="button"&&e.textContent===completion.text("finish"));
 assert.equal(checks.length,2);assert.equal(finish.disabled,true);
 checks[0].checked=true;checks[0].fire("change");assert.equal(finish.disabled,true);
 checks[1].checked=true;checks[1].fire("change");assert.equal(finish.disabled,false);
 finish.fire("click");await settle();
 assert.equal(completion.elements["deletion-message"].textContent,completion.text("accountExists"));
 assert.equal(completion.calls.at(-1).body.cleanup_confirmed,true);assert.equal(completion.calls.at(-1).body.notification_confirmed,true);

 let releaseOldStatus,holdStatus=false,ordinary=false;
 const cached=page({responder:body=>body.action==="status"?(holdStatus?new Promise(resolve=>releaseOldStatus=resolve):{ok:true,request:ordinary?null:receipt,can_manage_requests:!ordinary}):{ok:true,requests:[{...receipt,user_id:UID}],total:1}});await settle();
 assert(cached.elements["deletion-queue"].children.length>0);assert(cached.elements["deletion-receipt"].children.length>0);
 holdStatus=true;cached.elements["deletion-refresh"].fire("click");await settle();
 cached.windowEvent("pagehide");
 assert.equal(cached.elements["deletion-queue"].children.length,0);assert.equal(cached.elements["deletion-receipt"].children.length,0);
 releaseOldStatus({ok:true,request:receipt,can_manage_requests:true});await settle();
 assert.equal(cached.elements["deletion-queue"].children.length,0,"old refresh cannot rehydrate BFCache private DOM");
 assert.equal(cached.elements["deletion-receipt"].children.length,0);
 ordinary=true;holdStatus=false;cached.data.set("viralquiz_auth_tab_session",JSON.stringify({token:"ordinary.session.token"}));
 cached.windowEvent("pageshow",{persisted:true});
 assert.equal(cached.elements["deletion-admin"].hidden,true,"BFCache restoration is private before any asynchronous verification");
 await settle();assert.equal(cached.elements["deletion-queue"].children.length,0);assert.equal(cached.elements["deletion-form"].hidden,false);

 let releaseSubmit;
 const leavingSubmit=page({responder:body=>body.action==="submit"?new Promise(resolve=>releaseSubmit=resolve):{ok:true,request:null,can_manage_requests:false}});await settle();
 leavingSubmit.elements["deletion-confirm"].checked=true;leavingSubmit.elements["deletion-form"].fire("submit");await settle();
 leavingSubmit.windowEvent("pagehide");releaseSubmit({ok:true,request:receipt});await settle();
 assert.equal(leavingSubmit.elements["deletion-receipt"].children.length,0,"in-flight submit cannot refill a suspended page");
 assert.equal(leavingSubmit.elements["deletion-form"].hidden,true);

 let releaseQueue;
 const leavingQueue=page({responder:body=>body.action==="status"?{ok:true,request:null,can_manage_requests:true}:new Promise(resolve=>releaseQueue=resolve)});await settle();
 leavingQueue.windowEvent("pagehide");releaseQueue({ok:true,requests:[{...receipt,user_id:UID}],total:1});await settle();
 assert.equal(leavingQueue.elements["deletion-queue"].children.length,0,"in-flight admin queue cannot refill a suspended page");

 let releaseStart;
 const leavingManage=page({responder:body=>body.action==="status"?{ok:true,request:null,can_manage_requests:true}:body.action==="admin_start"?new Promise(resolve=>releaseStart=resolve):{ok:true,requests:[{...receipt,user_id:UID}],total:1}});await settle();
 descendants(leavingManage.elements["deletion-queue"]).find(e=>e.tag==="button"&&e.textContent===leavingManage.text("start")).fire("click");await settle();
 leavingManage.windowEvent("pagehide");releaseStart({ok:true,request:{...receipt,status:"processing"}});await settle();
 assert.equal(leavingManage.elements["deletion-queue"].children.length,0,"in-flight operator action cannot refill a suspended page");
 assert.equal(leavingManage.calls.at(-1).body.action,"admin_start","suspended operator action cannot issue another queue read");
 console.log("PASS deletion UI: login continuation, explicit consent, receipt vs completion, failures, session/role isolation, BFCache and in-flight request isolation, admin cleanup and completion acknowledgements.");
})().catch(error=>{console.error(error);process.exitCode=1;});
