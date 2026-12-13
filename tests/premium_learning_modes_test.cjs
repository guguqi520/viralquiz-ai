"use strict";
// Synthetic API responses only. These tests never access member data or payments.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"..");
async function settle(){for(let i=0;i<100;i++)await Promise.resolve();}
function fixture({mode="learn",locale="en",size=2,pauseGet=false,noHints=false,pauseAccount=false}={}){
 const elements=new Map(),calls=[],intervals=new Map(),events=new Map(),answers=[],ends=[];
 let intervalId=0,heldGet=null,deny=false,heldAccount=null;
 function element(tag="div"){
  const classes=new Set(),attrs=new Map();
  return {tag,textContent:"",children:[],disabled:false,dataset:{},
   classList:{add:value=>classes.add(value),remove:value=>classes.delete(value),contains:value=>classes.has(value)},
   setAttribute:(key,value)=>attrs.set(key,String(value)),getAttribute:key=>attrs.get(key)??null,
   replaceChildren(...children){this.children=children;this.textContent="";},
   append(...children){this.children.push(...children);},prepend(...children){this.children.unshift(...children);},
   querySelector(selector){return this.querySelectorAll(selector)[0]??null;},
   querySelectorAll(selector){return this.children.flatMap(child=>[
    ...((selector==="button.option"?child.tag==="button"&&child.className==="option":child.tag===selector)?[child]:[]),
    ...(child.querySelectorAll?.(selector)||[])
   ]);}
  };
 }
 const byId=id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id);};
 byId("courses").classList.add("hidden");
 const loc=new URL("https://playviralquiz.com/premium-library.html?lang="+locale+(mode?"&mode="+mode:""));
 const storage=new Map(),session=new Map([["viralquiz_auth_tab_session",JSON.stringify({token:"synthetic.jwt.signature"})]]);
 const q={question_en:"Synthetic puzzle",question_zh:"测试题目",options_en:["One","Two","Three","Four"],options_zh:["一","二","三","四"],hints_en:["English hint one","English hint two","English hint three"],hints_zh:["中文提示一","中文提示二","中文提示三"]};
 if(!["en","zh-CN"].includes(locale))Object.assign(q,{locale,question:locale+" question",options:["A","B","C","D"],hints:[locale+" hint one",locale+" hint two",locale+" hint three"]});
 if(noHints){delete q.hints;delete q.hints_en;delete q.hints_zh;}
 const box={
  document:{documentElement:{dataset:{}},getElementById:byId,createElement:element,querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}},
  location:loc,navigator:{language:locale},URL,URLSearchParams,Intl,AbortController,console,
  localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)},
  sessionStorage:{getItem:key=>session.get(key)??null,setItem:(key,value)=>session.set(key,value),removeItem:key=>session.delete(key)},
  setTimeout:()=>1,clearTimeout(){},setInterval:fn=>{const id=++intervalId;intervals.set(id,fn);return id;},clearInterval:id=>intervals.delete(id),
  addEventListener:(name,fn)=>{if(!events.has(name))events.set(name,[]);events.get(name).push(fn);},
  VQPlayer:{require:resume=>{if(pauseAccount){heldAccount=resume;return false;}return true;},begin(){},answer:(...args)=>answers.push(args),end:completed=>ends.push(completed)},
  fetch:async(_url,options)=>{
   const body=JSON.parse(options.body);calls.push(body);
   assert.equal(body.locale,locale);
   assert.equal(options.headers.Authorization,"Bearer synthetic.jwt.signature");
   if(deny)return {ok:false,status:403,json:async()=>({ok:false,reason:"membership_not_available"})};
   if(body.action==="get"&&pauseGet)await new Promise(resolve=>heldGet=resolve);
   const data=body.action==="list"?{ok:true,locale,question_ids:Array.from({length:size},(_,i)=>"gq-synthetic-"+i)}:
    body.action==="get"?{ok:true,question:q}:{ok:true,is_correct:true,locale,explanation:locale+" explanation",explanation_en:"English explanation",explanation_zh:"中文解析"};
   return {ok:true,status:200,json:async()=>data};
  }
 };
 box.window=box;box.globalThis=box;vm.createContext(box);
 for(const file of ["i18n.js","i18n-core.js","i18n-pages.js","premium-learning-copy.js","premium-adaptive-clock.js","premium-library.js"])
  vm.runInContext(fs.readFileSync(path.join(root,file),"utf8"),box,{filename:file});
 return {box,byId,calls,intervals,answers,ends,q,releaseGet:()=>heldGet?.(),resumeAccount:()=>{pauseAccount=false;heldAccount?.();},deny:()=>deny=true,
  fire:(name,detail={})=>(events.get(name)||[]).forEach(fn=>fn(detail))};
}
function textOf(node){return node.textContent+node.children.map(textOf).join(" ");}
const options=f=>f.byId("question").querySelectorAll("button.option");
const hintButton=f=>f.byId("hints").querySelector("button");
const nextButton=f=>f.byId("feedback").querySelector("button");
(async()=>{
 const f=fixture();await settle();
 assert.equal(f.intervals.size,0,"Learning mode never starts a countdown");
 assert.equal(f.byId("question").children[0].textContent,"No countdown");
 assert.equal(f.byId("mode-learn").getAttribute("aria-pressed"),"true");
 assert.equal(f.byId("mode-challenge").disabled,false);
 const actionsBefore=f.calls.length;
 f.byId("mode-challenge").onclick();await settle();
 assert.equal(f.calls.length,actionsBefore,"Mid-round mode change cannot fetch or reset a question");
 assert.equal(f.intervals.size,1);
 f.byId("mode-learn").onclick();
 assert.equal(f.intervals.size,0,"Returning to Learn pauses the same question");
 const firstHint=hintButton(f);firstHint.onclick();firstHint.onclick();
 assert.equal(f.byId("hints").querySelectorAll("li").length,1,"A stale duplicate hint click cannot reveal another step");
 assert.equal(f.byId("hints").querySelectorAll("li")[0].textContent,"English hint one");
 assert(!textOf(f.byId("hints")).includes("English hint two"));
 hintButton(f).onclick();hintButton(f).onclick();
 assert.equal(f.byId("hints").querySelectorAll("li").length,3);
 assert.equal(hintButton(f),null,"The ladder ends after the three supplied hints");
 const answer=options(f)[0];answer.onclick();answer.onclick();await settle();
 assert.equal(f.calls.filter(x=>x.action==="answer").length,1,"Duplicate answer clicks submit once");
 assert.equal(f.answers.length,1,"Round analytics counts one answer");
 assert.match(textOf(f.byId("progress")),/Score 1/);
 assert.match(textOf(f.byId("hints")),/Hints used: 3/);
 const next=nextButton(f);next.onclick();next.onclick();await settle();
 assert.equal(f.calls.filter(x=>x.action==="get").length,2,"A duplicate next click cannot skip a question");
 assert.equal(f.byId("hints").querySelectorAll("li").length,0,"Next puzzle starts with hidden hints");
 options(f)[0].onclick();await settle();nextButton(f).onclick();await settle();
 assert.match(textOf(f.byId("progress")),/2 \/ 2/);
 assert.match(textOf(f.byId("progress")),/1 solved without hints · 1 solved with hints · 3 hints used/);
 assert.match(textOf(f.byId("progress")),/this round only/);
 assert.equal(f.ends.filter(Boolean).length,1);
 assert.equal(f.byId("mode-challenge").disabled,false);
 f.byId("mode-challenge").onclick();nextButton(f).onclick();await settle();
 assert.equal(f.intervals.size,1,"Mode can change between rounds and starts the adaptive challenge clock");
 assert.match(textOf(f.byId("progress")),/Score 0/);
 assert.match(textOf(f.byId("hints")),/Hints used: 0/);

 for(const locale of ["en","zh-CN","es","pt-BR","ja","de","fr"]){
  const localized=fixture({locale,size:1});await settle();hintButton(localized).onclick();
  const expected=locale==="en"?"English hint one":locale==="zh-CN"?"中文提示一":locale+" hint one";
  assert.equal(localized.byId("hints").querySelector("li").textContent,expected);
  assert.equal(localized.intervals.size,0);
  options(localized)[0].onclick();await settle();nextButton(localized).onclick();await settle();
  assert.equal(localized.box.VQLocale.getMissing().length,0,"All dynamic labels exist for "+locale);
 }
 const absent=fixture({locale:"fr",noHints:true});await settle();
 assert.equal(hintButton(absent),null,"Missing localized hints are not replaced with another language");
 assert.equal(absent.byId("hints").querySelectorAll("li").length,0);

 const timed=fixture({mode:""});await settle();assert.equal(timed.intervals.size,1,"Default entry remains timed");
 hintButton(timed).onclick();
 assert.equal(timed.intervals.size,1,"Hints do not restart or stop the challenge clock");
 const tick=[...timed.intervals.values()][0];for(let i=0;i<46;i++)tick();
 assert.equal(timed.answers.length,1,"Timeout records once");
 assert.equal(timed.answers[0][1],true);
 assert.equal(timed.calls.filter(x=>x.action==="answer").length,0,"Timeout does not invent an answer submission");

 const expiry=fixture();await settle();hintButton(expiry).onclick();expiry.deny();options(expiry)[0].onclick();await settle();
 assert(expiry.byId("courses").classList.contains("hidden"));
 assert.equal(expiry.byId("question").children.length,0,"Denied answer clears private question content");
 assert.equal(expiry.byId("hints").children.length,0,"Denied answer clears private hint content");

 const cached=fixture();await settle();cached.fire("pagehide");
 assert.equal(cached.byId("question").children.length,0);
 assert.equal(cached.byId("hints").children.length,0);
 cached.deny();cached.fire("pageshow",{persisted:true});await settle();
 assert.equal(cached.calls.filter(x=>x.action==="list").length,2,"Restored page rechecks server membership");
 assert(cached.byId("courses").classList.contains("hidden"));

 const stale=fixture({pauseGet:true});await settle();stale.fire("pagehide");stale.releaseGet();await settle();
 assert.equal(stale.byId("question").children.length,0,"Late private response cannot restore a hidden page");
 assert.equal(stale.intervals.size,0);
 const delayedSignIn=fixture({pauseAccount:true});await settle();delayedSignIn.fire("pagehide");delayedSignIn.resumeAccount();await settle();
 assert.equal(delayedSignIn.calls.length,0,"A late sign-in callback cannot start a round on a hidden page");
 console.log("PASS: reversible learning/timed modes, three-step localized hints, final independent/support counts, duplicate controls, timeouts and cache/expiry gates.");
})().catch(error=>{console.error(error);process.exitCode=1;});
