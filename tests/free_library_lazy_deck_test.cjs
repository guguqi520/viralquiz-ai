"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),crypto=require("node:crypto");
const {TextDecoder}=require("node:util");
const read=name=>fs.readFileSync(path.join(__dirname,"../"+name+".js"),"utf8");
class Node {
 constructor(){this.children=[];this.dataset={};this.textContent="";this.hidden=false;this.disabled=false;this.style={};this.attributes={};this.handlers={};this.classList={add(){},toggle(){}};}
 addEventListener(type,fn){this.handlers[type]=fn;}
 click(){if(!this.disabled)this.handlers.click?.();}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=[...nodes];}
 setAttribute(key,val){this.attributes[key]=String(val);}
 focus(){this.focused=true;}
}
const memory=new Map();
const storage={getItem:key=>memory.get(key)||null,setItem:(key,val)=>memory.set(key,String(val))};
const buffers={};
for(let shard=0;shard<3;shard++){
 const rows=Array.from({length:20},(_,i)=>{
  const n=shard*20+i;
  return {id:"logic-"+String(n).padStart(20,"0"),free_only:true,
   question:["Unique logic challenge "+n+"?","独立逻辑题目"+n+"？",["A|甲","B|乙","C|丙","D|丁"],n%4]};
 });
 buffers["free-catalog/logic-"+String(shard).padStart(4,"0")+".json"]=
  Buffer.from(JSON.stringify({schema_version:1,audience:"free",category:"logic",rows})+"\n");
}
const pointers=Object.entries(buffers).map(([name,bytes])=>({name:name.split("/").at(-1),count:20,
 sha256:crypto.createHash("sha256").update(bytes).digest("hex")}));
