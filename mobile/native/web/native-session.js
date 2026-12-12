/* Android account persistence. Passwords and membership never enter this store.
 * The website and iOS keep their existing tab-scoped session implementation. */
(function(root){'use strict';
 if(root.Capacitor?.getPlatform?.()!=='android'||!root.Capacitor?.isNativePlatform?.())return;
 const KEY='viralquiz_auth_tab_session',API='https://trfnodkchvztuomvvtkm.supabase.co';
 const PUB='sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i';
 let plugin;try{plugin=root.Capacitor.registerPlugin?.('ViralQuizSession')||root.Capacitor.Plugins?.ViralQuizSession;}catch{}
 let current=null,revision=null,loaded=false,loading=null,queue=Promise.resolve(),epoch=0,renewing=null,identityScope=0;
 const fail=(reason,status=0)=>Object.assign(Error(reason),{status});
 const valid=value=>value&&typeof value.token==='string'&&value.token.length<=16384&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value.token)&&
  typeof value.refresh==='string'&&value.refresh.length>=10&&value.refresh.length<=16384&&!/[\x00-\x20\x7f]/.test(value.refresh);
 const same=(a,b)=>!!a&&!!b&&a.token===b.token&&a.refresh===b.refresh;
 const read=()=>loaded&&current?{...current}:null;
 // Presentation consumers receive lifecycle signals only, never credentials.
 function changed(reason){if(typeof root.CustomEvent==='function')root.dispatchEvent?.(new root.CustomEvent('vq:native-session-changed',{detail:{reason}}));}
 const conflict=error=>error?.message==='session_conflict'||error?.code==='session_conflict';
 function forgetTab(){try{root.sessionStorage.removeItem(KEY);}catch{}}
 function serial(task){const result=queue.then(task,task);queue=result.catch(()=>{});return result;}
 function accept(value,serialEpoch){
  if(!value||typeof value.revision!=='string'||!value.revision||value.revision.length>128||
     (value.session!==null&&!valid(value.session)))throw fail('session_storage_unavailable');
  if(serialEpoch!==epoch)return;
  revision=value.revision;current=value.session?{token:value.session.token,refresh:value.session.refresh}:null;loaded=true;forgetTab();changed('loaded');
 }
 async function reloadAfterConflict(){
  const serialEpoch=++epoch;identityScope++;current=null;loaded=false;revision=null;changed('invalidated');
  try{accept(await plugin.load(),serialEpoch);}catch{throw fail('session_storage_unavailable');}
  throw fail('session_changed',401);
 }
 function ready(){
  if(loaded)return Promise.resolve();
  if(loading)return loading.then(()=>loaded?undefined:ready());
  const serialEpoch=epoch;
  const operation=serial(async()=>{
   if(!plugin?.load)throw fail('session_storage_unavailable');
   // Never promote a stale WebView copy if the encrypted store cannot load.
   try{accept(await plugin.load(),serialEpoch);}catch{throw fail('session_storage_unavailable');}
  });
  loading=operation;
  operation.then(()=>{if(loading===operation)loading=null;},()=>{if(loading===operation)loading=null;});
  return operation.then(()=>loaded?undefined:ready());
 }
 async function persist(value,expected,preserveScope){
  if(!valid(value))throw fail('invalid_session');
  const serialEpoch=epoch;
  await ready();
  return serial(async()=>{
   if(serialEpoch!==epoch||(expected?!same(expected,current):current!==null))throw fail('session_changed',401);
   let result;
   try{result=await plugin.save({token:value.token,refresh:value.refresh,expectedRevision:revision});}
   catch(error){if(conflict(error))return reloadAfterConflict();throw fail('session_storage_unavailable');}
   if(serialEpoch!==epoch)throw fail('session_changed',401);
   if(typeof result?.revision!=='string'||!result.revision)throw fail('session_storage_unavailable');
   if(!preserveScope)identityScope++;
   current={token:value.token,refresh:value.refresh};revision=result.revision;loaded=true;forgetTab();changed('saved');
   return read();
  });
 }
 function save(value,expected=read()){return persist(value,expected,false);}
 function clear(){
  const serialEpoch=++epoch;identityScope++;current=null;forgetTab();changed('cleared');
  return serial(async()=>{
   let result;try{result=await plugin.clear();}catch{loaded=false;throw fail('session_storage_unavailable');}
   if(typeof result?.revision!=='string'||!result.revision){loaded=false;throw fail('session_storage_unavailable');}
   if(serialEpoch===epoch){revision=result.revision;current=null;loaded=true;}
  });
 }
 async function clearIf(expected){
  const serialEpoch=epoch;await ready();
  return serial(async()=>{
   if(serialEpoch!==epoch||!same(expected,current))return false;
   let result;
   try{result=await plugin.clear({expectedRevision:revision});}
   catch(error){if(conflict(error))return reloadAfterConflict();throw fail('session_storage_unavailable');}
   if(serialEpoch!==epoch)return false;
   if(typeof result?.revision!=='string'||!result.revision)throw fail('session_storage_unavailable');
   epoch++;identityScope++;current=null;revision=result.revision;loaded=true;forgetTab();changed('cleared');return true;
  });
 }
 async function refresh(expected){
  await ready();
  const previous=expected||read();
  if(!previous||!same(previous,current))throw fail('session_changed',401);
  if(renewing&&same(renewing.previous,previous))return renewing.promise;
  const serialEpoch=epoch,control=new AbortController(),timer=setTimeout(()=>control.abort(),12000);
  const operation=(async()=>{
   try{
    const response=await root.fetch(API+'/auth/v1/token?grant_type=refresh_token',{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:control.signal,
     headers:{apikey:PUB,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:previous.refresh})});
    const data=await response.json().catch(()=>null);
    if(serialEpoch!==epoch||!same(previous,current))throw fail('session_changed',401);
    if(!response.ok){
     // An offline device, timeout, rate limit or service outage is not a logout.
     if([400,401,403].includes(response.status)&&!await clearIf(previous))throw fail('session_changed',401);
     throw fail([400,401,403].includes(response.status)?'login_required':'session_unavailable',response.status);
    }
    const next={token:data?.access_token,refresh:data?.refresh_token};
    if(!valid(next))throw fail('session_unavailable');
    // Only a verified refresh of this exact saved session preserves the
    // in-memory identity scope. Public save cannot request that exception.
    await persist(next,previous,true);return next.token;
   }finally{clearTimeout(timer);}
  })();
  const task={previous,promise:operation};renewing=task;
  operation.then(()=>{if(renewing===task)renewing=null;},()=>{if(renewing===task)renewing=null;});
  return operation;
 }
 root.VQNativeSession=Object.freeze({get ready(){return ready();},get identityScope(){return loaded&&current?identityScope:null;},get presentationRevision(){return loaded&&current?revision:null;},read,save,clear,clearIf,refresh});
 function resume(){
  // A retained document must not reuse its mirror after another page signed
  // out or changed accounts. This listener loads before consumer handlers.
  epoch++;identityScope++;current=null;loaded=false;revision=null;loading=null;changed('invalidated');
  void ready().catch(()=>{});
 }
 root.addEventListener?.('pageshow',event=>{if(event.persisted)resume();});
 let wasHidden=root.document?.visibilityState==='hidden';
 root.document?.addEventListener?.('visibilitychange',()=>{
  if(root.document.visibilityState==='hidden'){wasHidden=true;return;}
  if(wasHidden){wasHidden=false;resume();}
 });
 void ready().catch(()=>{});
})(typeof window!=='undefined'?window:globalThis);
