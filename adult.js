const adultQuestions = [
['Can consent be withdrawn at any time?','同意可以随时撤回吗？',['Yes|可以','No|不可以','Only before intimacy|仅在亲密行为前'],0,'Consent must be ongoing and voluntary.|同意必须持续且自愿。'],
['Can an STI be present without symptoms?','性传播感染可能没有症状吗？',['Yes|可以','No|不可以','Only in men|仅男性'],0,'Many STIs can be asymptomatic; testing matters.|许多性传播感染没有症状，检测很重要。'],
['Do condoms reduce STI risk?','安全套能降低性传播感染风险吗？',['Yes, but not eliminate it|能，但不能完全消除','No|不能','They eliminate every risk|完全消除风险'],0,'Correct and consistent use reduces risk.|正确且持续使用可降低风险。'],
['Which lubricant is generally compatible with latex condoms?','哪种润滑剂通常适用于乳胶安全套？',['Water-based|水基','Cooking oil|食用油','Petroleum jelly|凡士林'],0,'Oil can weaken latex; check product instructions.|油类可能损伤乳胶，请查看产品说明。'],
['Can menopause affect vaginal comfort?','更年期可能影响阴道舒适度吗？',['Yes|可以','Never|从不','Only after age 80|仅80岁后'],0,'Hormonal changes can contribute to dryness and discomfort.|激素变化可能导致干涩和不适。'],
['Is persistent pain during sex something to ignore?','持续的性交疼痛应该忽视吗？',['No, seek clinical advice|不，应咨询医生','Yes|应该','Always normal|总是正常'],0,'Persistent pain deserves assessment.|持续疼痛值得进行专业评估。'],
['Can stress affect sexual desire?','压力可能影响性欲吗？',['Yes|可以','No|不可以','Only in women|仅女性'],0,'Stress, sleep, health and relationships can all influence desire.|压力、睡眠、健康及关系均可能影响性欲。'],
['Does HPV vaccination replace all recommended screening?','HPV疫苗能替代所有建议的筛查吗？',['No|不能','Yes|能','Only after one dose|一剂后可以'],0,'Follow local screening recommendations even after vaccination.|接种后仍应遵循当地筛查建议。'],
['Can erectile difficulties have physical and psychological causes?','勃起困难可能同时有生理和心理原因吗？',['Yes|可以','Only psychological|仅心理','Only physical|仅生理'],0,'Persistent difficulties can warrant medical assessment.|持续困难可能需要医学评估。'],
['Does a partner owe intimacy because of a relationship?','伴侣是否因为恋爱关系而有义务发生亲密行为？',['No|没有','Yes|有','Only if married|仅婚后有'],0,'A relationship never replaces consent.|关系不能替代同意。'],
['Can pregnancy occur during perimenopause?','围绝经期仍可能怀孕吗？',['Yes|可以','Never|绝不','Only with IVF|仅试管婴儿'],0,'Ovulation may still occur; discuss contraception with a clinician.|仍可能排卵，可咨询医生有关避孕的问题。'],
['Is there one normal frequency of sexual activity for everyone?','所有人都有统一的正常性生活频率吗？',['No|没有','Yes, daily|有，每天','Yes, weekly|有，每周'],0,'Preferences vary; mutual comfort and consent matter.|个人偏好不同，双方舒适与同意更重要。'],
['Can some medications affect sexual function?','某些药物可能影响性功能吗？',['Yes|可以','Never|从不','Only antibiotics|仅抗生素'],0,'Discuss concerns with a prescriber rather than stopping medication yourself.|应咨询开药医生，不要自行停药。'],
['Can oral sex transmit some STIs?','口交可能传播某些性传播感染吗？',['Yes|可以','No|不可以','Only with symptoms|仅有症状时'],0,'Some infections can spread through oral sexual contact.|某些感染可通过口腔性接触传播。'],
['Is an online quiz a substitute for a sexual health diagnosis?','在线测试能代替性健康诊断吗？',['No|不能','Yes|能','If the score is high|高分时可以'],0,'A quiz is educational, not a diagnostic tool.|测试仅用于学习，不是诊断工具。']
];
adultQuestions.push(...[["Does consent require freedom from pressure?", "同意必须不受压力吗？", ["Yes|是", "No|否"], 0, "Pressure can undermine voluntary consent.|压力可能破坏自愿同意。"], ["Does silence automatically mean consent?", "沉默自动代表同意吗？", ["No|否", "Yes|是"], 0, "Consent should be clear and voluntary.|同意应明确且自愿。"], ["Can a person who is asleep give consent?", "睡着的人能表达同意吗？", ["No|不能", "Yes|能"], 0, "A sleeping person cannot actively consent.|睡着的人无法主动表达同意。"], ["Does marriage remove the need for consent?", "婚姻是否意味着无需同意？", ["No|否", "Yes|是"], 0, "Consent matters in every relationship.|任何关系都需要同意。"], ["Can someone change their mind after saying yes?", "同意后可以改变主意吗？", ["Yes|可以", "No|不可以"], 0, "Consent can be withdrawn.|同意可以撤回。"], ["Can condoms expire?", "安全套会过期吗？", ["Yes|会", "No|不会"], 0, "Check the expiry date and packaging.|检查有效期及包装。"], ["Should a condom be reused?", "安全套可以重复使用吗？", ["No|不可以", "Yes|可以"], 0, "Use a new condom each time.|每次使用新的安全套。"], ["Can heat damage condoms?", "高温可能损坏安全套吗？", ["Yes|会", "No|不会"], 0, "Follow storage instructions.|遵循储存说明。"], ["Does contraception always prevent STIs?", "避孕措施总能预防性传播感染吗？", ["No|否", "Yes|是"], 0, "Many contraceptive methods do not protect against STIs.|许多避孕方法不能预防性传播感染。"], ["Can HIV be transmitted by sharing a meal?", "共餐会传播HIV吗？", ["No|不会", "Yes|会"], 0, "HIV is not spread by ordinary social contact.|普通社交接触不会传播HIV。"], ["Is HIV treatment available?", "HIV有治疗方法吗？", ["Yes|有", "No|没有"], 0, "Effective treatment is available through clinicians.|医生可提供有效治疗。"], ["Can hepatitis B spread through sexual contact?", "乙肝可通过性接触传播吗？", ["Yes|可以", "No|不可以"], 0, "Vaccination can help prevent hepatitis B.|疫苗有助于预防乙肝。"], ["Can HPV affect people of different sexes?", "不同性别的人都可能感染HPV吗？", ["Yes|是", "No|否"], 0, "HPV can affect people of any sex.|任何性别都可能感染HPV。"], ["Can STI testing involve a urine sample?", "性传播感染检测可能使用尿样吗？", ["Yes|可以", "No|不可以"], 0, "Tests depend on the infection and exposure.|检测方式取决于感染类型和暴露情况。"], ["Can untreated chlamydia cause complications?", "未经治疗的衣原体感染可能引起并发症吗？", ["Yes|会", "No|不会"], 0, "Testing and appropriate treatment matter.|检测及适当治疗很重要。"], ["Is vaginal dryness limited to menopause?", "阴道干涩仅发生于更年期吗？", ["No|否", "Yes|是"], 0, "Dryness can have several causes.|干涩可能有多种原因。"], ["Can pelvic floor muscles affect bladder control?", "盆底肌可能影响膀胱控制吗？", ["Yes|会", "No|不会"], 0, "Pelvic floor function contributes to continence.|盆底功能有助于控尿。"], ["Does menopause happen at the same age for everyone?", "所有人的更年期年龄都相同吗？", ["No|否", "Yes|是"], 0, "Timing varies between individuals.|发生时间因人而异。"], ["Can perimenopause involve irregular periods?", "围绝经期可能出现月经不规律吗？", ["Yes|会", "No|不会"], 0, "Hormonal fluctuations can change cycles.|激素波动可能改变月经周期。"], ["Can diabetes affect erectile function?", "糖尿病可能影响勃起功能吗？", ["Yes|会", "No|不会"], 0, "Diabetes can affect nerves and blood vessels.|糖尿病可能影响神经和血管。"], ["Can smoking affect vascular health?", "吸烟可能影响血管健康吗？", ["Yes|会", "No|不会"], 0, "Smoking damages blood vessels.|吸烟会损害血管。"], ["Is erectile difficulty always caused by ageing?", "勃起困难总是由衰老引起吗？", ["No|否", "Yes|是"], 0, "There are multiple possible causes.|可能存在多种原因。"], ["Can poor sleep affect wellbeing and desire?", "睡眠不足可能影响健康和性欲吗？", ["Yes|会", "No|不会"], 0, "Sleep contributes to physical and emotional wellbeing.|睡眠有助于身心健康。"], ["Should you stop prescribed medication without advice if sexual side effects occur?", "出现性功能副作用时应自行停药吗？", ["No|不应", "Yes|应该"], 0, "Discuss medication changes with your prescriber.|与开药医生讨论药物调整。"], ["Is sexual desire identical for all adults?", "所有成年人的性欲都相同吗？", ["No|否", "Yes|是"], 0, "Desire varies between people and over time.|性欲因人而异，也会随时间变化。"], ["Can open communication help partners understand boundaries?", "开放沟通有助于伴侣理解边界吗？", ["Yes|是", "No|否"], 0, "Respectful communication supports mutual understanding.|尊重的沟通有助于相互理解。"], ["Does a quiz score diagnose infertility?", "测试分数能诊断不孕吗？", ["No|不能", "Yes|能"], 0, "Fertility assessment requires appropriate clinical evaluation.|生育能力需要适当的临床评估。"], ["Can pelvic pain have non-sexual causes?", "盆腔疼痛可能有非性相关原因吗？", ["Yes|可以", "No|不可以"], 0, "Many conditions can contribute to pelvic pain.|多种疾病可能引起盆腔疼痛。"], ["Can pregnancy occur before the first period after childbirth?", "产后首次月经前可能怀孕吗？", ["Yes|可以", "No|不可以"], 0, "Ovulation can occur before menstruation returns.|排卵可能先于月经恢复。"], ["Should unusual genital sores be assessed by a clinician?", "异常生殖器溃疡应由医生评估吗？", ["Yes|应该", "No|不应该"], 0, "Clinical assessment can identify causes and treatment options.|临床评估有助于明确原因和治疗方案。"]]);
// The legacy text quiz remains session-only. Image-study saving is opt-in below.
let adultRound=[],adultIndex=0,adultScore=0,adultPicked=-1,adultTextAllowed=false;
function adultLeave(){adultTextAllowed=false;adultVisualAllowed=false;avStage='gate';adultRound=[];avRound=[];home()}
function adultGate(){
  clearTimeout(timer);stopVoice();adultTextAllowed=false;mode='adultGate';
  app.innerHTML=`<section class="panel adult-panel"><button class="secondary" onclick="adultLeave()">← ${t('Home','首页')}</button><h1>18+ ${t('Sexual wellness','性健康')}</h1><p>${t('Adult education only. Topics include sexual health, consent and relationships. Not medical advice.','仅供成人科普学习，涉及性健康、同意与亲密关系，不构成医疗建议。')}</p><div class="actions"><button onclick="adultTextAllowed=true;adultStart()">${t('I am 18 or older — continue','我已年满18岁，继续')}</button><button class="secondary" onclick="adultLeave()">${t('Leave','离开')}</button></div></section>`;
}
function adultStart(){
  if(!adultTextAllowed)return adultGate();
  adultRound=freshRound(adultQuestions,'adult',false).map(q=>({q,opts:shuffle(q[2].map((a,i)=>({a,i})),Math.random)}));
  adultIndex=adultScore=0;adultPicked=-1;adultQuiz();
}
function adultQuiz(){
  if(!adultTextAllowed||!adultRound[adultIndex])return adultGate();
  mode='adultQuiz';let {q,opts}=adultRound[adultIndex];
  app.innerHTML=`<section class="panel adult-panel"><button class="secondary" onclick="adultLeave()">← ${t('Home','首页')}</button><p class="muted">18+ · ${adultIndex+1}/${adultRound.length}</p><h2>${adultEscape(q[l])}</h2><div class="answers">${opts.map((o,i)=>`<button ${adultPicked>=0?'disabled':''} class="${adultPicked>=0?(o.i===q[3]?'correct':i===adultPicked?'wrong':''):''}" onclick="adultAnswer(${i})">${adultEscape(label(o.a))}</button>`).join('')}</div>${adultPicked>=0?`<p role="status">${adultEscape(label(q[4]))}</p><button onclick="adultNext()">${t('Continue','继续')}</button>`:''}</section>`;
}
function adultAnswer(i){if(adultPicked>=0||!Number.isInteger(i)||!adultRound[adultIndex]?.opts[i])return;adultPicked=i;if(adultRound[adultIndex].opts[i].i===adultRound[adultIndex].q[3])adultScore++;adultQuiz()}
function adultNext(){if(adultPicked<0)return;adultIndex++;adultPicked=-1;adultIndex===adultRound.length?adultResult():adultQuiz()}
function adultResult(){
  if(!adultTextAllowed)return adultGate();mode='adultResult';
  app.innerHTML=`<section class="panel adult-panel"><small>18+ · ${t('Education only','仅供学习')}</small><h1>${adultScore}/${adultRound.length}</h1><p>${t('Knowledge is a good starting point. This score does not assess your health.','知识是良好的起点，分数不代表健康状况。')}</p><p><a href="https://www.healthdirect.gov.au/sexual-health" rel="noopener noreferrer" target="_blank">Healthdirect Australia</a> · <a href="https://www.who.int/health-topics/sexual-health" rel="noopener noreferrer" target="_blank">WHO</a></p><div class="actions"><button onclick="adultStart()">${t('Try more questions','继续学习')}</button><button class="secondary" onclick="adultVisualGate()">${t('Try picture quizzes','试试图片题')}</button><button class="secondary" onclick="adultLeave()">${t('Home','首页')}</button></div></section>`;
}

