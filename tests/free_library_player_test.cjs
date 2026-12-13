"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const crypto=require("node:crypto");
const {TextDecoder}=require("node:util");
const source=fs.readFileSync(require("node:path").join(__dirname,"../free-library-player.js"),"utf8");
const html=fs.readFileSync(require("node:path").join(__dirname,"../free-library.html"),"utf8");
class Node{
 constructor(id){this.id=id;this.children=[];this.dataset={};this.textContent="";this.hidden=false;this.disabled=false;this.style={};this.attrs={};this.listeners={};this.classList={add(){},toggle(){}};}
 addEventListener(type,fn){this.listeners[type]=fn;}
 click(){if(this.disabled)return;this.listeners.click?.();}
 append(...items){this.children.push(...items);}
 replaceChildren(...items){this.children=[...items];}
 setAttribute(key,val){this.attrs[key]=val;}
}
const ids=new Map();
const get=id=>ids.get(id)||(ids.set(id,new Node(id)),ids.get(id));
const roundButtons=[5,10,20].map(n=>{const x=get("round-"+n);x.dataset.count=String(n);return x;});
const doc={getElementById:get,createElement:tag=>new Node(tag),querySelectorAll:selector=>selector===".round-size"?roundButtons:[]};
const rows=Array.from({length:26},(_,i)=>({
 id:"logic-"+String(i).padStart(20,"0"),free_only:true,
 question:["Which option completes unique logic challenge "+i+"?",
           "独立逻辑题第"+i+"题的正确选择是哪个？",
           ["Choice A "+i+"|选项甲","Choice B "+i+"|选项乙",
            "Choice C "+i+"|选项丙","Choice D "+i+"|选项丁"],i%4]
}));
const pack=Buffer.from(JSON.stringify({schema_version:1,audience:"free",category:"logic",rows})+"\n");
const digest=crypto.createHash("sha256").update(pack).digest("hex");
const manifest={schema_version:1,status:"PUBLIC_ONLY_CATALOG_STAGE_NOT_DEPLOYED",
 audience:"free",contains_premium:false,contains_adult:false,publication_authorized:false,
 question_count:26,categories:{logic:{question_count:26,
 shards:[{name:"logic-0000.json",count:26,sha256:digest}]}}};
const metadata=Buffer.from(JSON.stringify(manifest));
let fetches=[],now=100000,active=new Map(),nextTimer=0,accountAllowed=false;
const context={
 VQPlayer:{require:()=>accountAllowed,begin(){},answer(){},end(){}},
 document:doc,TextDecoder,Math,Date:{now:()=>now},
 crypto:{subtle:{digest:async(algorithm,buffer)=>Uint8Array.from(crypto.createHash("sha256").update(Buffer.from(buffer)).digest()).buffer}},
 fetch:async path=>{fetches.push(path);const buffer=path==="free-catalog/manifest.json"?metadata:path==="free-catalog/logic-0000.json"?pack:null;return {ok:!!buffer,arrayBuffer:async()=>Uint8Array.from(buffer).buffer};},
 setInterval:fn=>{active.set(++nextTimer,fn);return nextTimer;},
 clearInterval:id=>active.delete(id),
};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
async function settle(){for(let i=0;i<5;i++)await flush();}
// Browser modules discover optional integrations on the window global.
context.window=context;
vm.createContext(context);vm.runInContext(fs.readFileSync(require("node:path").join(__dirname,"../free-round-selection.js"),"utf8"),context);vm.runInContext(source,context);
(async()=>{
 await settle();
 assert.deepEqual(fetches,["free-catalog/manifest.json"],"Opening lobby only downloads manifest");
 assert.equal(get("category-list").children.length,1);
 assert.equal(get("category-list").children[0].children[1].textContent.includes("26"),false,"Never reveal overall category inventory.");
 roundButtons[1].click();
 assert.equal(roundButtons[1].attrs["aria-pressed"],"true");
 get("category-list").children[0].click();await settle();
 assert.deepEqual(fetches,["free-catalog/manifest.json"],"An unverified account can browse categories but cannot start or fetch a playable shard");
 accountAllowed=true;
 get("category-list").children[0].click();await settle();
 assert.deepEqual(fetches,["free-catalog/manifest.json","free-catalog/logic-0000.json"]);
 assert.equal(get("quiz").hidden,false);
 assert.equal(get("progress").textContent.startsWith("1/10"),true);
 assert.equal(get("choices").children.length,4);
 const firstEnglish=get("question").textContent;
 get("language").click();
 assert.notEqual(get("question").textContent,firstEnglish,"Translate question without restarting");
 assert.equal(get("timer").textContent.includes("剩余时间"),true);
 get("choices").children[0].click();
 assert.equal(get("next").hidden,false);
 assert.equal(get("choices").children.every(button=>button.disabled),true);
 assert.equal(active.size,0,"Answer stops countdown");
 get("language").click();
 get("next").click();
 assert.equal(get("progress").textContent.startsWith("2/10"),true);
 assert.equal(active.size,1);
 // Expiry must grade only once and allow next question.
 now+=40000;
 for(const fn of [...active.values()])fn();
 assert.equal(get("next").hidden,false);
 assert.equal(active.size,0);
 get("next").click();
 assert.equal(get("progress").textContent.startsWith("3/10"),true);
 for(let i=3;i<=10;i++){
   now+=40000;
   for(const fn of [...active.values()])fn();
   assert.equal(get("next").hidden,false);
   get("next").click();
 }
 assert.equal(get("result").hidden,false);
 assert.equal(active.size,0);
 assert.match(get("score").textContent,/\/10/);
 get("language").click();
 assert.match(get("score").textContent,/本局成绩/);
 get("more").click();
 assert.equal(get("quiz").hidden,false);
 assert.equal(get("progress").textContent.startsWith("1/10"),true);
 get("back").click();
 assert.equal(active.size,0);
 roundButtons[2].click();
 assert.equal(get("category-list").children[0].children[1].textContent.includes("20"),false,"Round size selector must not be repeated as library stock.");
 get("category-list").children[0].click();await settle();
 assert.equal(get("progress").textContent.startsWith("1/20"),true);
 assert.equal(active.size,1);
 console.log("PASS: Free public library manifest on-demand, SHA verified shard, bilingual live quiz, 10/20 round modes, countdown expiry and replay.");
})().catch(err=>{console.error(err);process.exitCode=1;});
