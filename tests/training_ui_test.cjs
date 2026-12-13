"use strict";
// DOM fixture + authored public content + synthetic API. No live member writes.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const source=fs.readFileSync(path.resolve(__dirname,"../training.js"),"utf8");
const copyCatalog=require("../training-copy.js");
const clone=value=>structuredClone(value);
async function settle(){for(let i=0;i<80;i++)await Promise.resolve();}
function fixture({locale="en",signedIn=true,size=2,activeLocale=null,failAnswerOnce=false,independent=null,responseLocale=null,holdGet=false,graded=false,urlParams="",unitOverrides={},activeUnit=null,ignoreUnit=false,failCompletedOverviewOnce=false,practiceEnabled=false,practiceFresh=5,practiceSize=5,activeMode="learn",ignorePracticeMode=false,failPracticeStart=false,includeSelectedIndex=true,unitLocalization=false,overviewLocale=undefined}={}){
 const calls=[],events=new Map(),contentLocales=[],messages=[],savedAnswers=new Map(),hintCounts=new Map(),holds=[],feedbackContexts=[];
 const localePreference={mode:"system",locale:null};
 let deniedAction=null,deniedReason="entitlement_not_available",deniedStatus=403,forgetCount=0,uuid=0,failedAnswer=false,failedCompletedOverview=false,completedSessions=1,holdOverview=false;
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
 const location=new URL("https://playviralquiz.com/premium-curriculum.html?lang="+locale+(urlParams?"&"+urlParams:""));
 function translated(key,vars={}){return locale+":"+key+Object.entries(vars).map(([k,v])=>" "+k+"="+v).join("");}
 const trackIds=graded?["logic","numbers","patterns","probability","planning","words"]:["logic","numbers"];
 const courseUnits=[
  ["logic-ordering","logic",1,"logic-order"],["logic-exclusion","logic",2,"logic-exclusion"],["logic-case-table","logic",3,"logic-case-table"],
  ["numbers-decomposition","numbers",1,"numbers-split"],["numbers-compensation","numbers",2,"numbers-compensation"],["numbers-cycles","numbers",3,"numbers-cycle"],
  ["patterns-differences","patterns",1,"patterns-gaps"],["patterns-interleaving","patterns",2,"patterns-alternate"],["patterns-rule-check","patterns",3,"patterns-rules"],
  ["probability-counting","probability",1,"probability-outcomes"],["probability-complement","probability",2,"probability-complement"],["probability-two-draws","probability",3,"probability-without-replacement"],
  ["planning-routes","planning",1,"planning-routes"],["planning-states","planning",2,"planning-states"],["planning-scheduling","planning",3,"planning-scheduling"],
  ["words-relations","words",1,"words-analogy"],["words-quantifiers","words",2,"words-qualifiers"],["words-conditionals","words",3,"words-conditionals"]
 ].map(([id,trackId,sequence,lessonId])=>({id,trackId,sequence,lessonId,practiceLocales:["en","zh-CN"]}));
 function localizedUnit(item,code){return item?{...clone(item),title:code+" "+item.id,description:code+" unit method"}:null;}
 function track(id,code){if(!trackIds.includes(id))return null;return {id,title:code+" "+id+" track",description:code+" strategy",lessonIds:[id+"-one"]};}
 function lesson(id,code){return {id,title:code+" public method "+id,method:"PUBLIC_METHOD",example:"PUBLIC_WORKED_EXAMPLE",steps:["PUBLIC_STEP_1","PUBLIC_STEP_2"],demo:{question:"PUBLIC_DEMO",options:["Public A","Public B","Public C","Public D"],correctIndex:1,explanation:"PUBLIC_EXPLANATION"},commonMistake:"PUBLIC_MISTAKE",takeaway:"PUBLIC_TAKEAWAY"};}
 const unitStats=id=>({id,guided_count:5,checkpoint_count:5,guided_fresh_count:5,checkpoint_fresh_count:5,due_count:0,guided_completed:false,checkpoint_completed:false,completed:false,last_guided:null,last_checkpoint:null,first_checkpoint:null,...(practiceEnabled?{practice_available:true,practice_fresh_available:practiceFresh>0,last_practice:null}:{}),...(unitLocalization?{locales:["en","zh-CN"],guided_locales:["en","zh-CN"],checkpoint_locales:["en","zh-CN"],practice_locales:practiceEnabled?["en","zh-CN"]:[],available_in_locale:["en","zh-CN"].includes(locale),guided_available:["en","zh-CN"].includes(locale),checkpoint_available:["en","zh-CN"].includes(locale),practice_available:practiceEnabled&&["en","zh-CN"].includes(locale),practice_available_count:practiceEnabled?10:0}:{}),...clone(unitOverrides[id]||{})});
 let currentSession=activeLocale?{id:"session-active",track:"logic",mode:activeMode,locale:activeLocale,question_ids:Array.from({length:size},(_,i)=>"q"+i),answered_count:0,unit_id:activeUnit,fresh_count:0,repeat_count:size}:null;
 const stats=()=>({ok:true,locale:overviewLocale===undefined?locale:overviewLocale,totals:{completed_sessions:completedSessions},tracks:trackIds.map(id=>({id,independent_correct:2,independent_attempts:4,due_count:1,available_count:20,fresh_count:15})),active_session:currentSession?clone(currentSession):null,...((practiceEnabled||unitLocalization)?{capabilities:{unit_practice:practiceEnabled,unit_localization:unitLocalization}}:{}),...(graded?{units:courseUnits.map(item=>unitStats(item.id))}:{})});
 const api={hasSession:()=>signedIn,forget:()=>forgetCount++,request:async(action,params={})=>{
  calls.push({action,params:clone(params)});
  if(action===deniedAction)throw Object.assign(new Error(deniedReason),{status:deniedStatus});
  if(action==="overview"){
   const snapshot=stats();if(holdOverview)await new Promise(resolve=>holds.push(resolve));
   if(failCompletedOverviewOnce&&!failedCompletedOverview&&currentSession?.completed_at){failedCompletedOverview=true;throw new Error("network_connection_lost");}
   return snapshot;
  }
  if(action==="start"){
   if(params.mode==="practice"&&failPracticeStart)throw Object.assign(new Error("practice_content_unavailable"),{status:409});
   const unit=!!params.unit_id&&!ignoreUnit,roundSize=params.mode==="practice"?practiceSize:unit&&params.mode!=="review"?5:size;
   const fresh=unit?(params.mode==="review"?0:params.mode==="practice"?practiceFresh:unitStats(params.unit_id)[params.mode==="learn"?"guided_fresh_count":"checkpoint_fresh_count"]):roundSize;
   currentSession={id:"session-"+uuid,track:params.track,mode:params.mode==="practice"&&ignorePracticeMode?"learn":params.mode,locale:params.locale,question_ids:Array.from({length:roundSize},(_,i)=>"q"+i),answered_count:0,unit_id:unit?params.unit_id:null,fresh_count:fresh,repeat_count:roundSize-fresh};
   return {ok:true,session:clone(currentSession)};
  }
  if(action==="get"){
   const key=params.session_id+":"+params.question_id,saved=savedAnswers.get(key),hints=hintCounts.get(key)||0;
   const data={ok:true,session:clone(currentSession),question:{question_id:params.question_id,locale:responseLocale||currentSession.locale,question:"PRIVATE_QUESTION_"+currentSession.locale+"_"+params.question_id,options:["Private A","Private B","Private C","Private D"]},hints_used:hints,can_hint:true,first_exposure:currentSession.question_ids.indexOf(params.question_id)<currentSession.fresh_count,revealed_hints:Array.from({length:hints},(_,i)=>"PRIVATE_HINT_"+(i+1)),...(saved?{answer:clone(saved)}:{})};
   if(holdGet)await new Promise(resolve=>holds.push(resolve));
   return data;
  }
  if(action==="hint"){
   const key=params.session_id+":"+params.question_id,count=(hintCounts.get(key)||0)+1;hintCounts.set(key,count);
   return {ok:true,hints_used:count,hint:"PRIVATE_HINT_"+count};
  }
  if(action==="answer"){
   const key=params.session_id+":"+params.question_id;
   currentSession.answered_count++;
   if(currentSession.answered_count>=currentSession.question_ids.length)currentSession.completed_at="2026-12-11T01:00:00Z";
   const grade={ok:true,is_correct:params.selected_index===2,correct_index:2,explanation:"PRIVATE_EXPLANATION",independent:independent??(!(hintCounts.get(key)||0)&&params.confidence==="sure"),session:clone(currentSession),...(includeSelectedIndex?{selected_index:params.selected_index}:{})};
   savedAnswers.set(key,clone(grade));
   if(failAnswerOnce&&!failedAnswer){failedAnswer=true;throw new Error("network_connection_lost");}
   return grade;
  }
  if(action==="reset"){currentSession=null;completedSessions=0;savedAnswers.clear();hintCounts.clear();return {ok:true};}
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
  VQQuestionFeedback:{attach:(_container,context)=>feedbackContexts.push(clone(context))},
  VQLocale:{get:()=>locale,getPreference:()=>({...localePreference}),set:code=>{Object.assign(localePreference,{mode:"manual",locale:code});location.searchParams.set("lang",code);return true;},setPageLocale:code=>{location.searchParams.set("lang",code);return true;},message:(key,vars)=>{
   assert.equal(typeof copyCatalog[locale]?.[key.replace(/^training\./,"")],"string","Missing authored copy: "+locale+" "+key);
   messages.push({key,locale});return translated(key,vars);
  },withLocale:href=>{const url=new URL(href,location.href);url.searchParams.set("lang",locale);return url.href;}},
  VQTrainingContent:{
   getTracks:code=>{contentLocales.push(code);return trackIds.map(id=>track(id,code));},
   getTrack:(id,code)=>{contentLocales.push(code);return track(id,code);},
   getLessons:(id,code)=>{contentLocales.push(code);return [lesson(id+"-one",code)];},
   getLesson:(id,code)=>{contentLocales.push(code);return lesson(id,code);},
   getUnits:(id,code)=>{contentLocales.push(code);return graded?courseUnits.filter(item=>item.trackId===id).map(item=>localizedUnit(item,code)):[];},
   getUnit:(id,code)=>{contentLocales.push(code);return graded?localizedUnit(courseUnits.find(item=>item.id===id),code):null;}
  }
 };
 box.window=box;vm.createContext(box);vm.runInContext(source,box,{filename:"training.js"});
 const findButton=(key,container=body)=>container.querySelectorAll("button").find(button=>button.textContent===translated("training."+key))||null;
 return {box,body,byId,calls,contentLocales,messages,feedbackContexts,findButton,translated,forgetCount:()=>forgetCount,
  setLocale:code=>{locale=code;},
  updateUnit:(id,values)=>{unitOverrides[id]={...(unitOverrides[id]||{}),...clone(values)};},
  deny:(action,reason="entitlement_not_available",status=403)=>{deniedAction=action;deniedReason=reason;deniedStatus=status;},holdOverview:()=>{holdOverview=true;},release:()=>{holdGet=false;holdOverview=false;for(const resolve of holds.splice(0))resolve();},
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
 await test("Wrong answers identify the selected option and the correct option in all seven languages",async()=>{
  for(const locale of ["en","zh-CN","es","pt-BR","ja","de","fr"]){
   const f=fixture({locale});await settle();await start(f);
   await f.byId("training-options").children[0].click();await settle();
   const options=f.byId("training-options").children;
   assert(options[0].classList.contains("incorrect"),"Selected A must be marked wrong");
   assert(!options[0].classList.contains("correct"));
   assert.equal(options[0].querySelector(".answer-label").textContent,f.translated("training.yourAnswer"));
   assert(options[2].classList.contains("correct"),"Correct C must remain distinct from selected A");
   assert(!options[2].classList.contains("incorrect"));
   assert.equal(options[2].querySelector(".answer-label").textContent,f.translated("training.correctAnswer"));
   assert.equal(options[1].querySelector(".answer-label"),null);assert.equal(options[3].querySelector(".answer-label"),null);
   assert(options.every(option=>option.disabled));
   assert.equal(f.byId("training-feedback").querySelector("strong").textContent,f.translated("training.notQuite"));
   assert.equal(f.calls.filter(call=>call.action==="answer").length,1);
  }
 });
 await test("A correct selection has both text labels and no wrong-answer marker",async()=>{
  const f=fixture();await settle();await start(f);
  await f.byId("training-options").children[2].click();await settle();
  const options=f.byId("training-options").children;
  assert.deepEqual(options[2].querySelectorAll(".answer-label").map(label=>label.textContent),
   [f.translated("training.yourAnswer"),f.translated("training.correctAnswer")]);
  assert(options[2].classList.contains("correct"));assert(!options.some(option=>option.classList.contains("incorrect")));
  assert.equal(f.byId("training-feedback").querySelector("strong").textContent,f.translated("training.correct"));
 });
 await test("Reloading a saved wrong answer restores its selected option without another submission",async()=>{
  const f=fixture({failAnswerOnce:true});await settle();await start(f);
  await f.byId("training-options").children[0].click();await settle();
  await f.findButton("reloadSaved",f.byId("training-workspace")).click();await settle();
  const options=f.byId("training-options").children;
  assert(options[0].classList.contains("incorrect"));assert(options[2].classList.contains("correct"));
  assert.equal(options[0].querySelector(".answer-label").textContent,f.translated("training.yourAnswer"));
  assert.equal(options[2].querySelector(".answer-label").textContent,f.translated("training.correctAnswer"));
  assert.equal(f.byId("training-feedback").querySelector("strong").textContent,f.translated("training.notQuite"));
  assert.equal(f.calls.filter(call=>call.action==="answer").length,1);
  assert.equal(f.calls.filter(call=>call.action==="get").length,2);
 });
 await test("Old responses use only the immediate submitted selection; saved reads never guess it",async()=>{
  const immediate=fixture({includeSelectedIndex:false});await settle();await start(immediate);
  await immediate.byId("training-options").children[0].click();await settle();
  const selected=immediate.byId("training-options").children[0];
  assert(selected.classList.contains("incorrect"));
  assert.equal(selected.querySelector(".answer-label").textContent,immediate.translated("training.yourAnswer"));
  const recovered=fixture({includeSelectedIndex:false,failAnswerOnce:true});await settle();await start(recovered);
  await recovered.byId("training-options").children[0].click();await settle();
  await recovered.findButton("reloadSaved",recovered.byId("training-workspace")).click();await settle();
  const options=recovered.byId("training-options").children;
  assert(options[2].classList.contains("correct"));assert(!options.some(option=>option.classList.contains("incorrect")));
  assert.deepEqual(recovered.byId("training-options").querySelectorAll(".answer-label").map(label=>label.textContent),
   [recovered.translated("training.correctAnswer")],"A saved incorrect grade alone cannot identify the selected option");
  assert.equal(recovered.calls.filter(call=>call.action==="answer").length,1);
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
 await test("Signed-in nonmembers see one membership notice and only the localized plans link",async()=>{
  for(const locale of ["en","zh-CN","es","pt-BR","ja","de","fr"]){
   const f=fixture({locale});await settle();f.deny("overview");await f.byId("refresh-progress").click();await settle();
   const access=f.byId("training-access"),paragraphs=access.querySelectorAll("p"),links=access.querySelectorAll("a");
   assert.equal(paragraphs.length,1);assert.equal(paragraphs[0].textContent,f.translated("training.memberNeeded"));
   assert.equal(paragraphs[0].getAttribute("role"),"status");assert.equal(f.byId("training-status").textContent,"");
   assert.equal(links.length,1);assert.equal(new URL(links[0].href).pathname,"/plans.html");
   assert.equal(new URL(links[0].href).searchParams.get("lang"),locale);
   assert.equal(f.byId("training-workspace").hidden,true);assert.equal(f.byId("training-options"),null);
   assert(!f.body.textContent.includes("PRIVATE_"));assert(f.calls.every(call=>call.action==="overview"));
  }
 });
 await test("A rejected login still offers sign-in after public lesson navigation without duplicate notices",async()=>{
  const f=fixture();await settle();f.deny("overview","login_required",401);await f.byId("refresh-progress").click();await settle();
  for(const navigate of [false,true]){
   if(navigate)await openTrack(f);
   const access=f.byId("training-access"),paragraphs=access.querySelectorAll("p"),links=access.querySelectorAll("a");
   assert.equal(paragraphs.length,1);assert.equal(paragraphs[0].textContent,f.translated("training.signInNote"));
   assert.equal(f.byId("training-status").textContent,"");
   assert(links.some(link=>new URL(link.href).pathname==="/member-login.html"));
   assert(links.some(link=>new URL(link.href).pathname==="/plans.html"));
   assert(!f.body.textContent.includes("PRIVATE_"));assert(f.calls.every(call=>call.action==="overview"));
  }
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
  await f.byId("clear-training").click();await settle();
  assert.equal(f.byId("training-status").textContent,"");assert.equal(f.byId("training-access").querySelectorAll("p").length,1);
  assert.equal(f.calls.length,0);
 });
 await test("Resume temporarily switches to the unfinished session's language without changing preference",async()=>{
  const f=fixture({locale:"fr",activeLocale:"en"});await settle();
  const resume=f.byId("training-next").querySelector("a");
  if(resume)assert.equal(new URL(resume.href).searchParams.get("lang"),"en","The current locale must not overwrite the saved session locale");
  else{
   const control=f.findButton("resume",f.byId("training-next"));assert(control,"The saved session must offer a resume action");await control.click();await settle();
   assert.equal(f.box.location.searchParams.get("lang"),"en","Resume must switch to the saved session language");
  }
  assert.deepEqual(f.box.VQLocale.getPreference(),{mode:"system",locale:null},"Resuming an older language must preserve Follow system");
  const returned=fixture({locale:"en",activeLocale:"en"});await settle();
  const normalResume=returned.findButton("resume",returned.byId("training-next"));assert(normalResume);await normalResume.click();await settle();
  assert.equal(returned.calls.filter(call=>call.action==="start").length,0,"Returning in the saved language resumes instead of replacing the session");
  assert.equal(returned.calls.find(call=>call.action==="get").params.session_id,"session-active");
  assert.match(returned.byId("training-workspace").textContent,/PRIVATE_QUESTION_en_q0/);
 });
 await test("Public unit navigation is recommended, never locked, and never claims unknown completion",async()=>{
  const f=fixture({signedIn:false,graded:true});await settle();
  assert(!f.byId("training-tracks").textContent.includes("training.courseProgress"));
  await openTrack(f);const map=f.byId("training-workspace").querySelector(".course-units");
  assert.equal(map.children.length,3);assert(map.querySelectorAll("button").every(button=>!button.disabled));
  await map.children[2].querySelector("button").click();await settle();
  assert.equal(f.box.location.searchParams.get("unit"),"logic-case-table");
  assert.match(f.byId("training-workspace").textContent,/public method logic-case-table/);
  const directLogin=new URL(f.byId("training-access").querySelector("a").href);
  assert.equal(new URL(directLogin.searchParams.get("next"),directLogin).searchParams.get("unit"),"logic-case-table","The visible sign-in link follows unit selection before a practice click");
  f.byId("training-workspace").querySelector(".lesson-check").querySelector(".answers").children[1].click();
  f.findButton("guidedFive",f.byId("training-workspace")).click();await settle();
  assert.equal(f.calls.length,0,"Public methods and sign-in action do not write progress");
  const url=new URL(f.byId("training-access").querySelector("a").href);
  assert.equal(url.searchParams.get("lang"),"en");
  const next=new URL(url.searchParams.get("next"),url);
  assert.equal(next.pathname,"/premium-curriculum.html");assert.equal(next.searchParams.get("track"),"logic");assert.equal(next.searchParams.get("unit"),"logic-case-table");
 });
 await test("A valid unit deep link selects its track and an unknown or conflicting unit cannot select another track",async()=>{
  const linked=fixture({graded:true,urlParams:"unit=numbers-compensation"});await settle();
  assert.equal(linked.box.location.searchParams.get("track"),"numbers");assert.equal(linked.box.location.searchParams.get("unit"),"numbers-compensation");
  assert.match(linked.byId("training-workspace").textContent,/public method numbers-compensation/);
  for(const value of ["numbers-compensation","invented-unit"]){
   const f=fixture({graded:true,urlParams:"track=logic&unit="+value});await settle();
   assert.equal(f.box.location.searchParams.get("unit"),"logic-ordering");
  }
 });
 await test("All eighteen units send their matching track, mode, locale and five-question round",async()=>{
  const units={
   logic:["logic-ordering","logic-exclusion","logic-case-table"],numbers:["numbers-decomposition","numbers-compensation","numbers-cycles"],
   patterns:["patterns-differences","patterns-interleaving","patterns-rule-check"],probability:["probability-counting","probability-complement","probability-two-draws"],
   planning:["planning-routes","planning-states","planning-scheduling"],words:["words-relations","words-quantifiers","words-conditionals"]
  };
  for(const locale of ["en","zh-CN"])for(const [track,ids] of Object.entries(units))for(const unit of ids){
   const f=fixture({locale,graded:true,urlParams:"unit="+unit});await settle();
   assert.equal(f.byId("training-workspace").querySelector(".course-units").children.length,3);
   const action=f.findButton("guidedFive",f.byId("training-workspace"));action.click();action.click();await settle();
   const starts=f.calls.filter(call=>call.action==="start");assert.equal(starts.length,1);
   assert.equal(starts[0].params.track,track);assert.equal(starts[0].params.mode,"learn");assert.equal(starts[0].params.unit_id,unit);assert.equal(starts[0].params.locale,locale);
   assert.match(f.byId("training-workspace").textContent,/questionCount current=1 total=5/);
   assert.match(f.byId("training-workspace").textContent,/unitRoundRecord fresh=5 repeat=0/);
   assert(f.byId("training-hint-button"));
  }
 });
 await test("Five other locales retain their public lesson and require a deliberate language switch for units",async()=>{
  for(const locale of ["es","pt-BR","ja","de","fr"])for(const unit of ["logic-exclusion","words-conditionals"]){
   const f=fixture({locale,graded:true,urlParams:"unit="+unit});await settle();
   assert.match(f.byId("training-workspace").textContent,new RegExp(locale+" public method "+unit));
   assert.match(f.byId("training-workspace").textContent,/training.unitLanguages/);
   const workspace=f.byId("training-workspace"),notice=workspace.querySelector(".unit-language-availability");
   assert(notice,"The language choice is shown before the course content");
   assert.equal(workspace.querySelectorAll(".unit-language-note").length,1,"The language explanation is not duplicated");
   assert(workspace.children.indexOf(notice)<workspace.children.indexOf(workspace.querySelector(".course-units")));
   assert(workspace.children.indexOf(notice)<workspace.children.findIndex(node=>node.textContent.includes("PUBLIC_METHOD")));
   assert.equal(f.findButton("guidedFive",f.byId("training-workspace")),null);
   assert.equal(f.findButton("checkpointFive",f.byId("training-workspace")),null);
   assert.equal(f.findButton("reviewUnit",f.byId("training-workspace")),null);
   assert(f.contentLocales.every(code=>code===locale));
   await f.findButton("switchEnglish",f.byId("training-workspace")).click();await settle();
   assert.equal(f.box.location.searchParams.get("lang"),"en");assert.equal(f.box.location.searchParams.get("unit"),unit);
   await f.findButton("switchChinese",workspace).click();await settle();
   assert.equal(f.box.location.searchParams.get("lang"),"zh-CN");assert.equal(f.box.location.searchParams.get("unit"),unit);
   assert.equal(f.calls.filter(call=>call.action!=="overview").length,0,"Switching language does not start an English round silently");
  }
 });
 await test("Checkpoint exhaustion permits a clearly labeled repeat and partial repeats show exact counts",async()=>{
  for(const fresh of [0,2]){
   const f=fixture({graded:true,unitOverrides:{"logic-ordering":{checkpoint_fresh_count:fresh}}});await settle();await openTrack(f);
   const checkpoint=f.byId("training-workspace").querySelector(".unit-rounds").children[1];
   assert.match(checkpoint.textContent,new RegExp("unitRepeatRecord fresh="+fresh+" repeat="+(5-fresh)));
   assert(!checkpoint.textContent.includes("training.unitFreshRecord"));
   assert.equal(checkpoint.textContent.includes("training.checkpointExhausted"),fresh===0);
   const action=f.findButton("repeatCheckpointFive",checkpoint);assert(action&&!action.disabled);await action.click();await settle();
   assert.equal(f.calls.find(call=>call.action==="start").params.unit_id,"logic-ordering");
   assert.equal(f.byId("training-hint-button"),null);
   assert.match(f.byId("training-workspace").textContent,new RegExp("unitRoundRecord fresh="+fresh+" repeat="+(5-fresh)));
   assert(!f.byId("training-workspace").textContent.includes("training.unitFreshRecord"));
  }
 });
 await test("Unit due review stays scoped and respects its actual question count",async()=>{
  const f=fixture({graded:true,size:1});await settle();await openTrack(f);
  assert.equal(f.findButton("reviewUnit",f.byId("training-workspace")).disabled,true);
  f.updateUnit("logic-ordering",{due_count:1});await f.byId("refresh-progress").click();await settle();
  await f.findButton("reviewUnit",f.byId("training-workspace")).click();await settle();
  const call=f.calls.find(call=>call.action==="start");assert.equal(call.params.mode,"review");assert.equal(call.params.unit_id,"logic-ordering");
  assert.match(f.byId("training-workspace").textContent,/questionCount current=1 total=1/);
  assert.match(f.byId("training-workspace").textContent,/unitRoundRecord fresh=0 repeat=1/);
 });
 await test("Incomplete unit pools cannot start and a server that drops unit scope cannot silently fall back",async()=>{
  const unavailable=fixture({graded:true,unitOverrides:{"logic-ordering":{guided_count:4,checkpoint_count:0}}});await settle();await openTrack(unavailable);
  assert.equal(unavailable.findButton("guidedFive",unavailable.byId("training-workspace")).disabled,true);
  assert.equal(unavailable.findButton("checkpointFive",unavailable.byId("training-workspace")).disabled,true);
  assert.match(unavailable.byId("training-workspace").textContent,/training.unitUnavailable/);
  const f=fixture({graded:true,ignoreUnit:true});await settle();await start(f,"guidedFive");
  assert.equal(f.calls.filter(call=>call.action==="start").length,1);assert.equal(f.calls.filter(call=>call.action==="get").length,0);
  assert.match(f.byId("training-status").textContent,/training.unitUnavailable/);assert(!f.body.textContent.includes("PRIVATE_QUESTION"));
 });
 await test("All six courses retain separate mixed-practice requests without unit_id",async()=>{
  for(const track of ["logic","numbers","patterns","probability","planning","words"]){
   const f=fixture({graded:true});await settle();await openTrack(f,track);
   await f.findButton("openMixed",f.byId("training-workspace")).click();await settle();
   assert.match(f.byId("training-workspace").textContent,/training.mixedSeparate/);assert.equal(f.box.location.searchParams.get("unit"),null);
   await f.findButton("practice",f.byId("training-workspace")).click();await settle();
   const call=f.calls.find(call=>call.action==="start");assert.equal(Object.hasOwn(call.params,"unit_id"),false);assert.equal(call.params.track,track);
  }
 });
 await test("Saved unit results and completion come from overview, and first checkpoint remains distinguishable",async()=>{
  const result={session_id:"last",completed_at:"2026-12-11T01:00:00Z",correct:5,total:5,fresh_count:0,repeat_count:5,independent_correct:0,independent_attempts:0};
  const f=fixture({graded:true,unitOverrides:{"logic-ordering":{checkpoint_completed:true,last_checkpoint:result,first_checkpoint:{...result,session_id:"first",correct:3,fresh_count:5,repeat_count:0,independent_correct:3,independent_attempts:5}}}});await settle();await openTrack(f);
  const saved=f.byId("training-workspace").querySelector(".unit-results");assert(saved);
  assert.match(saved.textContent,/training.lastCheckpoint/);assert.match(saved.textContent,/training.firstCheckpoint/);
  assert.match(saved.textContent,/unitResult correct=5 total=5 fresh=0 repeat=5/);assert.match(saved.textContent,/unitResult correct=3 total=5 fresh=5 repeat=0/);
  assert.equal(saved.querySelector(".unit-completion"),null,"A perfect checkpoint does not invent completion or mastery");
  f.updateUnit("logic-ordering",{guided_completed:true,completed:true,last_guided:{...result,session_id:"guided"}});
  await f.byId("refresh-progress").click();await settle();
  assert(f.byId("training-workspace").querySelector(".unit-completion"));
  assert.match(f.byId("training-tracks").textContent,/courseProgress completed=1 total=3/);
  f.deny("overview");await f.byId("refresh-progress").click();await settle();
  assert.equal(f.byId("training-workspace").hidden,true);assert(!f.body.textContent.includes("training.lastCheckpoint"));
 });
 await test("A recovered answer finishes the unit round with saved results and an honest repeat continuation",async()=>{
  const f=fixture({graded:true,failAnswerOnce:true,independent:false});await settle();await start(f,"guidedFive");
  for(let index=0;index<5;index++){
   await f.byId("training-options").children[2].click();await settle();
   if(index===0){await f.findButton("reloadSaved",f.byId("training-workspace")).click();await settle();}
   if(index===4)f.updateUnit("logic-ordering",{guided_completed:true,checkpoint_fresh_count:2,last_guided:{session_id:"session-1",completed_at:"2026-12-11T01:00:00Z",correct:5,total:5,fresh_count:5,repeat_count:0,independent_correct:0,independent_attempts:0}});
   await f.findButton(index===4?"finish":"nextQuestion",f.byId("training-feedback")).click();await settle();
  }
  assert.equal(f.calls.filter(call=>call.action==="answer").length,5,"Recovery never replays the saved answer");
  const w=f.byId("training-workspace");assert.match(w.textContent,/training.lastGuided/);assert.match(w.textContent,/unitResult correct=5 total=5 fresh=5 repeat=0/);
  assert.match(w.textContent,/unitRepeatRecord fresh=2 repeat=3/);assert(f.findButton("repeatCheckpointFive",w));assert.equal(f.findButton("checkpointFive",w),null);
  assert.equal(w.querySelector(".unit-completion"),null);
 });
 await test("A lost final progress refresh never presents a stale unit result and retries only the read",async()=>{
  const previous={session_id:"previous",completed_at:"2026-12-10T01:00:00Z",correct:1,total:5,fresh_count:5,repeat_count:0,independent_correct:1,independent_attempts:5};
  const f=fixture({graded:true,failCompletedOverviewOnce:true,unitOverrides:{"logic-ordering":{last_guided:previous,guided_completed:true}}});await settle();await start(f,"guidedFive");
  for(let index=0;index<5;index++){
   await f.byId("training-options").children[2].click();await settle();
   if(index===4)f.updateUnit("logic-ordering",{last_guided:{...previous,session_id:"new",correct:5,fresh_count:0,repeat_count:5,independent_correct:0,independent_attempts:0}});
   await f.findButton(index===4?"finish":"nextQuestion",f.byId("training-feedback")).click();await settle();
  }
  const w=f.byId("training-workspace");assert.match(w.textContent,/training.connectionError/);assert.equal(w.querySelector(".unit-results"),null);
  const writes=f.calls.filter(call=>["start","answer","hint"].includes(call.action)).length;
  await f.findButton("refresh",w).click();await settle();
  assert.match(w.textContent,/unitResult correct=5 total=5 fresh=0 repeat=5/);
  assert.equal(f.calls.filter(call=>["start","answer","hint"].includes(call.action)).length,writes,"Final-result recovery must not replay any write");
 });
 await test("Ongoing practice is gated by server capability, matching inventory and supported language",async()=>{
  const legacy=fixture({graded:true,unitOverrides:{"logic-ordering":{practice_available:true,practice_fresh_available:true}}});await settle();await openTrack(legacy);
  assert.equal(legacy.byId("training-workspace").querySelector(".ongoing-practice"),null,"Older servers must not show a new-mode button");
  const empty=fixture({graded:true,practiceEnabled:true,unitOverrides:{"logic-ordering":{practice_available:false}}});await settle();await openTrack(empty);
  const section=empty.byId("training-workspace").querySelector(".ongoing-practice");assert(section);
  assert.match(section.textContent,/training.ongoingUnavailable/);assert.equal(section.querySelector("button"),null,"Empty banks cannot produce clickable start controls");
  assert(empty.findButton("guidedFive",empty.byId("training-workspace")),"Fixed course rounds remain available");
  for(const locale of ["es","pt-BR","ja","de","fr"]){
   const f=fixture({locale,graded:true,practiceEnabled:true});await settle();await openTrack(f);
   assert.equal(f.byId("training-workspace").querySelector(".ongoing-practice"),null);
   assert.equal(f.findButton("continueOngoing",f.byId("training-workspace")),null);
  }
  const anonymous=fixture({signedIn:false,graded:true,practiceEnabled:true});await settle();await openTrack(anonymous);
  assert.equal(anonymous.findButton("continueOngoing",anonymous.byId("training-workspace")),null);
  assert.equal(anonymous.calls.length,0);
 });
 await test("Unit practice sends its own mode and preserves the selected unit, language and five-item round",async()=>{
  const units={logic:["logic-ordering","logic-exclusion","logic-case-table"],numbers:["numbers-decomposition","numbers-compensation","numbers-cycles"],patterns:["patterns-differences","patterns-interleaving","patterns-rule-check"],probability:["probability-counting","probability-complement","probability-two-draws"],planning:["planning-routes","planning-states","planning-scheduling"],words:["words-relations","words-quantifiers","words-conditionals"]};
  for(const locale of ["en","zh-CN"])for(const [track,ids] of Object.entries(units))for(const unit of ids){
   const f=fixture({locale,graded:true,practiceEnabled:true,urlParams:"unit="+unit,unitOverrides:{[unit]:{practice_available_count:98765,practice_fresh_count:87654}}});await settle();
   const card=f.byId("training-workspace").querySelector(".ongoing-practice");assert(card);assert.doesNotMatch(card.textContent,/98765|87654/,"Do not display bank totals");
   const action=f.findButton("continueOngoing",card);assert(action&&!action.disabled);action.click();action.click();await settle();
   const starts=f.calls.filter(call=>call.action==="start");assert.equal(starts.length,1);
   assert.deepEqual(starts[0].params,{track,mode:"practice",locale,request_id:"00000000-0000-4000-8000-000000000001",unit_id:unit});
   assert.match(f.byId("training-workspace").textContent,/training.ongoingTitle/);
   assert.match(f.byId("training-workspace").textContent,/questionCount current=1 total=5/);
   assert.match(f.byId("training-workspace").textContent,/training.ongoingNewQuestion/);
   assert(f.byId("training-hint-button"));
  }
 });
 await test("Practice identifies partial and complete repetition without blocking another round",async()=>{
  for(const fresh of [0,2]){
   const f=fixture({graded:true,practiceEnabled:true,practiceFresh:fresh});await settle();await openTrack(f);
   const card=f.byId("training-workspace").querySelector(".ongoing-practice");
   assert.equal(card.textContent.includes("training.ongoingExhausted"),fresh===0);
   const action=f.findButton(fresh===0?"repeatOngoing":"continueOngoing",card);assert(action&&!action.disabled);await action.click();await settle();
   assert.match(f.byId("training-workspace").textContent,new RegExp("unitRoundRecord fresh="+fresh+" repeat="+(5-fresh)));
   assert.match(f.byId("training-workspace").textContent,new RegExp(fresh===0?"training.ongoingRepeatQuestion":"training.ongoingNewQuestion"));
   if(fresh===2){
    for(let i=0;i<2;i++){await f.byId("training-options").children[2].click();await settle();await f.findButton("nextQuestion",f.byId("training-feedback")).click();await settle();}
    assert.match(f.byId("training-workspace").textContent,/training.ongoingRepeatQuestion/);
   }
  }
 });
 await test("Revoked practice availability and invalid practice responses cannot silently run a fixed course round",async()=>{
  for(const options of [{failPracticeStart:true},{ignorePracticeMode:true},{practiceSize:4}]){
   const f=fixture({graded:true,practiceEnabled:true,...options});await settle();await start(f,"continueOngoing");
   assert.equal(f.calls.filter(call=>call.action==="start").length,1);assert.equal(f.calls.filter(call=>call.action==="get").length,0);
   assert.match(f.byId("training-status").textContent,/training.ongoingUnavailable/);
   assert.equal(f.findButton("continueOngoing",f.byId("training-workspace")),null,"Stale availability is removed until refresh");
   assert(!f.body.textContent.includes("PRIVATE_QUESTION"));
   assert(f.findButton("guidedFive",f.byId("training-workspace")),"Unrelated course practice stays usable");
  }
 });
 await test("A saved practice session resumes by read without replacing it and retains repeat disclosure",async()=>{
  const f=fixture({graded:true,practiceEnabled:true,activeLocale:"en",activeUnit:"logic-ordering",activeMode:"practice",size:5});await settle();
  await f.findButton("resume",f.byId("training-next")).click();await settle();
  assert.equal(f.calls.filter(call=>call.action==="start").length,0);
  assert.equal(f.calls.find(call=>call.action==="get").params.session_id,"session-active");
  assert.match(f.byId("training-workspace").textContent,/training.ongoingTitle/);
  assert.match(f.byId("training-workspace").textContent,/unitRoundRecord fresh=0 repeat=5/);
  assert.match(f.byId("training-workspace").textContent,/training.ongoingRepeatQuestion/);
  await f.byId("training-hint-button").click();await settle();assert.match(f.byId("training-hints").textContent,/PRIVATE_HINT_1/);
 });
 await test("Practice revoked during get, hint or answer returns to the unit without a connection retry loop",async()=>{
  for(const action of ["get","hint","answer"]){
   const f=fixture({graded:true,practiceEnabled:true});await settle();await openTrack(f);
   if(action==="get")f.deny(action,"practice_content_unavailable",409);
   await f.findButton("continueOngoing",f.byId("training-workspace")).click();await settle();
   if(action!=="get"){
    f.deny(action,"practice_content_unavailable",409);
    await (action==="hint"?f.byId("training-hint-button"):f.byId("training-options").children[2]).click();await settle();
   }
   const w=f.byId("training-workspace");
   assert.match(f.byId("training-status").textContent,/training.ongoingUnavailable/);
   assert.equal(f.findButton("reloadSaved",w),null);assert.equal(f.findButton("continueOngoing",w),null);
   assert(!w.textContent.includes("training.connectionError"));assert(!w.textContent.includes("PRIVATE_QUESTION"));
   assert(f.findButton("guidedFive",w));assert.equal(f.calls.filter(call=>call.action==="start").length,1);
   assert.equal(f.calls.filter(call=>call.action===action).length,1,"The failed action is not replayed");
  }
 });
 await test("Practice completion presents its saved result and preserves earlier course completion and first checkpoint",async()=>{
  const original={session_id:"first-checkpoint",completed_at:"2026-12-10T01:00:00Z",correct:3,total:5,fresh_count:5,repeat_count:0,independent_correct:3,independent_attempts:5};
  const f=fixture({graded:true,practiceEnabled:true,practiceFresh:0,independent:false,failAnswerOnce:true,urlParams:"unit=logic-ordering",unitOverrides:{"logic-ordering":{completed:true,guided_completed:true,checkpoint_completed:true,last_guided:{...original,session_id:"guided"},last_checkpoint:original,first_checkpoint:original}}});await settle();await f.findButton("repeatOngoing",f.byId("training-workspace")).click();await settle();
  for(let i=0;i<5;i++){
   await f.byId("training-options").children[2].click();await settle();
   if(i===0){await f.findButton("reloadSaved",f.byId("training-workspace")).click();await settle();}
   if(i===4)f.updateUnit("logic-ordering",{last_practice:{...original,session_id:"practice",correct:5,fresh_count:0,repeat_count:5,independent_correct:0,independent_attempts:0}});
   await f.findButton(i===4?"finish":"nextQuestion",f.byId("training-feedback")).click();await settle();
  }
  assert.equal(f.calls.filter(call=>call.action==="answer").length,5,"Recovering a practice answer must not replay it");
  const w=f.byId("training-workspace");assert.match(w.textContent,/training.lastOngoing/);assert.match(w.textContent,/unitResult correct=5 total=5 fresh=0 repeat=5/);
  assert.match(w.textContent,/unitResult correct=3 total=5 fresh=5 repeat=0/);assert(w.querySelector(".unit-completion"));
  assert.match(f.byId("training-tracks").textContent,/courseProgress completed=1 total=3/);
  assert(f.findButton("repeatOngoing",w));
 });
 await test("Training clear requires a separate confirmation and Cancel preserves private progress",async()=>{
  const f=fixture();await settle();await start(f);const before=f.byId("training-workspace").textContent;
  await f.byId("clear-training").click();await settle();
  assert(f.findButton("confirmClear",f.byId("training-reset")));assert(f.findButton("cancel",f.byId("training-reset")));
  assert.equal(f.calls.filter(call=>call.action==="reset").length,0,"Opening the confirmation must not erase records");
  await f.findButton("cancel",f.byId("training-reset")).click();await settle();
  assert.equal(f.byId("training-reset").children.length,0);assert.equal(f.byId("training-workspace").textContent,before);
  assert.equal(f.calls.filter(call=>call.action==="reset").length,0);assert.equal(f.forgetCount(),0);
  assert.equal(f.box.VQTrainingAPI.hasSession(),true);
 });
 await test("Closing an unfinished round refreshes and exposes a read-only Resume action",async()=>{
  const f=fixture({graded:true});await settle();await openTrack(f);
  await f.findButton("guidedFive",f.byId("training-workspace")).click();await settle();
  assert.equal(f.findButton("resume",f.byId("training-next")),null);
  await f.findButton("close",f.byId("training-workspace")).click();await settle();
  assert.equal(f.byId("training-workspace").hidden,true);
  assert.equal(f.calls.filter(call=>call.action==="overview").length,2);
  const resume=f.findButton("resume",f.byId("training-next"));assert(resume);
  await resume.click();await settle();
  assert.match(f.byId("training-workspace").textContent,/PRIVATE_QUESTION/);
  assert.equal(f.calls.filter(call=>call.action==="start").length,1);
  assert.equal(f.calls.filter(call=>call.action==="get").length,2);
  assert.equal(f.calls.filter(call=>["answer","reset"].includes(call.action)).length,0);
  const publicView=fixture({signedIn:false,graded:true});await settle();await openTrack(publicView);
  await publicView.findButton("close",publicView.byId("training-workspace")).click();await settle();
  assert.equal(publicView.calls.length,0,"Closing public examples never requests member progress");
 });
 await test("Close refresh failures remove the stale suggestion without claiming saved progress",async()=>{
  for(const [reason,status] of [["network_connection_lost",503],["entitlement_not_available",403],["session_changed",401]]){
   const f=fixture();await settle();await start(f);f.deny("overview",reason,status);
   await f.findButton("close",f.byId("training-workspace")).click();await settle();
   assert.equal(f.byId("training-workspace").hidden,true);
   assert.equal(f.findButton("resume",f.byId("training-next")),null);
   assert.equal(f.byId("training-next").children.length,0);
   assert(!f.body.textContent.includes("PRIVATE_QUESTION"));
   if(status===503)assert.match(f.byId("training-status").textContent,/training.connectionError/);
   else assert.match(f.byId("training-access").textContent,status===401?/training.signInNote/:/training.memberNeeded/);
   assert.equal(f.calls.filter(call=>["answer","reset"].includes(call.action)).length,0);
  }
 });
 await test("A delayed close refresh cannot replace a later course, session or a page that has been left",async()=>{
  for(const next of ["course","session","pagehide"]){
   const f=fixture({graded:true});await settle();await openTrack(f);
   await f.findButton("guidedFive",f.byId("training-workspace")).click();await settle();f.holdOverview();
   const pending=f.findButton("close",f.byId("training-workspace")).click();await settle();
   if(next!=="pagehide"){
    await openTrack(f,"numbers");
    if(next==="session"){await f.findButton("guidedFive",f.byId("training-workspace")).click();await settle();}
   }else f.fire("pagehide");
   f.release();await pending;await settle();
   assert.equal(f.findButton("resume",f.byId("training-next")),null);
   if(next!=="pagehide")assert.match(f.byId("training-workspace").textContent,/numbers track/);
   else {assert.equal(f.byId("training-workspace").hidden,true);assert.equal(f.byId("training-progress").children.length,0);}
   assert.equal(f.calls.filter(call=>call.action==="start").length,next==="session"?2:1);
  }
 });
 await test("Confirmed clear sends one exact owner-scoped reset and removes the private workspace without signing out",async()=>{
  const f=fixture();await settle();await start(f);assert.match(f.byId("training-workspace").textContent,/PRIVATE_QUESTION/);
  await f.byId("clear-training").click();await settle();
  const confirm=f.findButton("confirmClear",f.byId("training-reset"));confirm.click();confirm.click();await settle();
  assert.deepEqual(f.calls.filter(call=>call.action==="reset"),[{action:"reset",params:{confirmation:"RESET_MY_TRAINING"}}]);
  assert.equal(f.byId("training-workspace").hidden,true);assert.equal(f.byId("training-workspace").children.length,0);
  assert.match(f.byId("training-reset").textContent,/training.cleared/);assert.equal(f.findButton("confirmClear",f.byId("training-reset")),null);
  assert.equal(f.forgetCount(),0);assert.equal(f.box.VQTrainingAPI.hasSession(),true);
  assert.equal(f.calls.at(-1).action,"overview","UI rereads authoritative progress after clearing");
  assert.match(f.byId("training-progress").textContent,/0/);
 });
 await test("An expired membership can still request its own confirmed training clear",async()=>{
  const f=fixture();await settle();f.deny("overview");await f.byId("refresh-progress").click();await settle();
  assert.match(f.byId("training-access").textContent,/training.memberNeeded/);
  await f.byId("clear-training").click();await settle();await f.findButton("confirmClear",f.byId("training-reset")).click();await settle();
  assert.deepEqual(f.calls.filter(call=>call.action==="reset"),[{action:"reset",params:{confirmation:"RESET_MY_TRAINING"}}]);
  assert.equal(f.box.VQTrainingAPI.hasSession(),true);assert.equal(f.forgetCount(),0);
  assert.match(f.byId("training-access").textContent,/training.memberNeeded/);
  assert.match(f.byId("training-reset").textContent,/training.cleared/,"Entitlement denial after the successful reset must not erase its confirmation");
 });
 await test("Successful clear remains confirmed when the follow-up read fails but not after leaving or changing account",async()=>{
  for(const [reason,status] of [["network_connection_lost",503],["session_changed",401]]){
   const f=fixture();await settle();f.deny("overview",reason,status);
   await f.byId("clear-training").click();await settle();await f.findButton("confirmClear",f.byId("training-reset")).click();await settle();
   assert.equal(f.calls.filter(call=>call.action==="reset").length,1);
   if(status===503){
    assert.match(f.byId("training-reset").textContent,/training.cleared/);
    assert.equal(f.byId("training-reset").children[0].getAttribute("role"),"status");
    assert.match(f.byId("training-status").textContent,/training.connectionError/);
   }else assert.equal(f.byId("training-reset").children.length,0,"A different account must not inherit the completion message");
   f.fire("pagehide");assert.equal(f.byId("training-reset").children.length,0);
  }
 });
 await test("A failed clear stays unconfirmed and an anonymous page cannot submit it",async()=>{
  const f=fixture();await settle();await start(f);f.deny("reset","service_unavailable",503);
  await f.byId("clear-training").click();await settle();await f.findButton("confirmClear",f.byId("training-reset")).click();await settle();
  assert.equal(f.calls.filter(call=>call.action==="reset").length,1);assert.equal(f.messages.some(item=>item.key==="training.cleared"),false);
  assert(f.findButton("confirmClear",f.byId("training-reset")),"Failure keeps explicit retry, never silently replays a destructive write");
  assert.equal(f.box.VQTrainingAPI.hasSession(),true);
  const anonymous=fixture({signedIn:false});await settle();await anonymous.byId("clear-training").click();await settle();
  assert.equal(anonymous.byId("training-reset").children.length,0);assert.equal(anonymous.calls.length,0);
 });
 await test("Reviewed unit availability enables each of five languages independently for guided, checkpoint and ongoing",async()=>{
  for(const code of ["es","pt-BR","ja","de","fr"]){
   for(const [key,mode] of [["guidedFive","learn"],["checkpointFive","checkpoint"],["continueOngoing","practice"]]){
    const f=fixture({locale:code,graded:true,practiceEnabled:true,unitLocalization:true,unitOverrides:{"logic-ordering":{
     locales:[code],guided_locales:[code],checkpoint_locales:[code],practice_locales:[code],available_in_locale:true,
     guided_available:true,checkpoint_available:true,practice_available:true,practice_available_count:10}}});
    await settle();await openTrack(f);assert.equal(f.byId("training-workspace").querySelector(".unit-language-availability"),null);
    const action=f.findButton(key);assert(action&&!action.disabled);await action.click();await settle();
    const call=f.calls.find(x=>x.action==="start");assert.equal(call.params.mode,mode);assert.equal(call.params.locale,code);assert.equal(call.params.unit_id,"logic-ordering");
    assert.match(f.byId("training-workspace").textContent,new RegExp("PRIVATE_QUESTION_"+code));
   }
  }
 });
 await test("A translated guided pool does not unlock an untranslated checkpoint, ongoing pool or another unit",async()=>{
  const f=fixture({locale:"fr",graded:true,practiceEnabled:true,unitLocalization:true,unitOverrides:{"logic-ordering":{
   guided_locales:["en","zh-CN","fr"],guided_available:true,checkpoint_count:0,checkpoint_available:false,practice_available:false}}});
  await settle();await openTrack(f);assert.equal(f.findButton("guidedFive").disabled,false);
  assert.equal(f.findButton("checkpointFive").disabled,true);assert.equal(f.findButton("continueOngoing"),null);
  assert.equal(f.findButton("reviewUnit").disabled,true);
  const second=f.byId("training-workspace").querySelector(".course-units").children[1].querySelector("button");await second.click();await settle();
  assert(f.byId("training-workspace").querySelector(".unit-language-availability"));assert.equal(f.findButton("guidedFive"),null);
  assert.equal(f.calls.filter(x=>x.action==="start").length,0);
 });
 await test("Authoritative availability fails closed for missing pools, revoked content and wrong-language overviews",async()=>{
  for(const override of [{guided_locales:null,checkpoint_locales:null,practice_locales:null},{guided_available:false,checkpoint_available:false,practice_available:false}]){
   const f=fixture({locale:"en",graded:true,practiceEnabled:true,unitLocalization:true,unitOverrides:{"logic-ordering":override}});await settle();await openTrack(f);
   assert.equal(f.findButton("guidedFive"),null);assert.equal(f.findButton("continueOngoing"),null);assert.equal(f.calls.filter(x=>x.action==="start").length,0);
  }
  const wrong=fixture({locale:"fr",graded:true,unitLocalization:true,overviewLocale:"en"});await settle();await openTrack(wrong);
  assert.equal(wrong.findButton("guidedFive"),null);assert.equal(wrong.calls.filter(x=>x.action==="start").length,0);
  const late=fixture({locale:"en",graded:true,unitLocalization:true});await settle();late.holdOverview();const pending=late.byId("refresh-progress").click();await settle();
  late.setLocale("fr");late.release();await pending;await settle();await openTrack(late);assert.equal(late.findButton("guidedFive"),null);
 });
 await test("Training feedback binds only the current stable reference, language and mode",async()=>{
  const f=fixture({locale:"ja"});await settle();await openTrack(f);
  assert.deepEqual(f.feedbackContexts.at(-1),{surface:"training",questionRef:"lesson-demo:v1:logic-one",locale:"ja",mode:"lesson-preview"});
  await f.findButton("practice",f.byId("training-workspace")).click();await settle();
  assert.deepEqual(f.feedbackContexts.at(-1),{surface:"training",questionRef:"q0",locale:"ja",mode:"training-learn"});
  assert(!JSON.stringify(f.feedbackContexts).includes("PRIVATE_QUESTION"));assert(!JSON.stringify(f.feedbackContexts).includes("PRIVATE_EXPLANATION"));
 });
 if(results.some(result=>!result.ok))process.exitCode=1;
 else console.log("PASS: all training UI scenarios use synthetic content and service responses.");
})().catch(error=>{console.error(error);process.exitCode=1;});
