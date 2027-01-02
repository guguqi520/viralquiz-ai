(()=>{"use strict";
const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const el=id=>document.getElementById(id);
let lang="en",ids=[],position=0,score=0,working=false,clock=null,seconds=45,answered=false,currentQuestion=null;
try{lang=typeof VQLocale!=="undefined"?(VQLocale.get()==="zh-CN"?"zh":"en"):(localStorage.getItem("vq2lang")==="1"?"zh":"en")}catch{}
const tempoPolicy=typeof window==="undefined"?null:window.VQPremiumTempo;
let tempo=tempoPolicy?.initial();
let activeDeadline=45;
let mode="challenge",roundActive=false,generation=0,resultShown=false,suspended=false;
let questionTimer=null,questionTick=null,clockEpoch=0;
let hintCount=0,roundHints=0,independentCorrect=0,supportedCorrect=0;
try{if(typeof location!=="undefined"&&new URL(location.href).searchParams.get("mode")==="learn")mode="learn";}catch{}
const copy=(en,zh)=>typeof VQLocale!=="undefined"?VQLocale.t(en,zh):(lang==="zh"?zh:en);
const localeCode=()=>typeof VQLocale!=="undefined"?VQLocale.get():(lang==="zh"?"zh-CN":"en");
const pm=(key,vars={})=>typeof VQLocale!=="undefined"?VQLocale.message("pages."+key,vars):key;
const learningFallback={learn:"Learn",challenge:"Timed challenge",modeReady:"Switch anytime. Your progress stays.",modeAnswered:"Answer kept. This mode applies to the next question.",untimed:"No countdown",learnPrompt:"Take your time. Use a hint when you need one.",hintTitle:"Step-by-step hints",revealHint:"Show hint {next} of {total}",allHints:"All available hints shown.",hintsUnavailable:"No hints supplied for this puzzle.",hintCount:"Hints used: {count}",roundDetail:"This round: {independent} solved without hints · {supported} solved with hints · {hints} hints used",roundNote:"Counts describe this round only. They are not an ability assessment.",paths:"Skill paths"};
const lm=(key,vars={})=>{
 const catalog=typeof window!=="undefined"?window.VQPremiumLearningCopy:null;
 if(catalog)return catalog.message(key,localeCode(),vars);
 return (learningFallback[key]||key).replace(/\{([A-Za-z0-9_]+)\}/g,(all,name)=>Object.prototype.hasOwnProperty.call(vars,name)?String(vars[name]):all);
};
const extended=()=>!["en","zh-CN"].includes(localeCode());
function paintMode(){
 for(const candidate of ["learn","challenge"]){
  const control=el("mode-"+candidate);if(!control)continue;
  control.textContent=lm(candidate);control.disabled=false;
  control.setAttribute?.("aria-pressed",String(mode===candidate));
 }
 const help=el("mode-help");if(help)help.textContent=lm(roundActive&&answered?"modeAnswered":"modeReady");
 const badge=el("mode-badge");if(badge)badge.textContent=lm(mode);
 feedbackTools();
}
function feedbackTools(){if(currentQuestion&&roundActive)window.VQQuestionFeedback?.attach(el("question"),{surface:"premium-library",mode:"premium-"+mode,questionRef:ids[position],locale:localeCode(),timed:mode==="challenge"&&!answered});}
function chooseMode(next){
 if(!["learn","challenge"].includes(next)||next===mode)return;
 stop();mode=next;paintMode();
 // Mode is local presentation: keep the same question, answer, score and hints.
 // Loading uses the latest choice; an already submitted answer stays locked.
 paintTimer();resumeQuestionClock();
}
// Clarify mathematical notation only on the matching bilingual reading.
// Work with display strings after access checks. The response, indexes and
// server-side marking remain unchanged, and no item data is cached.
function readingText(q,value,part){
 if(!q||extended()||typeof value!=="string")return value;
 const zh=lang==="zh",stem=zh?q.question_zh:q.question_en;
 if(typeof stem!=="string")return value;
 // Physical separation by itself says nothing about shared failure risks.
 // Limit the assumption to the reviewed five-link series/parallel model.
 const routeModel=zh?/X路两段.*Y路三段/.test(stem)
   :/disjoint routes.*two links.*route Y.*three links/i.test(stem);
 if(routeModel){
  if(part==="prompt"){
   const assumption=zh?"假设这五段链路能否正常工作彼此独立。":"Assume the five links work or fail independently of one another.";
   const prompt=zh?value.replace(/只有某条路全部链路成功才能通行。/,"一条通路能否使用，只取决于它的各段链路是否全部正常。")
     :value.replace(/A route works only if/,"A route works if and only if");
   return prompt.includes(assumption)?prompt:assumption+(zh?"":" ")+prompt;
  }
  if(part==="hint"&&!zh&&/fails completely/i.test(value))
   return "For each route, find the probability that at least one of its links fails.";
  if(part==="detail")return zh?
   value.replace(/因两路完全不共享链路，/,"由题设，各段链路相互独立，且两条通路没有共用的链路，")
   :value.replace(/As the routes share no links,/,"Because the links are independent and the routes share none,");
 }
 if(/half-open time intervals|左闭右开/.test(stem)&&/\[\d+,\s*\d+\)/.test(stem)){
  if(part==="prompt"){
   return zh?value.replace(/时间段按左闭右开\[start,end\)计算/,"时间段包含起点，不包含终点。一项任务结束时，下一项可以立即开始")
     :value.replace("use half-open time intervals [start,end); overlapping tasks cannot both be selected.", "have start and end times. Choose tasks that do not overlap. One can start exactly when another ends.");
  }
  if(part==="detail"&&!zh)return value.replace("finishing before i starts","finishing at or before the start of task i");
 }
 if(part==="hint"&&/binary sequence|二进制序列/i.test(stem)){
  const divisor=stem.match(/(?:divisible by |能被)([1-9]\d*)/i)?.[1];
  if(!divisor)return value;
  if(/leading zero/i.test(value)&&/positive integers/i.test(value))
   return "Keep every position in the sequence. The first bit can be zero.";
  if(value.includes("前导0")&&value.includes("正整数"))
   return "第一位也可以是 0。写出每一种排列时，要保留题目指定的位数。";
  return zh?value.replace(/模m(?![a-z])/g," 模 "+divisor)
   :value.replace(/mod m\b/g,"mod "+divisor);
 }
 return value;
}
function localizedHints(){
 const q=currentQuestion;
 const values=extended()?(q?.locale===localeCode()?q.hints:null):(lang==="zh"?q?.hints_zh:q?.hints_en);
 return Array.isArray(values)?values.slice(0,3).filter(value=>typeof value==="string"&&value.trim()).map(value=>readingText(q,value,"hint")):[];
}
function renderHints(){
 const target=el("hints");if(!target)return;
 target.replaceChildren();if(!currentQuestion)return;
 const hints=localizedHints();
 target.append(node("h3",lm("hintTitle")));
 if(!hints.length){target.append(node("p",lm("hintsUnavailable"),"muted"));return;}
 const list=node("ol");
 hints.slice(0,hintCount).forEach(value=>list.append(node("li",value)));
 if(hintCount)target.append(list);
 if(hintCount<hints.length){
  const revealed=hintCount,question=currentQuestion;
  const reveal=button(lm("revealHint",{next:hintCount+1,total:hints.length}),()=>{
   if(working||answered||!roundActive||currentQuestion!==question||hintCount!==revealed)return;
   reveal.disabled=true;hintCount++;roundHints++;renderHints();progress();
  });
  reveal.disabled=answered||working;target.append(reveal);
 }else target.append(node("p",lm("allHints"),"muted"));
 target.append(node("p",lm("hintCount",{count:hintCount}),"muted"));
}
function localizedQuestion(q){
 if(extended()){
  if(q?.locale!==localeCode()||typeof q.question!=="string"||!Array.isArray(q.options)||q.options.length!==4)throw Error("translation_unavailable");
  return {question:q.question,options:q.options};
 }
 if(!q||!Array.isArray(q.options_en)||!Array.isArray(q.options_zh)||q.options_en.length!==4||q.options_zh.length!==4)throw Error("invalid_question");
 return {question:lang==="zh"?q.question_zh:q.question_en,options:lang==="zh"?q.options_zh:q.options_en};
}
function paintLanguage(){
 document.documentElement.lang=localeCode();
 document.title=copy("Premium Brain Challenges | ViralQuiz AI","会员脑力挑战 | ViralQuiz AI");
 document.querySelectorAll("[data-en][data-zh]").forEach(node=>node.textContent=copy(node.dataset.en,node.dataset.zh));
 if(typeof VQLocale!=="undefined")VQLocale.apply();
 el("lang-label").textContent=lang==="zh"?"English":"中文";
 paintMode();
}
el("lang").onclick=()=>{
 lang=lang==="zh"?"en":"zh";
 try{localStorage.setItem("vq2lang",lang==="zh"?"1":"0")}catch{}
 paintLanguage();
 // Language is presentation only: no new question, request or timer restart.
 if(currentQuestion&&!working&&!answered)refreshQuestionLanguage();
};
function message(en,zh){el("message").textContent=copy(en,zh);}
function contentError(error,en,zh){
 const unavailable=["language_content_unavailable","translation_unavailable"].includes(error?.message);
 if(unavailable&&typeof VQLocale!=="undefined")el("message").textContent=pm("languageUnavailable");
 else message(en,zh);
}
const SESSION_KEY="viralquiz_auth_tab_session";
const READ_ONLY_ACTIONS=new Set(["list","get"]);
let renewalInFlight=null;
function savedMemberSession(){
 if(typeof VQNativeSession!=="undefined")return VQNativeSession.read();
 try{
  const data=JSON.parse(sessionStorage.getItem(SESSION_KEY)||"null");
  return data&&typeof data==="object"&&!Array.isArray(data)?data:null;
 }catch{return null}
}
function token(){
 const saved=savedMemberSession();
 return typeof saved?.token==="string"&&saved.token.split(".").length===3?saved.token:null;
}
async function renewMemberSession(){
 if(typeof VQNativeSession!=="undefined")return VQNativeSession.refresh(savedMemberSession());
 if(renewalInFlight)return renewalInFlight;
 renewalInFlight=(async()=>{
  const previous=savedMemberSession();
  const prior=previous?.refresh;
  if(typeof prior!=="string"||prior.length<10)throw Error("session_expired");
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
  try{
   const response=await fetch(BASE+"/auth/v1/token?grant_type=refresh_token",{
    method:"POST",cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal,
    headers:{"Content-Type":"application/json","apikey":PUB},
    body:JSON.stringify({refresh_token:prior})
   });
   const next=await response.json().catch(()=>null);
   if(!response.ok)throw Object.assign(Error("session_expired"),{status:response.status});
   if(typeof next?.access_token!=="string"||
      next.access_token.split(".").length!==3||
      typeof next?.refresh_token!=="string"||next.refresh_token.length<10)
     throw Error("session_expired");
   const current=savedMemberSession();
   if(current?.refresh!==prior||current?.token!==previous.token)
     throw Error("session_changed");
   sessionStorage.setItem(SESSION_KEY,JSON.stringify({
    token:next.access_token,refresh:next.refresh_token
   }));
   return next.access_token;
  }catch(error){
   const current=savedMemberSession();
   if([400,401,403].includes(error.status)&&current?.refresh===prior&&current?.token===previous.token)
    sessionStorage.removeItem(SESSION_KEY);
   throw error;
  }finally{clearTimeout(timeout)}
 })();
 try{return await renewalInFlight}finally{renewalInFlight=null}
}
async function request(action,other={}){
 if(typeof VQNativeSession!=="undefined")await VQNativeSession.ready;
 let key=token();
 if(!key)throw Error("login_required");
 if(!new Set(["list","get","answer"]).has(action))
  throw Error("invalid_action");
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const invoke=async(jwt)=>{
   const r=await fetch(BASE+"/functions/v1/general-premium-game",{
    method:"POST",cache:"no-store",signal:controller.signal,referrerPolicy:"no-referrer",
    headers:{"Content-Type":"application/json","apikey":PUB,"Authorization":"Bearer "+jwt},
    body:JSON.stringify({action,...other,...(typeof VQLocale!=="undefined"?{locale:localeCode()}:{})})
   });
   return {r,data:await r.json().catch(()=>null)};
  };
  let result=await invoke(key);
  // Only replay idempotent content reads after 401, NEVER answer submissions.
  if(result.r.status===401&&READ_ONLY_ACTIONS.has(action)){
   key=await renewMemberSession();
   result=await invoke(key);
  }
  if(!result.r.ok||result.data?.ok!==true)
   throw Error(result.data?.reason||"membership_not_available");
  return result.data;
 }finally{clearTimeout(timeout)}
}
function node(tag,value,cls){
 const e=document.createElement(tag);
 if(value!==undefined)e.textContent=String(value);
 if(cls)e.className=cls;
 return e;
}
function button(label,click,cls){
 const b=node("button",label,cls||"alt");b.type="button";b.onclick=click;return b;
}
function refreshQuestionLanguage(){
 const q=currentQuestion;
 if(!q)return;
 const title=el("question").querySelector("h3");
 const localized=localizedQuestion(q);
 if(title)title.textContent=localized.question;
 const options=localized.options;
 const buttons=el("question").querySelectorAll("button.option");
 buttons.forEach((button,i)=>{if(options[i]!=null)button.textContent=String.fromCharCode(65+i)+". "+options[i]});
 renderHints();progress();
}
function stop(){clockEpoch++;if(clock!==null){clearInterval(clock);clock=null;}}
function paintTimer(){
 if(!questionTimer||!roundActive||answered)return;
 questionTimer.textContent=mode==="learn"?lm("untimed"):
  (typeof VQLocale!=="undefined"?pm("timeRemaining",{seconds}):copy("Time remaining: "+seconds+"s","剩余时间："+seconds+"秒"));
}
function resumeQuestionClock(){
 if(clock!==null||!questionTick||!roundActive||!currentQuestion||answered||working||suspended||mode!=="challenge")return;
 const epoch=clockEpoch;
 // A queued callback from a cleared interval must not spend time after a switch.
 clock=setInterval(()=>{if(epoch===clockEpoch)questionTick();},1000);
}
function lock(){
 if(typeof VQPlayer!=="undefined")VQPlayer.end(false);
 generation++;stop();ids=[];currentQuestion=null;questionTimer=null;questionTick=null;answered=true;roundActive=false;working=false;
 for(const id of ["question","feedback","progress","hints"])el(id)?.replaceChildren();
 el("courses").classList.add("hidden");el("locked").classList.remove("hidden");paintMode();
}
function roundDetail(){return lm("roundDetail",{independent:independentCorrect,supported:supportedCorrect,hints:roundHints});}
function progress(){
 el("progress").replaceChildren(node("p",typeof VQLocale!=="undefined"?pm("premiumProgress",{position:position+1,total:ids.length,score}):copy("Challenge "+(position+1)+" of "+ids.length+" · Score "+score,
 "第 "+(position+1)+" / "+ids.length+" 题 · 得分 "+score)));
}
async function loadQuestion(){
 const run=generation,questionPosition=position;
 stop();answered=false;resultShown=false;working=true;hintCount=0;currentQuestion=null;questionTimer=null;questionTick=null;el("question").replaceChildren();el("hints")?.replaceChildren();
 el("feedback").replaceChildren();progress();
 message("Loading your next challenge…","正在加载下一道挑战…");
 try{
  const res=await request("get",{question_id:ids[position]});
  if(run!==generation||questionPosition!==position||!roundActive)return;
  const q=res.question;
  if(!q)throw Error("invalid_question");
  const localized=localizedQuestion(q);
  if(typeof localized.question!=="string"||!Array.isArray(localized.options)||localized.options.length!==4)throw Error("invalid_question");
  currentQuestion=q;
  paintMode();
  el("question").replaceChildren(node("h3",readingText(q,localized.question,"prompt")));
  const opts=localized.options;
  opts.forEach((value,i)=>el("question").append(button(String.fromCharCode(65+i)+". "+value,()=>submit(i),"option")));
  feedbackTools();
  activeDeadline=tempo?.seconds??45;
  seconds=activeDeadline;
  questionTimer=node("p","", "muted");el("question").prepend(questionTimer);
  questionTick=()=>{if(run!==generation||questionPosition!==position||answered||suspended||mode!=="challenge")return;
   seconds=Math.max(0,seconds-1);paintTimer();if(seconds===0){stop();if(!answered){answered=true;
    if(tempoPolicy&&tempo)tempo=tempoPolicy.advance(tempo,{correct:false,timeout:true,elapsed:activeDeadline});
    showNext(false,true)}}};
  paintTimer();el("message").textContent="";
 }catch(error){if(run!==generation)return;lock();contentError(error,"Premium content is unavailable. Please check your membership.","会员内容暂不可用，请检查会员状态。")}
 finally{if(run===generation){working=false;renderHints();resumeQuestionClock();}}
}
function showNext(correct,timedOut=false){
 if(resultShown||!roundActive)return;
 resultShown=true;
 if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
   window.dispatchEvent(new CustomEvent('vq:round-cue', {detail: correct && !timedOut ? 'right' : 'miss'}));
 }
 if(typeof VQPlayer!=="undefined")VQPlayer.answer(correct,timedOut);
 stop();paintMode();el("question").querySelectorAll("button.option").forEach(b=>b.disabled=true);
 const feedback=el("feedback");
 if(timedOut)feedback.append(node("p",copy("Time is up!","时间到！")));
 else feedback.append(node("p",correct?copy("Correct!","回答正确！"):copy("Not quite. Keep going!","还差一点，继续挑战！")));
 renderHints();
 if(position+1<ids.length&&tempo&&mode==="challenge"){
  feedback.append(node("p",(typeof VQLocale!=="undefined"?pm("nextTimer",{seconds:tempo.seconds}):copy("Next round timer: "+tempo.seconds+"s",
    "下一题限时："+tempo.seconds+"秒")),"muted"));
 }
 let advanced=false;
 const next=button(position+1<ids.length?copy("Next challenge","下一题"):copy("See results","查看成绩"),()=>{
  if(advanced||working||!roundActive)return;advanced=true;next.disabled=true;
  if(++position<ids.length){loadQuestion();return;}
  stop();currentQuestion=null;roundActive=false;el("question").replaceChildren();el("feedback").replaceChildren();el("hints")?.replaceChildren();paintMode();
  if(typeof VQPlayer!=="undefined")VQPlayer.end(true);
  el("progress").replaceChildren(node("h2",copy("Challenge complete: ","挑战完成：")+score+" / "+ids.length));
  el("progress").append(node("p",roundDetail()),node("p",lm("roundNote"),"muted"));
  el("feedback").append(button(copy("Try a new round","再来一轮"),start));
 });feedback.append(next);
}
async function submit(selected_index,answerMode=mode){
 if(answered||working||!roundActive)return;
 const run=generation,questionPosition=position;
 answered=true;working=true;stop();
 feedbackTools();
 el("question").querySelectorAll("button.option").forEach(b=>b.disabled=true);
 try{
  const elapsed=Math.max(0,Math.min(activeDeadline,activeDeadline-seconds));
  const res=await request("answer",{question_id:ids[position],selected_index});
  if(run!==generation||questionPosition!==position||!roundActive)return;
  if(extended()&&(res.locale!==localeCode()||typeof res.explanation!=="string"||!res.explanation.trim()))throw Error("translation_unavailable");
  if(res.is_correct===true){score++;if(hintCount) supportedCorrect++;else independentCorrect++;}
  if(answerMode==="challenge"&&tempoPolicy&&tempo)tempo=tempoPolicy.advance(tempo,{correct:res.is_correct===true,timeout:false,elapsed});
  const detail=extended()?(res.locale===localeCode()?res.explanation:null):(lang==="zh"?res.explanation_zh:res.explanation_en);
  showNext(res.is_correct===true);
  progress();
  if(typeof detail==="string"&&detail.trim())el("feedback").prepend(node("p",readingText(currentQuestion,detail,"detail"),"muted"));
 }catch(error){if(run!==generation)return;lock();contentError(error,"Unable to verify your answer. Please check your membership.","无法验证答案，请检查会员状态。")}
 finally{if(run===generation)working=false;}
}
async function start(){
 if(suspended||working||roundActive)return;
 if(typeof VQLocale!=="undefined"&&VQLocale.supportsMemberLocale?.()===false){lock();el("message").textContent=pm("newLanguageBank");return;}
 if(typeof VQPlayer!=="undefined"&&!VQPlayer.require(()=>start(),"premium-library.html?mode="+mode))return;
 const run=++generation;
 stop();currentQuestion=null;working=true;message("Checking your membership…","正在验证会员权限…");
 try{
  const data=await request("list");
  if(run!==generation)return;
  if(extended()&&data.locale!==localeCode())throw Error("translation_unavailable");
  if(!Array.isArray(data.question_ids)||data.question_ids.length===0)throw Error(extended()?"language_content_unavailable":"no_questions");
  const availability=el("language-availability");
  if(availability){
   availability.hidden=!extended();
   availability.textContent=extended()?pm("premiumAvailable",{count:Number.isInteger(data.available_count)?data.available_count:data.question_ids.length}):"";
  }
  ids=data.question_ids;position=0;score=0;roundHints=0;independentCorrect=0;supportedCorrect=0;roundActive=true;paintMode();
  if(typeof VQPlayer!=="undefined")VQPlayer.begin("premium","premium_library",ids.length);
  tempo=tempoPolicy?.initial()??null;
  el("locked").classList.add("hidden");el("courses").classList.remove("hidden");
  await loadQuestion();
 }catch(error){if(run!==generation)return;lock();contentError(error,"We could not verify active Premium access. Sign in or check your membership status. No payment is taken on this page.","暂时无法确认有效会员权限。请登录或检查会员状态，本页面不会扣款。")}
 finally{if(run===generation)working=false;}
}
for(const candidate of ["learn","challenge"]){const control=el("mode-"+candidate);if(control)control.onclick=()=>chooseMode(candidate);}
paintLanguage();start();window.addEventListener("pagehide",stop);
if(typeof window!=="undefined"){
 window.addEventListener("pagehide",()=>{suspended=true;lock();});
 window.addEventListener("pageshow",event=>{if(event.persisted){suspended=false;lock();start();}});
}
})();
