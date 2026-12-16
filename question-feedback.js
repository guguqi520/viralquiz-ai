/* Private, explicit user feedback. No background reporting or persistent drafts.
 * Gameplay clocks and answers remain owned by their original game controllers. */
(function(root){"use strict";
const ENDPOINT="https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/player-feedback";
const PUBLISHABLE="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const VERSION="20261216-feedback-email";
const LOCALES=root.VQLocale?.supported||["en","zh-CN","es","pt-BR","ja","de","fr",...(root.VQNewLocales?.ready||[])];
const QUESTION_TOPICS=new Set(["wrong_answer","unclear_question","broken_question","translation_issue"]);
const TOPICS=[...QUESTION_TOPICS,"technical_issue","contact","complaint","suggestion","general-game"];
const REFERENCE=/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/;
const drafts=new Map(),references=new WeakMap();
let sequence=0,activeDialog=null,draftSessionToken;
const locale=()=>LOCALES.includes(root.VQLocale?.get())?root.VQLocale.get():"en";
const text=(key,vars={},code=locale())=>root.VQQuestionFeedbackCopy?.message(key,code,vars)||key;
const codePoints=value=>Array.from(value).length;
const validReference=value=>typeof value==="string"&&REFERENCE.test(value);
const slug=value=>typeof value==="string"&&/^[a-z0-9][a-z0-9-]{0,39}$/.test(value)?value:"contact";
// Read the existing sign-in session only in memory; do not send it to feedback intake.
function sessionToken(){
 try{
  const saved=root.VQNativeSession?root.VQNativeSession.read():JSON.parse(root.sessionStorage?.getItem("viralquiz_auth_tab_session")||"null");
  return typeof saved?.token==="string"&&saved.token.length>0?saved.token:null;
 }catch{return null;}
}
async function verifiedReplyEmail(){
 // Wait briefly for the native encrypted vault, never force a login or refresh.
 let timeout;
 try{
  const ready=root.VQNativeSession?.ready;
  if(ready)await Promise.race([ready,new Promise(resolve=>{timeout=setTimeout(resolve,1500);})]);
 }catch{return null;}finally{clearTimeout(timeout);}
 const token=sessionToken();if(!token)return null;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4000);
 try{
  const response=await root.fetch("https://trfnodkchvztuomvvtkm.supabase.co/auth/v1/user",{method:"GET",headers:{apikey:PUBLISHABLE,Authorization:"Bearer "+token},cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:controller.signal});
  if(!response.ok||sessionToken()!==token)return null;
  const user=await response.json();
  const email=typeof user?.email==="string"?user.email.trim():"";
  if(sessionToken()!==token||!user?.email_confirmed_at||user.is_anonymous===true||!email||email.length>254||!/^[\x21-\x7E]+$/.test(email)||!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email))return null;
  return {email,token};
 }catch{return null;}finally{clearTimeout(timer);}
}
function platform(){try{const value=root.Capacitor?.getPlatform?.();return ["android","ios"].includes(value)?value:"web";}catch{return "web";}}
function uuid(){
 if(root.crypto?.randomUUID)return root.crypto.randomUUID();
 if(!root.crypto?.getRandomValues)throw Error("service_unavailable");
 const bytes=new Uint8Array(16);root.crypto.getRandomValues(bytes);bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const hex=Array.from(bytes,n=>n.toString(16).padStart(2,"0")).join("");
 return hex.slice(0,8)+"-"+hex.slice(8,12)+"-"+hex.slice(12,16)+"-"+hex.slice(16,20)+"-"+hex.slice(20);
}
async function reference(question){
 if(validReference(question))return question;
 if(validReference(question?.id))return question.id;
 if(validReference(question?.question_id))return question.question_id;
 if(!Array.isArray(question)||!Array.isArray(question[2])||typeof question[0]!=="string")throw Error("invalid_reference");
 if(references.has(question))return references.get(question);
 // Hash the original public data, never the shuffled display positions. The
 // digest is the only value used outside this page; no text or answer is sent.
 const task=(async()=>{
  if(!root.crypto?.subtle)throw Error("service_unavailable");
  const canonical=JSON.stringify([question[0],question[1],question[2],question[3]??null]);
  const bytes=await root.crypto.subtle.digest("SHA-256",new TextEncoder().encode(canonical));
  return "legacy:v1:"+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
 })();
 references.set(question,task);return task;
}
function values(input,context){
 const topic=input.topic,message=String(input.message||"").trim(),email=String(input.reply_email||"").trim(),questionId=String(input.question_id||"").trim();
 if(!TOPICS.includes(topic))throw Error("invalid_request");
 if(questionId&&!validReference(questionId))throw Error("invalid_reference");
 if(QUESTION_TOPICS.has(topic)&&!questionId)throw Error("missing_reference");
 if(codePoints(message)>1500)throw Error("message_long");
 if(email&&(email.length>254||!/^[\x21-\x7E]+$/.test(email)||!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)))throw Error("invalid_email");
 const result={action:"submit",topic,locale:LOCALES.includes(context.locale)?context.locale:locale(),mode:slug(context.mode||context.surface),platform:platform(),version:VERSION};
 if(questionId)result.question_id=questionId;
 if(message)result.message=message;
 if(email)result.reply_email=email;
 return result;
}
async function deliver(state,input,context){
 const body=values(input,context),signature=JSON.stringify(body);
 if(state.signature!==signature){state.requestId=uuid();state.signature=signature;}
 body.request_id=state.requestId;
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 try{
  // Feedback submission is still available without an account. Never attach
  // the sign-in token to the feedback payload or endpoint.
  const response=await root.fetch(ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json",apikey:PUBLISHABLE},body:JSON.stringify(body),credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:controller.signal});
  const data=await response.json().catch(()=>null);
  if(!response.ok||data?.ok!==true)throw Error(data?.error||"service_unavailable");
  if(!/^VQ-[0-9A-F]{20}$/.test(data.ticket_reference)||typeof data.received_at!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(data.received_at)||!Number.isFinite(Date.parse(data.received_at))||typeof data.duplicate!=="boolean")throw Error("service_unavailable");
  return {ticket_reference:data.ticket_reference,received_at:data.received_at,duplicate:data.duplicate};
 }finally{clearTimeout(timeout);}
}
function emailURL(input,context){
 const lines=[text(input.topic,{},context.locale),input.question_id?text("reference",{},context.locale)+": "+input.question_id:"",input.message||""].filter(Boolean);
 return "mailto:viralquizai@gmail.com?subject="+encodeURIComponent("ViralQuiz "+text(input.topic,{},context.locale))+"&body="+encodeURIComponent(lines.join("\n\n"));
}
const api={reference,validReference};
if(typeof module!=="undefined"&&module.exports)module.exports={reference,validReference,values,deliver,emailURL,codePoints,TOPICS,VERSION,verifiedReplyEmail,sessionToken};
if(!root.document){root.VQQuestionFeedback=Object.freeze(api);return;}
const document=root.document;
function element(tag,className,value){const node=document.createElement(tag);if(className)node.className=className;if(value!==undefined)node.textContent=value;return node;}
function localizedLink(path,label,code){const node=element("a","",text(label,{},code));node.href=root.VQLocale?.withLocale(path)||path;return node;}
function stateFor(key,context){
 const token=sessionToken();if(draftSessionToken!==undefined&&draftSessionToken!==token)drafts.clear();draftSessionToken=token;
 if(!drafts.has(key))drafts.set(key,{topic:context.topic||(context.questionRef?"unclear_question":"contact"),message:"",reply_email:"",emailEdited:false,question_id:context.questionRef||"",pending:false,receipt:null,error:null,signature:null,requestId:null,listeners:new Set()});
 return drafts.get(key);
}
function errorKey(error){return ({missing_reference:"missingReference",invalid_reference:"invalidReference",invalid_email:"invalidEmail",message_long:"messageLong",sensitive_information:"sensitive",invalid_request:"invalidRequest",request_conflict:"invalidRequest",rate_limited:"rateLimited"})[error]||"errorGeneral";}
function form(container,context={}){
 const code=LOCALES.includes(context.locale)?context.locale:locale(),ctx=Object.freeze({...context,locale:code});
 const key=context.draftKey||((context.questionRef||"general")+":"+slug(context.mode||context.surface)+":"+code),state=stateFor(key,ctx),prefix="vq-feedback-"+(++sequence);
 let formSession=sessionToken(),disposed=false,lookup=null,identityChanges=0;
 if(!state.emailEdited)state.reply_email="";
 const wrap=element("div","vq-feedback"),body=element("form","vq-feedback-form");body.noValidate=true;body.autocomplete="off";
 const summary=element("section","vq-feedback-receipt");summary.hidden=true;summary.tabIndex=-1;summary.setAttribute("role","status");
 const label=(key,input)=>{const item=element("label","vq-feedback-label",text(key,{},code));item.htmlFor=input.id;return item;};
 const topic=element("select");topic.id=prefix+"-topic";topic.name="topic";
 const editableReference=context.editReference===true&&!context.questionRef;
 const availableTopics=context.questionRef||editableReference?TOPICS:TOPICS.filter(name=>!QUESTION_TOPICS.has(name));
 for(const name of availableTopics){const option=element("option","",text(name,{},code));option.value=name;topic.append(option);}topic.value=availableTopics.includes(state.topic)?state.topic:"contact";
 const topicBox=element("div","vq-feedback-topic");topicBox.hidden=context.hideTopic===true;topicBox.append(label("chooseTopic",topic),topic);body.append(topicBox);
 const refBox=element("div","vq-feedback-reference");
 const question=element("input");question.id=prefix+"-reference";question.name="question_id";question.type=editableReference?"text":"hidden";question.maxLength=160;question.autocomplete="off";question.spellcheck=false;question.value=state.question_id;
 question.readOnly=!editableReference;
 const refNote=element("p","vq-feedback-note",text("referenceHelp",{},code));refNote.id=prefix+"-reference-note";question.setAttribute("aria-describedby",refNote.id);
 refBox.append(label("reference",question),question);if(!question.readOnly)refBox.append(refNote);body.append(refBox);
 const message=element("textarea");message.id=prefix+"-message";message.name="message";message.rows=4;message.maxLength=3000;message.value=state.message;message.placeholder=text("messagePlaceholder",{},code);message.autocomplete="off";
 const counter=element("p","vq-feedback-counter");counter.id=prefix+"-count";message.setAttribute("aria-describedby",counter.id);
 const email=element("input");email.id=prefix+"-email";email.name="reply_email";email.type="email";email.maxLength=254;email.autocomplete="off";email.inputMode="email";email.value=state.reply_email;
 const emailHelp=element("p","vq-feedback-note",text("replyHelp",{},code));emailHelp.id=prefix+"-email-help";email.setAttribute("aria-describedby",emailHelp.id);
 const privacy=element("p","vq-feedback-note",text("privacyNote",{},code));
 body.append(label("messageLabel",message),message,counter,label("replyLabel",email),email,emailHelp,privacy);
 const status=element("p","vq-feedback-status");status.setAttribute("role","status");status.setAttribute("aria-live","polite");status.tabIndex=-1;
 const actions=element("div","vq-feedback-actions"),send=element("button","vq-feedback-send",text("send",{},code));send.type="submit";
 const mail=element("a","vq-feedback-email",text("openEmail",{},code));
 const emailNote=element("span","vq-feedback-note vq-feedback-mail-note",text("emailShort",{},code));emailNote.id=prefix+"-mail-note";mail.setAttribute("aria-describedby",emailNote.id);
 const emailAlternative=element("div","vq-feedback-email-alternative");emailAlternative.append(mail,emailNote);actions.append(send,emailAlternative);body.append(status,actions,element("p","vq-feedback-note vq-feedback-draft-note",text("draftNote",{},code)));
 wrap.append(body,summary);container.replaceChildren(wrap);
 const input=()=>({topic:topic.value,message:message.value,reply_email:email.value,question_id:question.value});
 function checkSession(){
  const token=sessionToken();if(token===formSession)return false;
  if(drafts.get(key)===state){drafts.clear();draftSessionToken=token;drafts.set(key,state);}
  // Never let a late lookup, mailto fallback or receipt outlive its owner.
  // A new Android form may still be waiting for its initial vault restore.
  const reset=!!formSession||state.pending||!!state.receipt;
  formSession=token;
  if(reset){
   identityChanges++;email.value="";message.value="";if(editableReference)question.value="";
   state.emailEdited=false;state.signature=null;state.requestId=null;state.error=null;state.receipt=null;
   summary.replaceChildren();sync();paint();
  }
  return true;
 }
 function populate(){
  if(lookup)return lookup;
  if(state.emailEdited||disposed||state.pending||state.receipt)return Promise.resolve();
  const generation=identityChanges;
  lookup=(async()=>{
   const result=await verifiedReplyEmail();
   if(disposed)return;
   checkSession();
   if(result&&generation===identityChanges&&result.token===formSession&&!state.pending&&!state.receipt&&!state.emailEdited&&!email.value){email.value=result.email;sync();}
  })().finally(()=>{
   lookup=null;
   if(generation!==identityChanges&&formSession&&!disposed&&!state.pending&&!state.receipt&&!state.emailEdited&&!email.value)void populate();
  });
  return lookup;
 }
 function onFocus(){if(!disposed&&checkSession())void populate();}
 mail.addEventListener("click",event=>{if(checkSession()){event.preventDefault();void populate();}});
 function sync(){
  Object.assign(state,input());counter.textContent=text("characters",{count:codePoints(message.value)},code);
  refBox.hidden=!editableReference||!QUESTION_TOPICS.has(topic.value);question.required=QUESTION_TOPICS.has(topic.value);
  mail.href=emailURL(input(),ctx);
 }
 function paint(){
  if(state.receipt){
   body.hidden=true;summary.hidden=false;summary.replaceChildren(element("h3","",text("successTitle",{},code)),element("p","",text("received",{ticket:state.receipt.ticket_reference},code)));
   const ticket=element("code","vq-feedback-ticket",state.receipt.ticket_reference);ticket.dataset.ticketReference=state.receipt.ticket_reference;summary.append(ticket);
   if(state.receipt.duplicate)summary.append(element("p","vq-feedback-note",text("duplicate",{},code)));
   const again=element("button","vq-feedback-secondary",text("another",{},code));again.type="button";again.onclick=()=>{
    state.receipt=null;state.signature=null;state.requestId=null;state.error=null;state.message="";state.reply_email="";state.emailEdited=false;message.value="";email.value="";sync();paint();void populate();(context.hideTopic?message:topic).focus();
   };summary.append(again);return;
  }
  body.hidden=false;summary.hidden=true;
  for(const control of [topic,question,message,email,send])control.disabled=state.pending;
  send.textContent=text(state.pending?"sending":state.error?"retry":"send",{},code);
  status.textContent=state.pending?text("sending",{},code):state.error?text(errorKey(state.error),{},code):"";
  status.classList.toggle("is-error",!!state.error);status.setAttribute("role",state.error?"alert":"status");
 }
 for(const control of [topic,question,message,email])control.addEventListener("input",()=>{checkSession();if(control===email)state.emailEdited=true;sync();});
 topic.addEventListener("change",sync);
 const notify=()=>{for(const listener of state.listeners)listener();};
 state.listeners.add(paint);sync();paint();for(const event of ["focus","storage","vq:native-session-changed"])root.addEventListener?.(event,onFocus);void populate();
 body.addEventListener("submit",async event=>{
  event.preventDefault();if(state.pending||state.receipt)return;
  if(disposed)return;
  const previousGeneration=identityChanges;checkSession();
  if(previousGeneration!==identityChanges){state.error="invalid_request";notify();void populate();return;}
  // Submit exactly what the player could review at click time. A late email
  // lookup must never add an address to a blank or already submitted form.
  const generation=identityChanges,submission=input();
  state.pending=true;state.error=null;notify();
  try{
   const receipt=await deliver(state,submission,ctx);
   checkSession();if(generation!==identityChanges)return;
   state.receipt=receipt;state.emailEdited=false;message.value="";email.value="";sync();
   state.signature=null;state.requestId=null;
  }
  catch(error){checkSession();if(generation===identityChanges)state.error=error.message||"service_unavailable";}
  finally{
   state.pending=false;notify();
   if(generation!==identityChanges){void populate();}
   else if(wrap.isConnected){(state.receipt?summary:status).focus({preventScroll:true});}
  }
 });
 return Object.freeze({setTopic(value){if(!availableTopics.includes(value)||state.pending)return false;checkSession();if(state.receipt){state.receipt=null;state.signature=null;state.requestId=null;}topic.value=value;state.error=null;sync();paint();void populate();(context.hideTopic?message:topic).focus();return true;},focus(){(context.hideTopic?message:topic).focus();},destroy(){disposed=true;for(const event of ["focus","storage","vq:native-session-changed"])root.removeEventListener?.(event,onFocus);state.listeners.delete(paint);},get element(){return wrap;}});
}
function open(context={},opener=document.activeElement){
 activeDialog?.close();
 const code=LOCALES.includes(context.locale)?context.locale:locale(),dialog=element("dialog","vq-feedback-dialog");dialog.setAttribute("aria-modal","true");
 const heading=element("h2","",text(context.questionRef?"reportTitle":"helpContact",{},code));heading.id="vq-feedback-dialog-title";dialog.setAttribute("aria-labelledby",heading.id);
 const top=element("div","vq-feedback-dialog-top"),closeButton=element("button","vq-feedback-close","×");closeButton.type="button";closeButton.setAttribute("aria-label",text("close",{},code));top.append(heading,closeButton);
 dialog.append(top,element("p","vq-feedback-intro",text("intro",{},code)));
 const clockNote=element("p","vq-feedback-note vq-feedback-clock-note",text("timerContinues",{},code));clockNote.hidden=context.timed!==true;dialog.append(clockNote);
 const holder=element("div");dialog.append(holder);document.body.append(dialog);
 const controller=form(holder,{...context,locale:code,editReference:false});let finished=false;const hidden=[];
 function cleanup(){
  if(finished)return;finished=true;controller.destroy();dialog.remove();for(const [node,inert] of hidden)node.inert=inert;
  if(activeDialog?.element===dialog)activeDialog=null;
  if(opener?.isConnected&&typeof opener.focus==="function"&&!opener.disabled)opener.focus({preventScroll:true});
  else document.querySelector(".vq-feedback-trigger:not(:disabled),#question,main h1")?.focus?.({preventScroll:true});
 }
 function close(){if(dialog.open&&typeof dialog.close==="function")dialog.close();cleanup();}
 closeButton.onclick=close;dialog.addEventListener("cancel",event=>{event.preventDefault();close();});dialog.addEventListener("close",cleanup);
 dialog.addEventListener("keydown",event=>{
  if(event.key==="Escape"){event.preventDefault();close();return;}
  if(event.key!=="Tab")return;
  const nodes=[...dialog.querySelectorAll("button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex='0']")].filter(node=>!node.closest("[hidden]")&&node.getClientRects().length);
  if(!nodes.length){event.preventDefault();closeButton.focus();return;}
  const first=nodes[0],last=nodes[nodes.length-1];
  if(event.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
 });
 activeDialog={element:dialog,close,clockNote,questionRef:context.questionRef||null,mode:slug(context.mode||context.surface)};
 if(typeof dialog.showModal==="function")dialog.showModal();
 else{dialog.setAttribute("open","");dialog.setAttribute("role","dialog");dialog.classList.add("vq-feedback-fallback");for(const child of document.body.children)if(child!==dialog){hidden.push([child,child.inert]);child.inert=true;}}
 closeButton.focus();return activeDialog;
}
function updateTimerNotice(questionRef,context){
 if(!activeDialog)return;
 const same=questionRef?questionRef===activeDialog.questionRef:!activeDialog.questionRef&&slug(context.mode||context.surface)===activeDialog.mode;
 activeDialog.clockNote.hidden=context.timed!==true||!same;
}
function attach(container,context={}){
 if(!container?.append)return null;
 for(const old of [...container.children])if(old.classList?.contains("vq-question-tools"))old.remove();
 const code=LOCALES.includes(context.locale)?context.locale:locale(),tools=element("div","vq-question-tools"),button=element("button","vq-feedback-trigger",text(context.questionRef||context.question?"reportQuestion":"gameHelp",{},code));button.type="button";
 const help=localizedLink("contact.html","helpContact",code);help.className="vq-feedback-help";
 tools.append(button,help);container.append(tools);
 // Capture this rendered question, never a future round's global state.
 const captured={locale:code,mode:slug(context.mode||context.surface),surface:context.surface,timed:context.timed===true,topic:context.topic};
 const source=context.questionRef||context.question;
 if(!source){updateTimerNotice(null,captured);button.onclick=()=>open(captured,button);return tools;}
 button.disabled=true;button.setAttribute("aria-label",text("referencePreparing",{},code));
 reference(source).then(questionRef=>{
  if(!tools.isConnected)return;
  updateTimerNotice(questionRef,captured);
  tools.dataset.questionReference=questionRef;button.disabled=false;button.removeAttribute("aria-label");
  const bound=Object.freeze({...captured,questionRef});button.onclick=()=>open(bound,button);
  const path="contact.html?question_id="+encodeURIComponent(questionRef)+"&mode="+encodeURIComponent(bound.mode);help.href=root.VQLocale?.withLocale(path)||path;
 }).catch(()=>{
  if(!tools.isConnected)return;button.disabled=false;button.removeAttribute("aria-label");button.textContent=text("gameHelp",{},code);button.onclick=()=>open({...captured,topic:"technical_issue"},button);
 });
 return tools;
}
Object.assign(api,{attach,open,mountForm:form});root.VQQuestionFeedback=Object.freeze(api);
})(typeof window!=="undefined"?window:globalThis);
