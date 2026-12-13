/* Native-store checks only. No remote code, background scheduler or automatic install. */
(function(root){'use strict';
 const CHECK_INTERVAL=5*60*1000,FAILURE_INTERVAL=60*1000,DISMISS_INTERVAL=24*60*60*1000;
 const PREFIX='vq.app-updates.v1.';
 const states=new Set(['up_to_date','available','downloading','downloaded','installing','unavailable','failed']);
 const progressStates=new Set(['downloading','downloaded','installing']);
 const version=value=>typeof value==='string'&&value.length>0&&value.length<=64&&!/[\u0000-\u001f\u007f]/.test(value)?value:null;
 const integer=value=>Number.isSafeInteger(value)&&value>=0;
 function normalize(value,platform){
  if(!value||value.platform!==platform||!states.has(value.state)||!version(value.currentVersion)||!integer(value.currentBuild)||
     typeof value.flexibleAllowed!=='boolean'||typeof value.storeOnly!=='boolean')return null;
  if((platform==='android'&&value.storeOnly)||(platform==='ios'&&(!value.storeOnly||value.flexibleAllowed)))return null;
  const result={platform,currentVersion:value.currentVersion,currentBuild:value.currentBuild,state:value.state,
   flexibleAllowed:value.flexibleAllowed,storeOnly:value.storeOnly};
  if(integer(value.latestBuild))result.latestBuild=value.latestBuild;
  if(version(value.latestVersion))result.latestVersion=value.latestVersion;
  if(value.state==='available'||progressStates.has(value.state)){
   if(!result.latestVersion&&!result.latestBuild)return null;
   if(result.latestBuild!==undefined&&result.latestBuild<=result.currentBuild)return null;
   if(platform==='ios'&&(!result.storeOnly||result.flexibleAllowed||value.state!=='available'||result.latestVersion===result.currentVersion))return null;
   if(value.state==='available'&&!result.flexibleAllowed&&!result.storeOnly)result.state='unavailable';
  }
  if(integer(value.bytesDownloaded)&&integer(value.totalBytes)&&value.totalBytes>0&&value.bytesDownloaded<=value.totalBytes){
   result.bytesDownloaded=value.bytesDownloaded;result.totalBytes=value.totalBytes;
  }
  if(value.cancelled===true&&platform==='android'&&result.state==='available')result.cancelled=true;
  if(value.storeOpened===true&&platform==='ios'&&result.state==='available')result.storeOpened=true;
  return result;
 }
 function versionKey(value){
  return value&&(value.latestBuild||value.latestVersion)?value.platform+':'+value.currentBuild+':'+
   (value.latestBuild?'build:'+value.latestBuild:'version:'+value.latestVersion):null;
 }
 function createController(options){
  const platform=options.platform,plugin=options.plugin,clock=options.now||Date.now;
  const setTimer=options.setTimeout||setTimeout,clearTimer=options.clearTimeout||clearTimeout;
  const local=options.localStorage,session=options.sessionStorage,online=options.online||(()=>true);
  const key=name=>PREFIX+platform+'.'+name;
  const listeners=new Set();
  let destroyed=false,paused=false,generation=0,revision=0,pending=null,listenerHandle=null,listening=false,listenerGeneration=0;
  let snapshot=null,verified=false,notice=null,manualVisible=false,automatic=true,nextCheck=0,lastRecovery=0,activity=null;
  function get(storage,name){try{return storage?.getItem(key(name));}catch{return null;}}
  function put(storage,name,value){try{if(value===null)storage?.removeItem(key(name));else storage?.setItem(key(name),value);}catch{/* Private mode still permits this page to work. */}}
  function object(storage,name){try{const value=get(storage,name);return value&&value.length<=2048?JSON.parse(value):null;}catch{return null;}}
  automatic=get(local,'automatic')!=='off';
  const cache=object(session,'cache');
  if(cache&&Number.isFinite(cache.savedAt)&&cache.savedAt<=clock()&&clock()-cache.savedAt<DISMISS_INTERVAL){
   snapshot=normalize(cache.snapshot,platform);
   if(Number.isFinite(cache.nextCheck)&&cache.nextCheck>=clock()&&cache.nextCheck<=clock()+CHECK_INTERVAL)nextCheck=cache.nextCheck;
  }
  const savedActivity=object(local,'activity');
  if(savedActivity&&typeof savedActivity.key==='string'&&savedActivity.key.length<=180&&Number.isFinite(savedActivity.startedAt)&&
     savedActivity.startedAt<=clock()&&clock()-savedActivity.startedAt<7*DISMISS_INTERVAL)activity=savedActivity;
  function cacheState(){put(session,'cache',JSON.stringify({savedAt:clock(),nextCheck,snapshot}));}
  function setActivity(value){activity=value;put(local,'activity',value?JSON.stringify(value):null);}
  function dismissed(){
   const item=object(local,'dismissed');
   return !!(item&&item.key===versionKey(snapshot)&&Number.isFinite(item.until)&&item.until>clock()&&item.until<=clock()+DISMISS_INTERVAL);
  }
  function view(){
   const state=snapshot?.state||'idle',active=!!activity||progressStates.has(state);
   const eligible=(automatic||manualVisible||active)&&['available','downloading','downloaded','installing'].includes(state)&&
    !(notice==='unavailable'&&state==='available');
   let action=null;
   if(state==='available')action=snapshot.storeOnly?'store':'update';
   if(state==='downloaded'&&verified&&platform==='android')action='restart';
   let status=notice||(!automatic&&!manualVisible&&!active?'automaticOff':state);
   if(pending)status=pending.method==='check'?(state==='downloaded'?'restoring':'checking'):'requesting';
   return Object.freeze({automatic,state,status,snapshot:snapshot?Object.freeze({...snapshot}):null,verified,
    busy:!!pending,action,showBanner:eligible&&(manualVisible||!dismissed()),active});
  }
  function emit(){if(destroyed||paused)return;const value=view();for(const fn of listeners)try{fn(value);}catch{/* Presentation must not affect the game. */}}
  function apply(value,fromResult=false){
   // A completed interaction belongs to the version which opened it. Late
   // events cannot dismiss a newer offer or erase an already downloaded build.
   if((value.cancelled||value.storeOpened)&&!fromResult&&versionKey(value)!==versionKey(snapshot))return;
   if(snapshot&&(value.currentBuild<snapshot.currentBuild||
      (value.currentBuild===snapshot.currentBuild&&value.latestBuild&&snapshot.latestBuild&&value.latestBuild<snapshot.latestBuild)))return;
   // An older promise/event may not move the same downloaded package backwards.
   const rank={downloading:1,downloaded:2,installing:3};
   if(verified&&!value.cancelled&&versionKey(value)===versionKey(snapshot)&&rank[snapshot?.state]&&
      (value.state==='available'||(rank[value.state]&&rank[value.state]<rank[snapshot.state])))return;
   snapshot=value;verified=true;revision++;notice=value.state==='failed'?(pending?.method==='check'?'unavailable':'failed'):null;
   if(progressStates.has(value.state))setActivity(activity||{key:versionKey(value),startedAt:clock()});
   if(value.state==='up_to_date'||value.state==='unavailable')setActivity(null);
   if(value.cancelled){setActivity(null);hideForDay();notice='cancelled';}
   if(value.storeOpened){setActivity(null);hideForDay();notice='storeOpened';}
   cacheState();
  }
  function hideForDay(){
   const target=versionKey(snapshot);if(target)put(local,'dismissed',JSON.stringify({key:target,until:clock()+DISMISS_INTERVAL}));
   manualVisible=false;
  }
  async function invoke(method,manual){
   if(destroyed||paused)return view();
   if(pending){if(manual&&pending.method==='check')pending.manual=true;return pending.promise;}
   const token=++generation,before=revision;
   let cancel,timer;
   const interrupted=new Promise(resolve=>{cancel=()=>resolve({interrupted:true});});
   const op={method,manual,cancel,promise:null};pending=op;
   if(method==='check'){nextCheck=clock()+FAILURE_INTERVAL;cacheState();}
   notice=null;emit();
   op.promise=(async()=>{
    try{
     if(!plugin||typeof plugin[method]!=='function'||(method==='check'&&!online()))throw Error('unavailable');
     // Reading store availability is bounded separately from the user's time
     // in the Play consent screen. Neither timeout starts another native flow.
     const timeoutMs=method==='check'?(options.checkTimeoutMs||options.timeoutMs||12000):(options.interactiveTimeoutMs||120000);
     const timeout=new Promise((_,reject)=>{timer=setTimer(()=>reject(Error('unavailable')),timeoutMs);});
     const result=await Promise.race([Promise.resolve().then(()=>{
      if(destroyed||paused||generation!==token||(method==='check'&&!op.manual&&!automatic&&!activity))return {interrupted:true};
      return plugin[method](method==='check'?{force:op.manual===true}:{});
     }),timeout,interrupted]);
     if(destroyed||paused||generation!==token||result?.interrupted)return view();
     if(method==='check'&&!op.manual&&!automatic&&!activity)return view();
     const value=normalize(result,platform);if(!value)throw Error('unavailable');
     if(revision===before){
      apply(value,true);
     }
     if(method==='check')nextCheck=clock()+(['unavailable','failed'].includes(value.state)?FAILURE_INTERVAL:CHECK_INTERVAL);
     cacheState();
    }catch{
     if(!destroyed&&!paused&&generation===token){
      if(method==='check'&&!op.manual&&!automatic&&!activity)return view();
      // A late failed check cannot erase a newer native download event.
      if(revision===before){notice=method==='check'?'unavailable':'failed';if(method==='check')verified=false;}
      nextCheck=clock()+FAILURE_INTERVAL;cacheState();
     }
    }finally{
     if(timer!==undefined)clearTimer(timer);
     if(pending===op){pending=null;emit();}
    }
    return view();
   })();
   return op.promise;
  }
  async function check({manual=false,recover=false}={}){
   if(destroyed||paused)return view();
   if(manual){manualVisible=true;notice=null;emit();}
   if(!manual&&!automatic&&!activity)return view();
   const needsRecovery=recover&&activity&&(!verified||clock()-lastRecovery>=30000);
   if(!manual&&clock()<nextCheck&&!needsRecovery)return view();
   if(needsRecovery)lastRecovery=clock();
   return invoke('check',manual);
  }
  async function beginUpdate(){
   if(destroyed||paused||pending)return view();
   manualVisible=true;
   if(!verified)await check({manual:true});
   if(destroyed||paused||snapshot?.state!=='available'||!verified||pending)return view();
   if(!snapshot.storeOnly)setActivity({key:versionKey(snapshot),startedAt:clock()});
   return invoke('startUpdate',true);
  }
  async function restart(){
   if(destroyed||paused||pending||platform!=='android'||!verified||snapshot?.state!=='downloaded')return view();
   manualVisible=true;return invoke('completeUpdate',true);
  }
  function receive(value){
   if(destroyed||paused||(!automatic&&!manualVisible&&!activity))return;
   const result=normalize(value,platform);if(!result)return;
   apply(result);emit();
  }
  function removeListener(handle){try{Promise.resolve(handle?.remove?.()).catch(()=>{});}catch{}}
  function attachListener(){
   if(destroyed||paused||listening||typeof plugin?.addListener!=='function')return;
   listening=true;const token=++listenerGeneration;
   try{
    Promise.resolve(plugin.addListener('updateState',value=>{if(token===listenerGeneration)receive(value);})).then(handle=>{
     if(destroyed||paused||token!==listenerGeneration)removeListener(handle);else listenerHandle=handle;
    },()=>{if(token===listenerGeneration)listening=false;});
   }catch{listening=false;/* Explicit checks remain usable without progress events. */}
  }
  attachListener();
  function pause(){
   paused=true;verified=false;generation++;if(pending){pending.cancel();pending=null;}
   listenerGeneration++;listening=false;removeListener(listenerHandle);listenerHandle=null;
  }
  return Object.freeze({
   getState:view,
   subscribe(fn){listeners.add(fn);fn(view());return()=>listeners.delete(fn);},
   check,beginUpdate,restart,
   resume(){paused=false;attachListener();emit();return check({recover:true});},
   dismiss(){hideForDay();emit();},
   setAutomatic(value){
    automatic=value===true;put(local,'automatic',automatic?'on':'off');manualVisible=false;notice=null;emit();
    if(automatic)return check();return Promise.resolve(view());
   },
   pause,
   destroy(){pause();destroyed=true;listeners.clear();}
  });
 }
 function nativeContext(window){
  try{
   const cap=window.Capacitor,platform=cap?.getPlatform?.(),url=new URL(window.location.href);
   if(!cap?.isNativePlatform?.()||!['android','ios'].includes(platform)||url.hostname!=='localhost'||url.port||url.username||url.password||
      url.protocol!==(platform==='ios'?'capacitor:':'https:')||url.pathname.endsWith('/password-reset.html'))return null;
   return {platform,plugin:cap.registerPlugin?.('ViralQuizUpdates')||cap.Plugins?.ViralQuizUpdates||null};
  }catch{return null;}
 }
 function mount(window){
  const context=nativeContext(window),doc=window.document;
  if(!context||!doc?.body?.classList.contains('native-shell'))return null;
  const storage=name=>{try{return window[name];}catch{return null;}};
  const controller=createController({...context,localStorage:storage('localStorage'),sessionStorage:storage('sessionStorage'),online:()=>window.navigator?.onLine!==false});
  const page=doc.body.dataset.nativePage,visiblePage=()=>['home','account'].includes(page)&&doc.body.dataset.nativeScreen!=='game';
  const tr=(key,vars={})=>{
   const locale=window.VQLocale?.get?.()||'en';
   const catalog=window.VQNativeUpdateCopy||{};
   const value=catalog[locale]?.[key]||catalog.en?.[key]||key;
   return value.replace(/\{(\w+)\}/g,(_,name)=>String(vars[name]??''));
  };
  const node=(tag,className)=>{const value=doc.createElement(tag);if(className)value.className=className;return value;};
  let banner,title,description,action,later,progress,settings,auto,manual,status,installed;
  if(['home','account'].includes(page)){
   banner=node('section','native-update-banner');banner.id='native-update-banner';banner.hidden=true;
   banner.setAttribute('aria-labelledby','native-update-title');
   const words=node('div','native-update-copy');title=node('h2');title.id='native-update-title';
   description=node('p');description.setAttribute('role','status');description.setAttribute('aria-live','polite');
   progress=node('progress');progress.max=100;progress.hidden=true;words.append(title,description,progress);
   const actions=node('div','native-update-actions');action=node('button','native-update-primary');action.type='button';action.id='native-update-action';
   later=node('button','native-update-later');later.type='button';later.id='native-update-later';actions.append(action,later);banner.append(words,actions);
   action.onclick=()=>{
    if(!visiblePage())return;
    if(controller.getState().action==='restart')void controller.restart();else void controller.beginUpdate();
   };
   later.onclick=()=>controller.dismiss();
   if(page==='account'){
    settings=node('section','native-update-settings');settings.id='native-update-settings';settings.setAttribute('aria-labelledby','native-update-heading');
    const heading=node('h2');heading.id='native-update-heading';heading.textContent=tr('settingsTitle');
    const label=node('label','native-update-auto');auto=node('input');auto.type='checkbox';auto.id='native-update-auto';
    auto.setAttribute('aria-describedby','native-update-auto-note');const labelText=node('span');labelText.textContent=tr('autoLabel');label.append(auto,labelText);
    const note=node('p','native-update-note');note.id='native-update-auto-note';note.textContent=tr('autoNote');
    manual=node('button','native-update-check');manual.type='button';manual.id='native-update-check';manual.textContent=tr('check');
    status=node('p','native-update-status');status.id='native-update-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    installed=node('p','native-update-note');installed.hidden=true;
    settings.append(heading,label,note,manual,status,installed,banner);
    const account=doc.querySelector('.account-card'),main=doc.querySelector('body > main');
    if(account)account.after(settings);else main?.append(settings);
    auto.onchange=()=>{void controller.setAutomatic(auto.checked);};manual.onclick=()=>{void controller.check({manual:true});};
   }else{
    const header=doc.querySelector('.native-shell-header'),main=doc.querySelector('body > main');
    if(header)header.after(banner);else main?.prepend(banner);
   }
  }
  function render(view){
   if(!banner)return;
   banner.hidden=!visiblePage()||!view.showBanner;
   const state=view.state,data=view.snapshot;
   title.textContent=tr(state==='available'?'available':state);
   let detail=state==='available'?(data?.storeOnly?'storeNote':'availableNote'):state+'Note';
   if(view.busy)detail=view.status;
   else if(state==='downloaded'&&!view.verified)detail='restoring';
   description.textContent=tr(detail);
   progress.hidden=state!=='downloading'||!data?.totalBytes;
   if(!progress.hidden){
    const percent=Math.floor(data.bytesDownloaded/data.totalBytes*100);progress.value=percent;progress.setAttribute('aria-label',tr('progress',{percent}));
   }
   action.hidden=!view.action;action.disabled=view.busy;action.textContent=tr(view.action==='store'?'storeUpdate':view.action||'update');
   later.textContent=tr('later');later.disabled=state==='installing';
   if(settings){
    auto.checked=view.automatic;manual.disabled=view.busy;manual.textContent=tr(view.busy&&view.status==='checking'?'checking':'check');
    status.textContent=tr(view.status==='idle'?'idle':view.status==='up_to_date'?'upToDate':view.status);
    status.hidden=!banner.hidden&&!['cancelled','storeOpened','failed','unavailable'].includes(view.status);
    installed.hidden=!data;if(data)installed.textContent=tr('installed',{version:data.currentVersion});
   }
  }
  const unsubscribe=controller.subscribe(render);
  const resume=()=>{if(!doc.hidden)void controller.resume();};
  window.addEventListener('focus',resume);window.addEventListener('pageshow',resume);
  doc.addEventListener('visibilitychange',resume);
  window.addEventListener('pagehide',()=>controller.pause());
  if(window.MutationObserver&&banner)new window.MutationObserver(()=>render(controller.getState())).observe(doc.body,{attributes:true,attributeFilter:['data-native-screen']});
  // No permission prompt or installation is part of this initial check.
  void controller.resume();
  window.VQNativeUpdates=Object.freeze({getState:controller.getState,check:()=>controller.check({manual:true})});
  return {controller,render,unsubscribe};
 }
 const api=Object.freeze({createController,mount});
 if(typeof module==='object'&&module.exports)module.exports=api;
 else if(root.document){
  if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',()=>mount(root),{once:true});else mount(root);
 }
})(typeof window!=='undefined'?window:globalThis);
