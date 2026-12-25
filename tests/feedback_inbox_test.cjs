"use strict";
const assert=require("node:assert/strict"),{test}=require("node:test");
const {mount}=require("../feedback-inbox.js");
const reference="VQ-0123456789ABCDEF0123";
const ticket={ticket_reference:reference,topic:"complaint",locale:"fr",mode:"support",platform:"web",version:"3.6",question_id:null,verified_account:false,status:"open",received_at:"2026-12-13T01:00:00.123456+00:00",updated_at:"2026-12-13T01:00:00.123456+00:00",message:"<img src=x onerror=alert(1)>\n私密反馈",reply_email:"player@example.test"};
async function settle(){for(let i=0;i<30;i++)await Promise.resolve()}
function fixture(handler,{canvasDataUrl="data:image/png;base64,AA=="}={}){
 const calls=[];
 const canvases=[];
 function node(tag){
  let ownText="";const handlers=new Map(),attrs=new Map(),classes=new Set();
  const e={tag,children:[],disabled:false,hidden:false,value:"",id:"",className:"",open:false,
   get textContent(){return ownText+this.children.map(x=>x.textContent).join(" ")},set textContent(v){ownText=String(v);this.children=[]},
   set innerHTML(_){throw Error("Private feedback must never be parsed as HTML")},
   append(...children){this.children.push(...children)},replaceChildren(...children){ownText="";this.children=[...children]},
   setAttribute:(k,v)=>attrs.set(k,String(v)),getAttribute:k=>attrs.get(k),
   classList:{toggle(k,on){if(on)classes.add(k);else classes.delete(k)}},
   addEventListener(name,fn){handlers.set(name,fn)},
   click(){if(!this.disabled)return handlers.get("click")?.({target:this})},change(){return handlers.get("change")?.({target:this})},
   focus(){},querySelectorAll(selector){const parts=selector.split(",");return this.children.flatMap(c=>[...(parts.some(p=>p[0]==="#"?c.id===p.slice(1):c.tag===p)?[c]:[]),...c.querySelectorAll(selector)])},querySelector(selector){return this.querySelectorAll(selector)[0]||null}
  };
  if(tag==="canvas"){
   const ctx={font:"",fillStyle:"",measureText:value=>({width:value.length*13}),fillRect(){},fillText(){}};
   Object.assign(e,{width:300,height:150,style:{},getContext:()=>ctx,toDataURL:()=>canvasDataUrl});
   canvases.push(e);
  }
  return e;
 }
 const host=node("div");host.ownerDocument={createElement:node};
 const controller=mount({host,request:async payload=>{calls.push(structuredClone(payload));return handler(payload)}});
 const button=label=>host.querySelectorAll("button").find(b=>b.textContent===label);
 return {host,controller,calls,button,canvases};
}
function normal(payload){
 if(payload.action==="admin_list"){const {message,reply_email,...item}=ticket;return {ok:true,items:[{...item,has_message:true,has_reply_email:true}],has_more:false}}
 if(payload.action==="admin_get")return {ok:true,ticket:{...ticket}};
 if(payload.action==="admin_set_status")return {ok:true,ticket_reference:reference,status:payload.status,updated_at:"2026-12-13T01:02:00.654321+00:00"};
 throw Error("Unexpected action");
}
test("Inbox does not fetch on mount or login; list omits private body/email until explicit detail",async()=>{
 const f=fixture(normal);assert.equal(f.calls.length,0);assert(f.button("刷新反馈").disabled);
 f.controller.enable();assert.equal(f.calls.length,0);await f.button("刷新反馈").click();await settle();
 assert.deepEqual(f.calls[0],{action:"admin_list",limit:20,offset:0,status:"open"});
 assert(!f.host.textContent.includes(ticket.message));assert(!f.host.textContent.includes(ticket.reply_email));
 await f.button("查看反馈").click();await settle();
 assert(f.host.textContent.includes(ticket.message));assert(f.host.textContent.includes(ticket.reply_email));
 assert.equal(f.host.querySelectorAll("img").length,0);
});
test("Logout and late detail replies cannot repopulate private feedback",async()=>{
 let release;const f=fixture(p=>p.action==="admin_get"?new Promise(r=>{release=r}):normal(p));f.controller.enable();await f.button("刷新反馈").click();await settle();
 const pending=f.button("查看反馈").click();await settle();f.controller.clear();release(normal({action:"admin_get"}));await pending;await settle();
 assert(!f.host.textContent.includes(ticket.message));assert(!f.host.textContent.includes(reference));assert(f.button("刷新反馈").disabled);
});
test("Gameplay feedback supports the shared inbox and topic filter",async()=>{
 const f=fixture(p=>{const result=normal(p);if(result.items)result.items[0].topic="general-game";if(result.ticket)result.ticket.topic="general-game";return result});
 f.controller.enable();await f.button("刷新反馈").click();await settle();
 assert.match(f.host.textContent,/玩法反馈/);await f.button("查看反馈").click();await settle();assert(f.host.textContent.includes(ticket.message));
 f.host.querySelector("#feedback-topic-filter").value="general-game";await f.host.querySelector("#feedback-topic-filter").change();await settle();
 assert.equal(f.calls.at(-1).topic,"general-game");
});
test("Lost admin access clears both list and detail without rendering server messages",async()=>{
 let revoked=false;const f=fixture(p=>{if(revoked)throw Object.assign(Error("PRIVATE_SERVER_DETAIL"),{status:403,code:"admin_required"});return normal(p)});
 f.controller.enable();await f.button("刷新反馈").click();await f.button("查看反馈").click();await settle();assert(f.host.textContent.includes(ticket.message));
 revoked=true;await f.button("刷新反馈").click();await settle();
 assert(!f.host.textContent.includes(ticket.message));assert(!f.host.textContent.includes(reference));assert(!f.host.textContent.includes("PRIVATE_SERVER_DETAIL"));assert.match(f.host.textContent,/权限已失效/);
});
test("Status writes preserve exact microseconds, deduplicate double click, and update only after server receipt",async()=>{
 let release;const f=fixture(p=>p.action==="admin_set_status"?new Promise(r=>{release=()=>r(normal(p))}):normal(p));
 f.controller.enable();await f.button("刷新反馈").click();await f.button("查看反馈").click();await settle();
 f.host.querySelector("#feedback-ticket-state").value="in_progress";
 const save=f.button("保存处理状态"),pending=save.click();save.click();await settle();
 assert.equal(f.calls.filter(x=>x.action==="admin_set_status").length,1);
 assert.equal(f.calls.at(-1).expected_updated_at,ticket.updated_at);assert(!f.host.textContent.includes("处理状态已保存"));
 release();await pending;await settle();assert.match(f.host.textContent,/处理状态已保存/);assert.equal(f.host.querySelector("#feedback-ticket-state").value,"in_progress");
});
test("Concurrent status change clears stale detail and requires a fresh read",async()=>{
 const f=fixture(p=>{if(p.action==="admin_set_status")throw Object.assign(Error("conflict"),{status:409,code:"status_conflict"});return normal(p)});
 f.controller.enable();await f.button("刷新反馈").click();await f.button("查看反馈").click();await settle();
 f.host.querySelector("#feedback-ticket-state").value="resolved";await f.button("保存处理状态").click();await settle();
 assert.match(f.host.textContent,/已被更新/);assert(!f.host.textContent.includes(ticket.message));assert.equal(f.button("保存处理状态"),undefined);
});
async function openEvidence(snapshot,canvasOptions){
 const f=fixture(p=>{const result=normal(p);if(result.ticket)result.ticket.question_snapshot=snapshot;return result},canvasOptions);
 f.controller.enable();await f.button("刷新反馈").click();await settle();await f.button("查看反馈").click();await settle();return f;
}
test("A bounded snapshot renders a labeled PNG reconstruction in the private inbox",async()=>{
 const f=await openEvidence({prompt:"Synthetic 2 + 2?",options:["3","4"]});
 const canvas=f.host.querySelector("canvas"),link=f.host.querySelector("a");
 assert(canvas);assert(canvas.height<=4096);assert.match(canvas.getAttribute("aria-label"),/不是原始屏幕截图/);
 assert.equal(link?.download,reference+"-question.png");assert.match(link.href,/^data:image\/png;base64,/);
});
test("Line-heavy untrusted snapshots keep readable text without allocating oversized canvas or exporting a PNG",async()=>{
 const prompt="x\n".repeat(499)+"x";
 const f=await openEvidence({prompt,options:["3","4"]});
 assert(f.host.textContent.includes(prompt));assert(f.host.textContent.includes("4"));
 assert(f.canvases.every(c=>c.height<=4096));assert.equal(f.host.querySelectorAll("canvas").length,0);
 assert(!f.host.querySelectorAll("a").some(a=>a.download));assert.match(f.host.textContent,/无法安全生成/);
});
test("Unavailable canvas encoding leaves the full evidence and no invalid download link",async()=>{
 const f=await openEvidence({prompt:"Synthetic evidence",options:["A","B"]},{canvasDataUrl:"data:,"});
 assert(f.host.textContent.includes("Synthetic evidence"));assert(!f.host.querySelectorAll("a").some(a=>a.download));
 assert.match(f.host.textContent,/无法安全生成/);
});


test("manager detail alone shows an explicitly uploaded screenshot and optional diagnostics",async()=>{
 const f=fixture(p=>p.action==="admin_get"?{ok:true,ticket:{...ticket,screenshot_jpeg:"/9j/AAAA",diagnostics:{page:"contact.html",model:"Pixel 7",os:"15"}}}:normal(p));
 f.controller.enable();await f.button("刷新反馈").click();await settle();
 assert.equal(f.host.querySelectorAll("img").length,0);await f.button("查看反馈").click();await settle();
 assert.equal(f.host.querySelector("img").src,"data:image/jpeg;base64,/9j/AAAA");assert(f.host.textContent.includes("Pixel 7"));
 f.controller.clear();assert.equal(f.host.querySelectorAll("img").length,0);
});
