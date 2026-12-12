/* Android-only, in-memory age suitability. Never an identity, consent,
 * analytics, marketing preference or membership authority. */
(function(root){'use strict';
 const PROVIDER='google_play_age_signals',SDK='0.0.6',FRESH_MS=60000;
 const SOURCES=new Set(['TIER_A','TIER_B','TIER_C','TIER_D']);
 const ACCESS=new Set([null,'SHARED','NOT_SHARED','VERIFICATION_REQUIRED']);
 const CHANGES=new Set([null,'APPROVED','PENDING','DECLINED']);
 function decision(allowed,reason,required=null){return Object.freeze({allowed,reason,required});}
 function evaluate(value){
  if(!value||typeof value!=='object'||value.schemaVersion!==1||value.provider!==PROVIDER||value.sdkVersion!==SDK||
   !['required','optional','unknown'].includes(value.applicability)||!ACCESS.has(value.accessStatus)||
   !CHANGES.has(value.significantChangeStatus)||!(value.errorCode===null||typeof value.errorCode==='string'))return decision(false,'unavailable');
  const required=value.applicability==='required'?true:value.applicability==='optional'?false:null;
  if(value.errorCode!==null||required===null)return decision(false,'unavailable',required);
  // Optional sharing is deliberately not requested. Empty capability is not
  // evidence that an adult was verified, and never updates the self-report.
  if(required===false){
   return value.accessStatus===null&&value.ageLower===null&&value.ageUpper===null&&value.ageRangeSource===null&&value.significantChangeStatus===null?
    decision(true,'baseline',false):decision(false,'unavailable',false);
  }
  if(value.accessStatus==='VERIFICATION_REQUIRED')return decision(false,'verification',true);
  if(value.accessStatus==='NOT_SHARED')return decision(false,'notShared',true);
  // These enums concern significant changes, not initial parental approval.
  if(value.significantChangeStatus==='PENDING')return decision(false,'approvalPending',true);
  if(value.significantChangeStatus==='DECLINED')return decision(false,'approvalDeclined',true);
  const lower=value.ageLower,upper=value.ageUpper;
  if(!SOURCES.has(value.ageRangeSource)||!Number.isInteger(lower)||lower<0||lower>18||
   !(upper===null||(Number.isInteger(upper)&&upper>=2&&upper<=18&&upper>=lower)))return decision(false,'ageUnknown',true);
  if(upper!==null&&upper<13)return decision(false,'minimumAge',true);
  // Inclusive ranges that straddle 13 do not establish this app's minimum.
  if(lower<13)return decision(false,'ageUnknown',true);
  // A passive read can contain real range/source values with accessStatus=null.
  // Do not relabel that as SHARED, an adult or initial parental approval.
  return decision(true,'eligible',true);
 }
 function create({plugin,scope=()=>null,clock=()=>Date.now(),changed=()=>{},timeoutMs=17000}){
  let current=decision(false,'unchecked'),checkedAt=0,generation=0,owner=scope(),flight=null,started=false,prompted=false;
  const fresh=()=>clock()>=checkedAt&&clock()-checkedAt<FRESH_MS;
  const snapshot=()=>Object.freeze({...current,allowed:current.allowed&&fresh(),reason:current.allowed&&!fresh()?'unavailable':current.reason,checkedAt:checkedAt||null,started,prompted,revision:generation});
  function publish(next,at=0){current=next;checkedAt=at;changed(snapshot());}
  function invalidate(reason){generation++;flight=null;owner=scope();publish(decision(false,reason||(started?'checking':'unchecked')));}
  function reconcileScope(){if(scope()!==owner){started=false;invalidate('unchecked');}}
  function allowed(){reconcileScope();return current.allowed&&fresh();}
  function state(){reconcileScope();return snapshot();}
  async function ensure({interactive=false,force=false}={}){
   reconcileScope();if(!force&&allowed())return true;
   if(flight)return flight.promise;
   const task={generation:++generation,owner};const wasStarted=started,wasAllowed=current.allowed;started=true;
   publish(decision(false,'checking',current.required));
   const method=interactive&&(!wasStarted||!wasAllowed)?'requestAccess':'read';
   task.promise=Promise.resolve().then(async()=>{
    let timer;
    try{
     if(!plugin||typeof plugin[method]!=='function')throw Error('age_api_unavailable');
     const call=method==='requestAccess'?plugin.requestAccess({userInitiated:true}):plugin.read();
     const value=await Promise.race([Promise.resolve(call),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('age_timeout')),timeoutMs);})]);
     if(task.generation!==generation||task.owner!==scope())return false;
     publish(evaluate(value),clock());return current.allowed;
    }catch{
     if(task.generation===generation&&task.owner===scope())publish(decision(false,'unavailable',current.required));
     return false;
    }finally{clearTimeout(timer);if(flight===task)flight=null;}
   });
   flight=task;return task.promise;
  }
  function prompt(){prompted=true;changed(snapshot());}
  return Object.freeze({allowed,state,ensure,invalidate,prompt});
 }
 const exported={evaluate,create,FRESH_MS};
 if(typeof module!=='undefined'&&module.exports)module.exports=exported;
 if(!root.document)return;
 const enabled=root.Capacitor?.isNativePlatform?.()===true&&root.Capacitor?.getPlatform?.()==='android';
 let plugin=null;
 if(enabled)try{plugin=root.Capacitor.registerPlugin?.('ViralQuizAgeSignals')||root.Capacitor.Plugins?.ViralQuizAgeSignals;}catch{}
 let notice=null,privacySection=null,controller,pageActive=true,lastResume=0,resumeNeeded=false,gatePending=false,intent=null;
 const locale=()=>root.VQLocale?.get?.()||'en';
 const message=key=>root.VQNativeAgeCopy?.[locale()]?.[key]||root.VQNativeAgeCopy?.en?.[key]||'';
 const link=value=>root.VQLocale?.withLocale?.(value)||value;
 function managementOnly(){
  if(!enabled)return false;
  try{
   const url=new URL(root.location.href);
   if(url.searchParams.get('access')==='manage')return true;
   const next=new URL(url.searchParams.get('next')||'index.html',url.origin+'/');
   return next.origin===url.origin&&next.pathname==='/account-deletion.html';
  }catch{return false;}
 }
 function render(){
  if(!enabled||!root.document.body)return;
  if(new URL(root.location.href).pathname==='/privacy.html'){
   if(!privacySection){privacySection=root.document.createElement('section');privacySection.className='native-age-notice';privacySection.id='native-platform-age-privacy';(root.document.querySelector('main')||root.document.body).append(privacySection);}
   const heading=root.document.createElement('h2');heading.textContent=message('title');
   const purpose=root.document.createElement('p');purpose.textContent=message('platformPrivacy');privacySection.replaceChildren(heading,purpose);
  }
  const state=controller.state();
  if(state.allowed||(!state.started&&!state.prompted)){if(notice)notice.hidden=true;return;}
  if(!notice){
   notice=root.document.createElement('section');notice.id='native-age-notice';notice.className='native-age-notice';
   notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');notice.setAttribute('aria-labelledby','native-age-heading');notice.tabIndex=-1;
   const main=root.document.querySelector('main')||root.document.body,header=main.querySelector?.(':scope > header');
   if(header?.after)header.after(notice);else main.prepend(notice);
  }
  notice.hidden=false;notice.replaceChildren();
  const title=root.document.createElement('h2');title.id='native-age-heading';title.textContent=message('title');
  const text=root.document.createElement('p');text.textContent=message(state.reason==='unchecked'?'startCheck':state.reason);
  notice.append(title,text);
  const actions=root.document.createElement('div');actions.className='native-age-actions';
  const retry=root.document.createElement('button');retry.type='button';retry.textContent=message('check');retry.disabled=state.reason==='checking';
  retry.onclick=()=>{void ensure({interactive:true,force:true});};actions.append(retry);
  for(const [key,url] of [['openPlay','https://play.google.com/store'],['account','member-login.html?access=manage'],['privacy','privacy.html'],['deletion','account-deletion.html']]){
   const a=root.document.createElement('a');a.textContent=message(key);a.href=link(url);actions.append(a);
  }
  notice.append(actions);
  const purpose=root.document.createElement('details');purpose.className='native-age-purpose';
  const summary=root.document.createElement('summary');summary.textContent=message('whyCheck');
  const privacy=root.document.createElement('p');privacy.textContent=message('platformPrivacy');purpose.append(summary,privacy);notice.append(purpose);
 }
 function emit(){render();root.dispatchEvent(new CustomEvent('vq:native-age-state'));}
 controller=create({plugin,scope:()=>root.VQNativeSession?.identityScope??null,changed:emit});
 async function ensure(options={}){
  if(!enabled)return true;
  if(!pageActive||root.document.visibilityState==='hidden')return false;
  const ok=await controller.ensure(options);
  if(!ok&&pageActive){render();if(options.interactive===true)notice?.focus?.({preventScroll:false});}
  return ok;
 }
 function ageError(){return Object.assign(Error('native_age_required'),{nativeAge:true});}
 async function guard(options={}){
  if(enabled&&!options.interactive&&options.protectedRead){
   if(root.VQNativeSession)await root.VQNativeSession.ready;
   if(root.VQNativeSession?.identityScope==null){controller.prompt();throw ageError();}
  }
  if(enabled&&!options.interactive&&!controller.state().started){
   // Only an authenticated, intentional protected-page read may start a
   // passive query. Public/management pages never set this option.
   if(!options.protectedRead||root.VQNativeSession?.identityScope==null){controller.prompt();throw ageError();}
  }
  if(!await ensure(options))throw ageError();return enabled?controller.state().revision:0;
 }
 function assertCurrent(revision){if(enabled&&(!controller.allowed()||revision!==controller.state().revision))throw ageError();}
 function requireActivity(resume){
  if(!enabled||controller.allowed())return true;
  // One pending native request, one current user action. A later game choice
  // replaces the older continuation; background/account changes cancel both.
  intent={resume,scope:root.VQNativeSession?.identityScope??null};
  if(gatePending)return false;gatePending=true;
  void ensure({interactive:true}).then(ok=>{
   gatePending=false;const next=intent;intent=null;
   if(ok&&next&&pageActive&&controller.allowed()&&next.scope===(root.VQNativeSession?.identityScope??null))next.resume?.();
  },()=>{gatePending=false;intent=null;});return false;
 }
 function refresh(){
  if(!enabled||!pageActive||root.document.visibilityState==='hidden'||!controller.state().started)return;
  const now=Date.now();if(!resumeNeeded&&now-lastResume<1000)return;resumeNeeded=false;lastResume=now;
  void ensure({interactive:false,force:true});
 }
 root.VQNativeAge=Object.freeze({enabled,evaluate,
  allowed:()=>!enabled||controller.allowed(),
  state:()=>enabled?controller.state():Object.freeze({allowed:true,reason:'notNative',required:null,started:false,checkedAt:null}),
  ensure,guard,assertCurrent,require:requireActivity,managementOnly,message,revision:()=>enabled?controller.state().revision:0,
  accountSignIn:()=>managementOnly()?Promise.resolve(true):ensure({interactive:true}),
  error:ageError,
  recheckRequired:()=>{if(enabled){intent=null;controller.invalidate('unavailable');controller.prompt();}},
  show:()=>{if(enabled)controller.prompt();}
 });
 if(enabled){
  root.addEventListener('focus',refresh);
  root.document.addEventListener('visibilitychange',()=>{
   if(root.document.visibilityState==='hidden'){intent=null;resumeNeeded=true;controller.invalidate();return;}refresh();
  });
  root.addEventListener('vq:native-session-changed',()=>{controller.state();});
  root.addEventListener('pagehide',()=>{intent=null;pageActive=false;controller.invalidate();});
  root.addEventListener('pageshow',event=>{pageActive=true;if(event.persisted){controller.invalidate();refresh();}});
  root.document.addEventListener('DOMContentLoaded',render,{once:true});
  root.document.addEventListener('change',event=>{if(event.target?.closest?.('#locale-picker'))render();});
 }
})(typeof window!=='undefined'?window:globalThis);
