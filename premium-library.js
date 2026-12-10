(()=>{"use strict";
const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const el=id=>document.getElementById(id);
let lang=localStorage.getItem("vq2lang")==="1"?"zh":"en",ids=[],position=0,score=0,working=false,clock=null,seconds=45,answered=false,currentQuestion=null;
const copy=(en,zh)=>lang==="zh"?zh:en;
function paintLanguage(){
 document.documentElement.lang=lang==="zh"?"zh-CN":"en";
 document.title=copy("Premium Brain Challenges | ViralQuiz AI","Premium 烧脑挑战 | ViralQuiz AI");
 document.querySelectorAll("[data-en][data-zh]").forEach(node=>node.textContent=node.dataset[lang]);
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
function token(){
 try{const state=JSON.parse(sessionStorage.getItem("viralquiz_auth_tab_session")||"null");
 return typeof state?.token==="string"?state.token:null;}catch{return null}
}
async function request(action,other={}){
 const key=token();
 if(!key)throw Error("login_required");
 const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const r=await fetch(BASE+"/functions/v1/general-premium-game",{method:"POST",cache:"no-store",signal:controller.signal,
   headers:{"Content-Type":"application/json","apikey":PUB,"Authorization":"Bearer "+key},
   body:JSON.stringify({action,...other})});
  const data=await r.json();
  if(!r.ok||data?.ok!==true)throw Error(data?.reason||"membership_not_available");
  return data;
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
 if(title)title.textContent=lang==="zh"?q.question_zh:q.question_en;
 const options=lang==="zh"?q.options_zh:q.options_en;
 const buttons=el("question").querySelectorAll("button.option");
 buttons.forEach((button,i)=>{if(options[i]!=null)button.textContent=String.fromCharCode(65+i)+". "+options[i]});
}
function stop(){if(clock!==null){clearInterval(clock);clock=null;}}
function lock(){
 stop();ids=[];currentQuestion=null;el("courses").classList.add("hidden");el("locked").classList.remove("hidden");
}
function progress(){
 el("progress").replaceChildren(node("p",copy("Challenge "+(position+1)+" of "+ids.length+" · Score "+score,
 "第 "+(position+1)+" / "+ids.length+" 题 · 得分 "+score)));
}
async function loadQuestion(){
 stop();answered=false;working=true;currentQuestion=null;el("question").replaceChildren();
 el("feedback").replaceChildren();progress();
 message("Loading your next challenge…","正在加载下一道挑战…");
 try{
  const res=await request("get",{question_id:ids[position]});
  const q=res.question;
  if(!q||!Array.isArray(q.options_en)||!Array.isArray(q.options_zh)||q.options_en.length!==4||q.options_zh.length!==4)
   throw Error("invalid_question");
  currentQuestion=q;
  el("question").replaceChildren(node("h3",lang==="zh"?q.question_zh:q.question_en));
  const opts=lang==="zh"?q.options_zh:q.options_en;
  opts.forEach((value,i)=>el("question").append(button(String.fromCharCode(65+i)+". "+value,()=>submit(i),"option")));
  seconds=45;
  const timer=node("p","", "muted");el("question").prepend(timer);
  const tick=()=>{timer.textContent=copy("Time remaining: "+seconds+"s","剩余时间："+seconds+"秒");if(--seconds<0){stop();if(!answered){answered=true;showNext(false,true)}}};
  tick();clock=setInterval(tick,1000);
  message("Choose one answer before time runs out.","请在倒计时结束前选择一个答案。");
 }catch{lock();message("Premium content is unavailable. Please check your membership.","会员内容暂不可用，请检查会员状态。")}
 finally{working=false}
}
function showNext(correct,timedOut=false){
 stop();el("question").querySelectorAll("button").forEach(b=>b.disabled=true);
 const feedback=el("feedback");
 if(timedOut)feedback.append(node("p",copy("Time is up!","时间到！")));
 else feedback.append(node("p",correct?copy("Correct!","回答正确！"):copy("Not quite. Keep going!","还差一点，继续挑战！")));
 feedback.append(button(position+1<ids.length?copy("Next challenge","下一题"):copy("See results","查看成绩"),()=>{
  if(++position<ids.length){loadQuestion();return;}
  stop();el("question").replaceChildren();el("feedback").replaceChildren();
  el("progress").replaceChildren(node("h2",copy("Challenge complete: ","挑战完成：")+score+" / "+ids.length));
  el("feedback").append(button(copy("Try a new round","再来一轮"),start));
 }));
}
async function submit(selected_index){
 if(answered||working)return;
 answered=true;working=true;stop();
 el("question").querySelectorAll("button").forEach(b=>b.disabled=true);
 try{
  const res=await request("answer",{question_id:ids[position],selected_index});
  if(res.is_correct===true)score++;
  const detail=lang==="zh"?res.explanation_zh:res.explanation_en;
  showNext(res.is_correct===true);
  if(typeof detail==="string"&&detail.trim())el("feedback").prepend(node("p",detail,"muted"));
 }catch{lock();message("Unable to verify your answer. Please check your membership.","无法验证答案，请检查会员状态。")}
 finally{working=false}
}
async function start(){
 stop();currentQuestion=null;working=true;message("Checking your membership…","正在验证会员权限…");
 try{
  const data=await request("list");
  if(!Array.isArray(data.question_ids)||data.question_ids.length===0)throw Error("no_questions");
  ids=data.question_ids;position=0;score=0;
  el("locked").classList.add("hidden");el("courses").classList.remove("hidden");
  await loadQuestion();
 }catch{lock();message("Premium is not open or your membership is not active. No payment has been taken.","Premium 尚未开放或会员资格未生效，本页面不会扣款。")}
 finally{working=false}
}
paintLanguage();start();window.addEventListener("pagehide",stop);
})();