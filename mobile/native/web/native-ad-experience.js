/* Native-only, account-bound advertising. Unknown rights never mean free.
 * A purchase card and a third-party ad have independent, durable frequency caps. */
(function(root){'use strict';
 const doc=root.document,policy=root.VQAdPolicy;
 if(!doc||!policy||root.Capacitor?.isNativePlatform?.()!==true||root.Capacitor?.getPlatform?.()!=='android')return;
 let plugin;try{plugin=root.Capacitor.registerPlugin?.('ViralQuizAds')||root.Capacitor.Plugins?.ViralQuizAds;}catch{return;}
 if(!plugin)return;
 const API='https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing',PUB='sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i';
 const SESSION='vq_ad_session_v1',COUNTS='vq_ad_counts_v1',OFFER='vq_ad_offer_day_v1';
 const state={entitlement:null,readiness:null,owner:null,epoch:0,inflight:null,refreshTask:null,dialog:null,purchaseAbort:null,operation:false,billingBusy:false,
  game:false,hidden:false,sharing:false,round:null,libraryReturn:false,entry:true,entryDay:policy.day(),consent:false,homeTask:null,homeQueued:false};
 function stored(storage,key,fallback){try{const value=JSON.parse(storage.getItem(key)||'null');return value&&typeof value==='object'&&!Array.isArray(value)?value:fallback;}catch{return fallback;}}
 function durable(key){try{const raw=root.localStorage.getItem(key);if(raw===null)return {};const value=JSON.parse(raw);return value&&typeof value==='object'&&!Array.isArray(value)?value:null;}catch{return null;}}
 function put(storage,key,value){try{const raw=JSON.stringify(value);storage.setItem(key,raw);return storage.getItem(key)===raw;}catch{return false;}}
 const now=Date.now(),saved=stored(root.sessionStorage,SESSION,{});
 const time=value=>Number.isFinite(value)&&value>=0&&value<=now?value:0;
 const run={startedAt:time(saved.startedAt)||now,rounds:Number.isSafeInteger(saved.rounds)&&saved.rounds>=0?Math.min(saved.rounds,100000):0,
  lastAdAt:time(saved.lastAdAt),lastOfferAt:time(saved.lastOfferAt),opportunity:saved.opportunity===true,protectedResult:saved.protectedResult===true};
 if(now-run.startedAt>86400000){run.startedAt=now;run.rounds=0;run.opportunity=false;}
 function persist(){return put(root.sessionStorage,SESSION,run);}
 function session(){return root.VQNativeSession?.read?.()||root.VQNative?.session?.()||null;}
 function scope(){return root.VQPlayer?.identityScope||null;}
 function same(owner){const value=session();return !!owner&&value?.token===owner.token&&value?.refresh===owner.refresh;}
 function configured(){return state.readiness?.configured===true&&['test','production'].includes(state.readiness.mode);}
 // A missing ledger is a new install. A malformed ledger or a clock rollback
 // must not silently grant a new day's allowance.
 function availableSlot(){
  try{
   const today=policy.day(),raw=root.localStorage.getItem(COUNTS);
   if(raw===null)return {today,count:0};
   const saved=JSON.parse(raw),day=saved?.day;
   if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||day>today||
      new Date(day+'T00:00:00Z').toISOString().slice(0,10)!==day||
      !Number.isSafeInteger(saved.count)||saved.count<0)return null;
   const count=day===today?saved.count:0;
   return count<policy.LIMITS.daily?{today,count}:null;
  }catch{return null;}
 }
 function mayPreload(){
  return state.readiness?.firstSession===false&&policy.compatible(state.entitlement,state.readiness)&&!!availableSlot();
 }
 function busy(){return state.operation||state.billingBusy||root.VQNative?.controller?.isBusy?.()===true;}
 function visible(){return !state.hidden&&doc.visibilityState!=='hidden'&&root.navigator?.onLine!==false;}
 function atHome(){return doc.body?.dataset.nativePage==='home'&&typeof root.VQIsHome==='function'&&root.VQIsHome()&&!state.game;}
 function atBreak(){return !state.game&&(atHome()||root.VQIsSafeAdBreak?.()===true);}
 function cancelPendingPurchase(){state.purchaseAbort?.abort();state.purchaseAbort=null;}
 function close(){cancelPendingPurchase();state.dialog?.close();state.dialog=null;}
 function discard(){void Promise.resolve(plugin.discard()).catch(()=>{});}
 function suspend(){try{void Promise.resolve(plugin.suspendPresentation?.({})??plugin.discard()).catch(discard);}catch{discard();}}
 function protect({keepBreak=false,keepCache=false,keepDialog=false}={}){
  state.epoch++;state.libraryReturn=false;state.inflight?.abort();state.inflight=null;
  if(!keepBreak){run.opportunity=false;persist();}
  if(!keepDialog)close();
  if(keepCache)suspend();else discard();
 }
 function notify(){root.dispatchEvent(new CustomEvent('vq:ad-entitlement',{detail:state.entitlement?{isAdFree:state.entitlement.isAdFree,reason:state.entitlement.reason,expiresAt:state.entitlement.expiresAt}:null}));}
 function unknown(){state.entitlement=null;state.owner=null;close();discard();notify();}
 function refresh(){
  if(!configured())return Promise.resolve(null);
  const epoch=state.epoch;
  if(state.refreshTask?.epoch===epoch)return state.refreshTask.promise;
  const task={epoch,promise:null};
  task.promise=(async()=>{
   try{
    if(root.VQNativeSession)await root.VQNativeSession.ready;
    const ready=await root.VQPlayer?.ensure?.();
    if(epoch!==state.epoch)return null;
    const owner=session();if(!ready||!owner||!visible()){unknown();return null;}
    const control=new AbortController();state.inflight=control;
    const timer=setTimeout(()=>control.abort(),8000);let response,value;
    try{response=await root.fetch(API,{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:control.signal,
     headers:{apikey:PUB,'Content-Type':'application/json',Authorization:'Bearer '+owner.token},body:JSON.stringify({action:'ad_entitlement'})});value=await response.json().catch(()=>null);}
    finally{clearTimeout(timer);if(state.inflight===control)state.inflight=null;}
    if(epoch!==state.epoch||!same(owner))return null;
    state.entitlement=response.ok&&policy.valid(value)?Object.freeze(value):null;state.owner=owner;
    if(!state.entitlement||!policy.free(state.entitlement)){close();discard();}
    notify();return state.entitlement;
   }catch{if(epoch===state.epoch)unknown();return null;}
   finally{if(state.refreshTask===task)state.refreshTask=null;}
  })();state.refreshTask=task;return task.promise;
 }
 function context(place){return configured()&&visible()&&(place==='home'?atHome():atBreak())&&!state.sharing&&!busy()&&!state.dialog;}
 function guard(place='home'){return context(place)&&same(state.owner)&&policy.free(state.entitlement);}
 async function catalog(){
  const value=await root.VQNative?.controller?.load();
  const product=value?.catalog?.find(item=>item.plan==='remove_ads'&&item.productId==='general_remove_ads_google');
  return value?.active!==true&&value?.removeAdsPurchasesEnabled===true&&product&&typeof product.formattedPrice==='string'&&product.formattedPrice.trim()?product:null;
 }
 async function purchase(product){
  if(busy()||!state.dialog)return;
  const dialog=state.dialog,owner=state.owner,control=new AbortController();
  state.purchaseAbort=control;state.operation=true;dialog.setBusy(true);discard();
  try{
   const fresh=await refresh();
   if(control.signal.aborted||state.dialog!==dialog)return;
   if(!policy.free(fresh)||!same(owner)){close();return;}
   const value=await root.VQNative.controller.purchase(product.productId,{signal:control.signal});
   if(value?.responseCode===0){close();return;}
   if(!control.signal.aborted&&state.dialog===dialog)dialog.setStatus(root.VQAdCopy.text(value?.responseCode===1?'cancelled':'unavailable'));
  }catch{if(!control.signal.aborted&&state.dialog===dialog)dialog.setStatus(root.VQAdCopy.text('unavailable'));}
  finally{if(state.purchaseAbort===control)state.purchaseAbort=null;state.operation=false;if(state.dialog===dialog)dialog.setBusy(false);}
 }
 async function restore(){
  if(busy())return;state.operation=true;state.dialog?.setBusy(true);discard();
  try{await root.VQNative.controller.restore();await refresh();if(policy.free(state.entitlement))state.dialog?.setStatus(root.VQAdCopy.text('checked'));}
  catch{state.dialog?.setStatus(root.VQAdCopy.text('restoreFailed'));}
  finally{state.operation=false;state.dialog?.setBusy(false);}
 }
 async function maybeOffer(){
  if(!state.entry||!guard()||!root.VQAdOffer)return;
  const epoch=state.epoch,identity=scope();if(typeof identity!=='string'||!identity)return;
  const prior=durable(OFFER);if(!prior)return;
  if(prior[identity]===policy.day()){state.entry=false;return;}
  let product;try{product=await catalog();}catch{return;}
  if(epoch!==state.epoch||!guard()||scope()!==identity)return;
  // Another document can record a display while the store price is loading.
  // Recheck immediately before reserving, and keep its other account entries.
  const latest=durable(OFFER);if(!latest)return;
  if(latest[identity]===policy.day()){state.entry=false;return;}
  if(!policy.offer({entitlement:state.entitlement,readiness:state.readiness,atHome:atHome(),visible:visible(),busy:busy(),shownDay:latest[identity],priceReady:!!product}))return;
  // Count a display, even if the player simply closes it. Broken storage
  // suppresses promotions instead of showing the card on every navigation.
  const today=policy.day(),recent=Object.fromEntries(Object.entries(latest).filter(([,value])=>value===today));recent[identity]=today;
  run.lastOfferAt=Date.now();run.opportunity=false;
  if(!persist()||!put(root.localStorage,OFFER,recent))return;
  state.entry=false;discard();
  state.dialog=root.VQAdOffer.open({formattedPrice:product.formattedPrice,onPurchase:()=>purchase(product),onRestore:()=>restore(),onClose:()=>{cancelPendingPurchase();state.dialog=null;}});
 }
 function mountPrivacy(){
  const account=doc.getElementById('native-account-help')||doc.getElementById('native-account-tools');if(!account)return;
  let button=doc.getElementById('native-ad-privacy');
  if(!button){button=doc.createElement('button');button.id='native-ad-privacy';button.type='button';button.className='secondary';button.onclick=()=>void privacy();account.append(button);}
  button.textContent=root.VQAdCopy.text('privacy');button.hidden=!configured();
 }
 async function prepare(place='home'){
  if(!guard(place)||state.consent||!mayPreload())return;
  const epoch=state.epoch;state.consent=true;
  try{
   const value=await plugin.requestConsent({entitlement:state.entitlement,allowForm:place==='home'});
   if(epoch!==state.epoch||!guard(place))return;
   state.readiness={...state.readiness,...value};mountPrivacy();
   if(value?.consentReady===true&&mayPreload())await plugin.loadInterstitial({entitlement:state.entitlement});
  }catch{/* Gameplay never waits for an advertising service. */}
  finally{state.consent=false;}
 }
 async function warmAfterRound(){
  const epoch=state.epoch;
  if(state.game||busy()||!visible()||state.readiness?.consentReady!==true||!availableSlot())return;
  await refresh();
  if(epoch!==state.epoch||state.game||busy()||!visible()||!policy.free(state.entitlement)||!same(state.owner)||!mayPreload())return;
  try{await plugin.loadInterstitial({entitlement:state.entitlement});}catch{}
 }
 async function betweenRounds(explicitReturn=false){
  if(!run.opportunity||!context('break'))return;
  // A direct library visit can outlast the last rights check without ever
  // reaching home. Only an explicit return may renew that expired lease here.
  const library=explicitReturn&&state.libraryReturn&&root.VQIsSafeAdBreak?.()===true;
  if(!library&&!guard('break'))return;
  const epoch=state.epoch;run.opportunity=false;if(!persist())return;
  await refresh();if(epoch!==state.epoch||!guard('break'))return;
  let current;try{current=await plugin.readiness();}catch{return;}
  if(epoch!==state.epoch||!guard('break')||current?.configured!==true)return;
  state.readiness=current;
  const slot=availableSlot();if(!slot)return;const {today,count}=slot;
  if(!policy.interstitial({entitlement:state.entitlement,readiness:state.readiness,safeBreak:atBreak(),visible:visible(),busy:busy(),
   completedRounds:run.rounds,startedAt:run.startedAt,lastAdAt:run.lastAdAt,lastOfferAt:run.lastOfferAt,dailyCount:count,dailyDate:today,
   protectedResult:run.protectedResult}))return;
  // This return is consumed. A silent refresh can warm a future break only.
  if(current.consentReady!==true){
   if(library&&current.consentReady===false&&current.interstitialReady===false)void prepare('break');
   return;
  }
  if(current.interstitialReady!==true)return;
  // Reserve before presentation. If storage is unavailable, skip. On a crash
  // this may under-serve an ad; it cannot exceed the daily allowance.
  if(!put(root.localStorage,COUNTS,{day:today,count:count+1}))return;
  state.operation=true;
  try{
   const result=await plugin.showInterstitial({entitlement:state.entitlement,placement:'between_rounds',roundCompleted:true});
   if(result?.state==='shown'){run.rounds=0;run.lastAdAt=Date.now();persist();}
   else put(root.localStorage,COUNTS,{day:today,count});
  }catch{/* Keep the reserved count when the outcome is uncertain. */}
  finally{state.operation=false;}
 }
 async function home(){
  if(!configured()||!visible()||!atHome()||busy())return;
  if(state.homeTask){if(state.homeTask.epoch!==state.epoch)state.homeQueued=true;return;}
  const task={epoch:state.epoch},epoch=task.epoch;state.homeTask=task;
  try{await refresh();if(epoch!==state.epoch||!guard())return;await maybeOffer();if(epoch!==state.epoch||!guard())return;await betweenRounds();if(guard())void prepare();}
  finally{
   if(state.homeTask===task)state.homeTask=null;
   // Login/restore completion can request a replacement before the invalidated
   // task settles. Coalesce those events without retrying an unchanged failure.
   if(state.homeQueued){state.homeQueued=false;void home();}
  }
 }
 function onGame(event){
  const value=event.detail;if(value?.type==='start'){
   state.game=true;state.sharing=false;state.entry=false;state.round=value.id;protect({keepCache:true});
  }else if(value?.type==='finish'){
   state.game=false;
   if(value.completed===true&&value.id===state.round&&value.surface!=='premium_library'){
    run.rounds=Math.min(run.rounds+1,100000);run.protectedResult=value.perfect===true;run.opportunity=true;persist();
    state.libraryReturn=value.surface==='free_library'&&!run.protectedResult;
    if(!run.protectedResult)void warmAfterRound();
   }
   state.round=null;
  }
 }
 async function privacy(){
  if(busy()||!visible()||!configured())return;
  protect();state.operation=true;
  try{if(visible()){const result=await plugin.privacyOptions({});state.readiness={...state.readiness,...result};mountPrivacy();return result;}}
  catch{return {state:'skipped',reason:'privacy_unavailable'};}finally{state.operation=false;}
 }
 function onVisibility(){
  state.hidden=doc.visibilityState==='hidden';protect();if(state.hidden)return;
  if(atHome()&&!state.sharing&&!busy()){
   // A warm app reopening counts as a new daily entry only while at home.
   // Resuming an unfinished round never schedules a sales card for its result.
   const today=policy.day();if(state.entryDay!==today){state.entryDay=today;state.entry=true;}
   void home();
  }else void refresh();
 }
 root.VQNativeAds=Object.freeze({refresh,protect,home,privacy,read:()=>state.entitlement});
 root.addEventListener('vq:game-state',onGame);
 root.addEventListener('vq:home',()=>{state.sharing=false;void home();});
 root.addEventListener('vq:between-rounds',()=>{state.sharing=false;void betweenRounds(true);});
 root.addEventListener('vq:share-open',()=>{state.sharing=true;state.entry=false;protect();});
 root.addEventListener('vq:achievement',()=>{run.protectedResult=true;protect();});
 root.addEventListener('vq:native-session-changed',()=>{protect();unknown();state.billingBusy=false;run.rounds=0;persist();if(atHome())void home();});
 root.addEventListener('vq:native-billing-activity',event=>{
  state.billingBusy=event.detail?.busy===true;
  if(state.billingBusy)protect({keepDialog:state.operation});
  else if(state.entry&&atHome()&&!state.operation)void home();else void refresh();
 });
 root.addEventListener('vq:native-purchase-checked',()=>{protect({keepDialog:state.operation});void refresh();});
 root.addEventListener('offline',()=>{protect();unknown();});
 doc.addEventListener('visibilitychange',onVisibility);
 root.addEventListener('pageshow',event=>{if(event.persisted)onVisibility();});
 root.addEventListener('pagehide',()=>{state.hidden=true;protect({keepBreak:true,keepCache:true});});
 doc.addEventListener('click',event=>{
  const link=event.target.closest?.('a[href]');
  if(link&&/member-login|plans|premium|privacy|password/.test(link.getAttribute('href')||''))protect();
  // Cancel at selection, before the next category's asynchronous download.
  else if(state.libraryReturn&&event.target.closest?.('button,a[href]')&&!event.target.closest?.('#return'))protect({keepCache:true});
 },true);
 async function boot(){
  try{state.readiness=await plugin.readiness();}catch{return;}
  if(!configured())return;persist();mountPrivacy();
  if(atHome())void home();else void refresh();
 }
 if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',()=>void boot(),{once:true});else void boot();
})(typeof window!=='undefined'?window:globalThis);
