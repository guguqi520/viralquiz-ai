// Read-only daily publication metadata. All paid work happens in GitHub Actions.
// Daily date rotation is a game schedule, not the visitor's geolocation.
// Never display any city, personal location, or inferred visitor timezone.
// Privacy regression is checked before the static website is published.
// The on-screen date is a shared game-round label, never a visitor address.
const dailyState={phase:'idle',value:null,promise:null,checkedAt:0,checkedDay:''};
function dailyPerthDay(value=new Date()){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Perth',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(value);
  const read=type=>parts.find(part=>part.type===type)?.value;
  return `${read('year')}-${read('month')}-${read('day')}`;
}
function dailyValidDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const parsed=new Date(value+'T00:00:00Z');
  return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;
}
function dailyNormal(value){return String(value).normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu,'')}
function dailyValidateGeneralOnly(status,payload){
  // Independent general-audience release: no adult publication identifiers.
  if(status?.schema_version!==2||payload?.schema_version!==2||status.status!=='published')return null;
  if(!dailyValidDate(status.date)||status.date!==payload.date||status.date>dailyPerthDay())return null;
  if(typeof status.publication_id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(status.publication_id)||status.publication_id!==payload.publication_id)return null;
  if(status.counts?.general!==5||!Array.isArray(status.general_ids)||status.general_ids.length!==5||
    new Set(status.general_ids).size!==5||
    !status.general_ids.every(id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id)))return null;
  if('adult_ids' in status||'adult_ids' in payload)return null;
  if(!Array.isArray(payload.general)||payload.general.length!==5||!payload.general.every(aiValid))return null;
  if([0,1].some(lang=>new Set(payload.general.map(q=>dailyNormal(q[lang]))).size!==5))return null;
  return {date:status.date,publishedAt:status.published_at||null,publicationId:status.publication_id,general:payload.general,adultIds:[]};
}
function dailyValidate(status,payload){
  if(status?.schema_version===2||payload?.schema_version===2)return dailyValidateGeneralOnly(status,payload);
  if(!status||!payload||status.schema_version!==1||payload.schema_version!==1||status.status!=='published'||status.timezone!=='Australia/Perth')return null;
  if(!dailyValidDate(status.date)||status.date!==payload.date||status.date>dailyPerthDay())return null;
  if(typeof status.publication_id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(status.publication_id)||status.publication_id!==payload.publication_id)return null;
  if(typeof status.published_at!=='string'||!Number.isFinite(Date.parse(status.published_at)))return null;
  if(status.counts?.general!==5||status.counts?.adult!==5)return null;
  const ids=value=>Array.isArray(value)&&value.length===5&&new Set(value).size===5&&value.every(id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id));
  if(!ids(status.general_ids)||!ids(status.adult_ids)||!ids(payload.adult_ids)||JSON.stringify(status.adult_ids)!==JSON.stringify(payload.adult_ids))return null;
  const questions=payload.general;
  if(!Array.isArray(questions)||questions.length!==5||!questions.every(aiValid))return null;
  if([0,1].some(lang=>new Set(questions.map(q=>dailyNormal(q[lang]))).size!==5))return null;
  return {date:status.date,publishedAt:status.published_at,publicationId:status.publication_id,general:questions,adultIds:[]};
}
async function dailyGetJson(path,maxBytes=200000){
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),6000);
  try{
    const response=await fetch(path,{cache:'no-cache',signal:controller.signal});
    if(!response.ok)throw Error('Unavailable publication');
    const text=await response.text();
    if(text.length>maxBytes)throw Error('Oversized publication');
    return JSON.parse(text);
  }finally{clearTimeout(timeout)}
}
function dailyCurrent(){return dailyState.phase==='ready'&&dailyState.value?.date<=dailyPerthDay()?dailyState.value:null}
function dailyIsToday(batch=dailyCurrent()){return !!batch&&batch.date===dailyPerthDay()}
function dailyLoad(force=false){
  if(dailyState.promise)return dailyState.promise;
  const today=dailyPerthDay();
  if(!force&&dailyState.checkedDay===today&&Date.now()-dailyState.checkedAt<60000&&dailyState.phase!=='idle')return Promise.resolve(dailyCurrent());
  dailyState.phase='loading';
  dailyState.promise=(async()=>{
    try{
      const [status,payload]=await Promise.all([dailyGetJson('daily-status.json'),dailyGetJson('daily-questions.json')]);
      const valid=dailyValidate(status,payload);
      if(!valid)throw Error('No matching publication');
      dailyState.value=valid;dailyState.phase='ready';return valid;
    }catch{dailyState.value=null;dailyState.phase='unavailable';return null}
    finally{dailyState.checkedAt=Date.now();dailyState.checkedDay=today;dailyState.promise=null;dailyRenderHome()}
  })();
  return dailyState.promise;
}
function dailyHomeMarkup(){
  const batch=dailyCurrent(),today=dailyPerthDay();
  const fresh=!!batch&&dailyIsToday(batch);
  if(dailyState.phase==='idle'||dailyState.phase==='loading')
    return `<p class="muted" role="status">${t('Preparing today’s selection…','正在准备今日精选…')}</p>`;
  const lastNew=batch?.date??null;
  const latestText=lastNew?
    t('Last new AI publication: ','上次 AI 新题发布日期：')+lastNew:
    t('No verified new AI publication available.','暂无可核验的新 AI 题发布日期。');
  return `<div class="daily-published">
    <span class="daily-badge">${fresh?t('NEW AI TODAY','今日 AI 新题'):t('TODAY’S ROTATING PICKS','今日轮换精选')}</span>
    <p><strong>${today}</strong> · ${t('Daily challenge','每日挑战')}</p>
    <p>${fresh?
      t('Five newly published AI questions today.','今天发布了五道全新 AI 题。'):
      t('Five questions selected for today from the published AI bank. The selection rotates each day; these are not newly generated questions.','从已公开的 AI 题库为今天精选五道题，每天轮换，并非今天新生成的题目。')}</p>
    <p class="muted">${latestText}</p>
    <div class="actions"><button id="daily-play" onclick="aiDailyStart()">${fresh?
      t('Play today’s 5 new AI questions →','挑战今天 5 道 AI 新题 →'):
      t('Play today’s 5 timed AI picks →','挑战今天 5 道限时 AI 精选 →')}</button></div>
  </div>`;
}
function dailyRenderHome(){
  if(typeof mode==='undefined'||mode!=='home')return;
  const target=document.getElementById('daily-published');
  if(target)target.innerHTML=dailyHomeMarkup();
}
let dailyDateRefreshInstalled=false;
function dailyMount(){
  dailyRenderHome();dailyLoad();
  if(dailyDateRefreshInstalled)return;
  dailyDateRefreshInstalled=true;
  // A page kept open across the daily schedule boundary must not display yesterday's date.
  // This is a read-only clock refresh; it never generates or publishes AI.
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible')dailyRefreshDate();
  });
  setInterval(dailyRefreshDate,60000);
}
function dailyRefreshDate(){
  const date=dailyPerthDay();
  if(dailyState.checkedDay===date)return;
  if(typeof mode==='undefined'||mode!=='home')return;
  // Repaint the homepage date and rotate its daily selection after midnight.
  home();
}
function aiDailyLoading(){
  app.innerHTML=`<section class="panel"><button class="secondary" onclick="home()">← ${t('Home','首页')}</button><p role="status">${t('Loading the latest five questions…','正在加载最近发布的五道题…')}</p></section>`;
}
function aiDailyUnavailable(){
  mode='aiDailyUnavailable';
  app.innerHTML=`<section class="panel"><button class="secondary" onclick="home()">← ${t('Home','首页')}</button><h1>${t('The daily batch is not ready','每日新题暂未就绪')}</h1><p>${t('Please try again later, or explore the published question bank.','请稍后再试，也可以先探索已发布的题库。')}</p><button onclick="aiStart()">${t('Explore the full AI bank','探索完整AI题库')}</button></section>`;
}
// Anonymous per-device mix identity. Local-only; never submitted to a server.
// Losing local storage simply resets the mix without blocking free play.
let deviceMixSeed=null;
function dailyDeviceMixSeed(){
  if(deviceMixSeed)return deviceMixSeed;
  try{
    const saved=localStorage.getItem('vqFreeMixSeedV1');
    if(typeof saved==='string'&&/^[a-zA-Z0-9_-]{12,80}$/.test(saved))
      return deviceMixSeed=saved;
  }catch{}
  const bytes=new Uint8Array(12);
  if(typeof crypto!=='undefined'&&typeof crypto.getRandomValues==='function')
    crypto.getRandomValues(bytes);
  else for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(Math.random()*256);
  deviceMixSeed=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  try{localStorage.setItem('vqFreeMixSeedV1',deviceMixSeed)}catch{}
  return deviceMixSeed;
}
let adaptiveDailyDeck=null;
let adaptiveDailyNow=null;
let adaptiveDailyStarted=0;
let adaptiveDailyOutcome=null;
function adaptiveDailyMessage(){
 if(!adaptiveDailyNow)return "";
 const msg={
  opening:["Starting at a challenging level. Ready?","开局就有难度，准备好了吗？"],
  "fast-correct":["Too easy for you? New category, tougher puzzle.","答得这么快？换个题型，难度升两档！"],
  correct:["Correct. Switching categories and raising the bar.","答对了！换个题型，继续加难。"],
  wrong:["Not quite. A different style, one level lower.","这题失手了？换个类型，难度稍降。"],
  timeout:["Time beat you. Try a more approachable category.","被时间难住了？换种思路，再给你机会。"]
 };
 return msg[adaptiveDailyNow.signal]?.[l]||"";
}
function dailyFeaturedStart(){
 const date=dailyPerthDay();
 const groups=data.filter(g=>["logic","trivia","visual"].includes(g.id))
   .concat([{id:"featured",q:FREE_FEATURED_QUESTIONS}]);
 adaptiveDailyDeck=VQAdaptiveDaily.create(groups,date,dailyDeviceMixSeed());
 if(!adaptiveDailyDeck)return aiDailyUnavailable();
 adaptiveDailyNow=adaptiveDailyDeck.next();
 if(!adaptiveDailyNow)return aiDailyUnavailable();
 adaptiveDailyOutcome=null;adaptiveDailyStarted=performance.now();
 kind="daily-adaptive";
 game={id:"daily-adaptive",
   title:["Adaptive Daily Challenge · "+date,"每日智能挑战 · "+date],
   q:groups.flatMap(g=>g.q)};
 const random=rng(hash(date+":"+dailyDeviceMixSeed()+":adaptive-options"));
 const first=adaptiveDailyNow.q;
 round=[{q:first,opts:shuffle(first[2].map((a,i)=>({a,i})),random)}];
 quizClockStop();n=score=streak=bestStreak=0;counts=[0,0,0];picked=-1;saved=false;quickTimeOuts=0;
 trackGame(kind,"start");quiz();
}
function adaptiveDailyAddNext(){
 if(kind!=="daily-adaptive"||!adaptiveDailyDeck||n>=4)return;
 const nextItem=adaptiveDailyDeck.next(adaptiveDailyOutcome);
 if(!nextItem)return;
 adaptiveDailyNow=nextItem;
 const random=rng(hash(dailyDeviceMixSeed()+":"+dailyPerthDay()+":level:"+n));
 const q=nextItem.q;
 round.push({q,opts:shuffle(q[2].map((a,i)=>({a,i})),random)});
 adaptiveDailyStarted=performance.now();
 adaptiveDailyOutcome=null;
}
/**
 * Today's fallback rotates existing, already-published general-audience AI
 * questions. Rotation is NOT new generation or a claim of fresh AI publication.
 * Five-day blocks never repeat a question until the finite bank wraps.
 */