buffers["free-catalog/manifest.json"]=Buffer.from(JSON.stringify({
 schema_version:1,status:"PUBLIC_ONLY_CATALOG_STAGE_NOT_DEPLOYED",audience:"free",
 contains_premium:false,contains_adult:false,publication_authorized:false,
 question_count:60,categories:{logic:{question_count:60,shards:pointers}}
}));
const fetches=[],digests=[];
function session({tamper=false,persist=storage}={}){
 const nodes=new Map(),events=new Map(),timers=new Map(),begins=[];let nextTimer=0,currentRef=null;
 const get=id=>nodes.get(id)||(nodes.set(id,new Node()),nodes.get(id));
 for(const id of ["quiz","result","exhausted","category-list","next"])get(id).hidden=true;
 const sizeButtons=[5,10,20].map(n=>{const b=get("round-"+n);b.dataset.count=String(n);return b;});
 const ctx={
  VQPlayer:{require:()=>true,begin:(...args)=>begins.push(args),answer(){},end(){}},
  VQQuestionFeedback:{attach:(_host,options)=>{currentRef=options.questionRef;}},
  document:{getElementById:get,createElement:()=>new Node(),querySelectorAll:selector=>selector===".round-size"?sizeButtons:[]},
  localStorage:persist,sessionStorage:{getItem:()=>null},Date,TextDecoder,Math,
  location:{search:"",reload(){}},URLSearchParams,
  addEventListener:(type,fn)=>{if(!events.has(type))events.set(type,new Set());events.get(type).add(fn);},
  crypto:{subtle:{digest:async(name,input)=>{digests.push(name);return Uint8Array.from(crypto.createHash("sha256").update(Buffer.from(input)).digest()).buffer;}}},
  fetch:async (url,options)=>{
   assert.match(url,/^free-catalog\/(?:manifest|logic-\d{4})\.json$/,"Only local synthetic catalog files may be fetched");
   assert.equal(options.redirect,"error");assert.equal(options.cache,"no-cache");fetches.push(url);
   let data=buffers[url];if(tamper&&url.endsWith("logic-0000.json"))data=Buffer.concat([data,Buffer.from(" ")]);
   return {ok:!!data,arrayBuffer:async()=>Uint8Array.from(data).buffer};
  },
  setInterval:fn=>{timers.set(++nextTimer,fn);return nextTimer;},clearInterval:id=>timers.delete(id)
 };
 ctx.window=ctx;vm.createContext(ctx);
 for(const name of ["free-exhaustion-copy","free-round-selection","free-question-history","daily-habit-api","free-library-player"])vm.runInContext(read(name),ctx,{filename:name+".js"});
 return {get,buttons:sizeButtons,timers,begins,events,ref:()=>currentRef,context:ctx};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function settle(){for(let i=0;i<8;i++)await tick();}
const seen=()=>JSON.parse(memory.get("vqFreeSeenV2:device")||"[]");
const played=new Set();
function complete(f,count){
 for(let i=0;i<count;i++){
  assert.equal(f.get("quiz").hidden,false);assert(f.ref());assert(!played.has(f.ref()),"No question repeats between rounds or reloads");played.add(f.ref());
  f.get("choices").children[0].click();f.get("next").click();
 }
 assert.equal(f.get("result").hidden,false);assert.equal(f.timers.size,0);
}
(async()=>{
 const first=session();await settle();
 assert.deepEqual(fetches,["free-catalog/manifest.json"],"Only the manifest loads on lobby open");
 assert(first.events.has("vq:native-session-changed"));assert(first.events.has("pagehide"));
 first.get("category-list").children.find(node=>node.attributes["data-category"]==="logic").click();await settle();
 assert.equal(fetches.length,2,"Only first shard loads when opening category");complete(first,5);
 assert.equal(seen().length,5);
 const next=session();await settle();
 next.get("category-list").children.find(node=>node.attributes["data-category"]==="logic").click();await settle();
 assert.equal(fetches.filter(x=>x.includes("logic-")).length,2,"Reload does not fetch the whole category");
 assert.equal(seen().length,10,"Reload preserves the old five and reserves five different questions");
 next.buttons[2].click();complete(next,5);
 next.get("more").click();await settle();
 assert.equal(next.get("progress").textContent.startsWith("1/20"),true);
 assert.equal(fetches.filter(x=>x.includes("logic-")).length,3,"Only one extra shard loads when the first cannot supply 20 fresh puzzles");
 assert.equal(new Set(seen()).size,30);complete(next,20);
 next.get("more").click();await settle();
 assert.equal(next.get("progress").textContent.startsWith("1/20"),true);
 assert.equal(fetches.filter(x=>x.includes("logic-")).length,4);complete(next,20);
 next.get("more").click();await settle();
 assert.equal(next.get("progress").textContent.startsWith("1/10"),true,"Only the final ten unseen questions are offered; no padding with old questions");
 complete(next,10);assert.equal(played.size,60);assert.equal(new Set(seen()).size,60);
 const before=fetches.length,begins=next.begins.length;
 next.get("more").click();await settle();
 assert.equal(next.get("exhausted").hidden,false);assert.equal(next.get("quiz").hidden,true);assert.equal(next.get("result").hidden,true);
 assert.equal(next.get("exhausted-title").textContent,next.context.VQFreeExhaustionCopy.en.title);
 assert.equal(next.timers.size,0);assert.equal(next.begins.length,begins,"Exhaustion does not begin a replay");
 assert.equal(fetches.length,before,"Exhaustion neither refetches known shards nor calls an authenticated API without a session");
 assert.equal(digests.length,4);assert(digests.every(name=>name==="SHA-256"));
 const rejected=session({tamper:true,persist:{getItem:()=>null,setItem(){assert.fail("Corrupt shards must not reserve any question");}}});await settle();
 rejected.get("category-list").children.find(node=>node.attributes["data-category"]==="logic").click();await settle();
 assert.equal(rejected.get("quiz").hidden,true);assert.equal(rejected.get("exhausted").hidden,true);
 assert.equal(rejected.begins.length,0);assert.equal(rejected.timers.size,0);
 assert.equal(rejected.get("message").textContent,"Could not start this round. Try again.","A digest mismatch fails closed before play");
 console.log("PASS: persisted canonical history, lazy SHA-verified shards, 60 distinct questions, partial final round, exhaustion without replay, and tampered-shard rejection.");
})().catch(err=>{console.error(err);process.exitCode=1;});
