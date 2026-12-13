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
  // General-audience release only.
  if(status?.schema_version!==2||payload?.schema_version!==2||status.status!=='published')return null;
  if(!dailyValidDate(status.date)||status.date!==payload.date||status.date>dailyPerthDay())return null;
  if(typeof status.publication_id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(status.publication_id)||status.publication_id!==payload.publication_id)return null;
  if(status.counts?.general!==5||!Array.isArray(status.general_ids)||status.general_ids.length!==5||
    new Set(status.general_ids).size!==5||
    !status.general_ids.every(id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id)))return null;
  if(Object.keys(status).some(k=>k!=='general_ids'&&k.endsWith('_ids'))||Object.keys(payload).some(k=>k.endsWith('_ids')))return null;
  if(!Array.isArray(payload.general)||payload.general.length!==5||!payload.general.every(aiValid))return null;
  if([0,1].some(lang=>new Set(payload.general.map(q=>dailyNormal(q[lang]))).size!==5))return null;
  return {date:status.date,publishedAt:status.published_at||null,publicationId:status.publication_id,general:payload.general};
}
function dailyValidate(status,payload){return dailyValidateGeneralOnly(status,payload)}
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
  // Player-facing UI stays minimal; freshness and source metadata remain internal.
  return `<div class="daily-published"><button id="daily-play" onclick="aiDailyStart()">${t('Try five more →','再挑战五题 →')}</button></div>`;
}
function dailyRenderHome(){
  if(typeof mode==='undefined'||mode!=='home')return;
  const target=document.getElementById('daily-published');
  if(target)target.innerHTML=dailyHomeMarkup();
}
let dailyDateRefreshInstalled=false;
function dailyMount(){
 if(typeof VQLocale!=="undefined"&&VQLocale.isExtended())return;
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
  app.innerHTML=`<section class="panel"><button class="secondary" onclick="home()">← ${t('Home','首页')}</button><p role="status">${t('One more round coming up…','下一轮马上开场…')}</p></section>`;
}
function aiDailyUnavailable(){
  mode='aiDailyUnavailable';
  app.innerHTML=`<section class="panel"><button class="secondary" onclick="home()">← ${t('Home','首页')}</button><h1>${t('Round unavailable','这局暂时开不了')}</h1><p>${t('Try another challenge!','换一关继续挑战！')}</p><button onclick="aiStart()">${t('Try another challenge','再挑战一局')}</button></section>`;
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
  opening:["Ready for this?","准备好了吗？"],
  "fast-correct":["Nice work. Keep going!","有点实力！继续。"],
  correct:["Well played! Next up.","答得漂亮！继续。"],
  wrong:["Not quite. Next one!","差一点，再来。"],
  timeout:["Time's up. Keep going!","时间到了，继续挑战。"]
 };
 return msg[adaptiveDailyNow.signal]?.[l]||"";
}
let dailyFreshRequest=0,dailyFreshScope=null;
async function dailyFeaturedStart(){
 if(typeof VQLocale!=="undefined"&&VQLocale.isExtended())return start("daily");
 if(typeof VQPlayer!=="undefined"&&!VQPlayer.require(()=>dailyFeaturedStart(),VQPlayer.route("daily-adaptive")))return;
 const date=dailyPerthDay();
 const groups=data.filter(g=>["logic","trivia","visual"].includes(g.id)).map(group=>({...group,q:[...group.q]}))
   .concat([{id:"featured",q:FREE_FEATURED_QUESTIONS},
    {id:"sprint",q:VQSpeedReasoning.build(date+":"+dailyDeviceMixSeed())}]);
 const request=++dailyFreshRequest,view=mode,scope=window.VQPlayer?.identityScope||null;
 try{
  const rows=await VQFreeQuestionHistory.prepareQuestions(groups.flatMap(group=>group.q));
  if(request!==dailyFreshRequest||mode!==view||scope!==(window.VQPlayer?.identityScope||null))return;
  const fresh=new Set(VQFreeQuestionHistory.unseen(rows,scope).map(row=>row.question));
  for(const group of groups)group.q=group.q.filter(question=>fresh.has(question));
  dailyFreshScope=scope;
 }catch{if(request===dailyFreshRequest&&mode===view&&scope===(window.VQPlayer?.identityScope||null))location.assign(VQLocale.withLocale('free-library.html?category=mixed&size=5'));return;}
 adaptiveDailyDeck=VQAdaptiveDaily.create(groups,date,dailyDeviceMixSeed());
 if(!adaptiveDailyDeck){location.assign(VQLocale.withLocale("free-library.html?category=mixed&size=5"));return;}
 adaptiveDailyNow=adaptiveDailyDeck.next();
 if(!adaptiveDailyNow)return aiDailyUnavailable();
 adaptiveDailyOutcome=null;adaptiveDailyStarted=performance.now();
 kind="daily-adaptive";
 game={id:"daily-adaptive",
   title:["Daily challenge · "+date,"每日挑战 · "+date],
   q:groups.flatMap(g=>g.q)};
 const random=rng(hash(date+":"+dailyDeviceMixSeed()+":adaptive-options"));
 const first=adaptiveDailyNow.q;
 VQFreeQuestionHistory.reserveQuestions([first],dailyFreshScope);
 round=[{q:first,opts:shuffle(first[2].map((a,i)=>({a,i})),random)}];
 quizClockStop();n=score=streak=bestStreak=0;counts=[0,0,0];picked=-1;saved=false;quickTimeOuts=0;
 trackGame(kind,"start");quiz();
}
function adaptiveDailyAddNext(){
 if(kind!=="daily-adaptive"||!adaptiveDailyDeck)return false;
 if(dailyFreshScope!==(window.VQPlayer?.identityScope||null)){home();return false;}
 if(n>=4)return true;
 const nextItem=adaptiveDailyDeck.next(adaptiveDailyOutcome);
 if(!nextItem){location.assign(VQLocale.withLocale('free-library.html?category=mixed&size=5'));return false;}
 adaptiveDailyNow=nextItem;
 const random=rng(hash(dailyDeviceMixSeed()+":"+dailyPerthDay()+":level:"+n));
 const q=nextItem.q;
 VQFreeQuestionHistory.reserveQuestions([q],dailyFreshScope);
 round.push({q,opts:shuffle(q[2].map((a,i)=>({a,i})),random)});
 adaptiveDailyStarted=performance.now();
 adaptiveDailyOutcome=null;
 return true;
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
    const response=await dailyGetJson("ai-questions.json",2000000);
    if(request!==aiRequest||mode!=="aiDailyLoading")return;
    if(!["openai","mixed-reviewed-general"].includes(response?.source))throw Error("Public question bank not verified");
    const date=dailyPerthDay();
    const selected=dailyPublishedAIPicks(response.questions,date);
    if(selected.length!==5)throw Error("Insufficient published AI picks");
    kind="aidaily";
    game={id:"aidaily",title:["Daily challenge · "+date,"每日挑战 · "+date],q:selected};
    seed=hash(date+":published-ai-rotation-v1");
    const random=rng(seed);
    round=selected.map(q=>({q,opts:shuffle(q[2].map((a,i)=>({a,i})),random)}));
    quizClockStop();n=score=streak=bestStreak=0;counts=[0,0,0];picked=-1;saved=false;quickTimeOuts=0;
    trackGame("daily-published-ai-picks","start");quiz();
  }catch{
    if(request===aiRequest&&mode==="aiDailyLoading")return dailyFeaturedStart();
  }
}
async function aiDailyStart(replaySeed){
 if(!Number.isInteger(replaySeed)){if(typeof VQPlayer!=="undefined"&&!VQPlayer.require(()=>aiDailyStart(),VQPlayer.route("aidaily")))return;location.assign(VQLocale.withLocale("free-library.html?category=ai&size=5"));return;}
 if(typeof VQLocale!=="undefined"&&VQLocale.isExtended())return start("aidaily");
 if(typeof VQPlayer!=="undefined"&&!VQPlayer.require(()=>aiDailyStart(),VQPlayer.route("aidaily")))return;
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
