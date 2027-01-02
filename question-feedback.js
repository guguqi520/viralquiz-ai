/* Private, explicit user feedback. No background reporting or persistent drafts.
 * Gameplay clocks and answers remain owned by their original game controllers. */
(function(root){"use strict";
const ENDPOINT="https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/player-feedback";
const PUBLISHABLE="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const VERSION="20261225-feedback-required";
const SCREENSHOT_MAX=192000;
const validScreenshot=value=>typeof value==="string"&&value.length>=32&&value.length<=SCREENSHOT_MAX&&value.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(value)&&value.startsWith("/9j/");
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
const slug=value=>typeof value==="string"&&/^[a-z][a-z0-9_-]{0,39}$/.test(value)?value:"contact";
const hasDescription=value=>/[^\s\p{Cf}]/u.test(value);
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
 // digest identifies the source; optional question-only evidence is separate.
 const task=(async()=>{
  if(!root.crypto?.subtle)throw Error("service_unavailable");
  const canonical=JSON.stringify([question[0],question[1],question[2],question[3]??null]);
  const bytes=await root.crypto.subtle.digest("SHA-256",new TextEncoder().encode(canonical));
  return "legacy:v1:"+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
 })();
 references.set(question,task);return task;
}
const PUBLIC_EVIDENCE_MODES=new Set(["free-library","daily-adaptive","logic","trivia","visual","featured","daily","random","ai","aidaily","personality"]),EVIDENCE_TOPICS=new Set(["wrong_answer","unclear_question","broken_question","translation_issue","technical_issue"]);
const evidenceEmail=/[A-Za-z0-9_.+%-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
function values(input,context){
 const topic=input.topic,message=String(input.message||"").trim(),email=String(input.reply_email||"").trim(),questionId=String(input.question_id||"").trim();
 if(!TOPICS.includes(topic))throw Error("invalid_request");
 if(questionId&&!validReference(questionId))throw Error("invalid_reference");
 if(QUESTION_TOPICS.has(topic)&&!questionId)throw Error("missing_reference");
 if(codePoints(message)>1500)throw Error("message_long");
 if(email&&(email.length>254||!/^[\x21-\x7E]+$/.test(email)||!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)))throw Error("invalid_email");
 const result={action:"submit",topic,locale:LOCALES.includes(context.locale)?context.locale:locale(),mode:slug(context.mode||context.surface),platform:platform(),version:VERSION};
 if(questionId)result.question_id=questionId;
 if(hasDescription(message))result.message=message;
 if(email)result.reply_email=email;
 const evidence=input.include_evidence!==false&&questionId&&PUBLIC_EVIDENCE_MODES.has(result.mode)&&EVIDENCE_TOPICS.has(topic)?questionSnapshot(context.questionSnapshot):null;
 if(evidence)result.question_snapshot=evidence;
 if(input.screenshot_jpeg){if(!validScreenshot(input.screenshot_jpeg))throw Error("invalid_screenshot");result.screenshot_jpeg=input.screenshot_jpeg;}
 if(!result.message&&!evidence&&!result.screenshot_jpeg)throw Error("missing_evidence");
 return result;
}
async function installedInfo(){
 if(platform()!=="android")return {version:VERSION};
 let timer;
 try{
  const plugin=root.Capacitor?.registerPlugin?.("ViralQuizUpdates")||root.Capacitor?.Plugins?.ViralQuizUpdates;
  if(!plugin?.feedbackInfo)return {version:VERSION};
  const data=await Promise.race([plugin.feedbackInfo(),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1200);})]);
  if(Number.isSafeInteger(data?.currentBuild)&&data.currentBuild>0)return {version:"android-"+data.currentBuild,model:data.model,os:data.os};
 }catch{}finally{clearTimeout(timer);}
 return {version:VERSION};
}
async function deliver(state,input,context){
 const body=values(input,context),snapshot=body.question_snapshot;
 const originalIdentity=sessionToken();
 // A transient plugin failure must not turn an unchanged retry into a new
 // ticket. Reuse only the version and diagnostics already sent for this draft.
 const previous=state.requestId&&state.signature?JSON.parse(state.signature):null;
 const reuseInfo=previous?.platform===body.platform&&!!previous.diagnostics===!!input.include_diagnostics;
 const info=reuseInfo?previous:await installedInfo();body.version=info.version;
 if(reuseInfo&&input.include_diagnostics)body.diagnostics=previous.diagnostics;
 else if(input.include_diagnostics){
  // Do not send full URLs, query strings, user-agent strings, serials or IDs.
  const path=root.location?.pathname?.split("/").at(-1)||"index.html",diagnostics={};
  if(/^[a-z0-9-]{1,48}\.html$/.test(path))diagnostics.page=path;
  for(const key of ["model","os"])if(typeof info[key]==="string"&&/^[A-Za-z0-9][A-Za-z0-9 ._()+-]{0,79}$/.test(info[key]))diagnostics[key]=info[key];
  if(Object.keys(diagnostics).length)body.diagnostics=diagnostics;
 }
 if(sessionToken()!==originalIdentity)throw Error("invalid_request");
 // A timeout can reveal the answer while a receipt is lost. Retry the original
 // payload only if that automatic reveal is the sole difference.
 if(state.signature&&snapshot?.revealed_index!==undefined&&snapshot.selected_index===undefined){
  const beforeTimeout={...snapshot};
  delete beforeTimeout.revealed_index;
  if(JSON.stringify({...body,question_snapshot:beforeTimeout})===state.signature)body.question_snapshot=beforeTimeout;
 }
 const signature=JSON.stringify(body);
 if(state.signature!==signature){state.requestId=uuid();state.signature=signature;state.sendWithoutEvidence=false;}
 const originalSession=sessionToken();
 if(state.sendWithoutEvidence&&(body.message||body.screenshot_jpeg))delete body.question_snapshot;
 body.request_id=state.requestId;
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 try{
  // Feedback submission is still available without an account. Never attach
  // the sign-in token to the feedback payload or endpoint.
  const post=()=>root.fetch(ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json",apikey:PUBLISHABLE},body:JSON.stringify(body),credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:controller.signal});
  let response=await post(),data=await response.json().catch(()=>null);
  // v1 rejects the extra field (or an oversized request) before insertion.
  // Only a definite validation refusal permits one reference-only fallback.
  // Reuse the UUID, pin the fallback across ambiguous retries, never resend
  // on a timeout, a rate limit, or after a change of identity.
  if(body.question_snapshot&&(body.message||body.screenshot_jpeg)&&!response.ok&&[400,413].includes(response.status)&&
     data?.ok===false&&data.error==="invalid_request"&&sessionToken()===originalSession&&
     state.requestId===body.request_id&&state.signature===signature){
   state.sendWithoutEvidence=true;delete body.question_snapshot;
   response=await post();data=await response.json().catch(()=>null);
  }
  if(!response.ok||data?.ok!==true)throw Error(data?.error||"service_unavailable");
  if(typeof data.ticket_reference!=="string"||!/^VQ-[0-9A-F]{20}$/.test(data.ticket_reference)||typeof data.received_at!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(data.received_at)||!Number.isFinite(Date.parse(data.received_at))||typeof data.duplicate!=="boolean")throw Error("service_unavailable");
  return {ticket_reference:data.ticket_reference,received_at:data.received_at,duplicate:data.duplicate,...(snapshot&&!body.question_snapshot?{evidenceOmitted:true}:{})};
 }finally{clearTimeout(timeout);}
}
function emailURL(input,context){
 const lines=[text(input.topic,{},context.locale),input.question_id?text("reference",{},context.locale)+": "+input.question_id:"",input.message||""].filter(Boolean);
 return "mailto:admin@playviralquiz.com?subject="+encodeURIComponent("ViralQuiz "+text(input.topic,{},context.locale))+"&body="+encodeURIComponent(lines.join("\n\n"));
}
const EVIDENCE_LABEL={
en:"Include the displayed question, choices and answer state in this private report (no screen or account capture).",
"zh-CN":"附上当前题目、选项和答题状态（私有反馈，不截取屏幕或账户信息）。",
"zh-TW":"附上目前題目、選項和作答狀態（私有回報，不擷取螢幕或帳戶資訊）。",
es:"Incluir la pregunta, las opciones y el estado de respuesta en este informe privado (sin capturar la pantalla ni la cuenta).",
"pt-BR":"Incluir a pergunta, as opções e o estado da resposta neste relatório privado (sem capturar tela ou conta).",
ja:"表示された問題、選択肢、解答状況を非公開の報告に添付する（画面やアカウント情報は取得しません）。",
de:"Angezeigte Frage, Optionen und Antwortstatus im privaten Bericht mitsenden (keine Bildschirm- oder Kontodaten).",
fr:"Inclure la question, les choix et l’état de la réponse dans ce rapport privé (sans capture d’écran ni de compte).",
id:"Sertakan soal, pilihan, dan status jawaban dalam laporan privat ini (tanpa mengambil layar atau data akun).",
ko:"표시된 문제, 선택지 및 응답 상태를 비공개 신고에 포함합니다 (화면이나 계정 정보는 수집하지 않음)."
};
// Mirror intake screening before displaying an attachment option. Unsupported
// evidence must not suppress the private question reference and message.
function containsSensitiveEvidence(value){
  if (!value) return false;
  if (/(?:^|[^A-Za-z0-9_])(?:Bearer\s+[A-Za-z0-9._~+/=-]{12,}|eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}|(?:sk_live_|sk_test_|rk_live_|rk_test_|sb_secret_|whsec_)[A-Za-z0-9_-]{8,})/i.test(value) ||
    /(?:password|passwd|passcode|otp|api[ _-]?key|access[ _-]?token|refresh[ _-]?token|cvv|cvc|密码|密碼|验证码|驗證碼|安全码|安全碼)\s*[:=：]\s*\S+/i.test(value)) return true;
  // A digit run inside a SHA/reference is not a standalone card candidate.
  for (const candidate of value.matchAll(/(?<![A-Za-z0-9-])(?:[0-9][ -]?){12,18}[0-9](?![A-Za-z0-9-])/g)) {
    const digits = candidate[0].replace(/[^0-9]/g, "");
    let sum = 0, double = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let digit = Number(digits[i]);
      if (double) { digit *= 2; if (digit > 9) digit -= 9; }
      sum += digit; double = !double;
    }
    if (sum % 10 === 0 && !/^0+$/.test(digits)) return true;
  }
  return false;
}
function safeEvidenceText(value,max){
 return typeof value==="string"&&!!value.trim()&&codePoints(value)<=max&&
  !/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(value)&&!/[\uD800-\uDFFF]/u.test(value)&&
  !evidenceEmail.test(value)&&!containsSensitiveEvidence(value);
}
function questionSnapshot(value){
 if(!value||!safeEvidenceText(value.prompt,1000)||!Array.isArray(value.options)||value.options.length<2||value.options.length>16||!Array.from(value.options).every(o=>safeEvidenceText(o,160)))return null;
 const result={prompt:value.prompt,options:[...value.options]};
 for(const k of ["selected_index","revealed_index"])if(Number.isInteger(value[k])&&value[k]>=0&&value[k]<result.options.length)result[k]=value[k];
 if(Number.isInteger(value.limit_seconds)&&value.limit_seconds>=1&&value.limit_seconds<=300)result.limit_seconds=value.limit_seconds;
 // PostgreSQL jsonb text uses spaces after top-level separators and array
 // commas. Account for those bytes as well as the compact network encoding.
 const spaces=2*Object.keys(result).length-1+result.options.length-1;
 if(typeof TextEncoder!=="function"||new TextEncoder().encode(JSON.stringify(result)).length+spaces>12000)return null;
 Object.freeze(result.options);
 return Object.freeze(result);
}
const api={reference,validReference,questionSnapshot};
if(typeof module!=="undefined"&&module.exports)module.exports={reference,validReference,values,deliver,emailURL,codePoints,TOPICS,VERSION,questionSnapshot,verifiedReplyEmail,sessionToken};
if(!root.document){root.VQQuestionFeedback=Object.freeze(api);return;}
const document=root.document;
function element(tag,className,value){const node=document.createElement(tag);if(className)node.className=className;if(value!==undefined)node.textContent=value;return node;}
function localizedLink(path,label,code){const node=element("a","",text(label,{},code));node.href=root.VQLocale?.withLocale(path)||path;return node;}
function stateFor(key,context){
 const token=sessionToken();if(draftSessionToken!==undefined&&draftSessionToken!==token)drafts.clear();draftSessionToken=token;
 if(!drafts.has(key))drafts.set(key,{topic:context.topic||(context.questionRef?"unclear_question":"contact"),message:"",reply_email:"",screenshot_jpeg:"",include_diagnostics:false,emailEdited:false,include_evidence:true,question_id:context.questionRef||"",pending:false,receipt:null,error:null,signature:null,requestId:null,listeners:new Set()});
 return drafts.get(key);
}
function errorKey(error){return ({missing_reference:"missingReference",invalid_reference:"invalidReference",invalid_email:"invalidEmail",message_long:"messageLong",missing_evidence:"missingEvidence",invalid_screenshot:"invalidScreenshot",sensitive_information:"sensitive",invalid_request:"invalidRequest",request_conflict:"invalidRequest",rate_limited:"rateLimited"})[error]||"errorGeneral";}
function form(container,context={}){
 const code=LOCALES.includes(context.locale)?context.locale:locale(),ctx=Object.freeze({...context,locale:code});
 const key=context.draftKey||((context.questionRef||"general")+":"+slug(context.mode||context.surface)+":"+code),state=stateFor(key,ctx),prefix="vq-feedback-"+(++sequence);
 let formSession=sessionToken(),disposed=false,lookup=null,identityChanges=0;
 if(!state.emailEdited&&!state.signature&&!state.pending)state.reply_email="";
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
 const counter=element("p","vq-feedback-counter");counter.id=prefix+"-count";
 const requirement=element("p","vq-feedback-note",text("missingEvidence",{},code));requirement.id=prefix+"-requirement";
 message.setAttribute("aria-describedby",counter.id+" "+requirement.id);
 const screenshot=element("input");screenshot.type="file";screenshot.name="screenshot";screenshot.id=prefix+"-screenshot";screenshot.accept="image/png,image/jpeg";
 const screenshotHelp=element("p","vq-feedback-note",text("screenshotHelp",{},code));screenshotHelp.id=prefix+"-screenshot-help";screenshot.setAttribute("aria-describedby",screenshotHelp.id);
 const preview=element("canvas","vq-feedback-screenshot");preview.setAttribute("role","img");preview.setAttribute("aria-label",text("screenshotLabel",{},code));preview.hidden=true;
 const removeShot=element("button","vq-feedback-remove-screenshot",text("removeScreenshot",{},code));removeShot.type="button";removeShot.hidden=true;
 let shotGeneration=0,shotLoading=false;
 // contact.html only allows same-origin images. Draw the in-memory draft
 // directly, without a data URL or a change to the page's security policy.
 function paintShot(){
  const pixels=state.thumbnail;
  preview.hidden=removeShot.hidden=!pixels;
  preview.width=pixels?.width||0;preview.height=pixels?.height||0;
  if(pixels)preview.getContext("2d").putImageData(pixels,0,0);
 }
 function clearShot(){shotGeneration++;shotLoading=false;state.screenshot_jpeg="";state.thumbnail=null;screenshot.value="";paintShot();}
 async function encodeShot(file){
  if(!file||file.size>8*1024*1024||file.size<32||!root.createImageBitmap)throw Error("invalid_screenshot");
  // Some file pickers omit the MIME type. Require a PNG/JPEG signature
  // before decoding those files; never infer a format from the name.
  if(!["image/png","image/jpeg"].includes(file.type)){
   if(!["","application/octet-stream","image/jpg"].includes(file.type))throw Error("invalid_screenshot");
   const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer());
   const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
   const png=[137,80,78,71,13,10,26,10].every((value,i)=>bytes[i]===value);
   if(!jpeg&&(!png||file.type==="image/jpg"))throw Error("invalid_screenshot");
   file=file.slice(0,file.size,jpeg?"image/jpeg":"image/png");
  }
  const bitmap=await root.createImageBitmap(file);
  try{
   if(bitmap.width<32||bitmap.height<32||bitmap.width*bitmap.height>40000000)throw Error("invalid_screenshot");
   const canvas=element("canvas"),ctx=canvas.getContext("2d");if(!ctx)throw Error("invalid_screenshot");
   for(const edge of [1440,1200,960,720]){
    const scale=Math.min(1,edge/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    if(canvas.width<16||canvas.height<16)continue;
    ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    for(const quality of [.86,.72,.58,.44]){
     const result=canvas.toDataURL("image/jpeg",quality).slice("data:image/jpeg;base64,".length);
     if(validScreenshot(result)){
      const ratio=Math.min(1,320/Math.max(canvas.width,canvas.height));
      canvas.width=Math.max(1,Math.round(canvas.width*ratio));
      canvas.height=Math.max(1,Math.round(canvas.height*ratio));
      ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      return {jpeg:result,thumbnail:ctx.getImageData(0,0,canvas.width,canvas.height)};
     }
    }
   }
   throw Error("invalid_screenshot");
  }finally{bitmap.close?.();}
 }
 const email=element("input");email.id=prefix+"-email";email.name="reply_email";email.type="email";email.maxLength=254;email.autocomplete="off";email.inputMode="email";email.value=state.reply_email;
 const emailHelp=element("p","vq-feedback-note",text("replyHelp",{},code));emailHelp.id=prefix+"-email-help";email.setAttribute("aria-describedby",emailHelp.id);
 const privacy=element("p","vq-feedback-note",text("privacyNote",{},code));
 body.append(label("messageLabel",message),message,counter,requirement,label("screenshotLabel",screenshot),screenshot,screenshotHelp,preview,removeShot,label("replyLabel",email),email,emailHelp,privacy);
 // Show the opt-out only when this report can actually carry the displayed question.
 const evidence=validReference(ctx.questionRef)&&PUBLIC_EVIDENCE_MODES.has(slug(ctx.mode||ctx.surface))?questionSnapshot(ctx.questionSnapshot):null;
 const evidenceRow=evidence?element("div","vq-feedback-note vq-feedback-evidence"):null;
 const include=element("input");include.type="checkbox";include.name="include_evidence";include.id=prefix+"-evidence";include.checked=state.include_evidence!==false;
 if(evidenceRow){const description=element("label","vq-feedback-note",EVIDENCE_LABEL[code]||EVIDENCE_LABEL.en);description.htmlFor=include.id;evidenceRow.append(include,description);body.append(evidenceRow);}
 const diagnosticRow=element("div","vq-feedback-note vq-feedback-diagnostics");
 const diagnostic=element("input");diagnostic.type="checkbox";diagnostic.name="include_diagnostics";diagnostic.id=prefix+"-diagnostics";diagnostic.checked=state.include_diagnostics===true;
 diagnosticRow.append(diagnostic,label("diagnosticLabel",diagnostic));body.append(diagnosticRow);
 const status=element("p","vq-feedback-status");status.setAttribute("role","status");status.setAttribute("aria-live","polite");status.tabIndex=-1;
 const actions=element("div","vq-feedback-actions"),send=element("button","vq-feedback-send",text("send",{},code));send.type="submit";
 const mail=element("a","vq-feedback-email",text("openEmail",{},code));
 const emailNote=element("span","vq-feedback-note vq-feedback-mail-note",text("emailShort",{},code));emailNote.id=prefix+"-mail-note";mail.setAttribute("aria-describedby",emailNote.id);
 const emailAlternative=element("div","vq-feedback-email-alternative");emailAlternative.append(mail,emailNote);actions.append(send,emailAlternative);body.append(status,actions,element("p","vq-feedback-note vq-feedback-draft-note",text("draftNote",{},code)));
 wrap.append(body,summary);container.replaceChildren(wrap);
 const input=()=>({topic:topic.value,message:message.value,reply_email:email.value,question_id:question.value,include_evidence:include.checked,screenshot_jpeg:state.screenshot_jpeg,include_diagnostics:diagnostic.checked});
 function checkSession(){
  const token=sessionToken();if(token===formSession)return false;
  if(drafts.get(key)===state){drafts.clear();draftSessionToken=token;drafts.set(key,state);}
  // Never let a late lookup, mailto fallback or receipt outlive its owner.
  // A new Android form may still be waiting for its initial vault restore.
  const reset=!!formSession||state.pending||!!state.receipt;
  formSession=token;
  if(reset){
   identityChanges++;clearShot();diagnostic.checked=false;email.value="";message.value="";if(editableReference)question.value="";
   state.emailEdited=false;state.signature=null;state.requestId=null;state.error=null;state.receipt=null;
   summary.replaceChildren();sync();paint();
  }
  return true;
 }
 function populate(){
  if(lookup)return lookup;
  if(state.emailEdited||disposed||state.pending||state.receipt||state.signature)return Promise.resolve();
  const generation=identityChanges;
  lookup=(async()=>{
   const result=await verifiedReplyEmail();
   if(disposed)return;
   checkSession();
   if(result&&generation===identityChanges&&result.token===formSession&&!state.pending&&!state.receipt&&!state.signature&&!state.emailEdited&&!email.value){email.value=result.email;sync();}
  })().finally(()=>{
   lookup=null;
   if(generation!==identityChanges&&formSession&&!disposed&&!state.pending&&!state.receipt&&!state.emailEdited&&!email.value)void populate();
  });
  return lookup;
 }
 function onFocus(){if(!disposed&&checkSession())void populate();}
 mail.addEventListener("click",event=>{if(checkSession()){event.preventDefault();void populate();return;}if(!hasDescription(message.value)){event.preventDefault();state.error="missing_evidence";paint();message.focus();}});
 screenshot.addEventListener("change",async()=>{
  checkSession();const file=screenshot.files?.[0];if(!file)return;
  clearShot();const run=++shotGeneration;shotLoading=true;state.error=null;paint();
  try{const value=await encodeShot(file);checkSession();if(run!==shotGeneration||disposed)return;state.screenshot_jpeg=value.jpeg;state.thumbnail=value.thumbnail;paintShot();}
  catch{if(run===shotGeneration&&!disposed)state.error="invalid_screenshot";}
  finally{if(run===shotGeneration&&!disposed){shotLoading=false;paint();}}
 });
 removeShot.addEventListener("click",()=>{clearShot();state.error=null;paint();});
 function sync(){
  if(editableReference&&!QUESTION_TOPICS.has(topic.value))question.value="";
  Object.assign(state,input());counter.textContent=text("characters",{count:codePoints(message.value)},code);
  refBox.hidden=!editableReference||!QUESTION_TOPICS.has(topic.value);question.required=QUESTION_TOPICS.has(topic.value);
  if(evidenceRow)evidenceRow.hidden=!EVIDENCE_TOPICS.has(topic.value);
  mail.href=emailURL(input(),ctx);
 }
 function paint(){
  if(state.receipt){
   body.hidden=true;summary.hidden=false;summary.replaceChildren(element("h3","",text("successTitle",{},code)),element("p","",text("received",{ticket:state.receipt.ticket_reference},code)));
   const ticket=element("code","vq-feedback-ticket",state.receipt.ticket_reference);ticket.dataset.ticketReference=state.receipt.ticket_reference;summary.append(ticket);
   if(state.receipt.evidenceOmitted)summary.append(element("p","vq-feedback-note",text("evidenceOmitted",{},code)));
   if(state.receipt.duplicate)summary.append(element("p","vq-feedback-note",text("duplicate",{},code)));
   const again=element("button","vq-feedback-secondary",text("another",{},code));again.type="button";again.onclick=()=>{
    state.receipt=null;state.signature=null;state.requestId=null;state.error=null;state.message="";state.reply_email="";state.emailEdited=false;clearShot();diagnostic.checked=false;message.value="";email.value="";sync();paint();void populate();(context.hideTopic?message:topic).focus();
   };summary.append(again);return;
  }
  body.hidden=false;summary.hidden=true;summary.replaceChildren();
  for(const control of [topic,question,message,email,send,include,screenshot,removeShot,diagnostic])control.disabled=state.pending||shotLoading;
  send.textContent=text(state.pending?"sending":state.error&&state.requestId?"retry":"send",{},code);
  status.textContent=state.pending?text("sending",{},code):state.error?text(errorKey(state.error),{},code):"";
  status.classList.toggle("is-error",!!state.error);status.setAttribute("role",state.error?"alert":"status");
 }
 for(const control of [topic,question,message,email,include,diagnostic])control.addEventListener("input",()=>{checkSession();if(control===email)state.emailEdited=true;sync();if(state.error){state.error=null;paint();}});
 topic.addEventListener("change",sync);include.addEventListener("change",sync);diagnostic.addEventListener("change",sync);
 const notify=()=>{for(const listener of state.listeners)listener();};
 state.listeners.add(paint);paintShot();sync();paint();for(const event of ["focus","storage","vq:native-session-changed"])root.addEventListener?.(event,onFocus);void populate();
 body.addEventListener("submit",async event=>{
  event.preventDefault();if(state.pending||shotLoading||state.receipt)return;
  if(disposed)return;
  const previousGeneration=identityChanges;checkSession();
  if(previousGeneration!==identityChanges){state.error="invalid_request";notify();void populate();return;}
  // Submit exactly what the player could review at click time. A late email
  // lookup must never add an address to a blank or already submitted form.
  sync();const generation=identityChanges,submission=input();
  state.pending=true;state.error=null;notify();
  try{
   const receipt=await deliver(state,submission,ctx);
   checkSession();if(generation!==identityChanges)return;
   state.receipt=receipt;state.emailEdited=false;clearShot();diagnostic.checked=false;message.value="";email.value="";if(editableReference)question.value="";sync();
   state.signature=null;state.requestId=null;
  }
  catch(error){checkSession();if(generation===identityChanges)state.error=error.message||"service_unavailable";}
  finally{
   state.pending=false;notify();
   if(generation!==identityChanges){void populate();}
   else if(wrap.isConnected){
    const target=state.receipt?summary:status;
    target.focus({preventScroll:true});target.scrollIntoView?.({block:"nearest",inline:"nearest"});
   }
  }
 });
 return Object.freeze({setTopic(value){if(!availableTopics.includes(value)||state.pending)return false;checkSession();if(state.receipt){state.receipt=null;state.signature=null;state.requestId=null;}topic.value=value;state.error=null;sync();paint();void populate();(context.hideTopic?message:topic).focus();return true;},focus(){(context.hideTopic?message:topic).focus();},destroy(){disposed=true;shotGeneration++;for(const event of ["focus","storage","vq:native-session-changed"])root.removeEventListener?.(event,onFocus);state.listeners.delete(paint);},get element(){return wrap;}});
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
 const captured={locale:code,mode:slug(context.mode||context.surface),surface:context.surface,timed:context.timed===true,topic:context.topic,questionSnapshot:questionSnapshot(context.questionSnapshot)};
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
