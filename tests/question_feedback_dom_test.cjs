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
 f.input("question_id").value="gq-synthetic";await f.input("question_id").emit("input");f.respond(async()=>({ok:false,json:async()=>({ok:false,error:"rate_limited"})}));await f.submit();const id=f.requests[0].body.request_id;assert.equal(Object.hasOwn(f.requests[0].body,"message"),false);
 f.message().value="An updated synthetic note.";await f.message().emit("input");await f.submit();assert.notEqual(f.requests.at(-1).body.request_id,id);assert.equal(f.message().value,"An updated synthetic note.");
 assert(f.stage.querySelector(".vq-feedback-email").href.startsWith("mailto:viralquizai@gmail.com?"));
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
 const known=fixture();known.api.mountForm(known.stage,{mode:"contact",questionRef:"gq-synthetic-contact",editReference:true,hideTopic:true});assert.equal(known.input("question_id").type,"hidden");assert.equal(known.stage.querySelector(".vq-feedback-reference").hidden,true);await known.submit();assert.equal(known.requests.at(-1).body.question_id,"gq-synthetic-contact");
});
test("only one request is sent while pending and late completion does not focus a closed dialog",async()=>{
 const f=fixture();f.api.attach(f.stage,{questionRef:"gq-pending",mode:"home"});await settle();const opener=f.stage.querySelector("button");await opener.click();let resolve;f.respond(()=>new Promise(done=>resolve=done));
 const pending=f.submit();await settle();await f.submit();assert.equal(f.requests.length,1);assert.equal(f.dialog().querySelector(".vq-feedback-send").disabled,true);
 await f.dialog().emit("keydown",{key:"Escape"});resolve({ok:true,json:async()=>({ok:true,ticket_reference:"VQ-1234567890ABCDEF1234",received_at:"2026-12-13T08:00:00Z",duplicate:false})});await pending;assert.equal(f.document.activeElement,opener);assert.equal(f.dialog(),null);
 await opener.click();assert.equal(f.dialog().querySelector(".vq-feedback-receipt").hidden,false);assert.equal(f.requests.length,1);
});

test("verified login email prefills on web and native; no session is attached to feedback",async()=>{
 for(const native of [false,true]){
  const f=fixture("en",{token:"signed-in-test",native});
  f.api.mountForm(f.stage,{mode:"contact"});await settle();
  assert.equal(f.input("reply_email").value,"verified@example.test");
  assert.equal(f.authRequests.length,1);assert.equal(f.authRequests[0].options.headers.Authorization,"Bearer signed-in-test");
  await f.submit();assert.equal(f.requests.length,1);assert.equal(f.requests[0].body.reply_email,"verified@example.test");assert.equal(f.requests[0].options.headers.Authorization,undefined);assert(!JSON.stringify(f.requests[0].body).includes("signed-in-test"));
  const again=f.stage.querySelector(".vq-feedback-secondary");await again.click();await settle();assert.equal(f.input("reply_email").value,"verified@example.test");
 }
});
test("user may edit or clear auto-filled email; guest still submits without email",async()=>{
 const f=fixture("en",{token:"signed-in-test"});f.api.mountForm(f.stage,{mode:"contact"});await settle();
 f.input("reply_email").value="different@example.test";await f.input("reply_email").emit("input");await f.submit();
 assert.equal(f.requests[0].body.reply_email,"different@example.test");
 await f.stage.querySelector(".vq-feedback-secondary").click();await settle();f.input("reply_email").value="";await f.input("reply_email").emit("input");await f.submit();
 assert.equal(f.requests[1].body.reply_email,undefined);
 const guest=fixture();guest.api.mountForm(guest.stage,{mode:"contact"});await guest.submit();assert.equal(guest.authRequests.length,0);assert.equal(guest.requests[0].body.reply_email,undefined);
});
test("late verification cannot overwrite a manually entered address or expose a signed-out account",async()=>{
 const f=fixture("en",{token:"old-account"});let resolve;
 f.respondAuth(()=>new Promise(done=>resolve=done));f.api.mountForm(f.stage,{mode:"contact"});await settle();
 f.input("reply_email").value="manual@example.test";await f.input("reply_email").emit("input");
 resolve({ok:true,json:async()=>({email:"old@example.test",email_confirmed_at:"2026-12-16"})});await settle();assert.equal(f.input("reply_email").value,"manual@example.test");
 f.setSession(null);await f.submit();assert.equal(f.requests.length,0);assert.equal(f.input("reply_email").value,"");
 await f.submit();assert.equal(f.requests.length,1);assert.equal(f.requests[0].body.reply_email,undefined);
});
test("unverified or expired login cannot prefill a reply email",async()=>{
 for(const auth of [async()=>({ok:true,json:async()=>({email:"unverified@example.test"})}),async()=>({ok:false,status:401})]){
  const f=fixture("en",{token:"invalid-test"});f.respondAuth(auth);f.api.mountForm(f.stage,{mode:"contact"});await settle();assert.equal(f.input("reply_email").value,"");await f.submit();assert.equal(f.requests[0].body.reply_email,undefined);
 }
});

test("submission uses only the address visible at the time of the click, even if verification completes later",async()=>{
 const f=fixture("en",{token:"account-A"});let resolve;
 f.respondAuth(()=>new Promise(done=>resolve=done));f.api.mountForm(f.stage,{mode:"contact"});await settle();
 assert.equal(f.input("reply_email").value,"");
 const pending=f.submit();resolve({ok:true,json:async()=>({email:"late@example.test",email_confirmed_at:"2026-12-16"})});await pending;await settle();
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
  f.respond(()=>new Promise(done=>finish=done));const pending=f.submit();await settle();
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
 f.message().value="synthetic-draft";await f.message().emit("input");await f.submit();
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
 await f.submit();assert.equal(f.requests[0].body.reply_email,"current@example.test");
});

test("native vault readiness is consumed once and rejection leaves guest feedback available",async()=>{
 const f=fixture("en",{native:true});let reads=0;
 Object.defineProperty(f.box.VQNativeSession,"ready",{get(){reads++;return Promise.reject(Error("synthetic-unavailable"));}});
 f.api.mountForm(f.stage,{mode:"contact"});await settle();assert.equal(reads,1);
 await f.submit();assert.equal(f.requests.length,1);assert.equal(f.requests[0].body.reply_email,undefined);
});

test("completed native prefill can be explicitly removed in every supported locale",async()=>{
 for(const locale of ["en","zh-CN","es","pt-BR","ja","de","fr","zh-TW","id","ko"]){
  const f=fixture(locale,{native:true,token:"signed-in-test"});f.api.mountForm(f.stage,{mode:"contact"});await settle();
  assert.equal(f.input("reply_email").value,"verified@example.test");
  assert.equal(f.stage.querySelector("input:not(:disabled)").disabled,false);
  assert(f.stage.textContent.includes(f.registered.questionFeedback[locale].replyHelp));
  f.input("reply_email").value="";await f.input("reply_email").emit("input");await f.submit();
  assert.equal(f.requests[0].body.locale,locale);assert.equal(f.requests[0].body.reply_email,undefined);
 }
});
