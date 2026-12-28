/* One manual homepage ad; no Premium authority, auto ads, refresh or paid gate.
 * Official contracts reviewed 2026-12-13:
 * https://developers.google.com/funding-choices/fc-api-docs
 * https://support.google.com/adsense/answer/9042142
 * https://support.google.com/adsense/answer/9804260
 * https://support.google.com/adsense/answer/10762946
 * IAB TCF CMP API v2 and GPP CMP API 1.1, linked from the Google API reference.
 * Missing/changed identity, entitlement or consent always suppresses this page.
 */
(function(root,factory){
 'use strict';
 const implementation=factory();
 if(typeof module==='object'&&module.exports)module.exports=implementation;
 else root.VQWebAdvertising=implementation.createController(root);
})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const ORIGIN='https://playviralquiz.com';
 const ENDPOINT='https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing';
 const PUB='sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i';
 const CLIENT='ca-pub-5375565155568595',SLOT='5447604386',SESSION='viralquiz_auth_tab_session';
 const PURPOSES=[1,2,3,4,7,9,10],FLEXIBLE=new Set([2,7,9,10]);
 const COPY={
  en:['Advertisement','Privacy','Privacy and cookie settings'],
  'zh-CN':['广告','隐私政策','隐私与 Cookie 设置'],
  'zh-TW':['廣告','隱私權政策','隱私權與 Cookie 設定'],
  es:['Publicidad','Privacidad','Ajustes de privacidad y cookies'],
  'pt-BR':['Publicidade','Privacidade','Configurações de privacidade e cookies'],
  ja:['広告','プライバシー','プライバシーと Cookie の設定'],
  de:['Anzeige','Datenschutz','Datenschutz- und Cookie-Einstellungen'],
  fr:['Publicité','Confidentialité','Paramètres de confidentialité et des cookies'],
  id:['Iklan','Privasi','Pengaturan privasi dan cookie'],
  ko:['광고','개인정보 보호','개인정보 및 쿠키 설정']
 };
 // A third-party script can read the full document URL even with a strict
 // referrer policy. Admit only public homepage locales and navigation anchors.
 const HOME_HASHES=new Set(['','#app','#games','#think-games','#react-games','#share-games']);
 function publicHomeURL(location){
  const query=location.search||'';
  return (!query||(query.startsWith('?lang=')&&Object.hasOwn(COPY,query.slice(6))))&&
   HOME_HASHES.has(location.hash||'');
 }
 const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
 function enabled(config){
  const a=config?.adsense,u=a?.ad_unit;
  return config?.schema_version===1&&a?.enabled===true&&a.site_approved===true&&a.cmp_ready===true&&
   a.publisher_id==='pub-5375565155568595'&&object(u)&&
   Object.keys(u).sort().join()===['format','full_width_responsive','name','placement','slot_id'].sort().join()&&
   u.name==='VQ_Web_Home_Bottom_v1'&&u.slot_id===SLOT&&u.placement==='home_bottom'&&
   u.format==='auto'&&u.full_width_responsive===true;
 }
 function freeEntitlement(data,now){
  const checked=typeof data?.checkedAt==='string'?Date.parse(data.checkedAt):NaN;
  return data?.ok===true&&data.verified===true&&data.environment==='production'&&
   data.isAdFree===false&&data.activeMembership===false&&data.reason==='none'&&data.expiresAt===null&&
   Number.isFinite(checked)&&checked<=now+5000&&checked>now-300000;
 }
 function tcfAllows(data,success){
  if(success!==true||!object(data))return false;
  // The TCF permits an abbreviated response when GDPR does not apply.
  if(data.gdprApplies===false)return true;
  if(data.gdprApplies!==true||data.cmpStatus!=='loaded'||
     !['tcloaded','useractioncomplete'].includes(data.eventStatus)||
     data.isServiceSpecific!==true||typeof data.tcString!=='string'||!data.tcString||
     data.vendor?.consents?.[755]!==true||data.vendor?.disclosedVendors?.[755]!==true||
     !object(data.publisher?.restrictions))return false;
  for(const purpose of PURPOSES){
   if(data.purpose?.consents?.[purpose]!==true)return false;
   const restrictions=data.publisher.restrictions[purpose];
   if(restrictions!==undefined&&!object(restrictions))return false;
   const restriction=restrictions?.[755];
   if(restriction!==undefined&&![0,1,2].includes(restriction))return false;
   if(restriction===0||(!FLEXIBLE.has(purpose)&&restriction===2))return false;
   // Google uses LI for these flexible purposes unless the publisher requires
   // consent. Requiring all consents above does not override that legal basis.
   if(FLEXIBLE.has(purpose)&&restriction!==1&&
      (data.purpose?.legitimateInterests?.[purpose]!==true||data.vendor?.legitimateInterests?.[755]!==true))return false;
  }
  return true;
 }
 function gppAllows(data){
  if(!object(data)||data.cmpStatus!=='loaded'||data.signalStatus!=='ready'||
     !(data.cmpDisplayStatus==null||['hidden','disabled'].includes(data.cmpDisplayStatus))||!Array.isArray(data.applicableSections))return false;
  // First release does not interpret US state or other regional sections.
  // -1 = no section applies; 2 = EU TCF, independently checked above.
  return data.applicableSections.length===1&&[-1,2].includes(data.applicableSections[0]);
 }
 function createController(root){
  const doc=root.document,now=()=>Date.now();
  let config=null,context=null,started=false,stopped=false,generation=0,binding=null,entitlement=null;
  let controller=null,watch=null,expiry=null,fillTimer=null,observer=null,slotObserver=null;
  let tagLoaded=false,requested=false,checking=false,slot=null,privacyButton=null;
  let apiReady=false,tc=null,tcfOK=false,usOK=false,gppOK=false,gppRegistered=false,consentRevision=0;
  let tcfListening=false,gppListening=false;
  let manualPrivacy=0,reason='disabled';
  function session(){try{const s=JSON.parse(root.sessionStorage.getItem(SESSION)||'null');return typeof s?.token==='string'&&typeof s.refresh==='string'?s:null;}catch{return null;}}
  function paused(){if(root.adsbygoogle)root.adsbygoogle.pauseAdRequests=1;}
  function homeSurface(){
   try{return root.location.origin===ORIGIN&&['/','/index.html'].includes(root.location.pathname)&&publicHomeURL(root.location)&&
    !root.Capacitor&&!root.VQNativeSession&&!root.VQNative&&
    !doc.body.classList.contains('native-shell')&&!doc.body.classList.contains('social-play')&&
    doc.visibilityState==='visible'&&context?.isHome()===true&&context.host?.isConnected===true&&
    !!context.host.querySelector('#hero-title')&&!!COPY[root.VQLocale?.get()];
   }catch{return false;}
  }
  function pageSafe(){return enabled(config)&&homeSurface()&&root.navigator?.globalPrivacyControl!==true;}
  function sameIdentity(){
   const saved=session();return !!binding&&root.VQPlayer?.identityScope===binding.owner&&
    saved?.token===binding.token&&saved?.refresh===binding.refresh;
  }
  function current(){return !stopped&&pageSafe()&&sameIdentity();}
  function clearSlot(){slotObserver?.disconnect();slotObserver=null;root.clearTimeout(fillTimer);fillTimer=null;slot?.remove();slot=null;}
  function stop(why='stopped'){
   paused();if(started)stopped=true;generation++;reason=why;manualPrivacy=0;
   controller?.abort();controller=null;root.clearInterval(watch);watch=null;root.clearTimeout(expiry);expiry=null;
   observer?.disconnect();observer=null;clearSlot();
   privacyEntry();
  }
  function guard(){
   if(!current()||!freeEntitlement(entitlement,now())){stop('identity_surface_or_entitlement_changed');return false;}
   return true;
  }
  function consentAllowed(){return tcfOK&&usOK&&gppOK&&gppRegistered;}
  // A CMP can repeat the same approved signal while the final entitlement
  // check is pending. Compare per-source snapshots, never mutable references.
  // Invalid signals always advance the revision, even if consent is restored.
  const approvals=Object.create(null);
  function consentChanged(source,approved,payload){
   let snapshot;
   if(approved){
    try{snapshot=JSON.stringify(payload);}catch{stop('consent_payload_unavailable');return;}
    if(typeof snapshot!=='string'){stop('consent_payload_unavailable');return;}
    if(approvals[source]===snapshot)return;
   }
   approvals[source]=snapshot;
   consentRevision++;
   if(requested){stop('consent_changed');return;}
   if(!consentAllowed()){paused();return;}
   void requestOnce();
  }
  function addStyles(){
   if(doc.getElementById('vq-web-ad-style'))return;
   const style=doc.createElement('style');style.id='vq-web-ad-style';
   style.textContent='.vq-web-ad{width:100%;box-sizing:border-box;min-height:0;margin:160px 0;padding-top:16px;border-top:1px solid #43516a}.vq-web-ad-caption{display:flex;justify-content:space-between;gap:20px;margin:0 0 12px;color:#b6c1d4;font-size:12px;line-height:1.5}.vq-web-ad-caption[hidden]{display:none}.vq-web-ad-caption a{color:inherit}.vq-web-ad ins.adsbygoogle{display:block;width:100%;min-height:0}.vq-web-ad ins[data-ad-status="unfilled"],.vq-web-ad ins[data-ad-status="unfill-optimized"]{display:none!important}.vq-ad-privacy{display:inline-block;max-width:100%;min-height:44px;margin-top:12px;padding:8px 0;background:transparent;color:#b9f77a;border:0;border-radius:0;font:inherit;text-align:left;text-decoration:underline;overflow-wrap:anywhere}.vq-ad-privacy:focus-visible{outline:2px solid #b9f77a;outline-offset:4px}';
   doc.head.append(style);
  }
  function privacyEntry(){
   // Revoking consent is a browser privacy choice, not a membership privilege.
   // Keep the already-loaded CMP usable after entitlement expiry, sign-out,
   // a purchase or a privacy-signal change. It must never restart advertising.
   if(!homeSurface()||tc?.gdprApplies!==true||!apiReady||typeof root.googlefc?.showRevocationMessage!=='function'){
    privacyButton?.remove();privacyButton=null;return;
   }
   const foot=doc.getElementById('foot');if(!foot)return;
   if(privacyButton?.isConnected){privacyButton.textContent=COPY[root.VQLocale.get()][2];return;}
   addStyles();privacyButton=doc.createElement('button');privacyButton.type='button';privacyButton.className='vq-ad-privacy';
   privacyButton.textContent=COPY[root.VQLocale.get()][2];
   privacyButton.addEventListener('click',()=>{
    stop('privacy_choices_opened');const privacyEpoch=generation;let pendingPrivacy=true;
    try{root.googlefc.callbackQueue.push({CONSENT_API_READY:()=>{
     if(!pendingPrivacy)return;pendingPrivacy=false;
     if(privacyEpoch!==generation||!homeSurface()||typeof root.googlefc.showRevocationMessage!=='function')return;
     manualPrivacy=now()+15000;
     try{root.googlefc.showRevocationMessage();}catch{manualPrivacy=0;}
    }});}catch{manualPrivacy=0;}
   });foot.append(privacyButton);
  }
  async function readEntitlement(epoch){
   if(!current())throw Error('context_changed');
   const control=new AbortController();controller=control;
   const timer=root.setTimeout(()=>control.abort(),12000);
   try{
    const response=await root.fetch(ENDPOINT,{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:control.signal,
     headers:{apikey:PUB,'Content-Type':'application/json',Authorization:'Bearer '+binding.token},body:JSON.stringify({action:'ad_entitlement'})});
    const data=await response.json();
    if(epoch!==generation||!current()||!response.ok||!freeEntitlement(data,now()))throw Error('entitlement_unavailable');
    entitlement=data;root.clearTimeout(expiry);
    expiry=root.setTimeout(()=>stop('entitlement_expired'),Math.max(1,Date.parse(data.checkedAt)+300000-now()));
    return data;
   }finally{root.clearTimeout(timer);if(controller===control)controller=null;}
  }
  async function requestOnce(){
   if(checking||requested||!tagLoaded||!consentAllowed()||!guard())return;
   checking=true;const epoch=generation,revision=consentRevision;
   try{
    // A membership can change while the CMP is open. Read the authority again
    // immediately before the single request; never reuse only a local label.
    if(await root.VQPlayer.ensure()!==true||epoch!==generation||!current())throw Error('context_changed');
    await readEntitlement(epoch);
    if(epoch!==generation||revision!==consentRevision||!guard()||!consentAllowed()){stop('consent_or_context_changed');return;}
    if(typeof root.adsbygoogle?.push!=='function')throw Error('ad_tag_unavailable');
    addStyles();const copy=COPY[root.VQLocale.get()];
    const box=doc.createElement('section');box.className='vq-web-ad';box.setAttribute('aria-label',copy[0]);
    const caption=doc.createElement('div');caption.className='vq-web-ad-caption';
    const label=doc.createElement('span');label.textContent=copy[0];const privacy=doc.createElement('a');privacy.textContent=copy[1];
    privacy.href=root.VQLocale.withLocale('privacy.html#web-advertising');caption.append(label,privacy);
    const ins=doc.createElement('ins');ins.className='adsbygoogle';ins.style.display='block';
    ins.setAttribute('data-ad-client',CLIENT);ins.setAttribute('data-ad-slot',SLOT);ins.setAttribute('data-ad-format','auto');ins.setAttribute('data-full-width-responsive','true');
    box.append(caption,ins);context.host.append(box);slot=box;
    // The unit and its separation from game/navigation controls exist before
    // push(). Initially hiding a responsive unit can prevent its request.
    // No ad-creative height is reserved; remove the whole box on real no-fill.
    slotObserver=new root.MutationObserver(()=>{
     if(!guard())return;const status=ins.getAttribute('data-ad-status');
     if(status==='filled'){root.clearTimeout(fillTimer);caption.hidden=false;box.classList.add('is-filled');}
     else if(status==='unfilled'||status==='unfill-optimized')stop('no_fill');
    });slotObserver.observe(ins,{attributes:true,attributeFilter:['data-ad-status']});
    if(!guard()||!consentAllowed())return;
    requested=true;reason='requested';root.adsbygoogle.requestNonPersonalizedAds=1;
    root.adsbygoogle.pauseAdRequests=0;root.adsbygoogle.push({});
    fillTimer=root.setTimeout(()=>{if(ins.getAttribute('data-ad-status')!=='filled')stop('ad_response_timeout');},20000);
   }catch{stop('request_unavailable');}
   finally{checking=false;}
  }
  function installConsent(){
   const fc=root.googlefc=root.googlefc||{};fc.callbackQueue=fc.callbackQueue||[];
   if(typeof fc.callbackQueue.push!=='function')throw Error('cmp_unavailable');
   // No delayed consent/offerwall/ad-block message may interrupt a round.
   fc.controlledMessagingFunction=message=>{
    const allow=(manualPrivacy>now()&&homeSurface())||(!stopped&&current()&&freeEntitlement(entitlement,now()));
    manualPrivacy=0;if(typeof message?.proceed==='function')message.proceed(allow);
   };
   fc.callbackQueue.push({CONSENT_API_READY:()=>{
    apiReady=true;
    try{
     if(typeof root.__tcfapi!=='function'){stop('cmp_api_unavailable');return;}
     // Integer major API version; the TC string's 2.3 version is different.
     if(!tcfListening){tcfListening=true;root.__tcfapi('addEventListener',2,(data,success)=>{
      tc=success===true&&object(data)?data:null;privacyEntry();
      if(stopped)return;tcfOK=tcfAllows(data,success);consentChanged('tcf',tcfOK,data);
     });}
     privacyEntry();
     if(stopped||!guard())return;
     if(typeof root.__gpp!=='function'){stop('cmp_api_unavailable');return;}
     if(gppListening)return;gppListening=true;
     root.__gpp('addEventListener',(event,success)=>{
      if(stopped)return;
      if(success!==true||!object(event)){gppRegistered=false;gppOK=false;stop('gpp_listener_failed');return;}
      if(event.eventName==='listenerRegistered'){
       gppRegistered=event.data===true&&Number.isInteger(event.listenerId)&&event.listenerId>0;
       if(!gppRegistered){gppOK=false;stop('gpp_listener_failed');return;}
      }
      if(event.eventName==='listenerRemoved'){gppRegistered=false;gppOK=false;stop('gpp_listener_removed');return;}
      if(event.eventName==='sectionChange'||event.eventName==='error'){
       gppOK=false;stop('gpp_changed');return;
      }
      if(!['listenerRegistered','cmpStatus','cmpDisplayStatus','signalStatus'].includes(event.eventName)){
       gppOK=false;consentChanged('gpp',false);return;
      }
      gppOK=gppAllows(event.pingData);consentChanged('gpp',gppRegistered&&gppOK,event.pingData);
     });
    }catch{stop('cmp_api_failed');}
   }});
   fc.callbackQueue.push({INITIAL_US_STATES_OPT_OUT_DATA_READY:()=>{
    if(stopped)return;
    try{
     const api=fc.usstatesoptout,status=api?.getInitialUsStatesOptOutStatus?.(),values=api?.InitialUsStatesOptOutStatusEnum;
     // Do not treat initial NOT_OPTED_OUT as a current US opt-out decision.
     // Applicable US states remain disabled in this first implementation.
     usOK=values?.DOES_NOT_APPLY===1&&status===values.DOES_NOT_APPLY;
    }catch{usOK=false;}consentChanged('us',usOK,usOK);
   }});
  }
  function loadPausedTag(){
   if(!guard())return;
   if(doc.querySelector('script[data-vq-adsense]')||doc.querySelector('script[src*="adsbygoogle.js"]')||doc.querySelector('ins.adsbygoogle')||
      (root.adsbygoogle&&(!Array.isArray(root.adsbygoogle)||root.adsbygoogle.length!==0))){stop('unexpected_existing_ad_tag');return;}
   root.adsbygoogle=root.adsbygoogle||[];
   root.adsbygoogle.pauseAdRequests=1;root.adsbygoogle.requestNonPersonalizedAds=1;
   installConsent();if(!guard())return;
   // Google CMP needs an origin referrer. Set it only for an eligible public
   // homepage, never for auth URLs/native pages, and never expose query values.
   let referrer=doc.querySelector('meta[name="referrer"]');
   if(!referrer){referrer=doc.createElement('meta');referrer.setAttribute('name','referrer');doc.head.append(referrer);}
   referrer.setAttribute('content','strict-origin');
   const script=doc.createElement('script');script.async=true;script.crossOrigin='anonymous';script.referrerPolicy='strict-origin';
   script.setAttribute('data-vq-adsense','true');script.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+CLIENT;
   script.onload=()=>{if(!guard())return;tagLoaded=true;privacyEntry();void requestOnce();};
   script.onerror=()=>stop('ad_tag_failed');doc.head.append(script);
  }
  async function start(){
   if(started||!pageSafe())return;started=true;reason='checking';const epoch=++generation;
   // Merely browsing the homepage must never initiate sign-in or create a session.
   if(!session()||typeof root.VQPlayer?.ensure!=='function'){stop('no_verified_account');return;}
   try{
    if(await root.VQPlayer.ensure()!==true||epoch!==generation||!pageSafe())throw Error('account_unavailable');
    const owner=root.VQPlayer.identityScope,saved=session();
    if(typeof owner!=='string'||!owner||!saved)throw Error('account_unavailable');
    binding={owner,token:saved.token,refresh:saved.refresh};
    watch=root.setInterval(()=>{if(!current())stop('context_changed');},500);
    observer=new root.MutationObserver(()=>{if(!current())stop('home_replaced');});
    observer.observe(context.host,{childList:true,subtree:true});
    await readEntitlement(epoch);loadPausedTag();
   }catch{stop('entitlement_unavailable');}
  }
  function sync(next,nextContext){
   config=next;context=nextContext;
   if(!pageSafe()){if(started)stop('ineligible_surface');privacyEntry();return;}
   if(started){if(!stopped&&!current())stop('identity_changed');privacyEntry();return;}
   void start();
  }
  doc?.addEventListener('visibilitychange',()=>{
   if(!started)return;
   if(doc.visibilityState!=='visible')stop('page_hidden');
   else privacyEntry(); // Restore withdrawal access without resuming the ad.
  });
  root.addEventListener?.('pagehide',()=>{if(started)stop('page_left');});
  root.addEventListener?.('pageshow',event=>{if(event.persisted&&started)stop('history_restored');});
  root.addEventListener?.('storage',event=>{if(event.key===SESSION&&started)stop('session_changed');});
  // Capture runs before inline game handlers or a new payment/account document.
  // It never cancels or delays the player's click.
  doc?.addEventListener('click',event=>{
   const control=event.target?.closest?.('a,button,input,select');
   if(started&&control&&control!==privacyButton&&(context?.host?.contains(control)||control.tagName==='A')){
    stop('player_navigation');
    // The game's inline handler runs after capture. Reconcile the privacy
    // entry with the resulting surface without blocking that handler.
    Promise.resolve().then(privacyEntry);
   }
  },true);
  return Object.freeze({sync,stop,getState:()=>Object.freeze({started,stopped,requested,tagLoaded,reason})});
 }
 return {createController,enabled,freeEntitlement,tcfAllows,gppAllows};
});