const ADULT_VISUAL_TOPICS=[
  {id:'consent',name:['Consent & boundaries','同意与边界'],icon:'✋'},
  {id:'communication',name:['Communication','沟通与关系'],icon:'💬'},
  {id:'prevention',name:['Safer sex','保护与预防'],icon:'🛡️'},
  {id:'testing',name:['Testing & vaccines','检测与疫苗'],icon:'🔬'},
  {id:'anatomy',name:['Know your body','认识身体'],icon:'🧬'},
  {id:'wellbeing',name:['Desire & wellbeing','身心与欲望'],icon:'💜'},
  {id:'life-stages',name:['Life stages','人生阶段'],icon:'📅'},
  {id:'care',name:['Care & privacy','求助与隐私'],icon:'🩺'}
];
let adultVisualAllowed=false,avStage='gate',avCategory='all',avRound=[],avIndex=0;
let avBankOverride=null,avBankState='bundled',avEntryRequest=0;
const ADULT_STUDY_KEY='vqAdultStudyV34';
const avStudy={difficulty:'all',roundSize:5,reviewMode:'all',persist:false,seen:new Set(),bookmarks:new Set(),wrong:new Set(),answered:new Set(),correct:new Set()};
// The shuffle cycle is separate from cumulative learning progress.
const avSeen=new Set(),avReviewOpen=new Set();
let avStudyLoaded=false,avStudyNotice='',avClearPending=false,avRoundContext=null;
function avValidateBank(rows){
  if(!Array.isArray(rows)||!rows.length||rows.length>500)return [];
  const known=new Set(ADULT_VISUAL_TOPICS.map(x=>x.id)),kinds=new Set(['barrier','test','anatomy-female','anatomy-male','calendar','heart','care','privacy','communication','consent']),ids=new Set(),english=new Set(),chinese=new Set();
  const text=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.length<=max&&!/[<>\u0000-\u001f]/.test(s);
  const pair=(value,max)=>Array.isArray(value)&&value.length===2&&value.every(s=>text(s,max));
  return rows.filter(q=>{
    if(!q||typeof q.id!=='string'||!/^[a-z0-9-]{3,80}$/i.test(q.id)||ids.has(q.id)||!known.has(q.category)||!pair(q.question,350)||!pair(q.explanation,700)||!Array.isArray(q.options)||q.options.length!==4||!q.options.every(option=>pair(option,180))||!Number.isInteger(q.correct)||q.correct<0||q.correct>3||!['easy','medium'].includes(q.difficulty)||!q.visual||!kinds.has(q.visual.kind)||!Array.isArray(q.visual.labels)||q.visual.labels.length<2||q.visual.labels.length>3||!q.visual.labels.every(label=>pair(label,20)&&text(label[1],12))||!Array.isArray(q.sources)||q.sources.length<1||q.sources.length>4||!q.sources.every(avSafeSource))return false;
    if([0,1].some(lang=>new Set(q.options.map(option=>option[lang].normalize('NFKC').trim().toLowerCase())).size!==4))return false;
    const normalize=value=>value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
    const en=normalize(q.question[0]),zh=normalize(q.question[1]);
    if(!en||!zh||english.has(en)||chinese.has(zh))return false;
    ids.add(q.id);english.add(en);chinese.add(zh);return true;
  });
}
function adultVisualBank(){
  return avValidateBank(avBankOverride||(typeof ADULT_VISUAL_BANK==='undefined'?[]:ADULT_VISUAL_BANK));
}
function adultVisualCount(){return adultVisualBank().length}
function avPair(pair){return Array.isArray(pair)?String(pair[l]||pair[0]||''):''}
function avTopicName(id){return id==='all'?t('Mixed topics','综合主题'):avPair(ADULT_VISUAL_TOPICS.find(x=>x.id===id)?.name)}
function avDifficultyName(value){return value==='easy'?t('Basic','基础'):value==='medium'?t('Intermediate','进阶'):t('All levels','全部难度')}
function avModeName(value){return value==='daily'?t('Published daily batch','已发布的每日题组'):value==='favorites'?t('Bookmarks','收藏题'):value==='wrong'?t('Wrong-question review','错题复习'):t('All questions','全部题目')}
function avSafeSource(source){
  if(typeof source!=='string')return null;
  try{const u=new URL(source);return u.protocol==='https:'&&!u.username&&!u.password?u:null}catch{return null}
}
function avSourceLinks(question){
  const urls=[...new Set(Array.isArray(question.sources)?question.sources:[])].map(avSafeSource).filter(Boolean).slice(0,5);
  return urls.length?`<div class="adult-sources"><small>${t('Learn more:','参考资料：')}</small>${urls.map(u=>`<a href="${adultEscape(u.href)}" rel="noopener noreferrer" target="_blank">${adultEscape(u.hostname.replace(/^www\./,''))}</a>`).join('')}</div>`:'';
}
function avFocus(id){requestAnimationFrame(()=>document.getElementById(id)?.focus({preventScroll:true}))}
function avStudyLoad(){
  if(!adultVisualAllowed||avStudyLoaded)return;
  const bank=adultVisualBank();if(!bank.length)return;
  avStudyLoaded=true;
  let raw;
  try{raw=localStorage.getItem(ADULT_STUDY_KEY)}catch{avStudyNotice='storage-read';return}
  if(raw===null)return;
  try{
    if(raw.length>1000000)throw new Error('Oversized study record');
    const data=JSON.parse(raw),fields=['seen','bookmarked','wrong','answered','correct'];
    if(!data||typeof data!=='object'||Array.isArray(data)||!fields.every(key=>Array.isArray(data[key])))throw new Error('Invalid study record');
    const valid=new Set(bank.map(q=>q.id));
    const clean=key=>new Set(data[key].filter(id=>typeof id==='string'&&/^[a-z0-9-]{3,80}$/i.test(id)&&(valid.has(id)||avBankState==='fallback')));
    avStudy.seen=clean('seen');avStudy.bookmarks=clean('bookmarked');avStudy.wrong=clean('wrong');avStudy.answered=clean('answered');avStudy.correct=clean('correct');
    // Normalize overlapping or incomplete ID lists without trusting stored answers.
    avStudy.wrong.forEach(id=>{avStudy.answered.add(id);avStudy.correct.delete(id)});
    avStudy.correct.forEach(id=>avStudy.answered.add(id));
    avStudy.answered.forEach(id=>avStudy.seen.add(id));
    avStudy.seen.forEach(id=>avSeen.add(id));
    avStudy.persist=true;
  }catch{
    avStudy.persist=false;avStudyNotice='storage-corrupt';
    try{localStorage.removeItem(ADULT_STUDY_KEY)}catch{avStudyNotice='storage-remove'}
  }
}
function avStudySave(){
  if(!adultVisualAllowed||!avStudy.persist)return false;
  const valid=new Set(adultVisualBank().map(q=>q.id));
  if(!valid.size){avStudy.persist=false;avStudyNotice='bank-unavailable';return false}
  const ids=set=>[...set].filter(id=>valid.has(id)||(avBankState==='fallback'&&typeof id==='string'&&/^[a-z0-9-]{3,80}$/i.test(id)));
  // Presence of this ID-only record represents the user's device-saving choice.
  const record={seen:ids(avStudy.seen),bookmarked:ids(avStudy.bookmarks),wrong:ids(avStudy.wrong),answered:ids(avStudy.answered),correct:ids(avStudy.correct)};
  try{localStorage.setItem(ADULT_STUDY_KEY,JSON.stringify(record));return true}
  catch{avStudy.persist=false;avStudyNotice='storage-save';return false}
}
function adultVisualSetPersistence(enabled){
  if(!adultVisualAllowed||avStage!=='topics'||typeof enabled!=='boolean')return;
  avClearPending=false;avStudyNotice='';
  if(enabled){avStudy.persist=true;avStudySave()}
  else{
    avStudy.persist=false;
    try{localStorage.removeItem(ADULT_STUDY_KEY)}catch{avStudyNotice='storage-remove'}
  }
  adultVisualRender();avFocus('adult-save-device');
}
function adultVisualClearProgress(action='request'){
  if(!adultVisualAllowed||avStage!=='topics')return;
  if(action==='request'){avClearPending=true;adultVisualRender();avFocus('adult-clear-confirm');return}
  if(action==='cancel'){avClearPending=false;adultVisualRender();avFocus('adult-clear-progress');return}
  if(action!=='confirm'||!avClearPending)return;
  ['seen','bookmarks','wrong','answered','correct'].forEach(key=>avStudy[key].clear());
  avSeen.clear();avReviewOpen.clear();avRound=[];avRoundContext=null;avIndex=0;
  avStudy.persist=false;avStudy.reviewMode='all';avClearPending=false;avStudyNotice='cleared';
  try{localStorage.removeItem(ADULT_STUDY_KEY)}catch{avStudyNotice='storage-remove'}
  adultVisualRender();avFocus('adult-topic-heading');
}
function adultVisualSetDifficulty(value){
  if(!adultVisualAllowed||avStage!=='topics'||!['all','easy','medium'].includes(value))return;
  avStudy.difficulty=value;avClearPending=false;avStudySave();adultVisualRender();avFocus('adult-difficulty-'+value);
}
function adultVisualSetRoundSize(value){
  if(!adultVisualAllowed||avStage!=='topics'||![5,10,20].includes(value))return;
  avStudy.roundSize=value;avClearPending=false;avStudySave();adultVisualRender();avFocus('adult-size-'+value);
}
function adultVisualSetReviewMode(value){
  if(!adultVisualAllowed||avStage!=='topics'||!['all','favorites','wrong'].includes(value))return;
  avStudy.reviewMode=value;avClearPending=false;avStudySave();adultVisualRender();avFocus('adult-mode-'+value);
}
function avStudyPool(category='all',reviewMode=avStudy.reviewMode,difficulty=avStudy.difficulty,bank=adultVisualBank()){
  return bank.filter(q=>(category==='all'||q.category===category)&&(difficulty==='all'||q.difficulty===difficulty)&&(reviewMode==='favorites'?avStudy.bookmarks.has(q.id):reviewMode==='wrong'?avStudy.wrong.has(q.id):true));
}
function avCountIn(pool,set){return pool.filter(q=>set.has(q.id)).length}
function adultVisualGate(){
  clearTimeout(timer);stopVoice();avEntryRequest++;adultVisualAllowed=false;avStage='gate';avRound=[];avIndex=0;avRoundContext=null;avClearPending=false;avReviewOpen.clear();adultVisualRender();
}
function adultVisualAccept(){
  adultVisualAllowed=true;
  const ready=()=>{avStudyLoad();avStage='topics';adultVisualRender();avFocus('adult-topic-heading')};
  if(typeof dailyRefreshAdultBank!=='function'){ready();return}
  const request=++avEntryRequest;avStage='loading';adultVisualRender();
  Promise.all([dailyLoad(),dailyRefreshAdultBank()]).then(()=>{
    if(request!==avEntryRequest||!adultVisualAllowed||mode!=='adultVisual'||avStage!=='loading')return;
    ready();
  });
}
function adultVisualTopics(){
  if(!adultVisualAllowed)return adultVisualGate();
  avStage='topics';avClearPending=false;adultVisualRender();avFocus('adult-topic-heading');
}
function avPickQuestions(pool,count=Math.min(avStudy.roundSize,pool.length)){
  count=Math.max(0,Math.min(count,pool.length));
  const fresh=shuffle(pool.filter(q=>!avSeen.has(q.id)),Math.random),picked=fresh.slice(0,count);
  if(picked.length<count){
    pool.forEach(q=>avSeen.delete(q.id));
    const selectedIds=new Set(picked.map(q=>q.id));
    picked.push(...shuffle(pool.filter(q=>!selectedIds.has(q.id)),Math.random).slice(0,count-picked.length));
  }
  picked.forEach(q=>avSeen.add(q.id));return picked;
}
function adultVisualStart(category='all'){
  if(!adultVisualAllowed)return adultVisualGate();
  if(category!=='all'&&!ADULT_VISUAL_TOPICS.some(x=>x.id===category))return adultVisualTopics();
  const pool=avStudyPool(category);
  if(!pool.length)return adultVisualTopics();
  avCategory=category;
  avRoundContext={category,difficulty:avStudy.difficulty,reviewMode:avStudy.reviewMode,requestedSize:avStudy.roundSize,poolSize:pool.length};
  // Keep this round stable even when a bookmark is removed or a wrong answer is corrected.
  avRound=avPickQuestions(pool).map(q=>({q,options:shuffle(q.options.map((text,i)=>({text,i})),Math.random),picked:-1}));
  avIndex=0;avStage='quiz';avReviewOpen.clear();adultVisualRender();avFocus('adult-question');
}
function adultVisualAnswer(index){
  const card=avRound[avIndex];
  if(!adultVisualAllowed||avStage!=='quiz'||!card||card.picked>=0||!Number.isInteger(index)||index<0||index>=card.options.length)return;
  card.picked=index;
  const id=card.q.id;avStudy.seen.add(id);avStudy.answered.add(id);
  if(card.options[index].i===card.q.correct){avStudy.correct.add(id);avStudy.wrong.delete(id)}
  else{avStudy.wrong.add(id);avStudy.correct.delete(id)}
  avStudySave();adultVisualRender();avFocus('adult-feedback');
}
function adultVisualBookmark(id){
  if(!adultVisualAllowed||!['quiz','result'].includes(avStage))return;
  const card=avStage==='quiz'?avRound[avIndex]:avRound.find(c=>c.q.id===id);
  if(!card||card.q.id!==id)return;
  avStudy.bookmarks.has(id)?avStudy.bookmarks.delete(id):avStudy.bookmarks.add(id);
  avStudySave();adultVisualRender();avFocus(avStage==='quiz'?'adult-bookmark':'adult-bookmark-'+id);
}
function adultVisualNext(){
  if(!adultVisualAllowed||avStage!=='quiz'||!avRound[avIndex]||avRound[avIndex].picked<0)return;
  avIndex++;if(avIndex>=avRound.length)avStage='result';adultVisualRender();avFocus(avStage==='result'?'adult-result-heading':'adult-question');
}
function adultVisualReviewToggle(index,open){
  if(!adultVisualAllowed||avStage!=='result'||!avRound[index])return;
  const id=avRound[index].q.id;open?avReviewOpen.add(id):avReviewOpen.delete(id);
}
function avBookmarkButton(q,inReview=false){
  const marked=avStudy.bookmarks.has(q.id);
  return `<button id="${inReview?'adult-bookmark-'+q.id:'adult-bookmark'}" class="secondary adult-bookmark ${marked?'is-saved':''}" aria-pressed="${marked}" onclick="adultVisualBookmark('${q.id}')"><span aria-hidden="true">${marked?'★':'☆'}</span> ${marked?t('Bookmarked','已收藏'):t('Bookmark question','收藏此题')}</button>`;
}
function avNoticeMarkup(){
  const notices={
    'bank-unavailable':['The question bank is unavailable. Reload it before saving learning progress.','题库暂时不可用，请重新加载后再保存学习进度。'],
    'storage-read':['Device storage is unavailable. You can keep learning in this tab.','无法读取设备存储，你仍可在当前标签页继续学习。'],
    'storage-corrupt':['The saved progress could not be read. A fresh session is ready; device saving is off.','已保存的进度无法读取，已开始新的会话，设备保存已关闭。'],
    'storage-save':['Progress could not be saved to this device. This session still works; device saving is now off.','无法将进度保存到设备，当前会话仍可正常学习，设备保存现已关闭。'],
    'storage-remove':['Saved device data could not be removed. Current changes stay in this tab. To remove the earlier saved copy, clear this site’s data in your browser.','未能删除设备中的历史记录，当前更改仅保留在此标签页。如需移除之前保存的记录，请在浏览器中清除此网站的数据。'],
    'cleared':['Learning progress, bookmarks and wrong questions have been cleared. Device saving is off.','学习进度、收藏和错题已清除，设备保存已关闭。']
  };
  return notices[avStudyNotice]?`<p class="adult-storage-status" role="status">${adultEscape(avPair(notices[avStudyNotice]))}</p>`:'';
}
function avStorageMarkup(){
  return `<div class="adult-storage"><label class="adult-storage-choice" for="adult-save-device"><input type="checkbox" id="adult-save-device" ${avStudy.persist?'checked':''} onchange="adultVisualSetPersistence(this.checked)"><span><strong>${t('Save progress on this device','在此设备保存学习进度')}</strong><small>${t('Optional. Saves question IDs for progress, bookmarks and wrong-question review. Answer choices and age confirmation are never saved.','可选。仅保存学习进度、收藏与错题对应的题目编号，不保存你的具体选项或年龄确认。')}</small></span></label><p class="adult-note">${avStudy.persist?t('On: your saved progress can be restored after the next age confirmation on this device.','已开启：在此设备再次确认年龄后，可恢复已保存的进度。'):t('Off: learning progress stays in this tab and is lost when the page reloads.','已关闭：学习进度仅保留在此标签页，刷新页面后消失。')}</p>${avNoticeMarkup()}<button id="adult-clear-progress" class="secondary adult-clear" onclick="adultVisualClearProgress('request')">${t('Clear learning progress','清除学习进度')}</button>${avClearPending?`<div class="adult-clear-confirm" role="group" aria-label="${t('Confirm clear progress','确认清除学习进度')}"><p>${t('Clear all image-quiz progress, bookmarks and wrong questions? This also turns off device saving.','确定清除全部图片题进度、收藏和错题吗？同时将关闭设备保存。')}</p><div class="actions"><button id="adult-clear-confirm" onclick="adultVisualClearProgress('confirm')">${t('Yes, clear progress','确认清除')}</button><button class="secondary" onclick="adultVisualClearProgress('cancel')">${t('Keep my progress','保留进度')}</button></div></div>`:''}</div>`;
}
function avTopicMarkup(bank){
  const pool=avStudyPool('all',avStudy.reviewMode,avStudy.difficulty,bank),roundCount=Math.min(avStudy.roundSize,pool.length);
  const totalAnswered=avCountIn(bank,avStudy.answered),totalCorrect=avCountIn(bank,avStudy.correct);
  const difficultyChoices=[['all','All levels','全部'],['easy','Basic','基础'],['medium','Intermediate','进阶']];
  const modeChoices=[['all','All questions','全部题目'],['favorites','Bookmarks','收藏题'],['wrong','Wrong questions','错题复习']];
  const empty=avStudy.reviewMode==='favorites'?t('No bookmarked questions match these filters. Bookmark a question while learning, or choose another difficulty.','当前筛选下没有收藏题。答题时可收藏题目，也可切换难度。'):avStudy.reviewMode==='wrong'?t('No wrong questions match these filters. Questions you miss appear here, and leave after a correct review answer.','当前筛选下没有错题。答错的题会进入这里，复习答对后自动移出。'):t('No questions match this difficulty. Choose another difficulty.','当前难度暂无题目，请切换难度。');
  return `<h1 id="adult-topic-heading" tabindex="-1">${t('Make time for a little learning','给自己一点学习时间')}</h1><p class="adult-intro">${t('Choose a topic, revisit a bookmark or practise a question you missed. Explanations and sources follow each answer.','选择主题、重温收藏或复习错题。每次作答后都可查看解析与参考资料。')}</p>
  ${typeof avDailyMarkup==='function'?avDailyMarkup(bank):''}
  <div class="adult-study-stats"><div><b>${totalAnswered}/${bank.length}</b><span>${t('Questions answered','已答题目')}</span></div><div><b>${totalCorrect}</b><span>${t('Correct on last attempt','最近一次答对')}</span></div><div><b>${bank.length-avCountIn(bank,avStudy.seen)}</b><span>${t('Not yet viewed','尚未看过')}</span></div></div>
  <div class="adult-study-controls"><fieldset class="adult-filter"><legend>${t('Difficulty','题目难度')}</legend><div class="adult-segmented">${difficultyChoices.map(([value,en,zh])=>`<button id="adult-difficulty-${value}" class="secondary" aria-pressed="${avStudy.difficulty===value}" onclick="adultVisualSetDifficulty('${value}')">${t(en,zh)}</button>`).join('')}</div></fieldset><fieldset class="adult-filter"><legend>${t('Questions per round','每轮题数')}</legend><div class="adult-segmented">${[5,10,20].map(value=>`<button id="adult-size-${value}" class="secondary" aria-pressed="${avStudy.roundSize===value}" onclick="adultVisualSetRoundSize(${value})">${value}</button>`).join('')}</div></fieldset></div>
  <div class="adult-study-modes" role="group" aria-label="${t('Question collection','题目范围')}">${modeChoices.map(([value,en,zh])=>`<button id="adult-mode-${value}" class="secondary" aria-pressed="${avStudy.reviewMode===value}" onclick="adultVisualSetReviewMode('${value}')">${t(en,zh)} <span>${avStudyPool('all',value,avStudy.difficulty,bank).length}</span></button>`).join('')}</div>
  <p id="adult-filter-summary" class="adult-filter-summary" role="status">${pool.length} ${t('questions match your filters. A round uses up to','道题符合筛选，每轮最多')} ${avStudy.roundSize} ${t('questions, or all available questions when there are fewer.','题，不足时使用当前全部可用题目。')}</p>
  <button class="adult-mixed" id="adult-mixed" ${pool.length?'':'disabled'} onclick="adultVisualStart('all')"><span>${avStudy.reviewMode==='favorites'?t('Review my bookmarks →','复习收藏题 →'):avStudy.reviewMode==='wrong'?t('Review my wrong questions →','开始错题复习 →'):t('Play a mixed round →','开始综合挑战 →')}</span><small>${roundCount} ${t('questions this round','题组成此轮')}</small></button>
  ${!bank.length?`<p class="adult-empty" role="status">${t('The picture question bank is unavailable. Please reload the page.','图片题库暂时无法加载，请刷新页面。')}</p>`:!pool.length?`<p class="adult-empty" role="status">${empty}</p>`:''}
  <div class="adult-topic-grid">${ADULT_VISUAL_TOPICS.map(topic=>{
    const allTopic=bank.filter(q=>q.category===topic.id),available=avStudyPool(topic.id,avStudy.reviewMode,avStudy.difficulty,bank),answered=avCountIn(allTopic,avStudy.answered),correct=avCountIn(allTopic,avStudy.correct);
    return `<button class="adult-topic" data-topic="${topic.id}" ${available.length?'':'disabled'} onclick="adultVisualStart('${topic.id}')"><span class="adult-topic-icon" aria-hidden="true">${topic.icon}</span><b>${adultEscape(avPair(topic.name))}</b><small class="adult-topic-count">${available.length} ${t('available','题可用')} · ${Math.min(avStudy.roundSize,available.length)} ${t('this round','题／轮')}</small><span class="adult-topic-progress" aria-hidden="true"><i style="width:${allTopic.length?answered/allTopic.length*100:0}%"></i></span><small>${t('Answered','已答')} ${answered}/${allTopic.length}<br>${t('Last attempt correct:','最近答对：')} ${correct}</small></button>`;
  }).join('')}</div>
  <p class="adult-note">${t('Topic progress covers all difficulties. Questions not yet selected in the current shuffle come first. After a collection is exhausted, it is shuffled again.','主题进度包含全部难度。优先抽取当前洗牌周期中尚未抽到的题目，题组用完后重新打乱。')}</p>${avStorageMarkup()}`;
}
function avResultMarkup(){
  const result=avRound.filter(card=>card.picked>=0&&card.options[card.picked].i===card.q.correct).length;
  const nextCount=Math.min(avStudy.roundSize,avStudyPool(avCategory).length);
  return `<h1 id="adult-result-heading" tabindex="-1">${t('Round complete','本轮完成')}</h1><p class="muted">${adultEscape(avTopicName(avCategory))} · ${adultEscape(avModeName(avRoundContext?.reviewMode||'all'))} · ${adultEscape(avDifficultyName(avRoundContext?.difficulty||'all'))}${avRoundContext?.date?' · '+adultEscape(avRoundContext.date):''}</p><div class="adult-score">${result}/${avRound.length}</div><p>${t('Every explanation is a chance to learn. Your progress has been updated. This score does not assess your health.','每道解析都是一次学习机会，你的学习进度已更新。分数不代表健康状况。')}</p>${avStudyNotice==='storage-save'?avNoticeMarkup():''}<div class="actions">${nextCount?`<button id="adult-again" onclick="adultVisualStart(avCategory)">${avRoundContext?.reviewMode==='daily'?t('Explore more questions','探索更多题目'):t('Another round','再来一轮')} · ${nextCount} ${t('questions →','题 →')}</button>`:avRoundContext?.reviewMode==='wrong'?`<p class="adult-empty">${t('This filtered wrong-question list is clear. Choose another topic or keep learning.','当前筛选下的错题已复习完成。可以选择其他主题，继续学习。')}</p>`:''}<button class="secondary" onclick="adultVisualTopics()">${t('Choose a topic or collection','选择主题或题组')}</button></div><h2>${t('Review your answers','回顾本轮答题')}</h2><p class="adult-note">${t('Open a question for the explanation and sources.','展开题目可查看解析与参考资料。')}</p><ul class="adult-review">${avRound.map((card,index)=>{
    const right=card.picked>=0&&card.options[card.picked].i===card.q.correct;
    return `<li><details ${avReviewOpen.has(card.q.id)?'open':''} ontoggle="adultVisualReviewToggle(${index},this.open)"><summary><span class="adult-review-mark ${right?'is-right':'is-wrong'}">${right?t('Correct','答对'):t('Review','复习')}</span><strong>${adultEscape(avPair(card.q.question))}</strong></summary><div class="adult-review-body"><p><b>${t('Your answer:','你的答案：')}</b> ${adultEscape(avPair(card.options[card.picked]?.text))}</p><p><b>${t('Correct answer:','正确答案：')}</b> ${adultEscape(avPair(card.q.options[card.q.correct]))}</p><p>${adultEscape(avPair(card.q.explanation))}</p>${avSourceLinks(card.q)}${avBookmarkButton(card.q,true)}</div></details></li>`;
  }).join('')}</ul>`;
}
function adultVisualRender(){
  mode='adultVisual';
  if(!adultVisualAllowed)avStage='gate';
  const bank=adultVisualBank(),count=bank.length;
  const top=`<div class="adult-heading"><button class="secondary" onclick="adultLeave()">← ${t('Home','首页')}</button><span class="adult-badge">18+ · ${t('ADULT EDUCATION','成人学习')}</span></div>`;
  const note=`<p class="adult-note">${t('For adult education. A quiz cannot diagnose a health condition.','供成人学习，测验不能用于健康诊断。')} ${avStage==='gate'?t('Learning progress stays in this tab unless you choose device saving after entry.','进入后可自主选择设备保存，默认仅保留当前标签页的学习进度。'):avStudy.persist?t('Image-quiz progress is saved on this device; specific answer choices stay in this tab.','图片题进度保存在此设备，你的具体选项仅保留在当前标签页。'):t('Image-quiz progress stays in this tab.','图片题进度仅保留在当前标签页。')}</p>`;
  let body='';
  if(avStage==='gate'){
    body=`<h1>${t('Adult picture quizzes','成人图片答题')}</h1><p class="adult-intro">${t('Explore sexual health, consent and relationships with clear illustrations and short explanations. Educational content for adults aged 18 and over.','通过简明图片和解析，学习性健康、同意与亲密关系知识。内容仅供18岁及以上成年人学习。')}</p><div class="adult-summary"><span>${count} ${t('picture questions','道图片题')}</span><span>${t('5, 10 or 20 per round','每轮5、10或20题')}</span><span>English / 中文</span></div><div class="actions"><button id="adult-confirm" onclick="adultVisualAccept()">${t('I am 18 or older — explore','我已年满18岁，进入学习')}</button><button class="secondary" onclick="adultLeave()">${t('Leave','离开')}</button></div>`;
  }else if(avStage==='loading')body=`<h1>${t('Preparing your picture quizzes','正在准备图片题')}</h1><p role="status">${t('Checking the latest question bank and published daily batch…','正在检查最新题库与已发布的每日题组…')}</p>`;
  else if(avStage==='topics')body=avTopicMarkup(bank);
  else if(avStage==='quiz'){
    const card=avRound[avIndex];if(!card){avStage='topics';return adultVisualRender()}
    const q=card.q,answered=card.picked>=0,correct=answered&&card.options[card.picked].i===q.correct;
    avStudy.seen.add(q.id);
    const topic=avTopicName(q.category),progress=(avIndex+(answered?1:0))/avRound.length*100;
    body=`<div class="adult-round-meta"><span>${adultEscape(topic)} · ${adultEscape(avDifficultyName(q.difficulty))}</span><span>${t('Question','第')} ${avIndex+1} / ${avRound.length}</span></div><div class="adult-progress" role="progressbar" aria-label="${t('Round progress','本轮进度')}" aria-valuemin="0" aria-valuemax="${avRound.length}" aria-valuenow="${avIndex+(answered?1:0)}"><i style="width:${progress}%"></i></div><div class="adult-question-tools"><small>${adultEscape(avModeName(avRoundContext?.reviewMode||'all'))}</small>${avBookmarkButton(q)}</div><h2 id="adult-question" tabindex="-1">${adultEscape(avPair(q.question))}</h2><div class="adult-play-grid"><figure class="adult-figure">${adultIllustration(q,l)}<figcaption>${q.visual?.kind?.startsWith('anatomy-')?t('Simplified anatomy schematic, not to scale.','简化解剖示意图，非真实比例。'):t('An illustration of the learning scenario.','题目所涉及的学习场景示意。')}</figcaption></figure><div class="adult-answers" role="group" aria-labelledby="adult-question">${card.options.map((option,i)=>{const right=answered&&option.i===q.correct,wrong=answered&&i===card.picked&&!right;return `<button ${answered?'disabled':''} class="${right?'correct':wrong?'wrong':''}" onclick="adultVisualAnswer(${i})"><span class="adult-option-letter" aria-hidden="true">${String.fromCharCode(65+i)}</span><span>${adultEscape(avPair(option.text))}${right?`<span class="adult-answer-tag">✓ ${t('Correct answer','正确答案')}</span>`:wrong?`<span class="adult-answer-tag">${t('Your choice','你的选择')}</span>`:''}</span></button>`}).join('')}</div></div>${answered?`<section id="adult-feedback" class="adult-feedback" role="status" tabindex="-1"><h3>${correct?t('Correct — here is why','答对了，来看看原因'):t('Let us look at the explanation','一起来看看解析')}</h3><p>${adultEscape(avPair(q.explanation))}</p><p class="adult-feedback-note">${correct?t('Marked correct. This question is now out of your wrong-question list.','已记为答对，此题已从错题列表移出。'):t('Added to your wrong-question list for another try.','已加入错题列表，之后可以再次练习。')}</p>${avSourceLinks(q)}<div class="actions"><button id="adult-next" onclick="adultVisualNext()">${avIndex===avRound.length-1?t('See my result','查看本轮成绩'):t('Next question →','下一题 →')}</button></div></section>`:''}${avStudyNotice==='storage-save'?avNoticeMarkup():''}<div class="actions"><button class="secondary" onclick="adultVisualTopics()">${t('Choose another topic','选择其他主题')}</button></div>`;
  }else if(avStage==='result'&&avRound.length&&avRound.every(card=>card.picked>=0))body=avResultMarkup();
  else{avStage='topics';return adultVisualRender()}
  app.innerHTML=`<section class="panel adult-panel">${top}${body}${note}</section>`;
}
// Previously linked adult lessons now enter the current age-gated picture bank.
function lessonRender(){adultVisualGate()}
