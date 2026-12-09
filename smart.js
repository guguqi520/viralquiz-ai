// No-repeat decks; adult history remains in memory only.
const decks = new Map();
// Preserve the original indices for old shared rounds and local deck state,
// but never deal identical question+options+answer combinations twice.
function questionFingerprint(q){
 if(!Array.isArray(q)||typeof q[0]!=='string'||!Array.isArray(q[2]))
  return JSON.stringify(q);
 const stem=q[0].normalize('NFKC').toLowerCase().replace(/[^\\p{L}\\p{N}]/gu,'');
 return JSON.stringify([stem,q[2],q.length===4?q[3]:null]);
}
function uniqueQuestionIndices(pool){
 const known=new Set(),unique=[];
 for(let i=0;i<pool.length;i++){
  const fingerprint=questionFingerprint(pool[i]);
  if(known.has(fingerprint))continue;
  known.add(fingerprint);unique.push(i);
 }
 return unique;
}
function uniqueQuizPool(pool){
 return uniqueQuestionIndices(pool).map(i=>pool[i]);
}
function freshRound(pool,key,persist=true){
 const storageKey='vq29deck:'+key;
 let previous=decks.get(key);
 if(!previous&&persist)try{previous=JSON.parse(localStorage.getItem(storageKey))}catch{}
 // Indices are stable so existing shared links keep working. Legacy seen
 // duplicate indices are converted to their canonical representative.
 const canonical=uniqueQuestionIndices(pool);
 const representative=new Map();
 const firstSeen=new Map();
 for(let i=0;i<pool.length;i++){
  const fingerprint=questionFingerprint(pool[i]);
  if(!firstSeen.has(fingerprint))firstSeen.set(fingerprint,i);
  representative.set(i,firstSeen.get(fingerprint));
 }
 const indices=canonical.length>=5?canonical:pool.map((_,i)=>i);
 let seen=new Set(Array.isArray(previous)?previous
  .filter(i=>Number.isInteger(i)&&i>=0&&i<pool.length)
  .map(i=>representative.get(i)).filter(i=>indices.includes(i)):[]);
 let available=shuffle(indices.filter(i=>!seen.has(i)),Math.random);
 let selected=available.slice(0,5);
 if(selected.length<5){
  seen=new Set();
  selected.push(...shuffle(indices.filter(i=>!selected.includes(i)),Math.random).slice(0,5-selected.length));
 }
 selected.forEach(i=>seen.add(i));
 decks.set(key,[...seen]);
 if(persist)try{localStorage.setItem(storageKey,JSON.stringify([...seen]))}catch{}
 return selected.map(i=>pool[i]);
}
let metrics={visits:0,games:{}};try{metrics=JSON.parse(localStorage.getItem('vq29metrics'))||metrics}catch{}
function saveMetrics(){try{localStorage.setItem('vq29metrics',JSON.stringify(metrics))}catch{}}
metrics.visits++;saveMetrics();
function trackGame(id,event){if(!['start','finish','share'].includes(event))return;let m=metrics.games[id]||(metrics.games[id]={start:0,finish:0,share:0});m[event]++;saveMetrics()}
function analytics(){mode='analytics';app.innerHTML=`<section class="panel"><button class="secondary" onclick="home()">← ${t('Home','首页')}</button><h1>${t('Device statistics','本机统计')}</h1><p>${t('Local only. No global visitor tracking. Adult activity is excluded.','仅本机统计，不代表全球访客，不记录成人活动。')}</p><p>${t('Page loads','页面加载次数')}: ${metrics.visits}</p>${Object.entries(metrics.games).map(([id,m])=>`<p>${id}: ${m.start} ${t('starts','开始')} · ${m.finish} ${t('completed','完成')} · ${m.share} ${t('share attempts','分享尝试')} · ${m.start?Math.round(m.finish/m.start*100):0}%</p>`).join('')}<button onclick="resetMetrics()">${t('Clear statistics','清除统计')}</button></section>`}
function resetMetrics(){metrics={visits:0,games:{}};saveMetrics();analytics()}
