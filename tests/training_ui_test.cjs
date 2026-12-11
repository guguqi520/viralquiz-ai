"use strict";
// DOM fixture + authored public content + synthetic API. No live member writes.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const source=fs.readFileSync(path.resolve(__dirname,"../training.js"),"utf8");
const copyCatalog=require("../training-copy.js");
const clone=value=>structuredClone(value);
async function settle(){for(let i=0;i<80;i++)await Promise.resolve();}
function fixture({locale="en",signedIn=true,size=2,activeLocale=null,failAnswerOnce=false,independent=null,responseLocale=null,holdGet=false}={}){
 const calls=[],events=new Map(),contentLocales=[],messages=[],savedAnswers=new Map(),hintCounts=new Map(),holds=[];
 let deniedAction=null,forgetCount=0,uuid=0,failedAnswer=false;
 function element(tag="div"){
  const attributes=new Map(),handlers=new Map(),extraClasses=new Set();let ownText="";
  return {tag,children:[],disabled:false,hidden:false,checked:false,className:"",id:"",
   get textContent(){return ownText+this.children.map(x=>x.textContent).join(" ");},
   set textContent(text){ownText=String(text);this.children=[];},
   setAttribute(key,value){attributes.set(key,String(value));},getAttribute:key=>attributes.get(key)??null,
   classList:{add:value=>extraClasses.add(value),remove:value=>extraClasses.delete(value),contains:value=>extraClasses.has(value)},
   append(...items){this.children.push(...items);},
   replaceChildren(...items){ownText="";this.children=[...items];},
   addEventListener(name,fn){if(!handlers.has(name))handlers.set(name,[]);handlers.get(name).push(fn);},
   click(){if(this.disabled||this.hidden)return;let result;for(const fn of handlers.get("click")||[])result=fn({target:this});return result;},
   focus(){},scrollIntoView(){},
   querySelectorAll(selector){return this.children.flatMap(child=>[...(matches(child,selector)?[child]:[]),...child.querySelectorAll(selector)]);},
   querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  };
 }
 function matches(node,selector){return selector.startsWith("#")?node.id===selector.slice(1):selector.startsWith(".")?node.className.split(" ").includes(selector.slice(1)):node.tag===selector;}
 const body=element("body");
 for(const id of ["training-status","training-access","training-progress","training-next","training-tracks","training-workspace","training-reset","refresh-progress","clear-training"]){
  const node=element(["refresh-progress","clear-training"].includes(id)?"button":"section");node.id=id;if(id==="training-workspace")node.hidden=true;body.append(node);
 }
 const byId=id=>body.querySelector("#"+id);
 const location=new URL("https://playviralquiz.com/premium-curriculum.html?lang="+locale);
 function translated(key,vars={}){return locale+":"+key+Object.entries(vars).map(([k,v])=>" "+k+"="+v).join("");}
 function track(id,code){if(!["logic","numbers"].includes(id))return null;return {id,title:code+" "+id+" track",description:code+" strategy",lessonIds:[id+"-one"]};}
 let currentSession=activeLocale?{id:"session-active",track:"logic",mode:"learn",locale:activeLocale,question_ids:Array.from({length:size},(_,i)=>"q"+i),answered_count:0}:null;
 const stats=()=>({ok:true,totals:{completed_sessions:1},tracks:["logic","numbers"].map(id=>({id,independent_correct:2,independent_attempts:4,due_count:1,available_count:20,fresh_count:15})),active_session:currentSession?clone(currentSession):null});
 const api={hasSession:()=>signedIn,forget:()=>forgetCount++,request:async(action,params={})=>{
  calls.push({action,params:clone(params)});
  if(action===deniedAction)throw Object.assign(new Error("entitlement_not_available"),{status:403});
  if(action==="overview")return stats();
  if(action==="start"){
   currentSession={id:"session-"+uuid,track:params.track,mode:params.mode,locale:params.locale,question_ids:Array.from({length:size},(_,i)=>"q"+i),answered_count:0};
   return {ok:true,session:clone(currentSession)};
  }
  if(action==="get"){
   const saved=savedAnswers.get(params.question_id),hints=hintCounts.get(params.question_id)||0;
   const data={ok:true,session:clone(currentSession),question:{question_id:params.question_id,locale:responseLocale||currentSession.locale,question:"PRIVATE_QUESTION_"+currentSession.locale+"_"+params.question_id,options:["Private A","Private B","Private C","Private D"]},hints_used:hints,can_hint:true,revealed_hints:Array.from({length:hints},(_,i)=>"PRIVATE_HINT_"+(i+1)),...(saved?{answer:clone(saved)}:{})};
   if(holdGet)await new Promise(resolve=>holds.push(resolve));
   return data;
  }
  if(action==="hint"){
   const count=(hintCounts.get(params.question_id)||0)+1;hintCounts.set(params.question_id,count);
   return {ok:true,hints_used:count,hint:"PRIVATE_HINT_"+count};
  }
  if(action==="answer"){
   currentSession.answered_count++;
   if(currentSession.answered_count>=size)currentSession.completed_at="2026-12-11T01:00:00Z";
   const grade={ok:true,is_correct:true,correct_index:2,explanation:"PRIVATE_EXPLANATION",independent:independent??(!(hintCounts.get(params.question_id)||0)&&params.confidence==="sure"),session:clone(currentSession)};
   savedAnswers.set(params.question_id,clone(grade));
   if(failAnswerOnce&&!failedAnswer){failedAnswer=true;throw new Error("network_connection_lost");}
   return grade;
  }
  if(action==="reset")return {ok:true};
  throw new Error("Unexpected synthetic action: "+action);
 }};
 const box={
  document:{createElement:element,getElementById:byId,body},location,
  history:{replaceState(_state,_unused,url){location.href=url;}},URL,URLSearchParams,Date,Intl,console,
  crypto:{randomUUID:()=>"00000000-0000-4000-8000-"+String(++uuid).padStart(12,"0")},
  addEventListener:(name,fn)=>{if(!events.has(name))events.set(name,[]);events.get(name).push(fn);},
  localStorage:{getItem(){throw Error("UI must not read a local progress cache");},setItem(){throw Error("UI must not store progress");}},
  sessionStorage:{getItem(){throw Error("Only the API transport handles credentials");},setItem(){throw Error("UI must not store progress");}},
  VQTrainingAPI:api,
  VQLocale:{get:()=>locale,set:code=>{location.searchParams.set("lang",code);return true;},message:(key,vars)=>{
   assert.equal(typeof copyCatalog[locale]?.[key.replace(/^training\./,"")],"string","Missing authored copy: "+locale+" "+key);
   messages.push({key,locale});return translated(key,vars);
  },withLocale:href=>{const url=new URL(href,location.href);url.searchParams.set("lang",locale);return url.href;}},
  VQTrainingContent:{
   getTracks:code=>{contentLocales.push(code);return [track("logic",code),track("numbers",code)];},
   getTrack:(id,code)=>{contentLocales.push(code);return track(id,code);},
   getLessons:(id,code)=>{contentLocales.push(code);return [{id:id+"-one",title:code+" public method",method:"PUBLIC_METHOD",example:"PUBLIC_WORKED_EXAMPLE",steps:["PUBLIC_STEP_1","PUBLIC_STEP_2"],demo:{question:"PUBLIC_DEMO",options:["Public A","Public B","Public C","Public D"],correctIndex:1,explanation:"PUBLIC_EXPLANATION"},commonMistake:"PUBLIC_MISTAKE",takeaway:"PUBLIC_TAKEAWAY"}];}
  }
 };
 box.window=box;vm.createContext(box);vm.runInContext(source,box,{filename:"training.js"});
 const findButton=(key,container=body)=>container.querySelectorAll("button").find(button=>button.textContent===translated("training."+key))||null;
 return {box,body,byId,calls,contentLocales,messages,findButton,translated,forgetCount:()=>forgetCount,
  deny:action=>deniedAction=action,release:()=>{holdGet=false;for(const resolve of holds.splice(0))resolve();},
  fire:(name,event={})=>{for(const fn of events.get(name)||[])fn(event);}};
}
async function openTrack(f,id="logic"){
 const card=f.byId("training-tracks").children.find(item=>item.textContent.includes(" "+id+" track"));
 assert(card,"Expected public track "+id);await card.querySelector("button").click();await settle();
}
async function start(f,mode="practice",id="logic"){
 await openTrack(f,id);const control=f.findButton(mode,f.byId("training-workspace"));assert(control&&!control.disabled,"Expected available mode "+mode);control.click();await settle();
}
const results=[];
async function test(name,fn){try{await fn();results.push({name,ok:true});console.log("PASS: "+name);}catch(error){results.push({name,ok:false});console.error("FAIL: "+name+"\n"+error.stack);}}
(async()=>{
 await test("Authored training copy covers all seven languages with matching placeholders",async()=>{
  const locales=["en","zh-CN","es","pt-BR","ja","de","fr"],keys=Object.keys(copyCatalog.en).sort();
  assert.deepEqual(Object.keys(copyCatalog).sort(),[...locales].sort());
  const placeholders=value=>[...new Set(value.match(/\{[A-Za-z0-9_]+\}/g)||[])].sort();
  for(const code of locales){
   assert.deepEqual(Object.keys(copyCatalog[code]).sort(),keys,code+" must cover every message");
   for(const key of keys){
    assert.equal(typeof copyCatalog[code][key],"string");assert(copyCatalog[code][key].trim(),code+" "+key+" must not be blank");
    assert.deepEqual(placeholders(copyCatalog[code][key]),placeholders(copyCatalog.en[key]),code+" "+key+" must preserve substitution values");
   }
  }
  for(const file of ["premium-curriculum.html","plans.html","member-login.html","privacy.html"]){
   const html=fs.readFileSync(path.resolve(__dirname,"..",file),"utf8");
   for(const match of html.matchAll(/data-i18n(?:-[a-z-]+)?=["']training\.([A-Za-z0-9_]+)["']/g))
    assert(keys.includes(match[1]),file+" references missing copy: "+match[1]);
  }
 });
 await test("Public teaching and example answers never write practice progress",async()=>{
  const f=fixture({signedIn:false});await settle();await openTrack(f);
  assert.match(f.byId("training-workspace").textContent,/PUBLIC_WORKED_EXAMPLE/);
  const answers=f.byId("training-workspace").querySelector(".lesson-check").querySelector(".answers");
  answers.children[1].click();answers.children[0].click();
  assert.match(f.byId("training-workspace").textContent,/PUBLIC_EXPLANATION/);
  assert.equal(f.byId("training-workspace").querySelector(".lesson-check").querySelector(".feedback").children.length,3,"Duplicate preview clicks do not duplicate feedback");
  assert.equal(f.calls.length,0,"Public example does not call the training service");
  f.findButton("practice",f.byId("training-workspace")).click();await settle();
  assert.equal(f.calls.length,0,"Anonymous member practice requires sign-in first");
 });
 await test("Member start sends selected track, mode and shared locale",async()=>{
  const f=fixture({locale:"fr"});await settle();await start(f,"practice","numbers");
  const call=f.calls.find(x=>x.action==="start");
  assert.equal(call.params.track,"numbers");assert.equal(call.params.mode,"learn");assert.equal(call.params.locale,"fr");assert.match(call.params.request_id,/^[0-9a-f-]{36}$/);
  assert.equal(f.calls.filter(x=>x.action==="get").length,1);
  assert.match(f.byId("training-workspace").textContent,/PRIVATE_QUESTION_fr_q0/);
  assert(f.contentLocales.every(code=>code==="fr"),"All public content uses the shared selected locale");
 });
 await test("One-question review displays its actual length and completes once",async()=>{
  const f=fixture({size:1});await settle();await start(f,"review");
  assert.equal(f.calls.find(x=>x.action==="start").params.mode,"review");
  assert.match(f.byId("training-workspace").textContent,/questionCount current=1 total=1/);
  await f.byId("training-options").children[2].click();await settle();
  assert(f.findButton("finish",f.byId("training-feedback")));assert.equal(f.findButton("nextQuestion",f.byId("training-feedback")),null);
  await f.findButton("finish",f.byId("training-feedback")).click();await settle();
  assert.match(f.byId("training-workspace").textContent,/training.roundComplete/);
  assert.equal(f.calls.filter(x=>x.action==="get").length,1);assert.equal(f.calls.filter(x=>x.action==="answer").length,1);
 });
 await test("Hint use and uncertainty are sent once; result trusts server independence",async()=>{
  const f=fixture({independent:false});await settle();await start(f);
  const hint=f.byId("training-hint-button");hint.click();hint.click();await settle();
  const hintCalls=f.calls.filter(x=>x.action==="hint");assert.equal(hintCalls.length,1);assert.equal(hintCalls[0].params.hint_index,1);
  assert.match(f.byId("training-hints").textContent,/PRIVATE_HINT_1/);
  f.byId("training-unsure").checked=true;
  const answer=f.byId("training-options").children[2];answer.click();answer.click();await settle();
  const answerCalls=f.calls.filter(x=>x.action==="answer");assert.equal(answerCalls.length,1);assert.equal(answerCalls[0].params.confidence,"unsure");assert.equal(answerCalls[0].params.selected_index,2);
  assert.equal(Object.hasOwn(answerCalls[0].params,"independent"),false,"Client cannot declare its own independent success");
  assert.match(f.byId("training-feedback").textContent,/training.supportedNote/);
  assert.equal(f.byId("training-hint-button").hidden,true);
  const independent=fixture({independent:true});await settle();await start(independent);await independent.byId("training-options").children[2].click();await settle();
  assert.match(independent.byId("training-feedback").textContent,/training.independentNote/);
 });
 await test("A lost answer response recovers the persisted grade without resubmitting",async()=>{
  const f=fixture({failAnswerOnce:true});await settle();await start(f);
  await f.byId("training-options").children[2].click();await settle();
  const reload=f.findButton("reloadSaved",f.byId("training-workspace"));assert(reload,"Connection recovery must read saved state");
  await reload.click();await settle();
  assert.match(f.byId("training-feedback").textContent,/PRIVATE_EXPLANATION/);
  assert(f.byId("training-options").children.every(button=>button.disabled));
  assert.equal(f.calls.filter(x=>x.action==="answer").length,1,"Recovery must not replay the answer write");
  assert.equal(f.calls.filter(x=>x.action==="get").length,2);
 });
 await test("Checkpoint never offers a hint even if a synthetic get says hints are available",async()=>{
  const f=fixture();await settle();await start(f,"checkpoint");
  assert.equal(f.calls.find(x=>x.action==="start").params.mode,"checkpoint");
  assert.equal(f.byId("training-hint-button"),null);
  assert.equal(f.calls.filter(x=>x.action==="hint").length,0);
 });
 await test("Denied membership removes private question, hint, grade and progress text",async()=>{
  const f=fixture();await settle();await start(f);await f.byId("training-hint-button").click();await settle();
  assert.match(f.body.textContent,/PRIVATE_HINT/);f.deny("answer");await f.byId("training-options").children[2].click();await settle();
  assert.equal(f.byId("training-workspace").hidden,true);
  assert(!f.body.textContent.includes("PRIVATE_"));
  assert.equal(f.byId("training-progress").children.length,0);
  assert.match(f.byId("training-access").textContent,/training.memberNeeded/);
 });
 await test("Pagehide suppresses a late private response; cached return rechecks access",async()=>{
  const f=fixture({holdGet:true});await settle();await start(f);
  assert.equal(f.calls.filter(x=>x.action==="get").length,1);
  f.fire("pagehide");f.release();await settle();
  assert.equal(f.forgetCount(),1);assert(!f.body.textContent.includes("PRIVATE_"));assert.equal(f.byId("training-workspace").hidden,true);
  f.deny("overview");f.fire("pageshow",{persisted:true});await settle();
  assert.equal(f.calls.filter(x=>x.action==="overview").length,2);assert(!f.body.textContent.includes("PRIVATE_"));
 });
 await test("Wrong-language private questions remain hidden and do not accept answers",async()=>{
  const f=fixture({locale:"ja",responseLocale:"en"});await settle();await start(f);
  assert(!f.body.textContent.includes("PRIVATE_QUESTION"));assert.equal(f.byId("training-options"),null);assert.equal(f.calls.filter(x=>x.action==="answer").length,0);
 });
 await test("Ordinary sign-in links retain current locale",async()=>{
  const f=fixture({signedIn:false,locale:"de"});await settle();
  const signIn=f.byId("training-access").querySelectorAll("a").find(a=>a.href.includes("member-login"));
  assert.equal(new URL(signIn.href).searchParams.get("lang"),"de");
 });
 await test("Resume deliberately switches to the unfinished session's language",async()=>{
  const f=fixture({locale:"fr",activeLocale:"en"});await settle();
  const resume=f.byId("training-next").querySelector("a");
  if(resume)assert.equal(new URL(resume.href).searchParams.get("lang"),"en","The current locale must not overwrite the saved session locale");
  else{
   const control=f.findButton("resume",f.byId("training-next"));assert(control,"The saved session must offer a resume action");await control.click();await settle();
   assert.equal(f.box.location.searchParams.get("lang"),"en","Resume must switch to the saved session language");
  }
  const returned=fixture({locale:"en",activeLocale:"en"});await settle();
  const normalResume=returned.findButton("resume",returned.byId("training-next"));assert(normalResume);await normalResume.click();await settle();
  assert.equal(returned.calls.filter(call=>call.action==="start").length,0,"Returning in the saved language resumes instead of replacing the session");
  assert.equal(returned.calls.find(call=>call.action==="get").params.session_id,"session-active");
  assert.match(returned.byId("training-workspace").textContent,/PRIVATE_QUESTION_en_q0/);
 });
 if(results.some(result=>!result.ok))process.exitCode=1;
 else console.log("PASS: all training UI scenarios use synthetic content and service responses.");
})().catch(error=>{console.error(error);process.exitCode=1;});
