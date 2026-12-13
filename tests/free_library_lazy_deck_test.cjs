"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const crypto=require("node:crypto");
const {TextDecoder}=require("node:util");
const source=fs.readFileSync(require("node:path").join(__dirname,"../free-library-player.js"),"utf8");
class Node {
 constructor(){this.children=[];this.dataset={};this.textContent="";this.hidden=false;this.disabled=false;this.style={};this.attributes={};this.handlers={};this.classList={add(){},toggle(){}};}
 addEventListener(type,fn){this.handlers[type]=fn;}
 click(){if(!this.disabled)this.handlers.click?.();}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=[...nodes];}
 setAttribute(key,val){this.attributes[key]=val;}
}
const memory=new Map();
const storage={getItem:key=>memory.get(key)||null,setItem:(key,val)=>memory.set(key,val)};
const buffers={};
for(let shard=0;shard<3;shard++){
 const rows=Array.from({length:20},(_,i)=>{
  const n=shard*20+i;
  return {id:"logic-"+String(n).padStart(20,"0"),free_only:true,
   question:["Unique logic challenge "+n+"?","独立逻辑题目"+n+"？",
    ["A|甲","B|乙","C|丙","D|丁"],n%4]};
 });
 buffers["free-catalog/logic-"+String(shard).padStart(4,"0")+".json"]=
  Buffer.from(JSON.stringify({schema_version:1,audience:"free",category:"logic",rows})+"\n");
}
const pointers=Object.entries(buffers).map(([name,bytes])=>({
 name:name.split("/").at(-1),count:20,
 sha256:crypto.createHash("sha256").update(bytes).digest("hex")
}));
buffers["free-catalog/manifest.json"]=Buffer.from(JSON.stringify({
 schema_version:1,status:"PUBLIC_ONLY_CATALOG_STAGE_NOT_DEPLOYED",
 audience:"free",contains_premium:false,contains_adult:false,publication_authorized:false,
 question_count:60,categories:{logic:{question_count:60,shards:pointers}}
}));
let fetches=[],current=100000;
const now=()=>current;
function session(){
 const nodes=new Map();
 const get=id=>nodes.get(id)||(nodes.set(id,new Node()),nodes.get(id));
 const sizeButtons=[5,10,20].map(n=>{const b=get("round-"+n);b.dataset.count=String(n);return b;});
 const timers=new Map();let nextTimer=0;
 const doc={getElementById:get,createElement:()=>new Node(),querySelectorAll:()=>sizeButtons};
 const ctx={
  VQPlayer:{require:()=>true,begin(){},answer(){},end(){}},
  document:doc,localStorage:storage,Date:{now},TextDecoder,Math,
  crypto:{subtle:{digest:async(name,input)=>Uint8Array.from(crypto.createHash("sha256").update(Buffer.from(input)).digest()).buffer}},
  fetch:async path=>{
   fetches.push(path);
   const data=buffers[path];return {ok:!!data,arrayBuffer:async()=>Uint8Array.from(data).buffer};
  },
  setInterval:fn=>{timers.set(++nextTimer,fn);return nextTimer;},
  clearInterval:id=>timers.delete(id)
 };
 // Model the browser global and an already verified player; access gating has its own tests.
 ctx.window=ctx;
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(require("node:path").join(__dirname,"../free-round-selection.js"),"utf8"),ctx);vm.runInContext(source,ctx);
 return {get,buttons:sizeButtons,timers};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function settle(){for(let i=0;i<8;i++)await tick();}
(async()=>{
 const first=session();await settle();
 assert.deepEqual(fetches,["free-catalog/manifest.json"],"Only the manifest loads on lobby open");
 first.get("category-list").children[0].click();await settle();
 assert.equal(fetches.length,2,"Only first shard loads when opening category");
 assert.equal(first.get("quiz").hidden,false);
 for(let i=0;i<5;i++){
  const buttons=first.get("choices").children;
  buttons[0].click();first.get("next").click();
 }
 assert.equal(first.get("result").hidden,false);
 assert.equal(JSON.parse(memory.get("vqFreeSeenV1:logic")).length,5);
 const newSession=session();await settle();
 newSession.get("category-list").children[0].click();await settle();
 assert.equal(fetches.filter(x=>x.includes("logic-")).length,2,"Reload does not fetch the whole category");
 const seen=JSON.parse(memory.get("vqFreeSeenV1:logic"));
 assert.equal(seen.length,10,"Reload preserves old five and appends different five");
 newSession.buttons[2].click();
 // 20-question new session eventually needs the next shard as unseen runs out.
 for(let i=0;i<5;i++){newSession.get("choices").children[0].click();newSession.get("next").click();}
 newSession.get("more").click();await settle();
 assert.equal(newSession.get("progress").textContent.startsWith("1/20"),true);
 assert.equal(fetches.filter(x=>x.includes("logic-")).length,3,
  "Only one extra shard loads when current 20-row shard cannot supply 20 fresh puzzles");
 assert.equal(new Set(JSON.parse(memory.get("vqFreeSeenV1:logic"))).size,30);
 console.log("PASS: persisted anonymous seen IDs survive browser reload; category loads only needed signed shards, not all 60.");
})().catch(err=>{console.error(err);process.exitCode=1;});
