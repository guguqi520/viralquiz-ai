/* Member presentation only. The Premium and training endpoints still authorize
 * every protected read. No purchase callback, URL or cached flag grants access. */
(function(root){'use strict';
 const API='https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/general-premium-game';
 const PUB='sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i',STORE='viralquiz_auth_tab_session';
 const MAX_AGE=60000,POLL=30000,TIMEOUT=12000;
 const doc=root.document;
 const shared=root.Capacitor?.getPlatform?.()==='android'&&root.Capacitor?.isNativePlatform?.()===true;
 const CACHE='vq_android_member_presentation_v1',SHARED_AGE=300000;
 function cacheRevision(){return shared?root.VQNativeSession?.presentationRevision:null;}
 function forgetCache(){if(shared)try{root.sessionStorage.removeItem(CACHE);}catch{}}
 function loadCache(){try{const rev=cacheRevision(),v=JSON.parse(root.sessionStorage.getItem(CACHE)||'null');if(rev&&v?.revision===rev&&['active','free'].includes(v.status)&&Number.isFinite(v.at)&&Date.now()>=v.at&&Date.now()-v.at<SHARED_AGE)return v;}catch{}return null;}
 function saveCache(next){const rev=cacheRevision();if(!rev)return;try{root.sessionStorage.setItem(CACHE,JSON.stringify({revision:rev,status:next,at:checkedAt}));}catch{}}
 const maxAge=shared?SHARED_AGE:MAX_AGE;
 let status='checking',owner=null,checkedAt=0,generation=0,inFlight=null,queued=false,pageActive=true;
 const same=(a,b)=>!!a&&!!b&&a.token===b.token&&a.refresh===b.refresh;
 const view=()=>Object.freeze({status});
 function session(){
  try{
   const value=root.VQNativeSession?root.VQNativeSession.read():root.VQNative?.session?.()??JSON.parse(root.sessionStorage?.getItem(STORE)||'null');
   return value&&typeof value.token==='string'&&value.token&&typeof value.refresh==='string'&&value.refresh?
    {token:value.token,refresh:value.refresh}:null;
  }catch{return null;}
 }
 function publish(next){
  if(status===next)return;
  status=next;
  if(typeof root.CustomEvent==='function')root.dispatchEvent?.(new root.CustomEvent('vq:member-state',{detail:view()}));
 }
 function visible(){return pageActive&&doc?.visibilityState!=='hidden';}
 function invalidate(next,keepFresh=false){
  generation++;inFlight?.control?.abort();
  if(keepFresh&&status==='active'&&same(owner,session())&&Date.now()-checkedAt<maxAge)return;
  owner=null;checkedAt=0;publish(next);
 }
 function schedule(){
  if(queued)return;queued=true;
  Promise.resolve().then(()=>{queued=false;if(visible())void refresh();});
 }
 function read(){
  if(owner&&!same(owner,session())){invalidate(session()?'checking':'signed-out');schedule();}
  else if((status==='active'||(shared&&status==='free'))&&Date.now()-checkedAt>=maxAge){invalidate('checking');schedule();}
  return view();
 }
 function current(task){
  if(task.generation!==generation)return false;
  if(task.expected&&!same(task.expected,session())){
   invalidate(session()?'checking':'signed-out');schedule();return false;
  }
  return true;
 }
 async function request(task){
  const control=new AbortController(),timer=setTimeout(()=>control.abort(),TIMEOUT);task.control=control;
  try{
   const response=await root.fetch(shared?API.replace('general-premium-game','google-play-billing'):API,{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:control.signal,
    headers:{apikey:PUB,'Content-Type':'application/json',Authorization:'Bearer '+task.expected.token},
    // Android account management reads shared entitlement metadata only.
    // The context's active field uses live_general_entitlement_check_v1.
    body:JSON.stringify(shared?{action:'context'}:{action:'list',locale:'en'})});
   const data=await response.json().catch(()=>null);
   return {response,data};
  }finally{clearTimeout(timer);if(task.control===control)task.control=null;}
 }
 async function renew(task){
  // The account page owns its authGeneration and token mirror. Use its existing
  // single-flight refresh; Android's other pages share the encrypted adapter.
  if(doc?.getElementById?.('account')&&typeof root.renewSession==='function')await root.renewSession();
  else if(root.VQNativeSession)await root.VQNativeSession.refresh(task.expected);
  else if(typeof root.renewMemberSession==='function')await root.renewMemberSession();
  // Training owns a private refresh coordinator. Its own protected reads will
  // renew that tab; a neutral state is safer than racing another refresh here.
  else if(root.VQTrainingAPI)throw Error('session_unavailable');
  // iOS keeps tab-scoped auth. Reuse the existing player account coordinator;
  // this controller never starts a competing refresh-token request of its own.
  else if(typeof root.VQPlayer?.ensure==='function')await root.VQPlayer.ensure();
  else throw Error('session_unavailable');
 }
 async function run(task){
  // Once a terminal result is being published this run can no longer drain
  // progress. A receipt event from that publication (or the next microtask)
  // must start a new read, even before this promise's finally clears inFlight.
  function complete(next){task.acceptingProgress=false;if(shared){if(['active','free'].includes(next))saveCache(next);else if(next!=='checking')forgetCache();}publish(next);}
  try{
   if(root.VQNativeSession)await root.VQNativeSession.ready;
   if(!current(task))return;
   const expected=session();
   if(!expected){owner=null;checkedAt=0;complete('signed-out');return;}
   // Account restore verifies its user and owns any initial token renewal.
   // native-login asks us to refresh as soon as that account becomes visible.
   const account=doc?.getElementById?.('account');
   if(account?.classList.contains('hidden')){task.waitingForAccount=true;owner=expected;checkedAt=0;complete('checking');return;}
   if(root.navigator?.onLine===false){complete('unavailable');return;}
   const cached=shared&&!task.purchaseRefresh&&!task.force?loadCache():null;
   if(cached){owner=expected;checkedAt=cached.at;task.fromCache=true;task.acceptingProgress=false;publish(cached.status);return;}
   const keep=(status==='active'||(shared&&status==='free'))&&same(owner,expected)&&Date.now()-checkedAt<maxAge;
   task.expected=expected;owner=expected;if(!keep)publish('checking');
   let result;
   do{
    task.recheck=false;let failure;
    try{
     result=await request(task);
     if(!current(task))return;
     if(result.response.status===401){
      await renew(task);
      if(task.generation!==generation)return;
      const next=session();
      if(!next){owner=null;checkedAt=0;complete('signed-out');return;}
      // Token rotation is not a membership signal. Only the following fresh
      // protected server read can establish active presentation for this session.
      if(!same(task.expected,next)){task.expected=next;owner=next;checkedAt=0;publish('checking');}
      result=await request(task);
      if(!current(task))return;
     }
    }catch(error){failure=error;}
    if(!current(task))return;
    // Later receipt progress requires a read begun after that progress, but
    // must not repeatedly abort an otherwise healthy membership request.
    if(task.recheck)continue;
    if(failure)throw failure;
   }while(task.recheck);
   const {response,data}=result;
   if(shared&&response.ok===true&&data?.ok===true&&typeof data.active==='boolean'){checkedAt=Date.now();complete(data.active?'active':'free');}
   else if(!shared&&response.ok===true&&data?.ok===true){checkedAt=Date.now();complete('active');}
   else if(!shared&&response.status===403&&data?.ok===false&&data.reason==='entitlement_not_available'){
    checkedAt=Date.now();complete('free');
   }else{checkedAt=0;complete('unavailable');}
  }catch{
   if(!current(task))return;
   checkedAt=0;complete(!task.expected||session()?'unavailable':'signed-out');
  }finally{task.acceptingProgress=false;}
 }
 function refresh(purchaseRefresh=false,force=false){
  read();
  if(!visible())return Promise.resolve(view());
  if(inFlight?.generation===generation){
   const task=inFlight;
   // Account restoration may reveal its panel after this run returned
   // checking, while its promise is still awaiting finally cleanup. That
   // visibility notification must not reuse the completed hidden check.
   const account=doc?.getElementById?.('account');
   if(task.waitingForAccount&&account&&!account.classList.contains('hidden'))
    return task.promise.then(()=>refresh(task.purchaseRefresh||purchaseRefresh,task.force||force));
   if(force){
    // A manual check may arrive while the native vault is loading or just
    // after a cache hit was published. Neither path may return that cache as
    // the result of an authoritative refresh.
    task.force=true;
    if(task.fromCache)return task.promise.then(()=>refresh(false,true));
   }
   return task.promise;
  }
  const task={generation,expected:null,control:null,promise:null,purchaseRefresh,force,fromCache:false,waitingForAccount:false,recheck:false,acceptingProgress:true};
  task.promise=Promise.resolve().then(()=>run(task)).then(()=>{
   // A native token rotation may have already started the replacement read.
   // Let an explicit refresh wait for that read rather than return stale state.
   if(task.generation!==generation&&inFlight&&inFlight!==task)return inFlight.promise;
   return view();
  }).finally(()=>{if(inFlight===task)inFlight=null;});
  inFlight=task;return task.promise;
 }
 function fresh(){forgetCache();invalidate(session()?'checking':'signed-out',true);if(visible())void refresh(false,true);}
 function purchaseProgress(){
  forgetCache();
  if(inFlight?.generation===generation&&inFlight.purchaseRefresh&&inFlight.acceptingProgress){inFlight.recheck=true;return;}
  // The first event must discard any request that began before the purchase.
  // Subsequent same-generation progress is drained by that check, not restarted.
  invalidate(session()?'checking':'signed-out',true);if(visible())void refresh(true);
 }
 root.VQNativeMemberState=Object.freeze({read,refresh,refreshAuthoritative:()=>refresh(false,true)});
 root.addEventListener?.('vq:native-session-changed',event=>{
  const cleared=event.detail?.reason==='cleared';
  if(cleared||event.detail?.reason==='saved')forgetCache();
  invalidate(cleared?'signed-out':'checking');
  if(!cleared)schedule();
 });
 // These events only request verification; their payload is deliberately ignored.
 root.addEventListener?.('vq:native-purchase-checked',purchaseProgress);
 root.addEventListener?.('vq:native-purchase-result',purchaseProgress);
 root.addEventListener?.('focus',()=>{if(visible())void refresh();});
 root.addEventListener?.('online',fresh);
 root.addEventListener?.('offline',()=>{forgetCache();invalidate(session()?'unavailable':'signed-out');});
 root.addEventListener?.('pagehide',()=>{pageActive=false;invalidate('checking');});
 root.addEventListener?.('pageshow',event=>{pageActive=true;if(event.persisted)invalidate('checking');void refresh();});
 let wasHidden=doc?.visibilityState==='hidden';
 doc?.addEventListener?.('visibilitychange',()=>{
  if(doc.visibilityState==='hidden'){wasHidden=true;invalidate('checking');return;}
  if(wasHidden){wasHidden=false;invalidate('checking');void refresh();}
 });
 root.setInterval?.(()=>{if(visible())void refresh(false,shared);},shared?SHARED_AGE:POLL);
 if(doc?.readyState==='loading')doc.addEventListener('DOMContentLoaded',()=>{void refresh();},{once:true});
 else void refresh();
})(typeof window!=='undefined'?window:globalThis);
