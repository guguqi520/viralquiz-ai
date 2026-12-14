/* UI only. The caller owns eligibility, price retrieval, billing and entitlement checks. */
(function(root){'use strict';
 const document=root.document;let active=null,sequence=0;
 const fallback={title:'Play without\ninterruptions',subtitle:'One purchase. Enjoy your free games without ads, for good.',eyebrow:'MORE PLAY. ZERO AD BREAKS.',priceLabel:'One-time purchase',once:'Paid once. Yours to keep.',noAds:'All third-party ads removed',noRenewal:'No automatic renewals',purchase:'Remove ads forever',keepFree:'Keep playing free',restore:'Restore purchases',close:'Close offer',premiumSeparate:'Premium content is sold separately.',premiumIncluded:'Monthly and annual Premium also include permanent ad removal.',working:'Please wait…',unavailable:'The store is unavailable right now. You can keep playing free.',failed:'The purchase could not be completed. Please try again.',restoreFailed:'Purchases could not be restored. Please try again.',priceUnavailable:'Price unavailable'};
 function txt(key){return root.VQAdCopy?.text?.(key)||fallback[key]||key;}
 function el(tag,className,value){const node=document.createElement(tag);if(className)node.className=className;if(value!==undefined)node.textContent=String(value);return node;}
 function icon(kind){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 20 20');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');path.setAttribute('d',kind==='close'?'M5 5l10 10M15 5L5 15':'M4 10l4 4 8-9');svg.append(path);if(kind==='check')svg.setAttribute('class','vq-ad-offer__check');return svg;}
 function open({formattedPrice,onPurchase,onRestore,onClose}={}){
  if(!document?.body)throw new Error('ad_offer_document_unavailable');
  if(active)return active;
  const id='vq-ad-offer-'+(++sequence),priorFocus=document.activeElement;
  const locale=root.VQAdCopy?.locale?.()||'en';
  const price=typeof formattedPrice==='string'?formattedPrice.trim().slice(0,128):'';
  const overlay=el('div','vq-ad-offer'),panel=el('section','vq-ad-offer__panel');
  panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby',id+'-title');panel.setAttribute('aria-describedby',id+'-subtitle');panel.lang=locale;
  const closeButton=el('button','vq-ad-offer__close');closeButton.type='button';closeButton.setAttribute('aria-label',txt('close'));closeButton.append(icon('close'));
  const scroll=el('div','vq-ad-offer__scroll'),hero=el('div','vq-ad-offer__hero'),logo=el('img','vq-ad-offer__logo');logo.src='brand-mark-192.png';logo.alt='ViralQuiz';logo.width=100;logo.height=100;hero.append(logo);
  const title=el('h2','vq-ad-offer__title',txt('title'));title.id=id+'-title';title.tabIndex=-1;
  const subtitle=el('p','vq-ad-offer__subtitle',txt('subtitle'));subtitle.id=id+'-subtitle';
  const priceCard=el('div','vq-ad-offer__price-card'),priceValue=el('strong','vq-ad-offer__price'+(price?'':' is-unavailable'),price||txt('priceUnavailable'));
  priceCard.append(el('p','vq-ad-offer__price-label',txt('priceLabel')),priceValue,el('p','vq-ad-offer__once',txt('once')));
  const benefits=el('ul','vq-ad-offer__benefits');for(const key of ['noAds','noRenewal']){const item=el('li');item.append(icon('check'),el('span','',txt(key)));benefits.append(item);}
  const buy=el('button','vq-ad-offer__buy');buy.type='button';const spinner=el('span','vq-ad-offer__spinner');spinner.setAttribute('aria-hidden','true');buy.append(spinner,el('span','',txt('purchase')));
  const keepFree=el('button','vq-ad-offer__free',txt('keepFree'));keepFree.type='button';
  const restore=el('button','vq-ad-offer__restore',txt('restore'));restore.type='button';
  const status=el('p','vq-ad-offer__status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.hidden=true;
  const foot=el('div','vq-ad-offer__foot');foot.append(el('p','',txt('premiumIncluded')),el('p','',txt('premiumSeparate')));
  scroll.append(hero,el('p','vq-ad-offer__eyebrow',txt('eyebrow')),title,subtitle,priceCard,benefits,buy,keepFree,restore,status,foot);panel.append(closeButton,scroll);overlay.append(panel);
  let closed=false,busy=false;
  const oldBodyOverflow=document.body.style.overflow,oldRootOverflow=document.documentElement.style.overflow,oldOverscroll=document.body.style.overscrollBehavior;
  const inertStates=[];
  function setStatus(value){if(closed)return;status.textContent=String(value??'').slice(0,1000);status.hidden=!status.textContent;}
  function setBusy(value){if(closed)return;busy=Boolean(value);panel.classList.toggle('is-busy',busy);panel.setAttribute('aria-busy',String(busy));buy.disabled=busy||!price||typeof onPurchase!=='function';restore.disabled=busy||typeof onRestore!=='function';}
  function close(reason='dismissed'){
   if(closed)return;closed=true;active=null;
   root.removeEventListener('vq:native-back',onBack,true);document.removeEventListener('keydown',onKey,true);
   overlay.remove();document.body.style.overflow=oldBodyOverflow;document.documentElement.style.overflow=oldRootOverflow;document.body.style.overscrollBehavior=oldOverscroll;
   for(const [node,had,value] of inertStates){if(had)node.setAttribute('inert',value);else node.removeAttribute('inert');}
   if(priorFocus?.isConnected&&typeof priorFocus.focus==='function')try{priorFocus.focus({preventScroll:true});}catch{}
   if(typeof onClose==='function')onClose(reason);
  }
  function onBack(event){event.preventDefault();event.stopImmediatePropagation();close('back');}
  function onKey(event){
   if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();close('escape');return;}
   if(event.key!=='Tab')return;
   const focusable=Array.from(panel.querySelectorAll('button:not(:disabled),[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')).filter(node=>!node.hidden&&node.getClientRects().length);
   if(!focusable.length){event.preventDefault();title.focus();return;}
   const first=focusable[0],last=focusable[focusable.length-1],current=document.activeElement;
   if(event.shiftKey&&(current===first||!focusable.includes(current))){event.preventDefault();last.focus();}
   else if(!event.shiftKey&&(current===last||!focusable.includes(current))){event.preventDefault();first.focus();}
  }
  async function action(callback,isRestore){
   if(closed||busy||typeof callback!=='function')return;
   setStatus('');setBusy(true);
   try{await callback(handle);}catch{if(!closed)setStatus(txt(isRestore?'restoreFailed':'failed'));}
   finally{if(!closed)setBusy(false);}
  }
  const handle=Object.freeze({close,setBusy,setStatus});active=handle;
  closeButton.addEventListener('click',()=>close('close'));keepFree.addEventListener('click',()=>close('free'));
  buy.addEventListener('click',()=>void action(onPurchase,false));restore.addEventListener('click',()=>void action(onRestore,true));
  overlay.addEventListener('click',event=>{if(event.target===overlay)close('backdrop');});
  for(const node of Array.from(document.body.children)){if(node===overlay)continue;inertStates.push([node,node.hasAttribute('inert'),node.getAttribute('inert')||'']);node.setAttribute('inert','');}
  document.body.append(overlay);document.body.style.overflow='hidden';document.documentElement.style.overflow='hidden';document.body.style.overscrollBehavior='none';
  root.addEventListener('vq:native-back',onBack,true);document.addEventListener('keydown',onKey,true);setBusy(false);
  if(!price)setStatus(txt('unavailable'));
  try{title.focus({preventScroll:true});}catch{title.focus();}
  return handle;
 }
 const api=Object.freeze({open,isOpen:()=>Boolean(active)});root.VQAdOffer=api;
 if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
