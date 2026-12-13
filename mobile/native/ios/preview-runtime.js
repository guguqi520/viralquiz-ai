/* iOS preview only. No website checkout, Google billing or purchase capability. */
(function(root){'use strict';
 const STORE='viralquiz_auth_tab_session';
 function message(key){return root.VQLocale?.message('native.'+key)||root.VQNativeMessages?.en?.[key]||'';}
 function session(){try{const value=JSON.parse(root.sessionStorage.getItem(STORE)||'null');return value&&typeof value.token==='string'&&typeof value.refresh==='string'?value:null;}catch{return null;}}
 function link(value,options){return root.VQLocale?.withLocale(value,options)||value;}
 function nativePlugin(){try{return root.Capacitor?.isNativePlatform?.()?(root.Capacitor.registerPlugin?.('ViralQuizBilling')||root.Capacitor.Plugins?.ViralQuizBilling):null;}catch{return null;}}
 function routeLink(value,options){
  try{
   const target=new URL(value,root.location.href),base=new URL(root.location.href);
   const billingHost=target.hostname.toLowerCase().replace(/\.+$/,'');
   if(target.username||target.password||billingHost==='stripe.com'||billingHost.endsWith('.stripe.com'))return null;
   if(target.hostname==='playviralquiz.com'&&(target.protocol!=='https:'||target.port!==''))return null;
   if(['mailto:','tel:'].includes(target.protocol))return value;
   const local=target.protocol==='capacitor:'&&target.protocol===base.protocol&&target.hostname==='localhost'&&target.hostname===base.hostname&&target.port===''&&base.port==='';
   const website=target.protocol==='https:'&&target.hostname==='playviralquiz.com'&&target.port==='';
   if(local||website){
    const name=target.pathname==='/'?'index.html':target.pathname.slice(1);
    const supported=new Set(['index.html','free-library.html','premium-library.html','premium-curriculum.html','member-login.html','password-reset.html','plans.html','privacy.html','about.html','contact.html','offline.html','premium-billing-terms.html','account-deletion.html','community.html','daily-journey.html']);
    const page=supported.has(name)?name:name==='sponsor.html'?'contact.html':'index.html';
    return link(page+target.search+target.hash,options);
   }
   return target.protocol==='https:'?value:null;
  }catch{return null;}
 }
 function manage(){root.location.assign(link('premium-billing-terms.html'));}
 const navigation={attempt:0,stage:'idle',action:'none',mode_at_attempt:'unavailable',microtask_completed:false,
  requested_scroll_y:null,scroll_before_request:null,scroll_after_request:null};
 function navigationMode(){return typeof mode!=='string'?'unavailable':['home','extra','quiz','result'].includes(mode)?mode:'other';}
 function scrollPosition(){return Number.isFinite(root.scrollY)?root.scrollY:null;}
 function navigationDiagnostics(){return Object.freeze({schema_version:1,...navigation,mode:navigationMode(),home_callable:typeof home==='function',scroll_y:scrollPosition()});}
 root.VQNative=Object.freeze({message,session,link,plugin:nativePlugin(),controller:null,manage,routeLink,
  blockPurchaseLink:value=>routeLink(value)===null,refreshOwned:async()=>{},readMembership:read=>read(),navigationDiagnostics});
 if(!root.document)return;
 function offline(){const node=root.document.getElementById('native-offline');if(node){node.textContent=message('offline');node.hidden=root.navigator.onLine!==false;}}
 function mount(){
  root.document.querySelectorAll('[data-native]').forEach(node=>{node.textContent=message(node.dataset.native);});
  const bar=root.document.createElement('p');bar.id='native-offline';bar.className='native-offline';bar.setAttribute('role','status');bar.hidden=true;root.document.body.prepend(bar);offline();
  const account=root.document.getElementById('account');
  if(account&&!root.document.getElementById('native-account-tools')){
   const tools=root.document.createElement('div');tools.id='native-account-tools';tools.className='native-account-tools';
   const deletion=root.document.createElement('a');deletion.href=link('account-deletion.html');deletion.textContent=message('deleteAccount');tools.append(deletion);account.append(tools);
  }
  const billing=root.document.getElementById('manage-subscription');
  if(billing){for(const key of ['data-i18n','data-en','data-zh'])billing.removeAttribute(key);billing.textContent=message('manage');billing.onclick=manage;}
 }
 root.document.addEventListener('click',event=>{
  const anchor=event.target.closest?.('a[href]');if(!anchor||anchor.hasAttribute('download'))return;
  const target=routeLink(anchor.href,{preserveLocale:anchor.hasAttribute('data-locale-fixed')});
  if(target===null){event.preventDefault();event.stopImmediatePropagation();}
  else if(target!==anchor.href){anchor.href=target;anchor.removeAttribute('target');}
 },true);
 const homePage=()=>root.location.pathname==='/'||root.location.pathname==='/index.html';
 let cancelHomeScroll=null;
 function restoreHomeScroll(hero){
  let active=true;
  const inputs=['wheel','touchmove','pointerdown','keydown','pagehide'];
  const stop=()=>{
   active=false;
   for(const type of inputs)root.removeEventListener(type,cancel,true);
   if(cancelHomeScroll===cancel)cancelHomeScroll=null;
  };
  const cancel=event=>{
   if(!active)return;
   stop();navigation.stage='cancelled';navigation.action=typeof event==='string'?event:event.type;
  };
  cancelHomeScroll=cancel;
  for(const type of inputs)root.addEventListener(type,cancel,{capture:true,passive:true});
  navigation.stage='scheduled';
  // home() synchronously replaces #app, queuing the shared shell's mutation
  // delivery first. Run after that compaction, without waiting for a paint clock.
  root.queueMicrotask(()=>{
   if(!active)return;
   navigation.microtask_completed=true;stop();
   if(!homePage()||typeof mode!=='string'||mode!=='home'||!hero||
      root.document.body.dataset.nativeScreen!=='home'||hero.dataset.nativeCompact!=='true'||
      root.document.querySelector('#app > .lobby-hero')!==hero){
    navigation.stage='guard_changed';return;
   }
   navigation.stage='reset_requested';navigation.requested_scroll_y=0;navigation.scroll_before_request=scrollPosition();
   try{
    // A navigation reset must also stop an earlier focus-driven smooth scroll.
    root.scrollTo({top:0,left:0,behavior:'instant'});
    navigation.scroll_after_request=scrollPosition();navigation.stage='reset_returned';
   }catch{navigation.stage='scroll_failed';}
  });
 }
 root.addEventListener('vq:native-back',event=>{
  cancelHomeScroll?.('superseded');
  Object.assign(navigation,{attempt:Math.min(navigation.attempt+1,1e9),stage:'received',action:'native_back',
   mode_at_attempt:navigationMode(),microtask_completed:false,requested_scroll_y:null,scroll_before_request:null,scroll_after_request:null});
  if(event.defaultPrevented){navigation.stage='skipped_prevented';return;}
  if(!homePage()){navigation.stage='skipped_route';return;}
  if(typeof home!=='function'||typeof mode!=='string'||mode==='home'){navigation.stage='skipped_mode';return;}
  event.preventDefault();
  try{home();}catch(error){navigation.stage='home_failed';throw error;}
  restoreHomeScroll(root.document.querySelector('#app > .lobby-hero'));
 });
 root.addEventListener('online',offline);root.addEventListener('offline',offline);
 if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})(typeof window!=='undefined'?window:globalThis);
