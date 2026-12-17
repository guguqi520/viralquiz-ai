/* Shipped only inside the Android bundle. The website never loads this file. */
(function(root){'use strict';
 const API='https://trfnodkchvztuomvvtkm.supabase.co';
 const PUB='sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i';
 const STORE='viralquiz_auth_tab_session';
 function message(key){return root.VQLocale?.message('native.'+key)||root.VQNativeMessages?.en?.[key]||'';}
 function session(){if(root.VQNativeSession)return root.VQNativeSession.read();try{const value=JSON.parse(root.sessionStorage.getItem(STORE)||'null');return value&&typeof value.token==='string'&&typeof value.refresh==='string'?value:null;}catch{return null;}}
 function link(value,options){return root.VQLocale?.withLocale(value,options)||value;}
 function nativePlugin(){try{return root.Capacitor?.isNativePlatform?.()?(root.Capacitor.registerPlugin?.('ViralQuizBilling')||root.Capacitor.Plugins?.ViralQuizBilling):null;}catch{return null;}}
 async function request(body,bearer){
  const control=new AbortController(),timeout=setTimeout(()=>control.abort(),15000);
  try{
   const response=await fetch(API+'/functions/v1/google-play-billing',{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:control.signal,
    headers:{apikey:PUB,'Content-Type':'application/json',Authorization:'Bearer '+bearer},body:JSON.stringify(body)});
   const data=await response.json().catch(()=>null);
   if(!response.ok){const error=Error(data?.reason||'billing_service_unavailable');error.status=response.status;throw error;}
   return data;
  }finally{clearTimeout(timeout);}
 }
 const plugin=nativePlugin();
 const controller=root.VQNativeBilling?.create({plugin,request,session,ensure:()=>root.VQPlayer?.ensure?.()||Promise.resolve(false),
  beforePurchase:()=>root.VQNativeAge?.guard({interactive:true})??Promise.resolve(0),checkPurchase:revision=>root.VQNativeAge?.assertCurrent(revision),
  changed:()=>root.dispatchEvent(new CustomEvent('vq:native-purchase-checked')),
  activity:detail=>root.dispatchEvent(new CustomEvent('vq:native-billing-activity',{detail}))});
 const manageUrl='https://play.google.com/store/account/subscriptions?package=com.playviralquiz.mobile';
 function manage(){root.location.assign(manageUrl);}
 function routeLink(value,options){
  try{
   const target=new URL(value,root.location.href);
   if(target.hostname==='stripe.com'||target.hostname.endsWith('.stripe.com'))return null;
   if(['mailto:','tel:'].includes(target.protocol))return value;
   if(!['https:','http:'].includes(target.protocol))return null;
   if(target.origin===root.location.origin||target.hostname==='playviralquiz.com'){
    const name=target.pathname==='/'?'index.html':target.pathname.slice(1);
    const supported=new Set(['index.html','free-library.html','premium-library.html','premium-curriculum.html','member-login.html','password-reset.html','plans.html','privacy.html','about.html','contact.html','offline.html','premium-billing-terms.html','account-deletion.html','community.html','daily-journey.html']);
    const page=supported.has(name)?name:name==='sponsor.html'?'contact.html':'index.html';
    return link(page+target.search+target.hash,options);
   }
   return target.protocol==='https:'?value:null;
  }catch{return null;}
 }
 function blockPurchaseLink(value){return routeLink(value)===null;}
 async function readMembership(read){
  if(root.VQNativeAge?.enabled)await root.VQNativeAge.guard();
  let pageActive=true,notifyScope=null;
  const leave=()=>{pageActive=false;void notifyScope?.();};
  root.addEventListener?.('pagehide',leave);
  try{
   if(root.VQNativeSession)await root.VQNativeSession.ready;
   if(!pageActive)throw Error('page_changed');
   return await root.VQNativeMembership.read(read,plugin&&controller?()=>controller.restore():null,{
    scope:()=>pageActive?(root.VQNativeSession&&Object.hasOwn(root.VQNativeSession,'identityScope')?
     root.VQNativeSession.identityScope:session()):null,
    subscribe:notify=>{
     notifyScope=notify;const progress=()=>{void notify();};
     root.addEventListener?.('vq:native-purchase-checked',progress);
     root.addEventListener?.('vq:native-session-changed',progress);
     return ()=>{
      notifyScope=null;
      root.removeEventListener?.('vq:native-purchase-checked',progress);
      root.removeEventListener?.('vq:native-session-changed',progress);
     };
    }
   });
  }finally{root.removeEventListener?.('pagehide',leave);}
 }
 root.VQNative=Object.freeze({message,session,link,controller,plugin,manage,blockPurchaseLink,routeLink,refreshOwned,readMembership});
 if(!root.document)return;
 function applyNativeCopy(){
  root.document.querySelectorAll('[data-native]').forEach(node=>{node.textContent=message(node.dataset.native);});
 }
 function offline(){
  const box=root.document.getElementById('native-offline');if(!box)return;
  box.textContent=message('offline');box.hidden=root.navigator.onLine!==false;
 }
 function mount(){
  applyNativeCopy();
  const bar=root.document.createElement('p');bar.id='native-offline';bar.className='native-offline';bar.setAttribute('role','status');bar.hidden=true;root.document.body.prepend(bar);offline();
  const account=root.document.getElementById('account');
  if(account&&!root.document.getElementById('native-account-tools')){
   const tools=root.document.createElement('div');tools.className='native-account-tools';tools.id='native-account-tools';
   const deletion=root.document.createElement('a');deletion.href=link('account-deletion.html');deletion.textContent=message('deleteAccount');tools.append(deletion);account.append(tools);
  }
  const billing=root.document.getElementById('manage-subscription');if(billing){billing.textContent=message('manage');billing.removeAttribute('data-i18n');billing.removeAttribute('data-en');billing.removeAttribute('data-zh');billing.onclick=manage;}
 }
 root.document.addEventListener('click',event=>{
  const anchor=event.target.closest?.('a[href]');if(!anchor)return;
  if(anchor.hasAttribute('download'))return;
  const destination=routeLink(anchor.href,{preserveLocale:anchor.hasAttribute('data-locale-fixed')});
  if(destination===null){event.preventDefault();event.stopImmediatePropagation();}
  else if(destination!==anchor.href){anchor.href=destination;anchor.removeAttribute('target');}
 },true);
 root.addEventListener('vq:native-back',event=>{
  const pathname=root.location.pathname;
  if((pathname==='/'||pathname.endsWith('/index.html'))&&typeof home==='function'&&typeof mode==='string'&&mode!=='home'){
   event.preventDefault();home();
  }
 });
 root.addEventListener('online',offline);root.addEventListener('offline',offline);
 let lastCheck=0,lastOwner=null,checking=false;
 function sameRestoreOwner(owner,current,revision){
  return !!owner&&!!current&&owner.revision===revision&&owner.token===current.token&&owner.refresh===current.refresh;
 }
 async function refreshOwned(){
  try{if(root.VQNativeSession)await root.VQNativeSession.ready;}catch{return;}
  const account=root.document.getElementById('account');
  if(account?.classList.contains('hidden'))return;
  const current=session(),revision=root.VQNativeSession?.presentationRevision,now=Date.now();
  if(!controller||!current||root.document.visibilityState==='hidden'||root.navigator.onLine===false||checking)return;
  if(sameRestoreOwner(lastOwner,current,revision)&&now>=lastCheck&&now-lastCheck<110000)return;
  // A WebView navigation creates a new JS context. Share only the timestamp
  // and opaque auth revision, never receipts or entitlement, across pages.
  const key='vq_android_restore_attempt_v1';
  if(revision){
   try{
    const prior=JSON.parse(root.sessionStorage.getItem(key)||'null');
    if(prior?.revision===revision&&Number.isFinite(prior.at)&&now>=prior.at&&now-prior.at<110000)return;
    root.sessionStorage.setItem(key,JSON.stringify({revision,at:now}));
   }catch{/* The original per-document guard remains available. */}
  }
  checking=true;lastCheck=now;lastOwner={revision,token:current.token,refresh:current.refresh};
  try{await controller.restore();}catch(error){
   // The controller may have coalesced this request into a manual restore
   // started by the previous account. Once that stale flight settles, make
   // one fresh attempt for the still-current account, without a retry loop.
   if(error?.message==='session_changed'&&sameRestoreOwner(lastOwner,session(),root.VQNativeSession?.presentationRevision)){
    try{await controller.restore();}catch{/* Background failures never claim access. */}
   }
  }
  finally{
   checking=false;
   // An account change may have arrived while the old account's Play query
   // was still running. Its controller fences the result; check the new
   // account once instead of inheriting the old account's throttle window.
   if(session()&&!sameRestoreOwner(lastOwner,session(),root.VQNativeSession?.presentationRevision))void refreshOwned();
  }
 }
 if(plugin&&controller){
  plugin.addListener?.('billingPurchasesChanged',event=>{
   controller.handleEvent(event).then(result=>root.dispatchEvent(new CustomEvent('vq:native-purchase-result',{detail:result})))
    .catch(()=>root.dispatchEvent(new CustomEvent('vq:native-purchase-result',{detail:{failed:true}})));
  });
  root.addEventListener('focus',refreshOwned);
  root.addEventListener('vq:native-session-changed',refreshOwned);
  root.document.addEventListener('visibilitychange',refreshOwned);
  root.setInterval(refreshOwned,120000);
 }
 if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',()=>{mount();void refreshOwned();},{once:true});else{mount();void refreshOwned();}
})(typeof window!=='undefined'?window:globalThis);
