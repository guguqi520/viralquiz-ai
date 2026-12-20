/* Midnight Files. Standalone, five-case chapters. Only free data is bundled.
   All private responses and scores live in this view, never in browser storage. */
(()=>{
 "use strict";
 const root=window, doc=document;
 const source=doc.documentElement.dataset.screen;
 const locale=()=>root.VQLocale?.get()||"en";
 const local=url=>root.VQLocale?.withLocale(url)||url;
 const banner={
  en:["Midnight Files","Spot the lie. Break the spell. Find the way out.","English / 简体中文"],
  "zh-CN":["午夜档案","找出说谎者，识破怪谈，逃出密室。","简体中文 / English"],
  "zh-TW":["午夜檔案","找出說謊者，識破怪談，逃出密室。","簡體中文 / English"],
  es:["Expedientes de medianoche","Descubre la mentira y encuentra la salida.","Inglés / chino simplificado"],
  "pt-BR":["Arquivos da meia-noite","Desvende a mentira e encontre a saída.","Inglês / chinês simplificado"],
  de:["Mitternachtsakten","Entlarve die Lüge und finde den Ausweg.","Englisch / vereinfachtes Chinesisch"],
  fr:["Dossiers de minuit","Déjouez le mensonge et trouvez la sortie.","Anglais / chinois simplifié"],
  ja:["真夜中の事件簿","嘘を見抜き、密室から脱出しよう。","英語 / 簡体字中国語"],
  ko:["한밤의 사건 파일","거짓말을 간파하고 탈출구를 찾으세요.","영어 / 중국어 간체"],
  id:["Berkas Tengah Malam","Bongkar kebohongan dan cari jalan keluar.","Inggris / Mandarin sederhana"]
 };
 const books={
  detective:["Detective","侦探破案","Whose story falls apart?","谁的口供露出了破绽？","M16 16l6 6 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0 M6 10q0-4 4-4"],
  horror:["Strange Rules","规则怪谈","One wrong move and it notices.","哪条规则能让你躲过它？","M1 12Q12-4 23 12Q12 28 1 12Z M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M12 2V0"],
  ghost:["Ghost Stories","鬼故事","Who came back with you?","多出来的那个人，是谁？","M4 21V10a8 8 0 0 1 16 0v11l-4-3-4 3-4-3z M9 9v3 M15 9v3"],
  escape:["Escape Room","密室逃脱","Decipher the last lock.","机关合拢前，找到出口。","M3 22h18 M5 22V3h14v19 M5 3l10 3v16 M11 13h1"],
  twist:["Hidden Truth","海龟汤反转","Ask two questions. Rebuild the story.","追问两次，还原离奇结局。","M21 11a9 9 0 1 0-16 6L3 22l6-2a9 9 0 0 0 12-9Z M9 8a3 3 0 1 1 5 2l-2 2v1 M12 16h.01"]
 };
 let lang,file,tier,chapter,timed,current,serial=0,handle=0,screen;
 const best=new Map();
 const tr=(en,zh)=>lang==="zh"?zh:en;
 const name=()=>books[file][lang==="zh"?1:0];
 const code=n=>String(n).padStart(2,"0");
 const own=()=>root.VQPlayer?.identityScope;
 const scope=()=>root.VQNativeSession?.identityScope;
 const allowed=()=>!root.VQNativeAge?.enabled||root.VQNativeAge.allowed();
 const active=()=>typeof mode!=="undefined"&&mode==="midnight"&&screen?.isConnected;
 function el(kind,cls,text){
  const n=doc.createElement(kind);n.className=cls;
  if(text!==undefined)n.textContent=text;return n;
 }
 function btn(label,action,cls="mn-btn",pressed){
  const n=el("button",cls,label);n.type="button";
  if(pressed!==undefined)n.setAttribute("aria-pressed",String(pressed));
  n.onclick=()=>{if(n.isConnected&&!n.disabled)action(n);};return n;
 }
 function symbol(key){
  const ns="http://www.w3.org/2000/svg", svg=doc.createElementNS(ns,"svg"),path=doc.createElementNS(ns,"path");
  svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");
  path.setAttribute("d",books[key][4]);svg.append(path);return svg;
 }
 function scene(){
  const n=el("span","mn-scene");n.setAttribute("aria-hidden","true");
  for(const c of ["moon","tower","door","steps","mist"])n.append(el("i","mn-"+c));return n;
 }
 function mount(){
  const entry=doc.getElementById("midnight-entry");if(!entry)return;
  const copy=banner[locale()]||banner.en;
  const link=el("a","mn-banner");
  link.href=local("index.html?quiz=midnight&tier="+(source==="premium-library"?"premium":"free"));
  const words=el("span","mn-caption");
  words.append(el("small","",copy[2]),el("strong","",copy[0]),el("span","",copy[1]));
  link.append(scene(),words,el("span","mn-go","↗"));entry.replaceChildren(link);
 }
 function stop(){
  ++serial;clearInterval(handle);if(current?.playing)root.VQPlayer.end(false);
  current=null;screen=null;
 }
 function open(params=new URLSearchParams()){
  stop();mode="midnight";
  lang=["zh","en"].includes(params.get("stories"))?params.get("stories"):locale().startsWith("zh")?"zh":"en";
  file=Object.hasOwn(books,params.get("file"))?params.get("file"):"detective";
  tier=params.get("tier")==="premium"?"premium":"free";
  chapter=Number(params.get("pack"))||1;
  if(!Number.isInteger(chapter)||chapter<1||chapter>size())chapter=1;
  timed=params.get("clock")==="1";
  lobby();
 }
 const size=()=>tier==="premium"?20:4;
 function frame(back,to,redraw){
  const wrap=el("section","mn-frame");wrap.lang=lang==="zh"?"zh-CN":"en";
  const bar=el("div","mn-nav");
  const language=btn(tr("简体中文","English"),()=>{lang=lang==="en"?"zh":"en";redraw();},"mn-minor");
  bar.append(btn("← "+back,to,"mn-minor"),language);wrap.append(bar);
  screen=wrap;app.replaceChildren(wrap);return wrap;
 }
 function focus(n){
  n.tabIndex=-1;n.focus({preventScroll:true});
  if(n.getBoundingClientRect().top<0||n.getBoundingClientRect().top>innerHeight*.4)
   n.scrollIntoView({block:"start",behavior:"instant"});
 }
 function toggle(items,selected,change){
  const n=el("div","mn-toggle");
  for(const [key,label] of items)n.append(btn(label,()=>change(key),"mn-btn",key===selected));
  return n;
 }
 function lobby(scroll=true){
  const oldFocus=scroll?null:[...screen?.querySelectorAll("button")||[]].indexOf(doc.activeElement);
  stop();
  const card=frame(tr("All games","所有游戏"),()=>home(),()=>lobby(false));
  const intro=el("div","mn-intro"),heading=el("h1","",tr("Midnight Files","午夜档案"));
  intro.append(scene(),el("small","",tr("FICTION   /   MYSTERY","虚构故事   /   悬疑推理")),heading,
   el("p","",tr("Five cases per chapter. Each answer reveals what really happened.","每章五道谜题。选定答案，揭开背后的真相。")));
  const list=el("div","mn-files");
  for(const [key,b] of Object.entries(books)){
   const n=btn("",()=>{file=key;chapter=1;lobby(false);},"mn-file",key===file);
   n.dataset.file=key;n.append(symbol(key),el("b","",tr(b[0],b[1])),el("small","",tr(b[2],b[3])));list.append(n);
  }
  const controls=el("div","mn-controls");
  controls.append(toggle([["free",tr("Free","免费")],["premium",tr("Premium","会员专享")]],tier,k=>{tier=k;chapter=1;lobby(false);}),
   toggle([[false,tr("No timer","不限时")],[true,tr("60s per case","每题 60 秒")]],timed,k=>{timed=k;lobby(false);}));
  const chapters=el("div","mn-chapters");
  for(let i=1;i<=size();i++){
   const score=best.get([own(),file,tier,i,timed].join("/"));
   const n=btn(code(i)+(score===undefined?"":" · "+score+"/5"),()=>{chapter=i;lobby(false);},"mn-chip",chapter===i);
   n.dataset.pack=String(i);chapters.append(n);
  }
  const start=btn(tr("Open chapter ","开启第 ")+code(chapter)+tr("   →"," 章   →"),begin,"mn-start");
  card.append(intro,list,controls,el("h2","mn-choose",name()+tr("   /   Choose a chapter","   /   选择章节")),chapters,start);
  if(scroll)focus(heading);
  else if(oldFocus>=0)card.querySelectorAll("button")[oldFocus]?.focus({preventScroll:true});
 }
 function begin(){
  if(!active()||doc.hidden)return;
  const dest="index.html?"+new URLSearchParams({quiz:"midnight",file,tier,clock:timed?"1":"0",pack:String(chapter),stories:lang});
  const view=screen;
  const resume=()=>{if(view===screen&&active())begin();};
  if(!root.VQPlayer?.require(resume,dest))return;
  if(!allowed()||!own())return;
  const r={owner:own(),scope:scope(),i:0,score:0,playing:false,serial:++serial};
  current=r;load(r);
 }
 function valid(r){
  return r===current&&r.serial===serial&&active()&&own()===r.owner&&scope()===r.scope&&allowed();
 }
 async function guard(r,action){
  if(!active()||doc.hidden||current!==r||r.checking)return;
  // The native signal expires while a player is reading. Pause and re-check
  // the same account before continuing. Never transfer play to another user.
  if(!allowed()&&r.scope===scope()){
   r.checking=true;const view=screen;view.inert=true;
   try{
    await root.VQNativeAge.guard({interactive:true});
    if(r!==current||!active()||doc.hidden||scope()!==r.scope)return;
    await root.VQPlayer.ensure();
   }catch{if(current===r&&active())lobby();return;}
   finally{r.checking=false;view.inert=false;}
  }
  if(r!==current||!active()||doc.hidden)return;
  if(!valid(r)){lobby();return;}
  action();
 }
 function failed(r,err,retry){
  if(!active()||r!==current)return;
  clearInterval(handle);
  const locked=err.status===403,signIn=err.status===401||err.message==="session_changed";
  const card=frame(tr("Files","档案室"),()=>lobby(),()=>failed(r,err,retry));
  const title=el("h2","",locked?tr("This chapter needs Premium.","本章需要有效会员资格。"):
   signIn?tr("Sign in again to continue.","请重新登录后继续。"):tr("Could not open this file. Check your connection.","档案暂时无法打开，请检查网络。"));
  const link=el("a","mn-start",locked?tr("Explore Premium","查看会员方案"):tr("Sign in","重新登录"));
  link.href=local(locked?"plans.html":"member-login.html?next=index.html%3Fquiz%3Dmidnight");
  card.append(title,locked||signIn?link:btn(tr("Retry","重试"),()=>guard(r,retry),"mn-start"));
  if(locked)card.append(btn(tr("Choose a free chapter","选择免费章节"),()=>{tier="free";chapter=1;lobby();},"mn-minor"));
  focus(title);
 }
 async function load(r){
  const at=(chapter-1)*5+r.i;
  r.id=(tier==="premium"?"mn1-":"mnf1-")+file+"-"+String(at+1).padStart(3,"0");
  const card=frame(tr("Files","档案室"),()=>lobby(),()=>{});
  card.querySelector(".mn-nav button:last-child").hidden=true;
  card.append(el("p","",tr("Opening the file…","正在打开档案…")));
  try{
   const data=tier==="premium"?await root.VQPlayer.midnightCase(r.id,-1,r.owner):root.VQMidnightFree[file][at];
   if(!valid(r)){if(current===r&&active())lobby();return;}
   if(!data?.q?.[lang]?.[1])throw Error("missing_case");
   if(!r.playing){root.VQPlayer.begin(tier==="premium"?"premium":"logic","home",5);r.playing=true;}
   r.q=data.q;r.a=null;r.choice=null;r.revealed=new Set();r.busy=false;r.remaining=60000;
   render(r,true);
   if(timed){
    let last=performance.now();
    handle=setInterval(()=>{
     const now=performance.now(),delta=now-last;last=now;
     if(doc.hidden||r.busy||r.a||r.checking)return;
     if(!valid(r)){void guard(r,()=>{});return;}
     r.remaining=Math.max(0,r.remaining-delta);
     const timer=screen.querySelector(".mn-clock");if(timer)timer.textContent=Math.ceil(r.remaining/1000)+"s";
     if(!r.remaining)answer(r,-1);
    },200);
   }
  }catch(err){failed(r,err,()=>load(r));}
 }
 async function answer(r,choice){
  if(!valid(r)||r.busy||r.a)return;
  clearInterval(handle);r.busy=true;r.choice=choice;
  for(const node of screen.querySelectorAll(".mn-option,.mn-clue"))node.disabled=true;
  const status=screen.querySelector(".mn-status");
  if(status)status.textContent=tr("Checking…","核对中…");
  try{
   const data=tier==="premium"?await root.VQPlayer.midnightCase(r.id,Math.max(0,choice),r.owner):root.VQMidnightFree[file][(chapter-1)*5+r.i];
   if(!valid(r)){if(current===r&&active())lobby();return;}
   if(!Number.isInteger(data?.a?.k))throw Error("missing_answer");
   r.a=data.a;r.busy=false;
   const correct=choice===r.a.k;
   if(correct)r.score++;
   root.VQPlayer.answer(correct,choice<0);
   if(r.i===4){
    r.playing=false;root.VQPlayer.end(true);
    const key=[r.owner,file,tier,chapter,timed].join("/");
    best.set(key,Math.max(r.score,best.get(key)||0));
   }
   render(r,false,true);
  }catch(err){
   r.busy=false;failed(r,err,()=>answer(r,choice));
  }
 }
 function render(r,scroll=false,showAnswer=false){
  const card=frame(tr("Files","档案室"),()=>lobby(),()=>render(r));
  const [prompt,options,clues]=r.q[lang];
  const top=el("div","mn-row");
  top.append(symbol(file),el("b","",name()+"   /   "+code(chapter)+"   ·   "+(r.i+1)+" / 5"));
  if(timed&&!r.a)top.append(el("span","mn-clock",Math.ceil(r.remaining/1000)+"s"));
  const question=el("h2","mn-prompt",prompt);
  card.append(top,question);
  if(clues.length){
   const asks=el("div","mn-asks");
   for(const [i,label] of clues.entries()){
    const end=Math.max(label.lastIndexOf("?"),label.lastIndexOf("？"))+1;
    const visible=r.a||r.revealed.has(i);
    const ask=btn((visible?"✓ ":"＋ ")+(visible?label:label.slice(0,end)),()=>guard(r,()=>{
     r.revealed.add(i);render(r);screen.querySelectorAll(".mn-clue")[i]?.focus();
    }),"mn-clue");
    ask.disabled=!!visible||r.busy;asks.append(ask);
   }
   card.append(asks);
  }
  const answers=el("div","mn-options");
  for(const [i,text] of options.entries()){
   const n=btn("",()=>guard(r,()=>answer(r,i)),"mn-option");
   const good=i===r.a?.k,miss=r.a&&r.choice===i&&!good;
   n.append(el("b","",good?"✓":miss?"✕":"ABCD"[i]),el("span","",text));
   n.disabled=!!r.a||r.busy;
   if(good||miss)n.classList.add(good?"mn-right":"mn-wrong");
   answers.append(n);
  }
  const status=el("div","mn-status",r.busy?tr("Checking…","核对中…"):"");status.setAttribute("role","status");
  card.append(answers,status);
  if(r.a){
   const box=el("section","mn-truth");
   box.append(el("strong","",r.choice<0?tr("Time’s up","时间到"):r.choice===r.a.k?tr("Case solved","推理正确"):tr("Missed a clue","漏掉了线索")),
    el("p","",tr("Answer · ","答案 · ")+options[r.a.k]),el("p","",r.a[lang]));
   if(r.i===4){
    box.append(el("h2","",tr("Chapter complete","本章完成")+"   "+r.score+" / 5"));
    if(chapter<size())box.append(btn(tr("Next chapter →","下一章 →"),()=>guard(r,()=>{chapter++;begin();}),"mn-start"));
    box.append(btn(tr("Choose another file","返回档案室"),()=>lobby(),"mn-minor"));
   }else box.append(btn(tr("Next file →","下一题 →"),()=>guard(r,()=>{r.i++;load(r);}),"mn-start"));
   card.append(box);if(showAnswer)focus(box);
  }
  root.VQQuestionFeedback?.attach(card,{surface:"midnight",mode:"midnight-"+file,questionRef:r.id,locale:lang==="zh"?"zh-CN":"en",timed:timed&&!r.a});
  if(scroll)focus(top);
 }
 function interrupt(){if(current&&active())lobby(false);}
 root.addEventListener("vq:native-session-changed",()=>{if(current&&scope()!==current.scope)interrupt();});
 root.addEventListener("vq:native-age-state",()=>{if(!allowed()&&!current?.checking)interrupt();});
 root.addEventListener("pagehide",interrupt);
 if(source!=="index")mount();
 root.VQMidnight=Object.freeze({mount,open,stop});
})();
