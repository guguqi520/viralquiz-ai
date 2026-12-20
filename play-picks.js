/* Public five-question links. Interest and completion data stay on this device.
 * The normal free library handles sign-in, age checks and unseen questions. */
(function(root){
 'use strict';
 const categories=['logic','trivia','visual','featured','ai','mixed'];
 const similar={
  logic:['featured','visual'],trivia:['ai','mixed'],visual:['logic','featured'],
  featured:['logic','ai'],ai:['trivia','featured'],mixed:['trivia','visual']
 };
 const aliases={riddles:'featured',random:'mixed',daily:'mixed','daily-adaptive':'mixed',aidaily:'ai'};
 const copy={
  en:{
   names:['Logic','Trivia','Spot the detail','Riddles','Brain Blitz','Mixed challenge'],
   title:'Your next round',interests:'Interests',auto:'Automatic',clear:'Reset picks',
   note:'Your choice and the last 12 categories you finished are used only on this device.',
   choice:'Your pick',recent:'Based on recent play',next:'Try next',spotlight:'Today’s pick',popular:'Popular · 7 days',local:'Often played here',explore:'Explore',five:'5 questions'
  },
  'zh-CN':{
   names:['逻辑推理','知识问答','眼力挑战','脑筋急转弯','灵感暴击','混合挑战'],
   title:'下一局玩什么？',interests:'兴趣设置',auto:'自动推荐',clear:'重置推荐',
   note:'只在本机使用你的偏好和最近 12 局完成的分类。',
   choice:'你的选择',recent:'根据最近玩过的推荐',next:'下一局试试',spotlight:'今日精选',popular:'近 7 天热门',local:'本机常玩',explore:'换个口味',five:'5 题'
  },
  'zh-TW':{
   names:['邏輯推理','知識問答','眼力挑戰','腦筋急轉彎','靈感爆發','混合挑戰'],
   title:'下一局玩什麼？',interests:'興趣設定',auto:'自動推薦',clear:'重設推薦',
   note:'只在此裝置使用你的偏好和最近 12 局完成的分類。',
   choice:'你的選擇',recent:'根據最近玩過的推薦',next:'下一局試試',spotlight:'今日精選',popular:'近 7 天熱門',local:'本機常玩',explore:'換個口味',five:'5 題'
  },
  es:{
   names:['Lógica','Cultura general','Agudeza visual','Acertijos','Reto mental','Ronda variada'],
   title:'Tu próxima ronda',interests:'Intereses',auto:'Automático',clear:'Restablecer',
   note:'Tu elección y las últimas 12 categorías que completaste se usan solo en este dispositivo.',
   choice:'Tu elección',recent:'Según tus partidas',next:'Prueba ahora',spotlight:'Selección del día',popular:'Popular · 7 días',local:'Frecuente aquí',explore:'Explora',five:'5 preguntas'
  },
  'pt-BR':{
   names:['Lógica','Conhecimentos gerais','Olho vivo','Charadas','Desafio relâmpago','Desafio misto'],
   title:'Sua próxima rodada',interests:'Interesses',auto:'Automático',clear:'Redefinir sugestões',
   note:'Sua escolha e as últimas 12 categorias concluídas são usadas só neste dispositivo.',
   choice:'Sua escolha',recent:'Pelos seus jogos',next:'Experimente',spotlight:'Destaque do dia',popular:'Em alta · 7 dias',local:'Frequente aqui',explore:'Explore',five:'5 perguntas'
  },
  ja:{
   names:['論理パズル','雑学クイズ','観察力','なぞなぞ','ひらめきクイズ','ミックス'],
   title:'次は何に挑戦する？',interests:'好みを設定',auto:'おまかせ',clear:'おすすめをリセット',
   note:'選んだジャンルと直近12回のクリア履歴は、この端末内でのみおすすめに使われます。',
   choice:'あなたの選択',recent:'最近のプレイから',next:'次のおすすめ',spotlight:'今日のイチオシ',popular:'過去7日間の人気',local:'この端末で人気',explore:'新しい挑戦',five:'5問'
  },
  de:{
   names:['Logik','Allgemeinwissen','Adlerauge','Rätsel','Geistesblitz','Bunte Mischung'],
   title:'Deine nächste Runde',interests:'Interessen',auto:'Automatisch',clear:'Zurücksetzen',
   note:'Deine Auswahl und die Kategorien der letzten 12 gespielten Runden werden nur auf diesem Gerät genutzt.',
   choice:'Deine Wahl',recent:'Nach deinen Spielen',next:'Probier mal',spotlight:'Tipp des Tages',popular:'Beliebt · 7 Tage',local:'Hier oft gespielt',explore:'Entdecken',five:'5 Fragen'
  },
  fr:{
   names:['Logique','Culture générale','Observation','Devinettes','Défi éclair','Quiz varié'],
   title:'Votre prochaine partie',interests:'Préférences',auto:'Automatique',clear:'Réinitialiser',
   note:'Votre choix et les catégories de vos 12 dernières parties ne sont utilisés que sur cet appareil.',
   choice:'Votre choix',recent:'Selon vos parties',next:'À essayer',spotlight:'Choix du jour',popular:'Populaire · 7 jours',local:'Souvent joué ici',explore:'Découvrir',five:'5 questions'
  },
  id:{
   names:['Logika','Pengetahuan umum','Uji kejelian','Teka-teki','Asah otak','Kuis campuran'],
   title:'Ronde berikutnya',interests:'Minat',auto:'Otomatis',clear:'Atur ulang saran',
   note:'Pilihanmu dan kategori dari 12 ronde terakhir yang selesai hanya digunakan di perangkat ini.',
   choice:'Pilihanmu',recent:'Dari permainanmu',next:'Coba berikutnya',spotlight:'Pilihan hari ini',popular:'Populer · 7 hari',local:'Sering dimainkan',explore:'Jelajahi',five:'5 soal'
  },
  ko:{
   names:['논리 퍼즐','상식 퀴즈','관찰력','수수께끼','두뇌 회전','혼합 퀴즈'],
   title:'다음엔 뭘 할까요?',interests:'관심사',auto:'자동 추천',clear:'추천 초기화',
   note:'선택한 관심사와 최근 완료한 12개 라운드의 카테고리는 이 기기에서만 추천에 사용돼요.',
   choice:'내 선택',recent:'최근 플레이 기반',next:'다음 추천',spotlight:'오늘의 추천',popular:'최근 7일 인기',local:'자주 한 게임',explore:'둘러보기',five:'5문제'
  }
 };
 const valid=key=>categories.includes(key);
 const category=key=>valid(key)?key:typeof key==='string'&&Object.hasOwn(aliases,key)?aliases[key]:null;
 const DAY=86400000;
 // A rank-only, dated public snapshot is the only source of site-wide popularity.
 function trends(data,now=Date.now()){
  if(data?.days!==7||!Array.isArray(data.top)||data.top.length>categories.length||
     typeof data.asOf!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(data.asOf))return [];
  const date=Date.parse(data.asOf+'T00:00:00Z'),age=Math.floor((now-date)/DAY);
  if(!Number.isFinite(date)||age<0||age>8||new Date(date).toISOString().slice(0,10)!==data.asOf)return [];
  const keys=data.top.map(key=>key==='riddles'?'featured':key);
  return keys.every(valid)&&new Set(keys).size===keys.length?keys:[];
 }
 function normalize(input){
  return {pick:valid(input?.pick)?input.pick:null,history:Array.isArray(input?.history)?input.history.filter(valid).slice(-12):[]};
 }
 // Recent finishes are stronger than older ones. A player choice outranks
 // inferred interests. The replay button already covers the current category.
 function suggest(profile,available,top,current=null,now=Date.now()){
  if(!available.length)return [];
  const {pick,history}=profile,counts={},scores={};
  function vote(key,points){
   scores[key]=(scores[key]||0)+points;
   similar[key].forEach((other,index)=>{scores[other]=(scores[other]||0)+points*(index===0 ? .30 : .20);});
  }
  history.forEach((key,i)=>{
   counts[key]=(counts[key]||0)+1;
   vote(key,1/(history.length-i));
  });
  if(current)vote(current,.5);
  if(pick)vote(pick,8);
  const rotation=Math.floor(now/DAY)%categories.length;
  const today=categories.slice(rotation).concat(categories.slice(0,rotation)).filter(k=>available.includes(k)&&k!==current);
  const matches=today.filter(k=>scores[k]>0).sort((a,b)=>scores[b]-scores[a]);
  const first=matches[0]||today.find(k=>!top.slice(0,2).includes(k))||today[0];
  if(!first)return [];
  let label='spotlight';
  if(matches.length)label=history.length?'recent':'next';
  if(!current&&counts[first]>=2)label='local';
  if(first===pick)label='choice';
  const cards=[{key:first,label}];
  if(current)return cards;
  function add(key,label,rank){
   if(cards.length<3&&today.includes(key)&&!cards.some(c=>c.key===key))cards.push({key,label,rank});
  }
  top.forEach((key,i)=>add(key,'popular',i+1));
  today.filter(k=>counts[k]>=2).sort((a,b)=>counts[b]-counts[a]||history.lastIndexOf(b)-history.lastIndexOf(a)).forEach(key=>add(key,'local'));
  today.forEach(key=>add(key,'explore'));
  return cards;
 }
 const prefix='vqPlayPicks1:',guestKey=prefix+'pending';
 let identified=null,feed=null,refresh=null;
 const memory=new Map();
 const allowed=()=>!root.VQNativeAge?.enabled||root.VQNativeAge.allowed();
 const marker=()=>root.VQDailyHabitAPI?.sessionMarker?.();
 function scope(){
  if(!allowed())return null;
  const id=root.VQPlayer?.identityScope||(identified&&marker()===identified.marker?identified.id:null);
  return typeof id==='string'&&/^[A-Za-z0-9_-]{1,96}$/.test(id)?id:null;
 }
 function store(id,data){
  const key=id?prefix+'user:'+id:guestKey;
  const value=data?normalize(data):null;
  try{
   const storage=id?root.localStorage:root.sessionStorage;
   if(value)storage.setItem(key,JSON.stringify(value));
   else storage.removeItem(key);
   memory.delete(key);
  }catch{memory.set(key,value);} // A blocked or full store must not interrupt play.
 }
 function read(id){
  const key=id?prefix+'user:'+id:guestKey;
  if(memory.has(key))return normalize(memory.get(key));
  try{return normalize(JSON.parse((id?root.localStorage:root.sessionStorage).getItem(key)));}
  catch{return normalize(null);}
 }
 function profile(id){
  if(!allowed())return normalize(null);
  const state=read(id);
  // Only an explicit choice can cross the sign-in boundary, once, in this tab.
  if(!id)state.history=[];
  else{
   const pending=read(null).pick;
   if(pending){state.pick=pending;store(id,state);store(null,null);}
  }
  return state;
 }
 function identify(id){
  const token=marker();
  identified=token&&id?{id,marker:token}:null;
  refresh?.();
 }
 function fetchTrends(){
  if(!feed)feed=(async()=>{
   try{
    const response=root.VQNativeData?.fetch ? await root.VQNativeData.fetch('play-trends.json') : await root.fetch('play-trends.json',{mode:'same-origin',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-cache'});
    if(response.ok)return await response.json();
   }catch{/* Offline, older bundle or no public ranking. */}
   return null;
  })();
  return feed;
 }
 function dictionary(){
  const code=root.VQLocale?.get?.();
  return Object.hasOwn(copy,code)?copy[code]:copy.en;
 }
 function localizedKey(key){
  const code=root.VQLocale?.get?.()||'en';
  if(code==='en'||code==='zh-CN')return key;
  return key==='featured'?'logic':key==='ai'?'mixed':key;
 }
 function localizedState(state){
  return {pick:localizedKey(state.pick),history:state.history.map(localizedKey)};
 }
 function available(id,current){
  const code=root.VQLocale?.get?.()||'en';
  if(code==='en'||code==='zh-CN')return categories;
  // Localized rounds use aliases. Do not suggest the same pool twice.
  const pool=key=>key==='mixed'?'all':key;
  return categories.filter(key=>{
   if(key!==localizedKey(key)||key===localizedKey(current))return false;
   try{
    if(!(root.VQLocalQuestions?.count(code,pool(key))>=5))return false;
    if(id&&root.VQFreeQuestionHistory?.unseen){
     const rows=root.VQLocalQuestions.getRows(code,pool(key));
     return root.VQFreeQuestionHistory.unseen(rows,id).length>=5;
    }
    return true;
   }catch{return false;}
  });
 }
 function el(tag,cls,text){
  const node=root.document.createElement(tag);node.className=cls;
  if(text!==undefined)node.textContent=text;
  return node;
 }
 const name=(words,key)=>words.names[categories.indexOf(key)];
 function card(words,item,result=false){
  const {key,label}=item;
  const link=el('a','vq-pick-card vq-pick-'+label);
  const target='free-library.html?category='+key+'&size=5';
  link.href=root.VQLocale?.withLocale?.(target)||target;
  const art=el('span','vq-pick-art vq-art-'+key);art.setAttribute('aria-hidden','true');
  if(item.rank)link.append(el('span','vq-pick-rank','#'+item.rank));
  const caption=el('span','vq-pick-caption');
  const kicker=result?words.next+' · '+words.five:words[label];
  caption.append(el('small','vq-pick-tag',kicker),el('strong','vq-pick-name',name(words,key)));
  if(result&&['choice','recent'].includes(label))caption.append(el('span','vq-pick-reason',words[label]));
  const arrow=el('span','vq-pick-arrow','→');arrow.setAttribute('aria-hidden','true');
  link.append(art,caption,arrow);
  return link;
 }
 function mount(){
  const doc=root.document;
  let slot=doc.getElementById('play-picks');
  if(!slot){
   const anchor=doc.getElementById('puzzle-lab')||doc.getElementById('games');
   if(!anchor)return;
   slot=el('div','');slot.id='play-picks';anchor.before(slot);
  }
  const words=dictionary();
  const section=el('section','vq-picks');
  const heading=el('h2','vq-pick-title',words.title);
  heading.id='vq-pick-title';section.setAttribute('aria-labelledby',heading.id);
  const prefs=el('button','vq-pick-prefs',words.interests);
  prefs.type='button';prefs.setAttribute('aria-expanded','false');prefs.setAttribute('aria-controls','vq-pick-options');
  const options=el('div','vq-pick-options');options.id='vq-pick-options';options.hidden=true;
  const select=el('select','vq-pick-select');select.setAttribute('aria-label',words.interests);
  const reset=el('button','vq-pick-reset',words.clear);reset.type='button';
  options.append(select,reset,el('span','vq-pick-note',words.note));
  const row=el('div','vq-pick-row');row.setAttribute('aria-live','polite');
  section.append(heading,prefs,options,row);
  slot.replaceChildren(section);
  let snapshot=null,previous='';
  function draw(){
   if(!section.isConnected)return;
   const id=scope(),state=localizedState(profile(id)),keys=available(id);
   slot.hidden=!keys.length;
   prefs.hidden=!allowed();
   if(prefs.hidden){options.hidden=true;prefs.setAttribute('aria-expanded','false');}
   if(previous!==keys.join()){
    previous=keys.join();
    select.replaceChildren(...['',...keys].map(key=>{
     const option=el('option','',key?name(words,key):words.auto);
     option.value=key;return option;
    }));
   }
   select.value=keys.includes(state.pick)?state.pick:'';
   reset.disabled=!state.pick&&!state.history.length;
   const items=suggest(state,keys,trends(snapshot));
   const active=Array.from(row.children).indexOf(doc.activeElement);
   row.replaceChildren(...items.map(item=>card(words,item)));
   if(active>=0)row.children[active]?.focus({preventScroll:true});
  }
  prefs.addEventListener('click',()=>{
   options.hidden=!options.hidden;prefs.setAttribute('aria-expanded',String(!options.hidden));
  });
  select.addEventListener('change',()=>{
   if(!allowed())return;
   const id=scope(),state=profile(id);
   state.pick=valid(select.value)?select.value:null;
   store(id,state);draw();
  });
  reset.addEventListener('click',()=>{
   if(!allowed())return;
   store(scope(),null);store(null,null);draw();select.focus();
  });
  refresh=draw;draw();
  void fetchTrends().then(data=>{if(data&&section.isConnected){snapshot=data;draw();}});
 }
 // A non-blocking upgrade invitation after a completed free round only.
 const upgradeCopy={
 en:["Ready for a harder challenge?","Explore advanced puzzles and step-by-step learning.","Explore Premium"],
 "zh-CN":["想挑战更高难度？","解锁进阶谜题，学习逐步解题技巧。","探索会员"],
 "zh-TW":["想挑戰更高難度？","解鎖進階謎題，學習逐步解題技巧。","探索會員"],
 es:["¿Un reto más difícil?","Explora enigmas avanzados y aprende paso a paso.","Descubre Premium"],
 "pt-BR":["Pronto para um desafio maior?","Explore enigmas avançados e aprenda passo a passo.","Explore Premium"],
 de:["Bereit für schwierigere Rätsel?","Entdecke anspruchsvolle Rätsel und Schritt-für-Schritt-Lernen.","Premium entdecken"],
 fr:["Prêt pour un défi plus difficile ?","Découvre des énigmes avancées et des méthodes pas à pas.","Découvrir Premium"],
 ja:["もっと難しい問題へ？","高度なパズルと段階的な解説に挑戦しよう。","プレミアムを見る"],
 ko:["더 어려운 도전에 준비됐나요?","심화 퍼즐과 단계별 풀이를 만나 보세요.","프리미엄 알아보기"],
 id:["Siap untuk tantangan lebih sulit?","Jelajahi teka-teki lanjutan dan pembelajaran bertahap.","Jelajahi Premium"]
 };
 function recommend(panel){
  if(!panel||!allowed())return;
  const words=upgradeCopy[root.VQLocale?.get?.()]||upgradeCopy.en;
  const existing=panel.querySelector?.('.vq-free-upgrade');if(existing)existing.remove();
  const block=el('section','vq-free-upgrade'),content=el('div',''),link=el('a','vq-free-upgrade-link',words[2]+' →');
  content.append(el('strong','',words[0]),el('p','',words[1]));
  link.href=root.VQLocale?.withLocale?.('plans.html')||'plans.html';
  block.append(content,link);panel.append(block);
 }
 function complete(kind,panel,record=true){
  if(!panel)return;
  recommend(panel);
  const current=category(kind),id=scope(),state=profile(id);
  if(id&&current&&record){
   state.history.push(current);state.history=state.history.slice(-12);
   store(id,state);
  }
  const old=panel.querySelector('.vq-pick-result')||panel.querySelector('.result-next');
  const [item]=suggest(localizedState(state),available(id,current),[],localizedKey(current));
  if(!item){old?.remove();return;}
  const result=el('div','vq-pick-result');result.append(card(dictionary(),item,true));
  if(old)old.replaceWith(result);else panel.append(result);
 }
 function invalidate(){
  identified=null;memory.clear();
  root.document.querySelector('.vq-pick-result')?.remove();
  root.document.querySelector('.vq-free-upgrade')?.remove();
  refresh?.();
 }
 root.addEventListener?.('vq:native-session-changed',invalidate);
 root.addEventListener?.('vq:native-age-state',()=>{
  if(!allowed()){root.document.querySelector('.vq-pick-result')?.remove();root.document.querySelector('.vq-free-upgrade')?.remove();}
  refresh?.();
 });
 root.addEventListener?.('pageshow',event=>{
  if(!event.persisted)return;
  if(identified&&marker()===identified.marker)refresh?.();
  else invalidate();
 });
 root.VQPlayPicks=Object.freeze({mount,complete,identify,recommend});
 if(typeof module!=='undefined'&&module.exports)module.exports={trends,normalize,suggest,copy,categories};
})(typeof window!=='undefined'?window:globalThis);