function dailyPublishedAIPicks(bank,date){
  if(!dailyValidDate(date)||!Array.isArray(bank))return [];
  const seen=new Set(),valid=[];
  for(const row of bank){
    if(!aiValid(row))continue;
    const key=dailyNormal(row[0])+"|"+dailyNormal(row[1]);
    if(seen.has(key))continue;
    seen.add(key);valid.push(row);
  }
  if(valid.length<5)return [];
  // Stable seed tied to the published bank, not to the viewing timezone.
  let seed=2166136261;
  const signature="general-published-ai-picks-v1:"+valid.length+":"+valid[0][0]+":"+valid[valid.length-1][0];
  for(const char of signature)seed=Math.imul(seed^char.charCodeAt(0),16777619)>>>0;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const order=[...valid];
  for(let i=order.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];
  }
  const days=Math.floor(Date.parse(date+"T00:00:00Z")/86400000);
  const begin=(days*5)%order.length;
  return Array.from({length:5},(_,i)=>order[(begin+i)%order.length]);
}
async function dailyPublishedAIFallback(request){
  try{
    const response=await dailyGetJson("ai-questions.json",200000);
    if(request!==aiRequest||mode!=="aiDailyLoading")return;
    if(response?.source!=="openai")throw Error("AI public bank not verified");
    const date=dailyPerthDay();
    const selected=dailyPublishedAIPicks(response.questions,date);
    if(selected.length!==5)throw Error("Insufficient published AI picks");
    kind="aidaily";
    game={id:"aidaily",title:["Daily AI picks · published bank · "+date,"每日 AI 精选 · 已公开题库 · "+date],q:selected};
    seed=hash(date+":published-ai-rotation-v1");
    const random=rng(seed);
    round=selected.map(q=>({q,opts:shuffle(q[2].map((a,i)=>({a,i})),random)}));
    quizClockStop();n=score=streak=bestStreak=0;counts=[0,0,0];picked=-1;saved=false;quickTimeOuts=0;
    trackGame("daily-published-ai-picks","start");quiz();
  }catch{
    if(request===aiRequest&&mode==="aiDailyLoading")dailyFeaturedStart();
  }
}
async function aiDailyStart(){
  quizClockStop();
  const request=++aiRequest;mode='aiDailyLoading';aiDailyLoading();
  const batch=await dailyLoad(true);
  if(request!==aiRequest||mode!=='aiDailyLoading')return;
  if(!batch||!dailyIsToday(batch))return dailyPublishedAIFallback(request);
  const title=dailyIsToday(batch)?['Today’s new questions','今日新题']:['Latest published questions','最近发布的新题'];
  kind='aidaily';game={id:'aidaily',title:title.map(text=>text+' · '+batch.date),q:batch.general};
  seed=hash(batch.publicationId);const random=rng(seed);
  round=shuffle(batch.general,random).map(q=>({q,opts:shuffle(q[2].map((a,i)=>({a,i})),random)}));
  quizClockStop();n=score=streak=bestStreak=0;counts=[0,0,0];picked=-1;saved=false;quickTimeOuts=0;trackGame(kind,'start');quiz();
}
