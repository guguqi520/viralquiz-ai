// Read-only daily publication metadata. All paid work happens in GitHub Actions.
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
function dailyValidate(status,payload){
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
  const batch=dailyCurrent();
  if(dailyState.phase==='idle'||dailyState.phase==='loading')return `<p class="muted" role="status">${t('Checking the latest published questions…','正在检查最新发布的题目…')}</p>`;
  if(!batch)return `<p class="muted" role="status">${t('New AI questions are not yet published. Play today’s free mix from the existing question bank.','今日 AI 新题尚未发布，可以先玩已上线题库的每日免费精选。')}</p><button onclick="dailyFeaturedStart()">${t('Play today’s 5 free picks →','挑战今日 5 道免费精选 →')}</button>`;
  const today=dailyIsToday(batch);
  return `<div class="daily-published"><span class="daily-badge">${today?t('NEW TODAY','今日新题'):t('LATEST PUBLISHED','最近发布')}</span><p><strong>${batch.date}</strong> · ${t('Perth time','珀斯时间')}</p><p>${t('Five free general-knowledge questions.','5道免费普通题。')}${today?'':` ${t('Today’s batch has not been published yet.','今天的新题尚未发布。')}`}</p><div class="actions"><button id="daily-play" onclick="aiDailyStart()">${today?t('Play today’s 5 new questions →','挑战今日5道新题 →'):t('Play today’s free mix →','挑战今日免费精选 →')}</button></div></div>`;
}
function dailyRenderHome(){
  if(typeof mode==='undefined'||mode!=='home')return;
  const target=document.getElementById('daily-published');
  if(target)target.innerHTML=dailyHomeMarkup();
}
function dailyMount(){dailyRenderHome();dailyLoad()}
function aiDailyLoading(){
  app.innerHTML=`<section class="panel"><button class="secondary" onclick="home()">← ${t('Home','首页')}</button><p role="status">${t('Loading the latest five questions…','正在加载最近发布的五道题…')}</p></section>`;
}
function aiDailyUnavailable(){
  mode='aiDailyUnavailable';
  app.innerHTML=`<section class="panel"><button class="secondary" onclick="home()">← ${t('Home','首页')}</button><h1>${t('The daily batch is not ready','每日新题暂未就绪')}</h1><p>${t('Please try again later, or explore the published question bank.','请稍后再试，也可以先探索已发布的题库。')}</p><button onclick="aiStart()">${t('Explore the full AI bank','探索完整AI题库')}</button></section>`;
}
function dailyFeaturedStart(){
  // Every Perth calendar day has a stable, general-audience FIVE-question mix.
  // This is a rotation of ALREADY PUBLISHED questions, never AI generation.
  const date=dailyPerthDay(),selected=dailyFreeMix(data,date);
  if(selected.length!==5)return aiDailyUnavailable();
  const bank=data.filter(g=>['logic','trivia','visual'].includes(g.id)).flatMap(g=>g.q);
  kind='random';game={id:'random',title:['Daily Free Mix · '+date,'每日免费精选 · '+date],q:bank};
  seed=hash(date+':viralquiz-free-mix-v1');
  const random=rng(seed);
  round=selected.map(q=>({q,opts:shuffle(q[2].map((a,i)=>({a,i})),random)}));
  n=score=streak=bestStreak=0;counts=[0,0,0];picked=-1;saved=false;
  trackGame('daily-free-mix','start');quiz();
}
async function aiDailyStart(){
  const request=++aiRequest;mode='aiDailyLoading';aiDailyLoading();
  const batch=await dailyLoad(true);
  if(request!==aiRequest||mode!=='aiDailyLoading')return;
  if(!batch||!dailyIsToday(batch))return dailyFeaturedStart();
  const title=dailyIsToday(batch)?['Today’s new questions','今日新题']:['Latest published questions','最近发布的新题'];
  kind='aidaily';game={id:'aidaily',title:title.map(text=>text+' · '+batch.date),q:batch.general};
  seed=hash(batch.publicationId);const random=rng(seed);
  round=shuffle(batch.general,random).map(q=>({q,opts:shuffle(q[2].map((a,i)=>({a,i})),random)}));
  n=score=streak=bestStreak=0;counts=[0,0,0];picked=-1;saved=false;trackGame(kind,'start');quiz();
}
