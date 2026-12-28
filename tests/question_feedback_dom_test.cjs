/* Real feedback controller against an isolated synthetic DOM/event fixture.
 * This checks behavior; CSS layout requires the separate Playwright job. */
"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),crypto=require("node:crypto");
const root=path.resolve(__dirname,"..");
class Element{
 constructor(tag,doc){this.tagName=tag.toUpperCase();this.ownerDocument=doc;this.children=[];this.parentElement=null;this.attributes={};this.dataset={};this.className="";this._text="";this.events={};this.value="";this.disabled=false;this.hidden=false;this.inert=false;this.open=false;}
 get classList(){const n=this;return{contains(v){return n.className.split(/\s+/).includes(v);},add(...names){n.className=[...new Set([...n.className.split(/\s+/).filter(Boolean),...names])].join(" ");},toggle(v,on){const has=this.contains(v),next=on===undefined?!has:!!on;n.className=n.className.split(/\s+/).filter(x=>x&&x!==v).concat(next?[v]:[]).join(" ");return next;}};}
 get textContent(){return this._text+this.children.map(n=>n.textContent).join("");}
 set textContent(v){this._text=String(v);this.children.forEach(n=>n.parentElement=null);this.children=[];}
 get firstElementChild(){return this.children[0]||null;}
 get isConnected(){return this===this.ownerDocument.body||this.parentElement?.isConnected===true;}
 append(...nodes){for(const n of nodes){assert(n instanceof Element);n.remove();n.parentElement=this;this.children.push(n);}}
 replaceChildren(...nodes){this.children.forEach(n=>n.parentElement=null);this.children=[];this._text="";this.append(...nodes);}
 remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(n=>n!==this);this.parentElement=null;}
 contains(n){return this===n||this.children.some(child=>child.contains(n));}
 setAttribute(k,v){this.attributes[k]=String(v);if(k==="id")this.id=String(v);if(k==="class")this.className=String(v);if(k==="open")this.open=true;}
 getAttribute(k){return this.attributes[k]??null;}
 removeAttribute(k){delete this.attributes[k];}
 matches(raw){
  const selector=raw.trim();if(selector.includes(","))return selector.split(",").some(value=>this.matches(value));
  if(selector.endsWith(":not(:disabled)"))return !this.disabled&&this.matches(selector.slice(0,-":not(:disabled)".length));
  if(selector==="[hidden]")return this.hidden;
  if(selector==="a[href]")return this.tagName==="A"&&!!this.href;
  if(selector==="[tabindex='0']")return this.tabIndex===0||this.attributes.tabindex==="0";
  if(selector.startsWith("#"))return this.id===selector.slice(1);
  if(selector.startsWith("."))return this.classList.contains(selector.slice(1));
  return this.tagName.toLowerCase()===selector;
 }
 querySelectorAll(selector){const found=[];for(const child of this.children){if(child.matches(selector))found.push(child);found.push(...child.querySelectorAll(selector));}return found;}
 querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
 closest(selector){return this.matches(selector)?this:this.parentElement?.closest(selector)||null;}
 getClientRects(){return this.closest("[hidden]")?[]:[{}];}
 addEventListener(type,fn){(this.events[type]??=[]).push(fn);}
 async emit(type,extra={}){const event={type,target:this,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...extra};const results=(this.events[type]||[]).map(fn=>fn(event));if(type==="click"&&this.onclick&&!this.disabled)results.push(this.onclick(event));await Promise.all(results);return event;}
 click(){if(!this.disabled)return this.emit("click");}
 focus(){if(this.isConnected)this.ownerDocument.activeElement=this;}
 showModal(){this.open=true;}
 close(){this.open=false;void this.emit("close");}
 scrollIntoView(){}
}
function fixture(locale="en",options={}){
 const document={activeElement:null};document.createElement=tag=>new Element(tag,document);document.body=document.createElement("body");document.querySelector=selector=>document.body.querySelector(selector);document.querySelectorAll=selector=>document.body.querySelectorAll(selector);
 const stage=document.createElement("main");stage.id="app";document.body.append(stage);
 let session=options.token?{token:options.token,refresh:"synthetic-refresh"}:null;const authRequests=[];let authResponse=async()=>({ok:true,json:async()=>({email:"verified@example.test",email_confirmed_at:"2026-12-16T00:00:00Z",is_anonymous:false})});
 const requests=[],registered={},game={mode:"challenge",question:0,answer:null,seconds:20,stops:0};let response=async()=>({ok:true,json:async()=>({ok:true,ticket_reference:"VQ-1234567890ABCDEF1234",received_at:"2026-12-13T08:00:00Z",duplicate:false})});
 const events=new Map();
 const box={document,console,addEventListener(type,fn){events.set(type,fn);},removeEventListener(type,fn){if(events.get(type)===fn)events.delete(type);},fire(type){events.get(type)?.();},TextEncoder,AbortController,Uint8Array,URL,URLSearchParams,setTimeout,clearTimeout,crypto:crypto.webcrypto,
  VQLocale:{get:()=>locale,register(namespace,catalog){registered[namespace]=catalog;},withLocale:value=>value+(value.includes("?")?"&":"?")+"lang="+locale},
  fetch:async(url,options)=>{if(url.endsWith("/auth/v1/user")){authRequests.push({url,options});return authResponse();}requests.push({url,options,body:JSON.parse(options.body)});return response();},quizClockStop(){game.stops++;},
 };
 Object.defineProperty(box,"localStorage",{get(){throw Error("Feedback must not access localStorage");}});Object.defineProperty(box,"sessionStorage",{get(){return {getItem(key){assert.equal(key,"viralquiz_auth_tab_session");return session?JSON.stringify(session):null;},setItem(){throw Error("No feedback draft persistence");}};}});if(options.native)box.VQNativeSession={ready:Promise.resolve(),read:()=>session};
 box.window=box;vm.createContext(box);for(const file of ["i18n-new-locales.js","question-feedback-copy.js","question-feedback.js"])vm.runInContext(fs.readFileSync(path.join(root,file),"utf8"),box,{filename:file});
 const f={box,document,stage,requests,authRequests,setSession(token){session=token?{token,refresh:"synthetic-refresh"}:null;},respondAuth(next){authResponse=next;},registered,game,api:box.VQQuestionFeedback,respond(next){response=next;},node(tag){return document.createElement(tag);},dialog(){return document.body.querySelector("dialog");},input(name){return (f.dialog()||stage).querySelectorAll("input").find(n=>n.name===name);},message(){return (f.dialog()||stage).querySelector("textarea");},topic(){return (f.dialog()||stage).querySelector("select");},submit(){return (f.dialog()||stage).querySelector("form").emit("submit");}};return f;
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test("ten locales render complete forms and an accessible dialog with Escape and focus return",async()=>{
 for(const code of ["en","zh-CN","es","pt-BR","ja","de","fr","zh-TW","id","ko"]){
  const f=fixture(code);f.api.attach(f.stage,{questionRef:"gq-synthetic-one",mode:"premium-learn",locale:code});await settle();const opener=f.stage.querySelector("button");await opener.click();
  const dialog=f.dialog();assert.equal(dialog.open,true);assert.equal(dialog.getAttribute("aria-modal"),"true");assert(dialog.getAttribute("aria-labelledby"));assert.equal(f.topic().children.length,9);assert.equal(f.input("question_id").readOnly,true);assert.equal(f.input("question_id").value,"gq-synthetic-one");
  assert.equal(f.input("question_id").type,"hidden");assert.equal(dialog.querySelector(".vq-feedback-reference").hidden,true);assert.equal(dialog.querySelector(".vq-feedback-clock-note").hidden,true);
  assert.equal(f.topic().children.find(n=>n.value==="translation_issue").textContent,f.registered.questionFeedback[code].translation_issue);
  assert.equal(f.document.activeElement.className,"vq-feedback-close");await dialog.emit("keydown",{key:"Escape"});assert.equal(f.dialog(),null);assert(f.document.activeElement===opener,"focus returns to the original trigger");
  assert.deepEqual(f.game,{mode:"challenge",question:0,answer:null,seconds:20,stops:0});
 }
});
test("failed delivery keeps draft across closing; retry uses one id and a valid ticket alone signals receipt",async()=>{
 const f=fixture();f.api.attach(f.stage,{questionRef:"gq-synthetic-retry",mode:"home",timed:true});await settle();await f.stage.querySelector("button").click();
 f.message().value="Synthetic draft kept after failure.";await f.message().emit("input");f.input("reply_email").value="reply@example.test";await f.input("reply_email").emit("input");
 f.respond(async()=>({ok:false,json:async()=>({ok:false,error:"service_unavailable"})}));await f.submit();assert.equal(f.requests.length,1);const id=f.requests[0].body.request_id;
 assert.equal(f.message().value,"Synthetic draft kept after failure.");assert(f.dialog().querySelector(".vq-feedback-status").classList.contains("is-error"));assert.equal(f.dialog().querySelector(".vq-feedback-receipt").hidden,true);
 await f.dialog().emit("keydown",{key:"Escape"});await f.stage.querySelector("button").click();assert.equal(f.message().value,"Synthetic draft kept after failure.");
 f.respond(async()=>({ok:true,json:async()=>({ok:true})}));await f.submit();assert.equal(f.requests.at(-1).body.request_id,id);assert.equal(f.dialog().querySelector(".vq-feedback-receipt").hidden,true);
 f.respond(async()=>({ok:true,json:async()=>({ok:true,ticket_reference:"VQ-1234567890ABCDEF1234",received_at:"2026-12-13T08:00:00Z",duplicate:true})}));await f.submit();
 assert.equal(f.requests.at(-1).body.request_id,id);assert.equal(f.dialog().querySelector(".vq-feedback-receipt").hidden,false);assert.equal(f.dialog().querySelector(".vq-feedback-form").hidden,true);assert.match(f.dialog().textContent,/VQ-1234567890ABCDEF1234/);
 assert.equal(f.requests.at(-1).options.headers.Authorization,undefined);assert.equal(f.requests.at(-1).body.locale,"en");assert.equal(f.game.stops,0);
});
test("a game redraw cannot retarget an open report and closing focuses the replacement feedback button",async()=>{
 const f=fixture();f.api.attach(f.stage,{questionRef:"gq-original",mode:"home",timed:true});await settle();await f.stage.querySelector("button").click();f.message().value="Original question report.";await f.message().emit("input");
 const dialog=f.dialog();f.stage.replaceChildren();f.game.question++;f.game.seconds=0;f.api.attach(f.stage,{questionRef:"gq-next",mode:"home"});await settle();
 assert.equal(f.dialog(),dialog);assert.equal(f.input("question_id").value,"gq-original");assert.equal(f.message().value,"Original question report.");await f.submit();assert.equal(f.requests.at(-1).body.question_id,"gq-original");
 await dialog.emit("keydown",{key:"Escape"});assert(f.document.activeElement===f.stage.querySelector("button"),"focus returns to the replacement trigger");assert.equal(f.stage.querySelector(".vq-question-tools").dataset.questionReference,"gq-next");assert.equal(f.game.stops,0);
});
test("editing a failed draft creates a new request id; empty translation reports still need a question reference",async()=>{
 const f=fixture();f.api.mountForm(f.stage,{mode:"contact",editReference:true});assert.equal(f.stage.querySelector(".vq-feedback-reference").hidden,true);f.topic().value="translation_issue";await f.topic().emit("change");assert.equal(f.stage.querySelector(".vq-feedback-reference").hidden,false);await f.submit();assert.equal(f.requests.length,0);assert.match(f.stage.querySelector(".vq-feedback-status").textContent,/reference/);
 f.input("question_id").value="gq-synthetic";await f.input("question_id").emit("input");await f.submit();assert.equal(f.requests.length,0);f.message().value="Synthetic initial report.";await f.message().emit("input");f.respond(async()=>({ok:false,json:async()=>({ok:false,error:"rate_limited"})}));await f.submit();const id=f.requests[0].body.request_id;assert.equal(f.requests[0].body.message,"Synthetic initial report.");
 f.message().value="An updated synthetic note.";await f.message().emit("input");await f.submit();assert.notEqual(f.requests.at(-1).body.request_id,id);assert.equal(f.message().value,"An updated synthetic note.");
 assert(f.stage.querySelector(".vq-feedback-email").href.startsWith("mailto:admin@playviralquiz.com?"));
});
test("timer notes follow answer redraws without exposing or changing the bound reference",async()=>{
 const f=fixture();f.api.attach(f.stage,{questionRef:"gq-clock",mode:"home",timed:true});await settle();await f.stage.querySelector("button").click();assert.equal(f.dialog().querySelector(".vq-feedback-clock-note").hidden,false);
 f.api.attach(f.stage,{questionRef:"gq-clock",mode:"home",timed:false});await settle();assert.equal(f.dialog().querySelector(".vq-feedback-clock-note").hidden,true);assert.equal(f.input("question_id").value,"gq-clock");
 f.api.attach(f.stage,{questionRef:"gq-next-clock",mode:"home",timed:true});await settle();assert.equal(f.dialog().querySelector(".vq-feedback-clock-note").hidden,true);assert.equal(f.input("question_id").value,"gq-clock");
 await f.dialog().emit("keydown",{key:"Escape"});f.api.open({mode:"memory",topic:"general-game"});assert.equal(f.dialog().querySelector(".vq-feedback-reference").hidden,true);assert.equal(f.topic().children.some(n=>n.value==="wrong_answer"),false);
});
test("contact topic shortcuts focus the message and show a reference only when one is missing",async()=>{
 const f=fixture(),controller=f.api.mountForm(f.stage,{mode:"contact",editReference:true,hideTopic:true});
 assert.equal(f.stage.querySelector(".vq-feedback-topic").hidden,true);assert.equal(controller.setTopic("unclear_question"),true);assert.equal(f.topic().value,"unclear_question");assert.equal(f.document.activeElement,f.message());assert.equal(f.stage.querySelector(".vq-feedback-reference").hidden,false);
 assert.equal(controller.setTopic("technical_issue"),true);assert.equal(f.stage.querySelector(".vq-feedback-reference").hidden,true);assert.equal(f.document.activeElement,f.message());
 f.message().value="Synthetic contact shortcut.";await f.submit();assert.equal(f.requests.at(-1).body.topic,"technical_issue");assert.equal(f.stage.querySelector(".vq-feedback-receipt").hidden,false);
 assert.equal(controller.setTopic("suggestion"),true);assert.equal(f.stage.querySelector(".vq-feedback-receipt").hidden,true);assert.equal(f.document.activeElement,f.message());
 const known=fixture();known.api.mountForm(known.stage,{mode:"contact",questionRef:"gq-synthetic-contact",editReference:true,hideTopic:true});assert.equal(known.input("question_id").type,"hidden");assert.equal(known.stage.querySelector(".vq-feedback-reference").hidden,true);known.message().value="Synthetic contact issue.";await known.submit();assert.equal(known.requests.at(-1).body.question_id,"gq-synthetic-contact");
});
test("only one request is sent while pending and late completion does not focus a closed dialog",async()=>{
 const f=fixture();f.api.attach(f.stage,{questionRef:"gq-pending",mode:"home"});await settle();const opener=f.stage.querySelector("button");await opener.click();let resolve;f.respond(()=>new Promise(done=>resolve=done));f.message().value="Synthetic pending report.";
 const pending=f.submit();await settle();await f.submit();assert.equal(f.requests.length,1);assert.equal(f.dialog().querySelector(".vq-feedback-send").disabled,true);
 await f.dialog().emit("keydown",{key:"Escape"});resolve({ok:true,json:async()=>({ok:true,ticket_reference:"VQ-1234567890ABCDEF1234",received_at:"2026-12-13T08:00:00Z",duplicate:false})});await pending;assert.equal(f.document.activeElement,opener);assert.equal(f.dialog(),null);
 await opener.click();assert.equal(f.dialog().querySelector(".vq-feedback-receipt").hidden,false);assert.equal(f.requests.length,1);
});

// Closing/reopening a report must not silently restore evidence the player removed.
test("question evidence opt-out persists across close, reopening and failed delivery",async()=>{
 const f=fixture();const snapshot={prompt:"What comes next?",options:["14","15"],limit_seconds:45};
 f.api.attach(f.stage,{questionRef:"gq-evidence-opt-out",mode:"free-library",timed:true,questionSnapshot:snapshot});await settle();const opener=f.stage.querySelector("button");await opener.click();
 assert.equal(f.input("include_evidence").checked,true);f.input("include_evidence").checked=false;await f.input("include_evidence").emit("change");
 await f.dialog().emit("keydown",{key:"Escape"});await opener.click();assert.equal(f.input("include_evidence").checked,false);
 await f.submit();assert.equal(f.requests.length,0);f.message().value="Synthetic opt-out report.";await f.message().emit("input");f.respond(async()=>({ok:false,json:async()=>({ok:false,error:"service_unavailable"})}));await f.submit();const first=f.requests.at(-1).body;assert.equal(Object.hasOwn(first,"question_snapshot"),false);
 await f.dialog().emit("keydown",{key:"Escape"});await opener.click();assert.equal(f.input("include_evidence").checked,false);await f.submit();assert.equal(f.requests.at(-1).body.request_id,first.request_id);assert.equal(Object.hasOwn(f.requests.at(-1).body,"question_snapshot"),false);
 f.input("include_evidence").checked=true;await f.input("include_evidence").emit("input");await f.submit();assert.notEqual(f.requests.at(-1).body.request_id,first.request_id);assert.deepEqual(f.requests.at(-1).body.question_snapshot,snapshot);
});

test("unsafe or oversized optional evidence cannot block an otherwise valid private report",async()=>{
 const plain={prompt:"How many?",options:["A","B"]};
 for(const snapshot of [
  {...plain,prompt:"password: synthetic"},
  {...plain,options:["A","B\u0000"]},
  {...plain,prompt:"\ud800"},
  {...plain,prompt:"🔷".repeat(1000),options:Array(16).fill("🔷".repeat(160))},
  {...plain,prompt:"A".repeat(1000),options:Array(16).fill("🔷".repeat(160)),selected_index:0,limit_seconds:20}
 ]){
  const f=fixture();
  f.api.attach(f.stage,{questionRef:"gq-evidence-bound",mode:"free-library",questionSnapshot:snapshot});
  await settle();await f.stage.querySelector("button").click();
  const fits=snapshot.prompt==="A".repeat(1000);
  assert.equal(!!f.input("include_evidence"),fits);
  if(!fits)f.message().value="Synthetic description for unsafe evidence.";
  await f.submit();assert.equal(f.requests.length,1);assert.equal(f.requests[0].body.question_id,"gq-evidence-bound");
  assert.equal(Object.hasOwn(f.requests[0].body,"question_snapshot"),fits);
 }
});

test("the attachment control tracks eligible topics and remembers opt-out when switching back",async()=>{
 const snapshot={prompt:"Which one?",options:["A","B"]};
 for(const topic of ["contact","suggestion","complaint","general-game"]){
  const f=fixture();
  f.api.attach(f.stage,{questionRef:"gq-synthetic-topic",mode:"daily-adaptive",questionSnapshot:snapshot});
  await settle();await f.stage.querySelector("button").click();
  const include=f.input("include_evidence");
  assert.equal(!!include.parentElement.hidden,false);
  include.checked=false;await include.emit("change");
  f.topic().value=topic;await f.topic().emit("change");
  assert.equal(include.parentElement.hidden,true);
  f.topic().value="technical_issue";await f.topic().emit("change");
  assert.equal(include.parentElement.hidden,false);
  assert.equal(include.checked,false);
  include.checked=true;await include.emit("change");
  f.topic().value=topic;await f.topic().emit("input");
  assert.equal(include.parentElement.hidden,true);
  f.message().value="Synthetic general report.";await f.submit();
  assert.equal(f.requests[0].body.topic,topic);
  assert.equal(Object.hasOwn(f.requests[0].body,"question_snapshot"),false);
 }
});

test("the help fallback never offers an attachment when the source reference is unavailable",async()=>{
 const f=fixture();
 f.api.attach(f.stage,{question:{},mode:"free-library",questionSnapshot:{prompt:"Which one?",options:["A","B"]}});
 await settle();await f.stage.querySelector("button").click();
 assert.equal(f.topic().value,"technical_issue");
 assert.equal(!!f.input("include_evidence"),false);
 await f.submit();assert.equal(f.requests.length,0);f.message().value="Synthetic technical issue.";
 await f.submit();
 assert.equal(f.requests.length,1);
 assert.equal(Object.hasOwn(f.requests[0].body,"question_snapshot"),false);
});

test("free library evidence follows the displayed shuffle and only records revealed answers",async()=>{
 const player=fs.readFileSync(path.join(root,"free-library-player.js"),"utf8");
 // Replace network startup with a deterministic round. Keep draw, choose and the feedback client real.
 const startup=player.lastIndexOf('if(typeof VQLocale!=="undefined")translate();');
 assert(startup>0);
 const script=new vm.Script(player.slice(0,startup)+`
  category="logic";lang=localeCode()==="zh-CN"?1:0;
  round=[{id:"gq-synthetic-shuffle",question:["What is 6 + 6?","六加六等于几？",["11|十一","12|十二","13|十三","14|十四"],1]}];
  options=[2,0,3,1];deadline=Date.now()+timerSeconds()*1000;
  draw();
  window.expire=()=>{deadline=0;timerTick();};
 })();`);
 for(const locale of ["en","zh-CN"])for(const action of ["pending","timeout","wrong","correct"]){
  const f=fixture(locale),nodes={quiz:f.stage};
  f.document.getElementById=id=>nodes[id]??=Object.assign(f.node("div"),{style:{}});
  f.box.addEventListener=()=>{};
  f.box.VQLocale.t=(en,zh)=>locale==="en"?en:zh;
  script.runInContext(f.box);
  const position=action==="correct"?3:action==="wrong"?1:null;
  if(action==="timeout")f.box.expire();
  if(position!==null)await nodes.choices.children[position].click();
  await settle();
  await f.stage.querySelector(".vq-feedback-trigger").click();
  await f.submit();
  const {question_id,question_snapshot:snapshot}=f.requests[0].body;
  assert.equal(question_id,"gq-synthetic-shuffle");
  assert.equal(snapshot.prompt,nodes.question.textContent);
  assert.deepEqual(snapshot.options,nodes.choices.children.map(button=>button.textContent));
  assert.equal(snapshot.options[3],locale==="en"?"12":"十二");
  if(position===null)assert(!Object.hasOwn(snapshot,"selected_index"));
  else assert.equal(snapshot.selected_index,position);
  if(action==="pending")assert(!Object.hasOwn(snapshot,"revealed_index"));
  else assert.equal(snapshot.revealed_index,3);
 }
});

test("a lost receipt followed by timeout and reopening retries the identical report",async()=>{
 for(const mode of ["daily-adaptive","free-library"]){
  const f=fixture();
  const snapshot={prompt:"Which number is even?",options:["3","2"],limit_seconds:45};
  async function open(timed){
   f.api.attach(f.stage,{mode,questionRef:"gq-synthetic-timeout",timed,
    questionSnapshot:timed?snapshot:{...snapshot,revealed_index:1}});
   await settle();
   await f.stage.querySelector(".vq-feedback-trigger").click();
  }
  await open(true);
  f.respond(async()=>{throw Error("lost response");});
  await f.submit();
  const first=f.requests[0].body;
  assert.deepEqual(first.question_snapshot,snapshot);
  await f.dialog().emit("keydown",{key:"Escape"});
  await open(false);
  await f.submit();
  assert.deepEqual(f.requests[1].body,first);
  // A deliberate edit is a new report with the now-visible answer.
  f.message().value="Synthetic change";await f.message().emit("input");
  await f.submit();
  assert.notEqual(f.requests[2].body.request_id,first.request_id);
  assert.equal(f.requests[2].body.question_snapshot.revealed_index,1);
  f.input("include_evidence").checked=false;await f.input("include_evidence").emit("change");
  await f.submit();
  assert(!Object.hasOwn(f.requests[3].body,"question_snapshot"));
  assert.notEqual(f.requests[3].body.request_id,f.requests[2].body.request_id);
 }
});

async function describedSubmit(f){if(!f.message().value.trim())f.message().value="Synthetic support description.";return f.submit();}
test("verified login email prefills on web and native; no session is attached to feedback",async()=>{
 for(const native of [false,true]){
  const f=fixture("en",{token:"signed-in-test",native});
  f.api.mountForm(f.stage,{mode:"contact"});await settle();
  assert.equal(f.input("reply_email").value,"verified@example.test");
  assert.equal(f.authRequests.length,1);assert.equal(f.authRequests[0].options.headers.Authorization,"Bearer signed-in-test");
  await describedSubmit(f);assert.equal(f.requests.length,1);assert.equal(f.requests[0].body.reply_email,"verified@example.test");assert.equal(f.requests[0].options.headers.Authorization,undefined);assert(!JSON.stringify(f.requests[0].body).includes("signed-in-test"));
  const again=f.stage.querySelector(".vq-feedback-secondary");await again.click();await settle();assert.equal(f.input("reply_email").value,"verified@example.test");
 }
});
test("user may edit or clear auto-filled email; guest still submits without email",async()=>{
 const f=fixture("en",{token:"signed-in-test"});f.api.mountForm(f.stage,{mode:"contact"});await settle();
 f.input("reply_email").value="different@example.test";await f.input("reply_email").emit("input");await describedSubmit(f);
 assert.equal(f.requests[0].body.reply_email,"different@example.test");
 await f.stage.querySelector(".vq-feedback-secondary").click();await settle();f.input("reply_email").value="";await f.input("reply_email").emit("input");await describedSubmit(f);
 assert.equal(f.requests[1].body.reply_email,undefined);
 const guest=fixture();guest.api.mountForm(guest.stage,{mode:"contact"});await describedSubmit(guest);assert.equal(guest.authRequests.length,0);assert.equal(guest.requests[0].body.reply_email,undefined);
});
test("late verification cannot overwrite a manually entered address or expose a signed-out account",async()=>{
 const f=fixture("en",{token:"old-account"});let resolve;
 f.respondAuth(()=>new Promise(done=>resolve=done));f.api.mountForm(f.stage,{mode:"contact"});await settle();
 f.input("reply_email").value="manual@example.test";await f.input("reply_email").emit("input");
 resolve({ok:true,json:async()=>({email:"old@example.test",email_confirmed_at:"2026-12-16"})});await settle();assert.equal(f.input("reply_email").value,"manual@example.test");
 f.setSession(null);await describedSubmit(f);assert.equal(f.requests.length,0);assert.equal(f.input("reply_email").value,"");
 await describedSubmit(f);assert.equal(f.requests.length,1);assert.equal(f.requests[0].body.reply_email,undefined);
});
test("unverified or expired login cannot prefill a reply email",async()=>{
 for(const auth of [async()=>({ok:true,json:async()=>({email:"unverified@example.test"})}),async()=>({ok:false,status:401})]){
  const f=fixture("en",{token:"invalid-test"});f.respondAuth(auth);f.api.mountForm(f.stage,{mode:"contact"});await settle();assert.equal(f.input("reply_email").value,"");await describedSubmit(f);assert.equal(f.requests[0].body.reply_email,undefined);
 }
});

test("submission uses only the address visible at the time of the click, even if verification completes later",async()=>{
 const f=fixture("en",{token:"account-A"});let resolve;
 f.respondAuth(()=>new Promise(done=>resolve=done));f.api.mountForm(f.stage,{mode:"contact"});await settle();
 assert.equal(f.input("reply_email").value,"");
 const pending=describedSubmit(f);resolve({ok:true,json:async()=>({email:"late@example.test",email_confirmed_at:"2026-12-16"})});await pending;await settle();
 assert.equal(f.requests.length,1);assert.equal(f.requests[0].body.reply_email,undefined);
 assert.equal(f.input("reply_email").value,"");
});

test("session change during lookup cannot leave a previous draft, manual reference or mailto link",async()=>{
 const f=fixture("en",{token:"account-A"});let resolve;
 f.respondAuth(()=>new Promise(done=>resolve=done));const controller=f.api.mountForm(f.stage,{mode:"contact",editReference:true});await settle();
 controller.setTopic("unclear_question");
 f.input("question_id").value="synthetic-old-ref";await f.input("question_id").emit("input");
 f.message().value="synthetic-old-draft";await f.message().emit("input");
 f.setSession(null);resolve({ok:true,json:async()=>({email:"old@example.test",email_confirmed_at:"2026-12-16"})});await settle();
 assert.equal(f.message().value,"");assert.equal(f.input("question_id").value,"");
 assert(!f.stage.querySelector(".vq-feedback-email").href.includes("synthetic-old"));
});

test("an in-flight receipt stays with the submitting session, including when the old account returns",async()=>{
 for(const emit of [false,true]){
  const f=fixture("en",{token:"account-A",native:true});let finish;
  f.api.mountForm(f.stage,{mode:"contact"});await settle();
  f.message().value="synthetic-previous-message";await f.message().emit("input");
  f.respond(()=>new Promise(done=>finish=done));const pending=describedSubmit(f);await settle();
  f.setSession(null);
  if(emit){
   f.box.fire("vq:native-session-changed");
   assert.equal(f.input("reply_email").value,"");assert.equal(f.message().value,"");
   f.setSession("account-A");f.box.fire("vq:native-session-changed");
  }
  finish({ok:true,json:async()=>({ok:true,ticket_reference:"VQ-1234567890ABCDEF1234",received_at:"2026-12-13T08:00:00Z",duplicate:false})});await pending;
  assert.equal(f.stage.querySelector(".vq-feedback-receipt").hidden,true);
  assert.equal(f.stage.querySelector(".vq-feedback-form").hidden,false);assert.equal(f.message().value,"");
  assert(!f.stage.querySelector(".vq-feedback-email").href.includes("synthetic-previous-message"));
  assert.equal(f.requests.length,1);
 }
});

test("session change after delivery clears the previous receipt and the mailto draft",async()=>{
 const f=fixture("en",{token:"account-A"});f.api.mountForm(f.stage,{mode:"contact"});await settle();
 f.message().value="synthetic-draft";await f.message().emit("input");await describedSubmit(f);
 assert.equal(f.stage.querySelector(".vq-feedback-receipt").hidden,false);
 f.setSession(null);f.box.fire("focus");
 assert.equal(f.stage.querySelector(".vq-feedback-receipt").hidden,true);
 assert.equal(f.stage.querySelector(".vq-feedback-ticket"),null);
 assert(!f.stage.querySelector(".vq-feedback-email").href.includes("synthetic-draft"));
});

test("switching users during a pending lookup offers only the new address",async()=>{
 const f=fixture("en",{token:"account-A",native:true});let resolve;
 f.respondAuth(()=>new Promise(done=>resolve=done));f.api.mountForm(f.stage,{mode:"contact"});await settle();
 f.respondAuth(async()=>({ok:true,json:async()=>({email:"current@example.test",email_confirmed_at:"2026-12-16"})}));
 f.setSession("account-B");f.box.fire("vq:native-session-changed");
 resolve({ok:true,json:async()=>({email:"previous@example.test",email_confirmed_at:"2026-12-16"})});await settle();
 assert.equal(f.authRequests.length,2);assert.equal(f.input("reply_email").value,"current@example.test");
 await describedSubmit(f);assert.equal(f.requests[0].body.reply_email,"current@example.test");
});

test("native vault readiness is consumed once and rejection leaves guest feedback available",async()=>{
 const f=fixture("en",{native:true});let reads=0;
 Object.defineProperty(f.box.VQNativeSession,"ready",{get(){reads++;return Promise.reject(Error("synthetic-unavailable"));}});
 f.api.mountForm(f.stage,{mode:"contact"});await settle();assert.equal(reads,1);
 await describedSubmit(f);assert.equal(f.requests.length,1);assert.equal(f.requests[0].body.reply_email,undefined);
});

test("completed native prefill can be explicitly removed in every supported locale",async()=>{
 for(const locale of ["en","zh-CN","es","pt-BR","ja","de","fr","zh-TW","id","ko"]){
  const f=fixture(locale,{native:true,token:"signed-in-test"});f.api.mountForm(f.stage,{mode:"contact"});await settle();
  assert.equal(f.input("reply_email").value,"verified@example.test");
  assert.equal(f.stage.querySelector("input:not(:disabled)").disabled,false);
  assert(f.stage.textContent.includes(f.registered.questionFeedback[locale].replyHelp));
  f.input("reply_email").value="";await f.input("reply_email").emit("input");await describedSubmit(f);
  assert.equal(f.requests[0].body.locale,locale);assert.equal(f.requests[0].body.reply_email,undefined);
 }
});

test("a v1 refusal preserves a single private ticket and tells the player the attachment was omitted",async()=>{
 for(const status of [400,413]){
  const f=fixture("zh-CN",{native:true,token:"signed-in-test"});
  f.api.attach(f.stage,{mode:"free-library",questionRef:"gq-v1-compat",questionSnapshot:{prompt:"A or B?",options:["A","B"],selected_index:1,revealed_index:0}});
  await settle();await f.stage.querySelector("button").click();await settle();
  const receipt={ok:true,ticket_reference:"VQ-1234567890ABCDEF1234",received_at:"2026-12-13T08:00:00Z",duplicate:true};
  f.respond(async()=>{
   if(f.requests.length===1)return{ok:false,status,json:async()=>({ok:false,error:"invalid_request"})};
   if(f.requests.length===2)throw Error("receipt lost");
   return{ok:true,status:200,json:async()=>receipt};
  });
  await describedSubmit(f);
  assert.equal(f.requests.length,2);
  const {question_snapshot,...minimal}=f.requests[0].body;
  assert.equal(question_snapshot.revealed_index,0);
  assert.equal(minimal.reply_email,"verified@example.test");
  assert.equal(minimal.question_id,"gq-v1-compat");
  assert.deepEqual(f.requests[1].body,minimal);
  assert.equal(f.dialog().querySelector(".vq-feedback-receipt").hidden,true);
  await describedSubmit(f);
  assert.deepEqual(f.requests[2].body,minimal);
  assert(f.dialog().querySelector(".vq-feedback-receipt").textContent.includes(f.registered.questionFeedback["zh-CN"].evidenceOmitted));
  for(const call of f.requests)assert(!JSON.stringify(call).includes("signed-in-test"));
 }
});

test("evidence fallback never retries an uncertain, sensitive, throttled or reattributed request",async()=>{
 for(const [status,error,changed] of [[400,"sensitive_information",false],[429,"rate_limited",false],[409,"request_conflict",false],[503,"service_unavailable",false],[400,"invalid_request",true]]){
  const f=fixture("en",{token:"signed-in-test"});
  f.api.attach(f.stage,{mode:"free-library",questionRef:"gq-fallback-guard",questionSnapshot:{prompt:"A or B?",options:["A","B"]}});
  await settle();await f.stage.querySelector("button").click();await settle();
  f.respond(async()=>{if(changed)f.setSession(null);return{ok:false,status,json:async()=>({ok:false,error})};});
  await describedSubmit(f);
  assert.equal(f.requests.length,1);assert.equal(f.dialog().querySelector(".vq-feedback-receipt").hidden,true);
 }
});

test("a verified reply address and attachment can be removed independently on web and native",async()=>{
 for(const native of [false,true])for(const dropEmail of [false,true]){
  const f=fixture("zh-TW",{native,token:"signed-in-test"});
  f.api.attach(f.stage,{mode:"free-library",questionRef:"gq-evidence-email",questionSnapshot:{prompt:"A or B?",options:["A","B"]}});
  await settle();await f.stage.querySelector("button").click();await settle();
  assert.equal(f.input("reply_email").value,"verified@example.test");
  if(dropEmail){f.input("reply_email").value="";await f.input("reply_email").emit("input");}
  else{f.input("include_evidence").checked=false;await f.input("include_evidence").emit("change");}
  await describedSubmit(f);
  const {body}=f.requests[0];
  assert.equal(!!body.question_snapshot,dropEmail);
  assert.equal(!!body.reply_email,!dropEmail);
  assert.equal(body.question_id,"gq-evidence-email");
  assert(!JSON.stringify(body).includes("signed-in-test"));
 }
});

test("all ten contact languages reject blank, whitespace, category and email only; description succeeds",async()=>{
 for(const locale of ["en","zh-CN","zh-TW","es","pt-BR","ja","de","fr","id","ko"]){
  const f=fixture(locale);f.api.mountForm(f.stage,{mode:"contact",editReference:true,topic:"technical_issue"});
  assert(f.stage.textContent.includes(f.registered.questionFeedback[locale].missingEvidence));
  f.input("reply_email").value="reply@example.test";
  for(const value of [""," \t\n　","\u200b"]){f.message().value=value;await f.submit();assert.equal(f.requests.length,0);assert.equal(f.stage.querySelector(".vq-feedback-status").textContent,f.registered.questionFeedback[locale].missingEvidence);}
  f.message().value="Synthetic description.";await f.submit();assert.equal(f.requests.length,1);
 }
});
test("snapshot-only reports may not fall back to a contentless reference",async()=>{
 const f=fixture();f.api.attach(f.stage,{questionRef:"snapshot-only",mode:"free-library",questionSnapshot:{prompt:"A or B?",options:["A","B"]}});
 await settle();await f.stage.querySelector("button").click();
 f.respond(async()=>({ok:false,status:400,json:async()=>({ok:false,error:"invalid_request"})}));
 await f.submit();assert.equal(f.requests.length,1);assert(f.requests[0].body.question_snapshot);assert.equal(f.requests[0].body.message,undefined);
});

test("English guest fixes a local error before sending, then sees the receipt without an email",async()=>{
 const f=fixture();f.api.mountForm(f.stage,{mode:"contact",topic:"technical_issue",hideTopic:true});
 const send=f.stage.querySelector(".vq-feedback-send"),status=f.stage.querySelector(".vq-feedback-status");
 assert.equal(send.textContent,"Send feedback");assert.equal(send.type,"submit");
 await f.submit();assert.equal(f.requests.length,0);assert.equal(send.textContent,"Send feedback");
 assert.equal(status.textContent,f.registered.questionFeedback.en.missingEvidence);
 f.message().value="The next question never appeared.";await f.message().emit("input");
 assert.equal(status.textContent,"");assert.equal(send.disabled,false);
 const receipt=f.stage.querySelector(".vq-feedback-receipt");let shown=false;
 receipt.scrollIntoView=()=>{shown=!receipt.hidden;};await f.submit();
 assert.equal(f.requests.length,1);assert.equal(f.requests[0].body.reply_email,undefined);
 assert.equal(f.authRequests.length,0);assert.equal(f.document.activeElement,receipt);assert(shown);
 assert.equal(receipt.querySelector(".vq-feedback-ticket").dataset.ticketReference,"VQ-1234567890ABCDEF1234");
});

test("hidden manual question references cannot taint a new topic or a subsequent report",async()=>{
 const f=fixture(),form=f.api.mountForm(f.stage,{mode:"contact",editReference:true,hideTopic:true});
 form.setTopic("unclear_question");f.input("question_id").value="not a valid reference";await f.input("question_id").emit("input");
 form.setTopic("technical_issue");await describedSubmit(f);
 assert.equal(f.requests.length,1);assert.equal(f.requests[0].body.question_id,undefined);
 await f.stage.querySelector(".vq-feedback-secondary").click();form.setTopic("unclear_question");
 f.input("question_id").value="gq-synthetic";await f.input("question_id").emit("input");await describedSubmit(f);
 assert.equal(f.requests[1].body.question_id,"gq-synthetic");await f.stage.querySelector(".vq-feedback-secondary").click();
 assert.equal(f.input("question_id").value,"");assert.equal(f.stage.querySelector(".vq-feedback-ticket"),null);
});

test("receipt must match the service contract and a lost receipt cannot change native retry metadata",async()=>{
 const f=fixture("en",{native:true});let builds=0;
 f.box.Capacitor={getPlatform:()=>"android",registerPlugin:()=>({feedbackInfo:async()=>{
  if(++builds===1)throw Error("temporary unavailability");
  return {currentBuild:10026,model:"Pixel 7",os:"15"};
 }})};
 f.api.mountForm(f.stage,{mode:"contact"});f.input("include_diagnostics").checked=true;
 const receipt={ok:true,ticket_reference:"VQ-1234567890ABCDEF1234",received_at:"2026-12-13T08:00:00Z",duplicate:true};
 for(const invalid of [{ticket_reference:[receipt.ticket_reference]},{received_at:"2026-12-13T08:00:00.1234567Z"},{}]){
  f.respond(async()=>({ok:true,json:async()=>({...receipt,...invalid})}));await describedSubmit(f);
  assert.deepEqual(f.requests.at(-1).body,f.requests[0].body);
  if(Object.keys(invalid).length)assert.equal(f.stage.querySelector(".vq-feedback-ticket"),null);
 }
 assert.equal(f.stage.querySelector(".vq-feedback-ticket").textContent,receipt.ticket_reference);
});

test("guest screenshot remains private, takes the place of a description and is cleared for another report",async()=>{
 const f=fixture(),create=f.document.createElement,jpeg="/9j/"+"A".repeat(40);
 f.document.createElement=tag=>{
  const node=create(tag);
  if(tag==="canvas"){node.getContext=()=>({fillRect(){},drawImage(){},getImageData(x,y,width,height){return{width,height};},putImageData(image){node.rendered=image;}});node.toDataURL=()=>"data:image/jpeg;base64,"+jpeg;}
  return node;
 };
 f.box.createImageBitmap=async()=>({width:100,height:80});
 f.api.mountForm(f.stage,{mode:"contact",topic:"technical_issue"});
 const file=f.input("screenshot"),preview=f.stage.querySelector(".vq-feedback-screenshot");
 file.files=[{type:"image/png",size:128}];await file.emit("change");
 assert(!preview.hidden);assert.equal(preview.rendered.width,100);assert.equal(preview.rendered.height,80);assert(!f.stage.querySelector(".vq-feedback-email").href.includes(jpeg));
 await f.submit();assert.equal(f.requests.length,1);assert.equal(f.requests[0].body.screenshot_jpeg,jpeg);
 assert.equal(f.requests[0].body.reply_email,undefined);assert.equal(f.requests[0].body.message,undefined);
 await f.stage.querySelector(".vq-feedback-secondary").click();assert(preview.hidden);await f.submit();assert.equal(f.requests.length,1);
});

test("late verified email cannot change a retry after the original anonymous reply address was left blank",async()=>{
 const f=fixture("en",{token:"signed-in"});let finish;
 f.respondAuth(()=>new Promise(done=>finish=done));f.api.mountForm(f.stage,{mode:"contact"});await settle();
 f.respond(async()=>{throw Error("lost receipt");});await describedSubmit(f);
 finish({ok:true,json:async()=>({email:"late@example.test",email_confirmed_at:"2026-12-16"})});await settle();
 assert.equal(f.input("reply_email").value,"");await f.submit();assert.deepEqual(f.requests[1].body,f.requests[0].body);
});

test("zero-width mailto and invisible snapshot fallback do not deliver empty reports",async()=>{
 const f=fixture();f.api.open({questionRef:"gq-1",mode:"free-library",questionSnapshot:{prompt:"Which?",options:["A","B"]}});
 f.message().value="\u200b";await f.message().emit("input");
 const event=await f.dialog().querySelector(".vq-feedback-email").click();assert(event.defaultPrevented);
 f.respond(async()=>({ok:false,status:400,json:async()=>({ok:false,error:"invalid_request"})}));
 await f.submit();assert.equal(f.requests.length,1);assert.equal(f.requests[0].body.message,undefined);
});

test("guest question report returns one visible Android-style receipt after clearing the reply address",async()=>{
 for(const locale of ["en","zh-CN","es","pt-BR","ja","de","fr","zh-TW","id","ko"]){
  const f=fixture(locale,{native:true});
  f.box.Capacitor={getPlatform:()=>"android"};
  const form=f.api.mountForm(f.stage,{surface:"contact",mode:"contact",editReference:true,hideTopic:true,locale,topic:"contact"});
  form.setTopic("unclear_question");
  for(const [field,value] of [[f.input("question_id"),"ui:feedback-probe"],[f.message(),"Question feedback test"],[f.input("reply_email"),"fixture@example.invalid"],[f.input("reply_email"),""]]){
   field.value=value;await field.emit("input");
  }
  const send=f.stage.querySelector(".vq-feedback-send");
  assert.equal(send.type,"submit");assert(!send.disabled);
  await f.submit();
  assert.equal(f.requests.length,1);assert.equal(f.authRequests.length,0);
  const {body,options}=f.requests[0];
  assert.equal(body.platform,"android");assert.equal(body.locale,locale);
  assert.equal(body.topic,"unclear_question");assert.equal(body.question_id,"ui:feedback-probe");
  assert.equal(body.message,"Question feedback test");assert(!("reply_email" in body));assert(!("token" in body));
  assert(!new Headers(options.headers).has("Authorization"));
  const receipt=f.stage.querySelector(".vq-feedback-receipt");
  assert(!receipt.hidden);assert.equal(receipt.querySelector(".vq-feedback-ticket").textContent,"VQ-1234567890ABCDEF1234");
 }
});
