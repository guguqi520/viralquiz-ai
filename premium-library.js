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
function translatedReading(q,value,part){
 const code=localeCode(),stem=q.question;
 if(q.locale!==code||typeof stem!=="string")return value;
 if(part==="prompt"&&/robot|robô/i.test(stem)&&/\(\d+,\s*\d+\)/.test(stem)){
  if(code==="es"&&/este.*norte/.test(stem))return "En cada paso, el robot avanza una casilla de la cuadrícula. "+value;
  if(code==="fr"&&/est.*nord/.test(stem))return "À chaque pas, le robot avance d’une case sur la grille. "+value;
  if(code==="pt-BR"&&/leste.*norte/.test(stem))return "A cada passo, o robô avança uma casa na grade. "+value;
 }
 if(part!=="hint"||value!==q.hints?.[2])return value;
 // A last hint should offer a way of checking a bound without naming the answer.
 if(code==="es"&&/fichas/.test(stem)&&/seis fichas/.test(value))return "Empieza con la menor cantidad de fichas que podría alcanzar el total. Si ninguna combinación da la cifra exacta, añade una ficha e inténtalo de nuevo.";
 if(code==="pt-BR"&&/fichas/.test(stem)&&/seis fichas/.test(value))return "Comece com a menor quantidade de fichas que poderia atingir a meta. Se nenhuma combinação der o valor exato, tente com uma ficha a mais.";
 if(code==="de"&&/Marken/.test(stem)&&/sechs Marken/.test(value))return "Beginne mit der kleinsten Anzahl an Marken, mit der die Punktzahl erreichbar sein könnte. Geht es nicht genau auf, versuche es mit einer Marke mehr.";
 if(code==="fr"&&/jetons/.test(stem)&&/six jetons/.test(value))return "Pars du plus petit nombre de jetons qui permettrait d’atteindre la somme. Si aucune combinaison ne donne le total exact, essaie avec un jeton de plus.";
 if(code==="ja"&&/トークン/.test(stem)&&/枚.*組合せ/.test(value))return "最大の額面を使って必要な枚数の下限を求めましょう。その枚数でちょうど払えなければ、1枚ずつ増やして試します。";
 if(code==="es"&&/dos dados/.test(stem)&&/parejas.*mayor/.test(value))return "Cuenta los pares válidos en los que el primer dado supera al segundo. Divide por todos los pares válidos, incluidos los empates.";
 if(code==="fr"&&/deux dés/.test(stem)&&/couples.*supérieur/.test(value))return "Compte les couples admis où le premier dé dépasse le second. Divise par le nombre total de couples admis, égalités comprises.";
 return value;
}
function clarifyReading(zh,stem,value,part){
 if(part==="prompt"){
  if(/two clockwork wheels.*marker/i.test(stem))return value.replace(/wheels align every (\d+) and (\d+) seconds from a shared start/,"wheels start together and complete a turn every $1 and $2 seconds respectively").replace("their first positive realignment","both wheels first return to their starting marks together");
  if(/两个装置.*一圈.*标记/.test(stem))return value.replace("在机器人竞赛，","在一场机器人竞赛中，").replace("首次正时间重合后","两个装置第一次同时回到各自的起始位置，再过");
  if(/grid lines.*rectangles of any size/i.test(stem)&&!/non.square|excluding/i.test(stem))return value+" Include squares and count rectangles in different positions separately.";
  if(/网格.*竖线.*横线/.test(stem)&&!/不含|不包括/.test(stem))return value.replace("多少种长方形？","多少个矩形？正方形也算，位置不同的矩形分别计数。");
  if(/pixel cursor.*columns right.*rows up/i.test(stem))return value+" Each command moves the cursor one square right or one square up.";
  if(/像素光标.*向右.*向上/.test(stem))return "每条指令只能让光标向右或向上移动一格。"+value;
  if(/robot.*east and north moves/i.test(stem))return value.replace("east and north moves","one-unit steps east or north on a grid");
  if(/机器人从.*只能向东或向北/.test(stem))return value.replace("只能向东或向北","每步只能沿网格向东或向北走一格");
  if(/numbered positions.*bracelet/i.test(stem))return value.replace("numbered positions","positions")+" The beads of each colour are identical.";
  if(/环形手链.*红珠/.test(stem))return value.replace("成品整体","同色珠子没有区别，整条手链");
  if(/numbered lamps.*toggled/i.test(stem))return value.replace("One hundred numbered lamps","The lamps numbered 1 to 100");
  if(/牌列.*最优策略/.test(stem))return value.replace("至少能保证得到多少分","能保证拿到的最高总分是多少");
  if(/DISTINCT colours.*numerator/.test(stem))return value.replace(/What is the expected number of DISTINCT colours.*$/,"Write the expected number of different colours as a fraction in lowest terms. Which number is its numerator?");
  if(/颜色种类数.*分子/.test(stem))return value.replace(/出现的不同颜色.*分子.*$/,"把出现的不同颜色种类数的期望写成最简分数。这个分数的分子是多少？");
  if(/switches.*ON/.test(stem))return value.replace("Exactly 1 are ON","Exactly one is ON");
 }
 if(part==="hint"){
  if(/two clockwork wheels.*marker/i.test(stem)&&/positive common multiple/.test(value))return "The first shared return is only the starting point for the delay. Add that delay to get the release time.";
  if(/两个装置.*一圈.*标记/.test(stem)&&/最小的正公共倍数/.test(value))return "最小公倍数是两个装置首次同时回到起点所用的时间。还要加上等待标记释放的时间。";
  if(/two-state game starts in state A|两状态游戏从A状态开始/i.test(stem)&&/b\(t\+1\).*p.*q/.test(value)){
   return zh?"设 p 是从 A 转到 B 的概率，q 是从 B 转到 A 的概率，b(t) 是第 t 回合后处于 B 的概率。从 b(0)=0 开始，每轮计算 b(t+1)=p×(1−b(t))+(1−q)×b(t)。":"Let p be the chance of moving from A to B, q the chance of moving from B to A, and b(t) the chance of being in B after turn t. Start at b(0)=0 and use b(t+1)=p×(1−b(t))+(1−q)×b(t).";
  }
  if(/leftmost.*rightmost/.test(stem)&&/two legal cards/.test(value))return "Choose either end of the row. If just one card remains, take it.";
  return value.replace("任意相邻数字之差小于","任意相邻数字的差的绝对值小于")
   .replace("相邻数字之差小于","相邻数字的差的绝对值小于")
   .replace("违反禁止自选岗位的情况","哪些受限工人被分到了与自己编号相同的岗位")
   .replace("禁用模式也可能彼此重叠","相邻的检查窗口会重叠两位")
   .replace("disjoint-looking patterns may overlap","neighbouring windows overlap by two bits")
   .replace("建立后缀自动机拒绝两种禁用模式，再用完整枚举校验数量","每添一位，只检查新形成的连续三位。出现禁用片段就舍弃这一分支，最后再用穷举核对总数");
 }
 if(part==="detail"){
  if(/two-state game starts in state A|两状态游戏从A状态开始/i.test(stem)&&/p\s*\/\s*\(p\+q\)/.test(value)){
   return (zh?"以下用 p 表示从 A 转到 B 的概率，用 q 表示从 B 转到 A 的概率。":"Here p is the transition probability from A to B, and q is the probability from B to A. ")+value;
  }
  return value.replace("前两位末尾状态","已经写出的部分末尾的两位（不足两位时保留已有的位）")
   .replace("因此不能用贪心结果冒充最优解","所以每次都选最大面额，在这道题里会多用代币")
   .replace(/(\d+)种算法中都被重复计入/,"$1 种排列中都被重复计入")
   .replace("枚举所有子集并剔除相邻数字","枚举所有子集，只保留总和符合要求且没有相邻整数的子集")
   .replace("and removing adjacent selections gives","and keeping only subsets with the required sum and no consecutive numbers gives")
   .replace(/(\d+)种二进制串并筛除含(\d+)的串/,"$1 种二进制串，只保留 1 的个数符合要求且不含 $2 的串")
   .replace(/length-\d+ strings after processing i positions/,"prefixes of length i")
   .replace("bit patterns and rejecting strings with the substring","bit patterns, retaining the required number of ones and rejecting strings with the substring")
   .replace(/giving (\d+) products\. A separate bitmask tiling/,"giving $1 tilings. A separate bitmask tiling");
 }
 return value;
}
function readingText(q,value,part){
 if(!q||typeof value!=="string")return value;
 if(extended())return translatedReading(q,value,part);
 const zh=lang==="zh",stem=zh?q.question_zh:q.question_en;
 if(typeof stem!=="string")return value;
 // Physical separation by itself says nothing about shared failure risks.
 // Limit the assumption to the reviewed five-link series/parallel model.
 const routeModel=zh?/X路两段.*Y路三段/.test(stem)
   :/disjoint routes.*two links.*route Y.*three links/i.test(stem);
 if(routeModel){
  if(part==="prompt"){
   const assumption=zh?"假设这五段链路能否正常工作彼此独立。":"Assume the five links work or fail independently of one another.";
   const prompt=zh?value.replace(/只有某条路全部链路成功才能通行。/,"每条通路中，各段链路都正常时通路就能使用。只要有一段故障，整条通路就不能使用。")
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
 return clarifyReading(zh,stem,value,part);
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
