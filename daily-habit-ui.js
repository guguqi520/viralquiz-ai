(function(root){'use strict';
const $=id=>document.getElementById(id),api=root.VQDailyHabitAPI,locale=()=>root.VQLocale?.get()||'en';
const fmt=(value,vars={})=>String(value).replace(/\{([A-Za-z_]+)\}/g,(m,key)=>Object.hasOwn(vars,key)?String(vars[key]):m);
const t=(key,vars)=>fmt(root.VQDailyHabitCopy[locale()][key],vars),ex=(key,vars)=>fmt(root.VQFreeExhaustionCopy[locale()][key],vars);
const path=(url,options)=>root.VQLocale?.withLocale(url,options)||url;
const knownLocales=new Set(Object.keys(root.VQDailyHabitCopy));
let state=null,question=null,answer=null,nextQuestion=null,pending=null,busy=false,epoch=0,nativeScope=null,retryAction=null;
function show(id,visible){$(id).hidden=!visible;}
function text(id,value){$(id).textContent=value;}
function notice(value=''){text('notice',value);}
function uuid(){return root.crypto.randomUUID();}
function busyState(value){busy=value;document.querySelectorAll('button').forEach(b=>{b.disabled=value;});if(answer||pending?.action==='answer')document.querySelectorAll('#options button').forEach(b=>{b.disabled=true;});}
function applyCopy(){document.documentElement.lang=locale();document.title=t('title')+' | '+(root.VQLocale?.appName?.()||'ViralQuiz');document.querySelectorAll('[data-copy]').forEach(el=>{el.textContent=t(el.dataset.copy);});document.querySelectorAll('a[href]').forEach(a=>a.href=path(a.getAttribute('href'),{preserveLocale:a.hasAttribute('data-locale-fixed')}));}
function clear(){root.VQAchievementShare?.close();text('round-score','');show('round-score',false);$('round-share').replaceChildren();show('round-share',false);epoch++;api.forget();state=null;question=null;answer=null;nextQuestion=null;pending=null;retryAction=null;show('question-panel',false);show('dashboard',false);show('retry',false);show('language-resume',false);show('signin-panel',true);}
function dateText(date){if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return '';return new Intl.DateTimeFormat(locale(),{dateStyle:'medium',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));}
function supplyText(supply){if(!['en','zh-CN'].includes(locale()))return t('waitingBody');if(supply?.state==='scheduled'&&dateText(supply.starts_on))return ex('scheduled',{date:dateText(supply.starts_on)});if(supply?.state==='active'&&supply.enabled)return ex('daily');return t('waitingBody');}
function showUnavailable(){show('supply-panel',true);text('supply-title',t('waiting'));text('supply-body',supplyText(state?.supply));const noBank=['zh-TW','id','ko'].includes(locale());text('premium-note',ex(noBank?'languageNote':'premiumBody'));show('premium-link',!noBank);text('premium-link',ex('premium'));}
function drawDashboard(){
 show('dashboard',true);show('signin-panel',false);show('question-panel',false);show('language-resume',false);
 const progress=state.progress;for(const [id,key] of [['current','current'],['best','best'],['total','lifetimeCompletedDays']])text(id,String(progress?.[key]||0));
 show('complete-label',state.completed_today);text('start',t(state.session?.state==='open'?'resume':'start'));show('start',!state.completed_today);
 show('supply-panel',false);if(state.availability&&!state.availability.ready&&!state.completed_today&&state.session?.state!=='open'){show('start',false);showUnavailable();}
 if(state.completed_today)notice(t('doneNote'));
 const target=$('milestones');target.replaceChildren();let highest=0;
 for(const day of [3,7,14,30]){const earned=!!progress?.achievements?.find(a=>a.milestone===day&&a.earned),tile=document.createElement('div');tile.className='milestone'+(earned?' earned':'');const icon=document.createElement('i');icon.textContent=({3:'✦',7:'❖',14:'✺',30:'♛'})[day];icon.setAttribute('aria-hidden','true');const value=document.createElement('b');value.textContent=String(day);const label=document.createElement('small');label.textContent=t('days');tile.append(icon,value,label);if(earned){tile.setAttribute('aria-label',day+' '+t('days')+' · '+t('reward'));highest=day;root.VQAchievementShare?.mount(tile,{title:t('title'),days:day});}target.append(tile);}
 $('progress-card').dataset.earned=String(highest);
 root.VQPlayProgress?.journey?.(progress);
 void syncReminder();
}
function drawQuestion(item){
 root.VQAchievementShare?.close();
 question=item;answer=null;nextQuestion=null;show('dashboard',false);show('question-panel',true);show('retry',false);show('next',false);notice();text('question-position',t('question',{position:item.position,total:5}));$('question-progress').value=item.position-1;text('question',item.prompt);text('answer-state','');text('explanation','');
 const target=$('options');target.replaceChildren();target.classList.toggle('symbol-grid',item.options.length>4);for(const [index,label] of item.options.entries()){const b=document.createElement('button');b.type='button';b.textContent=label;b.classList.toggle('grid-option',label.includes('\n'));b.onclick=()=>submitAnswer(index);target.append(b);}
 root.VQQuestionFeedback?.attach($('question-panel'),{surface:'daily-journey',mode:'daily-journey',questionRef:item.canonical_id,locale:locale(),timed:false});
 $('question').focus({preventScroll:true});$('question-panel').scrollIntoView?.({block:'start'});
}
function accept(result){if(state&&state.account_id!==result.account_id){clear();throw Error('session_changed');}state=result;}
function present(result){accept(result);if(result.question)drawQuestion(result.question);else drawDashboard();}
function handleError(error,retry){
 if(error.nativeAge||error.message==='native_age_required'){notice();retryAction=retry;show('retry',true);return;}
 if(['login_required','session_expired','session_changed','verified_email_required'].includes(error.message)){clear();notice(t('sessionChanged'));return;}
 if(error.message==='age_confirmation_required'){notice(t('age'));show('signin-panel',true);return;}
 if(error.message==='session_locale_locked'&&knownLocales.has(error.data?.session?.locale)){notice(t('locked'));$('language-resume').href='daily-journey.html?lang='+encodeURIComponent(error.data.session.locale);show('language-resume',true);return;}
 if(error.message==='content_unavailable'){pending=null;show('question-panel',false);if(state){drawDashboard();show('start',false);showUnavailable();}return;}
 // Invalidated/withdrawn sessions need a fresh server read, never a made-up result.
 if(['session_closed','content_changed','session_not_found','question_order','answer_conflict','request_conflict'].includes(error.message)){pending=null;retry=load;}
 notice(t('serviceError'));retryAction=retry;show('retry',true);
}
async function run(operation,retry){if(busy)return;busyState(true);show('retry',false);const generation=epoch;try{await operation();}catch(error){if(generation===epoch)handleError(error,retry);}finally{busyState(false);}}
async function load(){await run(async()=>{notice(t('loading'));await api.ready;if(!api.hasSession()){show('signin-panel',true);show('dashboard',false);notice();return;}const result=await api.request('status',{locale:locale()});accept(result);notice();drawDashboard();},load);}
async function begin(){await run(async()=>{
 if(!state.enrolled){const timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';accept(await api.request('enroll',{time_zone:timeZone}));}
 if(state.session?.state==='open'){present(await api.request('resume',{session_id:state.session.id}));return;}
 if(!pending)pending={action:'start',params:{locale:locale(),request_id:uuid()}};
 const result=await api.request(pending.action,pending.params);pending=null;present(result);
},begin);}
async function submitAnswer(index){if(busy||answer)return;
 if(!pending)pending={action:'answer',params:{session_id:state.session.id,position:question.position,selected_index:index,request_id:uuid()}};
 await run(async()=>{const result=await api.request(pending.action,pending.params);pending=null;accept(result);answer=result.answer;nextQuestion=result.next_question;const buttons=[...document.querySelectorAll('#options button')];buttons.forEach((b,i)=>{b.disabled=true;b.classList.toggle('correct',i===answer.correct_index);b.classList.toggle('incorrect',i===answer.selected_index&&!answer.is_correct);});text('answer-state',t(answer.is_correct?'correct':'wrong'));text('explanation',answer.explanation||'');text('next',t(nextQuestion?'next':'finish'));show('next',true);$('question-progress').value=question.position;},()=>submitAnswer(index));
}
function next(){if(!answer||busy)return;if(root.VQNativeAge?.enabled&&!root.VQNativeAge.require(next))return;if(nextQuestion){drawQuestion(nextQuestion);return;}const score=state.session;drawDashboard();text('round-score',t('score',{correct:score.correct_count,total:score.question_count}));show('round-score',true);const rewards=state.completion?.newlyEarned||[];show('new-reward',rewards.length>0);if(rewards.length){text('new-reward',t('reward'));if(typeof root.dispatchEvent==='function'&&typeof CustomEvent==='function')root.dispatchEvent(new CustomEvent('vq:achievement'));}root.VQAchievementShare?.mount($('round-share'),{title:t('title'),score:score.correct_count,total:score.question_count});show('round-share',true);}
function reminderFields(){return {accountId:state.account_id,timeZone:state.time_zone,locale:locale(),title:t('notificationTitle'),body:t('notificationBody'),serverNow:new Date(state.server_now).toISOString(),completedDate:state.completed_today?state.today:state.progress?.completedDate||null};}
function reminderResult(result){const available=!!result?.available;show('reminder-controls',available&&state.enrolled);show('disable-reminder',available&&result.enabled);text('reminder-status',t(!available?'unavailable':result.permission==='denied'?'denied':result.enabled?'on':'off'));if(result?.time)$('reminder-time').value=result.time;}
async function syncReminder(){const current=state;if(!current)return;if(!root.VQNativeReminders){reminderResult(null);return;}try{const result=current.enrolled?await root.VQNativeReminders.sync(reminderFields()):await root.VQNativeReminders.status({accountId:current.account_id});if(state?.account_id===current.account_id)reminderResult(result);}catch{if(state?.account_id===current.account_id)text('reminder-status',t('serviceError'));}}
async function changeReminder(enable){if(!state?.enrolled||!root.VQNativeReminders)return;await run(async()=>{if(enable&&!$('reminder-time').reportValidity())return;const result=enable?await root.VQNativeReminders.enable({...reminderFields(),time:$('reminder-time').value}):await root.VQNativeReminders.disable();reminderResult(enable?result:await root.VQNativeReminders.status({accountId:state.account_id}));},()=>changeReminder(enable));}
$('start').onclick=begin;$('refresh').onclick=load;$('next').onclick=next;$('retry').onclick=()=>retryAction?.();$('enable-reminder').onclick=()=>changeReminder(true);$('disable-reminder').onclick=()=>changeReminder(false);
root.addEventListener?.('vq:native-session-changed',()=>{const nextScope=root.VQNativeSession?.identityScope;if(nativeScope!==null&&nextScope!==nativeScope){clear();notice(t('sessionChanged'));}nativeScope=nextScope;});
root.addEventListener?.('pagehide',()=>{epoch++;pending=null;});
applyCopy();void api.ready.then(()=>{nativeScope=root.VQNativeSession?.identityScope??null;return load();});
})(window);
