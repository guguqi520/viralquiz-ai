"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),crypto=require("node:crypto");
const {TextDecoder}=require("node:util");
const read=name=>fs.readFileSync(path.join(__dirname,"../"+name+".js"),"utf8");
const html=fs.readFileSync(path.join(__dirname,"../free-library.html"),"utf8");
class Node{
 constructor(id){this.id=id;this.children=[];this.dataset={};this.textContent="";this.hidden=false;this.disabled=false;this.style={};this.attrs={};this.listeners={};const classes=new Set();this.classList={add:value=>classes.add(value),toggle:(value,on)=>on?classes.add(value):classes.delete(value),contains:value=>classes.has(value)};}
 addEventListener(type,fn){this.listeners[type]=fn;}
 click(){if(!this.disabled)this.listeners.click?.();}
 append(...items){this.children.push(...items);}
 replaceChildren(...items){this.children=[...items];}
 setAttribute(key,val){this.attrs[key]=String(val);}
 focus(){this.focused=true;}
}
const ids=new Map(),get=id=>ids.get(id)||(ids.set(id,new Node(id)),ids.get(id));
for(const id of ["quiz","result","exhausted","category-list","next"])get(id).hidden=true;
const roundButtons=[5,10,20].map(n=>{const x=get("round-"+n);x.dataset.count=String(n);return x;});
const doc={getElementById:get,createElement:tag=>new Node(tag),querySelectorAll:selector=>selector===".round-size"?roundButtons:[]};
const buffers={},rowCategories=new Map(),categories={};
for(const category of ["logic","trivia","visual","featured","ai"]){
 const rows=Array.from({length:category==="logic"?26:5},(_,i)=>{
  const id=category+"-"+crypto.createHash("sha256").update(category+":"+i).digest("hex").slice(0,20);
  rowCategories.set(id,category);
  return {id,free_only:true,question:["Which option completes unique "+category+" challenge "+i+"?","独立"+category+"题第"+i+"题的正确选择是哪个？",
   ["Choice A "+i+"|选项甲","Choice B "+i+"|选项乙","Choice C "+i+"|选项丙","Choice D "+i+"|选项丁"],i%4],
   explanation:{en:"Synthetic explanation for "+category+" "+i,"zh-CN":"合成解析 "+category+" "+i}};
 });
 const name=category+"-0000.json",bytes=Buffer.from(JSON.stringify({schema_version:1,audience:"free",category,rows})+"\n");
 buffers["free-catalog/"+name]=bytes;
 categories[category]={question_count:rows.length,shards:[{name,count:rows.length,sha256:crypto.createHash("sha256").update(bytes).digest("hex")}]};
}
buffers["free-catalog/manifest.json"]=Buffer.from(JSON.stringify({schema_version:1,status:"PUBLIC_ONLY_CATALOG_STAGE_NOT_DEPLOYED",audience:"free",contains_premium:false,contains_adult:false,publication_authorized:false,question_count:46,categories}));
const fetches=[],active=new Map(),events=new Map(),memory=new Map(),begins=[],answers=[];
let now=100000,nextTimer=0,accountAllowed=false,currentRef=null,reloads=0;
const context={
 VQPlayer:{identityScope:"fixture-account-a",require:()=>accountAllowed,begin:(...args)=>begins.push(args),answer:(...args)=>answers.push(args),end(){}},
 VQQuestionFeedback:{attach:(_host,options)=>{currentRef=options.questionRef;}},
 document:doc,TextDecoder,Math,Date:{now:()=>now},URLSearchParams,location:{search:"",reload:()=>reloads++},
 localStorage:{getItem:key=>memory.get(key)||null,setItem:(key,value)=>memory.set(key,String(value))},sessionStorage:{getItem:()=>null},
 addEventListener:(type,fn)=>{if(!events.has(type))events.set(type,new Set());events.get(type).add(fn);},
 crypto:{subtle:{digest:async(algorithm,buffer)=>{assert.equal(algorithm,"SHA-256");return Uint8Array.from(crypto.createHash("sha256").update(Buffer.from(buffer)).digest()).buffer;}}},
 fetch:async (url,options)=>{
  assert.match(url,/^free-catalog\/(?:manifest|(?:logic|trivia|visual|featured|ai)-\d{4})\.json$/,"No real service request is permitted");
  assert.equal(options.redirect,"error");assert.equal(options.cache,"no-cache");fetches.push(url);
  const buffer=buffers[url];return {ok:!!buffer,arrayBuffer:async()=>Uint8Array.from(buffer).buffer};
 },
 setInterval:fn=>{active.set(++nextTimer,fn);return nextTimer;},clearInterval:id=>active.delete(id)
};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
async function settle(){for(let i=0;i<8;i++)await flush();}
const categoryButton=category=>get("category-list").children.find(node=>node.attrs["data-category"]===category);
const seen=scope=>JSON.parse(memory.get("vqFreeSeenV2:"+scope)||"[]");
const dispatch=type=>{assert(events.has(type),"The live player registers the window event");for(const fn of events.get(type))fn({type});};
context.window=context;vm.createContext(context);
for(const name of ["free-exhaustion-copy","free-round-selection","free-question-history","daily-habit-api","free-library-player"]){
 assert(html.includes(name+".js"),name+" is a real page dependency");vm.runInContext(read(name),context,{filename:name+".js"});
}
(async()=>{
 await settle();
 assert.deepEqual(fetches,["free-catalog/manifest.json"],"Opening lobby only downloads the manifest");
 assert.deepEqual(get("category-list").children.map(node=>node.attrs["data-category"]),["logic","trivia","visual","featured","ai","mixed"]);
 assert.equal(categoryButton("logic").children[1].textContent.includes("26"),false,"Never reveal overall category inventory");
 roundButtons[1].click();assert.equal(roundButtons[1].attrs["aria-pressed"],"true");
 categoryButton("logic").click();await settle();
 assert.deepEqual(fetches,["free-catalog/manifest.json"],"An unverified account cannot start or fetch a playable shard");
 accountAllowed=true;categoryButton("logic").click();await settle();
 assert.deepEqual(fetches,["free-catalog/manifest.json","free-catalog/logic-0000.json"]);
 assert.equal(get("quiz").hidden,false);assert.equal(get("progress").textContent.startsWith("1/10"),true);assert.equal(get("choices").children.length,4);
 const firstReserved=new Set(seen("fixture-account-a"));assert.equal(firstReserved.size,10);
 assert.equal(get("feedback").textContent,"");assert(get("choices").children.every(button=>!button.classList.contains("correct")),"Answer markup is absent before answering");
 const firstEnglish=get("question").textContent,firstRef=currentRef;
 get("language").click();assert.notEqual(get("question").textContent,firstEnglish,"Translate the question without restarting");
 assert.equal(currentRef,firstRef);assert.equal(get("timer").textContent.includes("剩余时间"),true);
 get("choices").children[0].click();
 assert.equal(get("next").hidden,false);assert(get("choices").children.every(button=>button.disabled));
 assert.equal(get("choices").children.filter(button=>button.classList.contains("correct")).length,1);
 assert.match(get("feedback").textContent,/合成解析/);assert.equal(active.size,0,"Answer stops the countdown");
 get("language").click();get("next").click();
 assert.equal(get("progress").textContent.startsWith("2/10"),true);assert.equal(active.size,1);
 const beforeExpiry=answers.length;now+=40000;for(const fn of [...active.values()])fn();
 assert.equal(answers.length,beforeExpiry+1);assert.equal(get("next").hidden,false);assert.equal(active.size,0);
 get("next").click();assert.equal(get("progress").textContent.startsWith("3/10"),true);
 for(let i=3;i<=10;i++){now+=40000;for(const fn of [...active.values()])fn();assert.equal(get("next").hidden,false);get("next").click();}
 assert.equal(get("result").hidden,false);assert.equal(active.size,0);assert.match(get("score").textContent,/\/10/);
 get("language").click();assert.match(get("score").textContent,/本局成绩/);
 get("more").click();await settle();
 assert.equal(get("quiz").hidden,false);assert.equal(get("progress").textContent.startsWith("1/10"),true);
 assert(!firstReserved.has(context.VQFreeQuestionHistory.identity({id:currentRef})),"The next round cannot reopen a reserved question");
 const afterSecond=seen("fixture-account-a");assert.equal(new Set(afterSecond).size,20);assert([...firstReserved].every(id=>afterSecond.includes(id)),"New rounds preserve earlier history");
 get("back").click();assert.equal(active.size,0);
 roundButtons[2].click();
 assert.equal(categoryButton("logic").children[1].textContent.includes("20"),false,"Round size is not repeated as library stock");
 categoryButton("logic").click();await settle();
 assert.equal(get("progress").textContent.startsWith("1/6"),true,"The last six questions form a partial round instead of replaying old questions to fill twenty");
 assert.equal(active.size,1);assert.equal(new Set(seen("fixture-account-a")).size,26);
 const partial=new Set();for(let i=0;i<6;i++){assert(!partial.has(currentRef));assert(!afterSecond.includes(context.VQFreeQuestionHistory.identity({id:currentRef})),"The partial round contains only previously unseen questions");partial.add(currentRef);get("choices").children[0].click();get("next").click();}
 assert.equal(get("result").hidden,false);assert.match(get("score").textContent,/\/6/);
 const beforeExhaustion={fetches:fetches.length,begins:begins.length};
 get("more").click();await settle();
 assert.equal(get("exhausted").hidden,false);assert.equal(get("quiz").hidden,true);assert.equal(get("result").hidden,true);assert.equal(active.size,0);
 assert.equal(get("exhausted-title").textContent,context.VQFreeExhaustionCopy["zh-CN"].title);
 assert.equal(get("exhausted-note").textContent,context.VQFreeExhaustionCopy["zh-CN"].body);
 assert.equal(begins.length,beforeExhaustion.begins);assert.equal(fetches.length,beforeExhaustion.fetches);
 get("exhausted-check").click();assert.equal(reloads,1);assert.equal(seen("fixture-account-a").length,26,"Checking updates cannot clear history");
 get("exhausted-other").click();assert.equal(get("exhausted").hidden,true);assert.equal(get("page-heading").focused,true);
 // A fresh account may play a diverse mixed round without inheriting the former account's progress.
 context.VQPlayer.identityScope="fixture-account-b";dispatch("vq:native-session-changed");
 roundButtons[0].click();const mixedFetchStart=fetches.length;categoryButton("mixed").click();await settle();
 assert.equal(fetches.length-mixedFetchStart,5,"Mixed play loads one first shard from each available kind");
 assert.equal(get("progress").textContent.startsWith("1/5"),true);
 const mixedKinds=new Set();for(let i=0;i<5;i++){mixedKinds.add(rowCategories.get(currentRef));get("choices").children[0].click();get("next").click();}
 assert.deepEqual([...mixedKinds].sort(),["ai","featured","logic","trivia","visual"]);
 assert.equal(seen("fixture-account-b").length,5);assert.equal(seen("fixture-account-a").length,26);
 get("more").click();await settle();assert.equal(active.size,1);
 const staleButton=get("choices").children[0],beforeSwitchAnswers=answers.length;
 context.VQPlayer.identityScope="fixture-account-c";dispatch("vq:native-session-changed");
 assert.equal(get("quiz").hidden,true);assert.equal(get("result").hidden,true);assert.equal(active.size,0,"Changing account invalidates the active round and timer");
 staleButton.click();assert.equal(answers.length,beforeSwitchAnswers,"An old account's question cannot be answered after the switch");
 assert.equal(seen("fixture-account-c").length,0);assert.equal(seen("fixture-account-b").length,10);
 console.log("PASS: six categories, account gate, verified lazy shards, bilingual answer visibility, countdown, fresh partial rounds/exhaustion, balanced mixed play and account-change invalidation.");
})().catch(err=>{console.error(err);process.exitCode=1;});
