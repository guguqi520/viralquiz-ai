/* ViralQuiz free public library player. One SHA-verified category at a time.
 * A verified account is required by the normal play UI; aggregate account
 * measurement is handled by player-client.js without question IDs or answers.
 */
(()=>{"use strict";
const root="free-catalog/";
const byId=id=>document.getElementById(id);
const categoryPattern=/^(logic|trivia|visual|featured|ai|mixed)$/;
const shardPattern=/^(logic|trivia|visual|featured|ai)-[0-9]{4}\.json$/;
const labels={
 logic:["Logic","逻辑推理"],trivia:["Trivia","知识问答"],
 visual:["Visual","观察挑战"],featured:["Riddles","精选谜题"],
 ai:["Brain Blitz","灵感暴击"],mixed:["Mixed challenge","混合挑战"]
};
const categoryDescriptions={
 logic:["Find the rule hiding in plain sight.","看似简单的背后，藏着什么规律？"],
 trivia:["A little knowledge. A few surprises.","你知道的，也许比想象中更多。"],
 visual:["Look closer. Catch the tiny detail.","仔细看看，关键就在细节里。"],
 featured:["The obvious answer might fool you.","转个弯，答案可能出乎意料。"],
 ai:["Unexpected questions. Fresh thinking.","换个角度，给思维来点新鲜感。"],mixed:["A little of every kind of brain teaser.","多种烧脑题，一局换着挑战。"]
};
const copy={
 heading:["Find your next challenge.","下一场，挑战哪一关？"],
 intro:["A little logic. A quick reaction. A fresh way to think.","动动脑，比比眼力，换个角度想一想。"],
 kicker:["YOUR NEXT BRAIN BREAK","给大脑换个频道"],
 accountNotice:["Verify your email to play. We link categories, completed rounds and estimated active time to your account. Marketing emails are optional.","验证邮箱后即可开始。我们会关联账户的游戏分类、完成轮次和估算的活跃时长；推广邮件自愿订阅。"],
 accountLink:["Sign in / My account","登录 / 我的账户"],privacy:["Privacy","隐私政策"],
 resultKicker:["ROUND COMPLETE","本轮挑战完成"],footer:["A small break. A sharper mind.","休息一小会，思维更灵活。"],
 home:["All games","所有游戏"],round:["How long have you got?","这次想挑战几题？"],
 quick:["5 · Quick","5题 · 快速局"],standard:["10 · Standard","10题 · 标准局"],
 marathon:["20 · Marathon","20题 · 连续挑战"],categories:["Categories","返回分类"],
 more:["Play another round","再来一局"],other:["Choose another category","换个分类"],
 count:["",""],perRound:[" per round","题"],
 opening:["Ready for ","准备挑战"],loading:["Getting your challenge ready…","难题正在赶来…"],
 available:["Ready when you are.","就等你了！"],
 finished:["Round complete","本题结束"],time:["Time left: ","剩余时间："],
 second:["s","秒"],right:["Nice! You spotted the answer.","答对了！状态不错嘛。"],
 wrong:["Not quite. The right answer is highlighted.","差一点！正确答案已经标出。"],
 timeout:["Time is up! The right answer is highlighted.","时间到！正确答案已标出。"],
 next:["Next question","下一题"],result:["See my score","查看成绩"],
 score:["Your score: ","本局成绩："],outof:[" / "," / "],
 perfect:["Perfect round! Your brain deserves a tiny trophy.","全对！你的脑袋值得一座迷你奖杯。"],
 good:["Nice work. There are more surprises waiting.","表现不错！下一轮还有惊喜。"],
 again:["A warm-up round. Your comeback starts now.","这局就当热身，下一场反击开始！"],
 loadFailed:["Could not start this round. Try again.","这局没开成，再试一次。"],
 another:["Pick your next challenge.","换个对手试试？"],
 waiting:["Questions per round","每局题量"]
};
const localeCode=()=>typeof VQLocale!=="undefined"?VQLocale.get():(lang?"zh-CN":"en");
const extended=()=>!["en","zh-CN"].includes(localeCode());
const pair=values=>typeof VQLocale!=="undefined"?VQLocale.t(values[0],values[1]):values[lang];
const tx=k=>pair(copy[k]);
const status=text=>{byId("message").textContent=text};
const show=(id,value)=>{byId(id).hidden=!value};
const shuffle=input=>{const arr=[...input];for(let i=arr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]];}return arr;};
let lang=0,roundSize=5,manifest=null,category=null,bank=[],round=[],n=0,score=0,timeouts=0,answered=false,selected=-1,options=[],deadline=0,clock=null,loadId=0;
let shardQueue=[],shardCursor=0,loadingRound=null,roundScope=null;
const accountScope=()=>window.VQPlayer?.identityScope||null;
let secondLook=false;
const lookCopy={
 en:["Second Look","Can you catch a flipped arrow, a faulty clock and a forged seal?","You’ve played this set. Try another challenge."],
 "zh-CN":["再看一眼","反向箭头、走偏的钟、假印章，你能一一识破吗？","这组题已玩过，试试其他挑战吧。"],
 "zh-TW":["再看一眼","反向箭頭、走偏的鐘、假印章，你能一一識破嗎？","這組題已玩過，試試其他挑戰吧。"],
 es:["Mira otra vez","¿Detectas la flecha invertida, el reloj que falla y el sello falso?","Ya completaste esta selección. Prueba otro reto."],
 "pt-BR":["Olhe de novo","Consegue identificar a seta invertida, o relógio com defeito e o selo falso?","Você já jogou esta seleção. Tente outro desafio."],
 de:["Schau genau hin","Findest du den verdrehten Pfeil, die falsche Uhrzeit und das gefälschte Siegel?","Diese Rätsel hast du schon gesehen. Probiere eine andere Runde."],
 fr:["Au second regard","Saurez-vous repérer la flèche inversée, l’horloge déréglée et le faux sceau ?","Vous avez déjà vu cette série. Essayez un autre défi."],
 ja:["もう一度よく見て","逆向きの矢印、ずれた時計、偽物の印章。全部見抜ける？","このセットはプレイ済みです。別の問題に挑戦しましょう。"],
 ko:["다시 한번 보세요","뒤집힌 화살표, 오차가 생긴 시계, 가짜 인장을 모두 찾을 수 있나요?","이미 풀어 본 문제예요. 다른 도전에 나서 보세요."],
 id:["Coba lihat lagi","Bisakah kamu mengenali panah terbalik, jam yang salah, dan stempel palsu?","Kamu sudah memainkan seri ini. Coba tantangan lain."]
};
const lookText=()=>lookCopy[localeCode()]||lookCopy.en;
const lookIds=typeof VQLocalQuestions!=="undefined"?VQLocalQuestions.secondLook:null;
const lookMap=new Map((lookIds||[]).map((row,index)=>[row.id,{index,tier:row.tier}]));
function lookMeta(row){return lookMap.get(VQFreeQuestionHistory.identity(row));}
function updateLookEntry(){
 const entry=byId("second-look");
 if(!entry||!manifest?.categories?.featured||!lookIds?.length)return;
 const [title,hook]=lookText();
 byId("look-title").textContent=title;
 byId("look-hook").textContent=hook;
 entry.hidden=!VQFreeQuestionHistory.unseen(lookIds,accountScope()).length;
}
function libraryPath(key,special){
 return "free-library.html?category="+key+"&size="+roundSize+(special?"&set=second-look":"");
}
function titleFor(key){return secondLook?lookText()[0]:pair(labels[key]);}
function ownRound(){
 if(roundScope===accountScope())return true;
 ++loadId;stopClock();round=[];roundScope=null;show('quiz',false);show('result',false);closeExhaustion();status(tx('another'));return false;
}
let exhausted=false;
function exhaustionCopy(key,vars={}){
 const value=window.VQFreeExhaustionCopy[localeCode()][key];
 return value.replace(/\{([A-Za-z_]+)\}/g,(match,name)=>Object.hasOwn(vars,name)?String(vars[name]):match);
}
function closeExhaustion(){exhausted=false;show("exhausted",false);}
function showExhaustion(){
 exhausted=true;show("quiz",false);show("result",false);show("exhausted",true);
 byId("exhausted-title").textContent=exhaustionCopy("title");
 byId("exhausted-note").textContent=exhaustionCopy("body");
 byId("exhausted-other").textContent=exhaustionCopy("other");
 byId("exhausted-check").textContent=exhaustionCopy("refresh");
 const noPremium=["zh-TW","id","ko"].includes(localeCode());
 byId("exhausted-premium-note").textContent=exhaustionCopy(noPremium?"languageNote":"premiumBody");
 byId("exhausted-premium").textContent=exhaustionCopy("premium");
 show("exhausted-premium",!noPremium);
 byId("exhausted-title").focus?.();
 const version=loadId;
 // A failed status read is not a publication promise or a reason to sell access.
 if(!extended()&&window.VQDailyHabitAPI?.hasSession())void VQDailyHabitAPI.request("status",{locale:localeCode()}).then(result=>{
  if(version!==loadId||!exhausted)return;
  const supply=result.supply;
  if(supply?.state==="active"&&supply.enabled)byId("exhausted-note").textContent=exhaustionCopy("daily");
  else if(supply?.state==="scheduled"&&/^\d{4}-\d{2}-\d{2}$/.test(supply.starts_on||"")){
   const date=new Intl.DateTimeFormat(localeCode(),{dateStyle:"medium",timeZone:"UTC"}).format(new Date(supply.starts_on+"T12:00:00Z"));
   byId("exhausted-note").textContent=exhaustionCopy("scheduled",{date});
  }
 }).catch(()=>{});
}
function stopClock(){if(clock!==null){clearInterval(clock);clock=null;}}
function remaining(){return Math.max(0,Math.ceil((deadline-Date.now())/1000));}
function timerSeconds(){const row=round[n],q=row?.question,prompt=q?.[lang]||'';const difficulty=row?.difficulty||q?.difficulty||(lookMap.size?lookMeta(row)?.tier:null);const proof=q?.proof?.kind;const base=category==="visual"&&!proof?25:30;const byDifficulty=difficulty==='hard'?70:difficulty==='medium'?50:0;const byProof=['coins','overlap','inverse','clock','alternate','pigeonhole','reverse','machine'].includes(proof)?45:0;const weighted=Array.from(prompt).reduce((length,char)=>length+(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(char)?2:1),0);return Math.max(base,byDifficulty,byProof,weighted>300?65:weighted>180||prompt.includes('\n')?50:base);}
function timerTick(){
 const el=byId("timer");
 const secs=remaining();
 el.textContent=answered?tx("finished"):tx("time")+secs+tx("second");
 el.classList.toggle("urgent",!answered&&secs<=5);
 if(!answered&&secs<=0)choose(-1);
}
function startClock(){
 stopClock();deadline=Date.now()+timerSeconds()*1000;timerTick();
 clock=setInterval(timerTick,250);
}
const validQuestion=q=>Array.isArray(q)&&q.length===4&&typeof q[0]==="string"&&typeof q[1]==="string"&&q[0].length>0&&q[0].length<=350&&q[1].length>0&&q[1].length<=350&&Array.isArray(q[2])&&q[2].length>=2&&q[2].length<=16&&Number.isInteger(q[3])&&q[3]>=0&&q[3]<q[2].length&&q[2].every(x=>typeof x==="string"&&x.length>0&&x.length<=350);
async function fetchBytes(path,limit){
 const response=await fetch(path,{cache:"no-cache",redirect:"error"});
 if(!response.ok)throw Error("Unavailable published questions");
 const bytes=await response.arrayBuffer();
 if(bytes.byteLength>limit)throw Error("Oversized public question file");
 return bytes;
}
const decode=b=>JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(b));
async function digest(b){
 if(!crypto||!crypto.subtle)throw Error("Secure browser required");
 const value=await crypto.subtle.digest("SHA-256",b);
 return Array.from(new Uint8Array(value),x=>x.toString(16).padStart(2,"0")).join("");
}
function updateCategories(){
 if(!manifest)return;
 const list=byId("category-list");list.replaceChildren();
 for(const key of Object.keys(manifest.categories)){
  const spec=manifest.categories[key];
  const button=document.createElement("button");button.type="button";button.className="category";
  button.setAttribute("data-category",key);
  const name=document.createElement("b");name.textContent=pair(labels[key]);
  const total=document.createElement("span");
  total.textContent=pair(categoryDescriptions[key]);
  button.append(name,total);button.addEventListener("click",()=>openCategory(key));list.append(button);
 }
 show("category-list",true);updateLookEntry();
}
function setRound(count){
 if(![5,10,20].includes(count))return;
 roundSize=count;
 document.querySelectorAll(".round-size").forEach(b=>{
  b.setAttribute("aria-pressed",String(Number(b.dataset.count)===count));
 });
 updateCategories();
}
function translate(){
 lang=typeof VQLocale!=="undefined"?(VQLocale.get()==="zh-CN"?1:0):1-lang;
 if(document.documentElement)document.documentElement.lang=localeCode();
 byId("language").textContent=lang?"English":"中文";
 byId("page-heading").textContent=tx("heading");
 byId("page-intro").textContent=tx("intro");
 byId("home-link").textContent=tx("home");
 byId("round-label").textContent=tx("round");
 byId("round-5").textContent=tx("quick");
 byId("round-10").textContent=tx("standard");
 byId("round-20").textContent=tx("marathon");
 byId("back").textContent=tx("categories");
 byId("more").textContent=tx("more");
 byId("return").textContent=tx("other");
 for(const [id,key] of [["page-kicker","kicker"],["account-notice","accountNotice"],
  ["account-link","accountLink"],["privacy-link","privacy"],["result-kicker","resultKicker"],
  ["page-footer","footer"]]){
  const element=byId(id);if(element)element.textContent=tx(key);
 }
 updateCategories();
 if(!byId("quiz").hidden)draw();
 if(!byId("result").hidden)renderResult();
 if(manifest)status(tx("available"));
}
// Load one verified shard when the current round needs more unseen puzzles.
async function loadNextShard(version){
 if(shardCursor>=shardQueue.length)return false;
 const pointer=shardQueue[shardCursor];
 if(!shardPattern.test(pointer.name)||(category!=="mixed"&&!pointer.name.startsWith(category+"-"))||
    !/^[a-f0-9]{64}$/.test(pointer.sha256)||!Number.isInteger(pointer.count)||
    pointer.count<1||pointer.count>250)throw Error("Invalid public shard pointer");
 const bytes=await fetchBytes(root+pointer.name,180000);
 if(version!==loadId)return false;
 if(await digest(bytes)!==pointer.sha256)throw Error("Published file digest mismatch");
 if(version!==loadId)return false;
 const obj=decode(bytes);
 if(obj.schema_version!==1||obj.audience!=="free"||(category!=="mixed"&&obj.category!==category)||!pointer.name.startsWith(obj.category+"-")||
    !Array.isArray(obj.rows)||obj.rows.length!==pointer.count)
   throw Error("Invalid public shard");
 const ids=new Set(bank.map(item=>item.id));
 for(const item of obj.rows){
  if(item.free_only!==true||typeof item.id!=="string"||
     !item.id.startsWith(obj.category+"-")||ids.has(item.id)||
     !validQuestion(item.question))throw Error("Invalid or repeated free puzzle");
  if(item.explanation!==undefined&&(!item.explanation||typeof item.explanation!=='object'||Object.values(item.explanation).some(value=>typeof value!=='string'||value.length>2000)))throw Error('Invalid question explanation');
  ids.add(item.id);
 }
 bank.push(...obj.rows);shardCursor++;
 return true;
}
async function openCategory(key,collection=false){
 const special=key==="featured"&&collection===true;
 if(!categoryPattern.test(key)||!manifest?.categories?.[key])return;
 if(typeof VQPlayer!=="undefined"&&!VQPlayer.require(()=>openCategory(key,special),libraryPath(key,special)))return;
 const version=++loadId;
 stopClock();closeExhaustion();show("quiz",false);show("result",false);
 category=key;secondLook=special;bank=[];shardCursor=0;
 status(tx("opening")+titleFor(key)+"…");
 try{
  const spec=manifest.categories[key];
  if(extended()){
   if(typeof VQLocalQuestions==="undefined")throw Error("translation_unavailable");
   bank=VQLocalQuestions.getRows(localeCode(),key==="mixed"?"all":key);
   if(!bank.length||!bank.every(row=>row.free_only===true&&row.question?.locale===localeCode()&&validQuestion(row.question)))throw Error("translation_unavailable");
   shardQueue=[];const started=await deal(version);if(started&&version===loadId)status(tx("available"));return;
  }
  if(!Array.isArray(spec.shards)||spec.shards.length<1||spec.shards.length>1500||
     spec.shards.reduce((sum,item)=>sum+item.count,0)!==spec.question_count)
    throw Error("Invalid Free manifest");
  shardQueue=spec.shards;
  const started=await deal(version);
  if(version!==loadId)return;
  if(started)status(tx("available"));
 }catch{
  if(version===loadId){status(tx("loadFailed"));show("quiz",false);stopClock();}
 }
}
async function deal(version=loadId){
 if(!category||version!==loadId||loadingRound?.version===version)return;
 if(typeof VQPlayer!=="undefined"&&!VQPlayer.require(()=>deal(version),libraryPath(category,secondLook)))return;
 const operation={version};loadingRound=operation;stopClock();
 closeExhaustion();show("result",false);show("quiz",false);
 try{
  const count=Math.min(roundSize,manifest.categories[category].question_count);
  const scope=accountScope();
  if(secondLook){
   // Use the verified featured shards and normal history, including when a
   // player switches from a regular round or a different language.
   while(shardCursor<shardQueue.length){
    await loadNextShard(version);
    if(version!==loadId||accountScope()!==scope)return;
   }
   bank=bank.filter(row=>lookMeta(row)).sort((a,b)=>lookMeta(a).index-lookMeta(b).index);
   if(!lookMap.size||bank.length!==lookMap.size)throw Error("Incomplete Second Look set");
  }
  let unseen=VQFreeQuestionHistory.unseen(bank,scope);
  const firstPass=category==='mixed'?new Set(shardQueue.map(pointer=>pointer.name.split('-')[0])).size:0;
  const needsKinds=()=>category==='mixed'&&new Set(unseen.map(row=>row.id.split('-')[0])).size<Math.min(count,firstPass);
  while((unseen.length<count||shardCursor<firstPass||needsKinds())&&shardCursor<shardQueue.length){
   await loadNextShard(version);
   if(version!==loadId||accountScope()!==scope)return;
   unseen=VQFreeQuestionHistory.unseen(bank,scope);
  }
  if(version!==loadId||accountScope()!==scope)return;
  if(!unseen.length){
   if(secondLook){updateLookEntry();status(lookText()[2]);return false;}
   showExhaustion();return true;
  }
  round=secondLook?unseen.slice(0,count):VQFreeRoundSelection[category==='mixed'?'pickMixed':'pick'](unseen,Math.min(count,unseen.length));
  if(!round.length)throw Error("Invalid fresh round");
  VQFreeQuestionHistory.reserve(round,scope);
  updateLookEntry();
  roundScope=scope;
  n=0;score=0;timeouts=0;answered=false;selected=-1;
  if(typeof VQPlayer!=="undefined")VQPlayer.begin(category,"free_library",round.length);
  show("quiz",true);startQuestion();
  return true;
 }catch{
  if(version===loadId){status(tx("loadFailed"));show("quiz",false);}
  return false;
 }finally{if(loadingRound===operation)loadingRound=null;}
}
function startQuestion(){
 answered=false;selected=-1;
 const q=round[n].question;
 // This reviewed explanation names options 1, 2 and 4 in their original order.
 const order=q[2].map((_,i)=>i);
 options=round[n].source_id==="free-ai-packet-boundaries-v1"?order:shuffle(order);
 startClock();draw();
 byId("quiz").scrollIntoView?.({block:"start",behavior:"auto"});
 byId("question").focus?.({preventScroll:true});
}
function draw(){
 const q=round[n].question;
 byId("progress").textContent=(n+1)+"/"+round.length+" · "+titleFor(category);
 byId("progress-bar").style.width=(((n+1)/round.length)*100)+"%";
 byId("question").textContent=q[lang];
 const node=byId("choices");node.replaceChildren();
 node.classList.toggle("visual-choices",q[2].length===16);
 for(const i of options){
  const button=document.createElement("button");button.type="button";
  button.textContent=q[2][i].split("|")[lang]||q[2][i].split("|")[0];
  button.classList.toggle('grid-option',button.textContent.includes('\n'));
  button.disabled=answered;
  if(answered&&i===q[3])button.classList.add("correct");
  if(answered&&i===selected&&i!==q[3])button.classList.add("incorrect");
  button.addEventListener("click",()=>choose(i));node.append(button);
 }
 byId("feedback").textContent=answered?
  selected===-1?tx("timeout"):selected===q[3]?tx("right"):tx("wrong"):"";
 if(answered){const explanation=round[n].explanation?.[localeCode()]||q.explanation;if(typeof explanation==='string'&&explanation)byId('feedback').textContent+='\n\n'+explanation;}
 byId("next").textContent=n===round.length-1?tx("result"):tx("next");
 show("next",answered);
 timerTick();
 window.VQQuestionFeedback?.attach(byId("quiz"),{surface:"free-library",mode:"free-library",questionRef:round[n].id,locale:localeCode(),timed:!answered,questionSnapshot:{prompt:q[lang],options:options.map(i=>q[2][i].split('|')[lang]||q[2][i].split('|')[0]),limit_seconds:timerSeconds(),selected_index:answered&&selected>=0?options.indexOf(selected):undefined,revealed_index:answered?options.indexOf(q[3]):undefined}});
}
function choose(i){
 if(answered||!ownRound())return;
 const q=round[n]?.question;
 if(!q||!(i===-1||Number.isInteger(i)&&i>=0&&i<q[2].length))return;
 answered=true;selected=i;stopClock();
 if(i===-1)timeouts++;
 else if(i===q[3])score++;
 if(typeof VQPlayer!=="undefined")VQPlayer.answer(i===q[3],i===-1);
 draw();
}
function advance(){
 if(!answered||!ownRound())return;
 stopClock();n++;
 if(n<round.length){startQuestion();return;}
 if(typeof VQPlayer!=="undefined")VQPlayer.end(true);
 show("quiz",false);show("result",true);renderResult();
 window.VQPlayPicks?.complete(category,byId("result"));
 byId("score").focus?.();
}
function renderResult(){
 byId("more").hidden=secondLook&&!VQFreeQuestionHistory.unseen(bank,accountScope()).length;
 window.VQAchievementShare?.mount(document.querySelector('#result .actions'),{title:(labels[category]?titleFor(category):tx('heading')),score,total:round.length});
 byId("score").textContent=tx("score")+score+"/"+round.length;
 byId("result-note").textContent=score===round.length?tx("perfect"):
  score>=Math.ceil(round.length*0.6)?tx("good"):tx("again");
}
async function load(){
 if(typeof window!=="undefined"&&!window.VQPlayer){status(tx("loadFailed"));return;}
 try{
  if(extended()){
   if(typeof VQLocalQuestions==="undefined")throw Error("translation_unavailable");
   manifest={categories:{}};
   for(const key of Object.keys(labels)){
    const count=VQLocalQuestions.count(localeCode(),key==="mixed"?"all":key);
    if(count>=5)manifest.categories[key]={question_count:count,shards:[]};
   }
   if(!Object.keys(manifest.categories).length)throw Error("translation_unavailable");
   updateCategories();status(tx("available"));
   const params=new URLSearchParams(location.search),key=params.get("category"),size=Number(params.get("size"));
   if([5,10,20].includes(size))setRound(size);
   if(categoryPattern.test(key)&&manifest.categories[key])void openCategory(key,params.get("set")==="second-look");
   return;
  }
  const obj=decode(await fetchBytes(root+"manifest.json",85000));
  if(obj.schema_version!==1||obj.status!=="PUBLIC_ONLY_CATALOG_STAGE_NOT_DEPLOYED"||
      obj.audience!=="free"||obj.contains_premium!==false||obj.contains_adult!==false||
      obj.publication_authorized!==false||!obj.categories||typeof obj.categories!=="object"||
      !Number.isInteger(obj.question_count)||obj.question_count<5)throw Error("Invalid Free manifest");
  for(const [key,spec] of Object.entries(obj.categories)){
   if(!categoryPattern.test(key)||!spec||!Number.isInteger(spec.question_count)||
      spec.question_count<5)throw Error("Invalid Free category");
  }
  manifest=obj;const groups=Object.values(obj.categories).map(spec=>spec.shards),maxShards=Math.max(...groups.map(rows=>rows.length));
  manifest.categories.mixed={question_count:obj.question_count,shards:Array.from({length:maxShards},(_,index)=>groups.flatMap(rows=>rows[index]?[rows[index]]:[])).flat()};updateCategories();status(tx("available"));
  if(typeof location!=="undefined"){
   const params=new URLSearchParams(location.search),key=params.get("category"),size=Number(params.get("size"));
   if([5,10,20].includes(size))setRound(size);
   if(categoryPattern.test(key)&&manifest.categories[key])void openCategory(key,params.get("set")==="second-look");
  }
 }catch{status(tx("loadFailed"));}
}
byId("second-look")?.addEventListener("click",()=>openCategory("featured",true));
byId("exhausted-other").addEventListener("click",()=>{closeExhaustion();status(tx("another"));byId("page-heading").focus?.();});
byId("exhausted-check").addEventListener("click",()=>location.reload());
byId("language").addEventListener("click",translate);
byId("back").addEventListener("click",()=>{++loadId;stopClock();if(typeof VQPlayer!=="undefined")VQPlayer.end(false);show("quiz",false);status(tx("another"));byId("page-heading").focus?.()});
byId("next").addEventListener("click",advance);
byId("more").addEventListener("click",()=>deal());
window.VQIsSafeAdBreak=()=>byId('quiz').hidden&&byId('result').hidden&&!exhausted;
byId("return").addEventListener("click",()=>{stopClock();show("result",false);status(tx("another"));byId("page-heading").focus?.();if(typeof window.dispatchEvent==='function'&&typeof CustomEvent==='function')window.dispatchEvent(new CustomEvent('vq:between-rounds'));});
document.querySelectorAll(".round-size").forEach(b=>b.addEventListener("click",()=>setRound(Number(b.dataset.count))));
window.addEventListener('vq:native-session-changed',()=>{if(round.length)ownRound();updateLookEntry();});
if(typeof VQLocale!=="undefined")translate();
status(tx("loading"));
load();
})();
