(()=>{"use strict";
const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const el=id=>document.getElementById(id);
let lang=localStorage.getItem("vq2lang")==="1"?"zh":"en",ids=[],position=0,score=0,working=false,clock=null,seconds=45,answered=false,currentQuestion=null;
const tempoPolicy=typeof window==="undefined"?null:window.VQPremiumTempo;
let tempo=tempoPolicy?.initial();
let activeDeadline=45;
const copy=(en,zh)=>typeof VQLocale!=="undefined"?VQLocale.t(en,zh):(lang==="zh"?zh:en);
const localeCode=()=>typeof VQLocale!=="undefined"?VQLocale.get():(lang==="zh"?"zh-CN":"en");
const pm=(key,vars={})=>typeof VQLocale!=="undefined"?VQLocale.message("pages."+key,vars):key;
const extended=()=>!["en","zh-CN"].includes(localeCode());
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
   if(!response.ok||typeof next?.access_token!=="string"||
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
   if(current?.refresh===prior&&current?.token===previous.token)
    sessionStorage.removeItem(SESSION_KEY);
   throw error;
  }finally{clearTimeout(timeout)}
 })();
 try{return await renewalInFlight}finally{renewalInFlight=null}
}
async function request(action,other={}){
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
}
function stop(){if(clock!==null){clearInterval(clock);clock=null;}}
function lock(){
 if(typeof VQPlayer!=="undefined")VQPlayer.end(false);
 stop();ids=[];currentQuestion=null;el("courses").classList.add("hidden");el("locked").classList.remove("hidden");
}
function progress(){
 el("progress").replaceChildren(node("p",typeof VQLocale!=="undefined"?pm("premiumProgress",{position:position+1,total:ids.length,score}):copy("Challenge "+(position+1)+" of "+ids.length+" · Score "+score,
 "第 "+(position+1)+" / "+ids.length+" 题 · 得分 "+score)));
}
async function loadQuestion(){
 stop();answered=false;working=true;currentQuestion=null;el("question").replaceChildren();
 el("feedback").replaceChildren();progress();
 message("Loading your next challenge…","正在加载下一道挑战…");
 try{
  const res=await request("get",{question_id:ids[position]});
  const q=res.question;
  if(!q)throw Error("invalid_question");
  const localized=localizedQuestion(q);
  if(typeof localized.question!=="string"||!Array.isArray(localized.options)||localized.options.length!==4)throw Error("invalid_question");
  currentQuestion=q;
  el("question").replaceChildren(node("h3",localized.question));
  const opts=localized.options;
  opts.forEach((value,i)=>el("question").append(button(String.fromCharCode(65+i)+". "+value,()=>submit(i),"option")));
  activeDeadline=tempo?.seconds??45;
  seconds=activeDeadline;
  const timer=node("p","", "muted");el("question").prepend(timer);
  const tick=()=>{timer.textContent=(typeof VQLocale!=="undefined"?pm("timeRemaining",{seconds}):copy("Time remaining: "+seconds+"s","剩余时间："+seconds+"秒"));if(--seconds<0){stop();if(!answered){answered=true;
    if(tempoPolicy&&tempo)tempo=tempoPolicy.advance(tempo,{correct:false,timeout:true,elapsed:activeDeadline});
    showNext(false,true)}}};
  tick();clock=setInterval(tick,1000);
  if(typeof VQLocale!=="undefined")el("message").textContent=pm("solveWithin",{seconds:activeDeadline});
  else message("You have "+activeDeadline+" seconds. Solve it before time runs out.",
    "限时 "+activeDeadline+" 秒，倒计时结束前选出答案。");
 }catch(error){lock();contentError(error,"Premium content is unavailable. Please check your membership.","会员内容暂不可用，请检查会员状态。")}
 finally{working=false}
}
function showNext(correct,timedOut=false){
 if(typeof VQPlayer!=="undefined")VQPlayer.answer(correct,timedOut);
 stop();el("question").querySelectorAll("button").forEach(b=>b.disabled=true);
 const feedback=el("feedback");
 if(timedOut)feedback.append(node("p",copy("Time is up!","时间到！")));
 else feedback.append(node("p",correct?copy("Correct!","回答正确！"):copy("Not quite. Keep going!","还差一点，继续挑战！")));
 if(position+1<ids.length&&tempo){
  feedback.append(node("p",(typeof VQLocale!=="undefined"?pm("nextTimer",{seconds:tempo.seconds}):copy("Next round timer: "+tempo.seconds+"s",
    "下一题限时："+tempo.seconds+"秒")),"muted"));
 }
 feedback.append(button(position+1<ids.length?copy("Next challenge","下一题"):copy("See results","查看成绩"),()=>{
  if(++position<ids.length){loadQuestion();return;}
  stop();el("question").replaceChildren();el("feedback").replaceChildren();
  if(typeof VQPlayer!=="undefined")VQPlayer.end(true);
  el("progress").replaceChildren(node("h2",copy("Challenge complete: ","挑战完成：")+score+" / "+ids.length));
  el("feedback").append(button(copy("Try a new round","再来一轮"),start));
 }));
}
async function submit(selected_index){
 if(answered||working)return;
 answered=true;working=true;stop();
 el("question").querySelectorAll("button").forEach(b=>b.disabled=true);
 try{
  const elapsed=Math.max(0,Math.min(activeDeadline,activeDeadline-seconds-1));
  const res=await request("answer",{question_id:ids[position],selected_index});
  if(extended()&&(res.locale!==localeCode()||typeof res.explanation!=="string"||!res.explanation.trim()))throw Error("translation_unavailable");
  if(res.is_correct===true)score++;
  if(tempoPolicy&&tempo)tempo=tempoPolicy.advance(tempo,{correct:res.is_correct===true,timeout:false,elapsed});
  const detail=extended()?(res.locale===localeCode()?res.explanation:null):(lang==="zh"?res.explanation_zh:res.explanation_en);
  showNext(res.is_correct===true);
  if(typeof detail==="string"&&detail.trim())el("feedback").prepend(node("p",detail,"muted"));
 }catch(error){lock();contentError(error,"Unable to verify your answer. Please check your membership.","无法验证答案，请检查会员状态。")}
 finally{working=false}
}
async function start(){
 if(typeof VQPlayer!=="undefined"&&!VQPlayer.require(()=>start(),"premium-library.html"))return;
 stop();currentQuestion=null;working=true;message("Checking your membership…","正在验证会员权限…");
 try{
  const data=await request("list");
  if(extended()&&data.locale!==localeCode())throw Error("translation_unavailable");
  if(!Array.isArray(data.question_ids)||data.question_ids.length===0)throw Error(extended()?"language_content_unavailable":"no_questions");
  const availability=el("language-availability");
  if(availability){
   availability.hidden=!extended();
   availability.textContent=extended()?pm("premiumAvailable",{count:Number.isInteger(data.available_count)?data.available_count:data.question_ids.length}):"";
  }
  ids=data.question_ids;position=0;score=0;
  if(typeof VQPlayer!=="undefined")VQPlayer.begin("premium","premium_library",ids.length);
  tempo=tempoPolicy?.initial()??null;
  el("locked").classList.add("hidden");el("courses").classList.remove("hidden");
  await loadQuestion();
 }catch(error){lock();contentError(error,"We could not verify active Premium access. Sign in or check your membership status. No payment is taken on this page.","暂时无法确认有效会员权限。请登录或检查会员状态，本页面不会扣款。")}
 finally{working=false}
}
paintLanguage();start();window.addEventListener("pagehide",stop);
})();
