/* iOS preview only. No website checkout, Google billing or purchase capability. */
(function(root){'use strict';
 const STORE='viralquiz_auth_tab_session';
 function message(key){return root.VQLocale?.message('native.'+key)||root.VQNativeMessages?.en?.[key]||'';}
 function session(){try{const value=JSON.parse(root.sessionStorage.getItem(STORE)||'null');return value&&typeof value.token==='string'&&typeof value.refresh==='string'?value:null;}catch{return null;}}
 function link(value){return root.VQLocale?.withLocale(value)||value;}
 function nativePlugin(){try{return root.Capacitor?.isNativePlatform?.()?(root.Capacitor.registerPlugin?.('ViralQuizBilling')||root.Capacitor.Plugins?.ViralQuizBilling):null;}catch{return null;}}
 function routeLink(value){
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
    const supported=new Set(['index.html','free-library.html','premium-library.html','premium-curriculum.html','member-login.html','password-reset.html','plans.html','privacy.html','about.html','contact.html','offline.html','premium-billing-terms.html','account-deletion.html']);
    const page=supported.has(name)?name:name==='sponsor.html'?'contact.html':'index.html';
    return link(page+target.search+target.hash);
   }
   return target.protocol==='https:'?value:null;
  }catch{return null;}
 }
 function manage(){root.location.assign(link('premium-billing-terms.html'));}
 root.VQNative=Object.freeze({message,session,link,plugin:nativePlugin(),controller:null,manage,routeLink,
  blockPurchaseLink:value=>routeLink(value)===null,refreshOwned:async()=>{},readMembership:read=>read()});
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
  const target=routeLink(anchor.href);
  if(target===null){event.preventDefault();event.stopImmediatePropagation();}
  else if(target!==anchor.href){anchor.href=target;anchor.removeAttribute('target');}
 },true);
 const homePage=()=>root.location.pathname==='/'||root.location.pathname==='/index.html';
 let cancelHomeScroll=null;
 function restoreHomeScroll(){
  cancelHomeScroll?.();
  let frame;
  const inputs=['wheel','touchmove','pointerdown','keydown','pagehide'];
  const cancel=()=>{
   root.cancelAnimationFrame(frame);
   for(const type of inputs)root.removeEventListener(type,cancel,true);
   if(cancelHomeScroll===cancel)cancelHomeScroll=null;
  };
  cancelHomeScroll=cancel;
  for(const type of inputs)root.addEventListener(type,cancel,{capture:true,passive:true});
  // home() rebuilds #app; the native shell's MutationObserver then compacts it.
  // Wait for that rebuild before the one-time reset, without overriding new input.
  frame=root.requestAnimationFrame(()=>{
   frame=root.requestAnimationFrame(()=>{
    cancel();
    if(homePage()&&typeof mode==='string'&&mode==='home'&&
       root.document.body.dataset.nativeScreen==='home'&&root.document.querySelector('#app > .lobby-hero')){
     root.scrollTo({top:0,left:0,behavior:'instant'});
    }
   });
  });
 }
 root.addEventListener('vq:native-back',event=>{
  if(event.defaultPrevented)return;
  if(homePage()&&typeof home==='function'&&typeof mode==='string'&&mode!=='home'){
   event.preventDefault();home();restoreHomeScroll();
  }
 });
 root.addEventListener('online',offline);root.addEventListener('offline',offline);
 if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})(typeof window!=='undefined'?window:globalThis);
