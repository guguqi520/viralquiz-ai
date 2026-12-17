(()=>{'use strict';
 const native=window.VQNative,status=document.getElementById('native-billing-status'),list=document.getElementById('native-products'),restore=document.getElementById('native-restore');
 const buy=document.getElementById('native-purchase'),offers=document.getElementById('native-offer-section'),terms=document.getElementById('native-selected-terms');
 const signIn=document.getElementById('native-account-action'),memberAccess=document.getElementById('native-member-access'),planPreview=document.getElementById('native-plan-preview');
 const planJump=document.getElementById('native-plan-jump'),premiumScope=document.getElementById('native-premium-scope');
 const voucher=window.VQVoucher?.mount('google_play');
 planJump.setAttribute('href','#native-plan-comparison');
 document.title=native.message('title')+' · '+(window.VQLocale?.appName?.()||'ViralQuiz');
 document.getElementById('native-quantity').hidden=!VQLocale.isExtended();
 const notice=key=>{status.textContent=key?native.message(key):'';status.hidden=!key;};
 let choices=[],selectedId=null,needsSelection=false,loading=false,restoring=false,purchaseAttempt=null,paymentPending=false,loadRevision=0;
 function selected(){return choices.find(choice=>choice.product.productId===selectedId);}
 function planTerms(plan){return plan==='remove_ads'?[window.VQAdCopy?.text('once'),window.VQAdCopy?.text('premiumSeparate')].filter(Boolean).join(' '):native.message(plan==='three_day'?'passTerms':'renewal');}
 function updateControls(){
  const busy=loading||restoring||purchaseAttempt!==null||paymentPending;
  for(const choice of choices){
   choice.input.checked=choice.product.productId===selectedId;
   choice.input.disabled=busy||!choice.available;
   choice.card.setAttribute('data-selected',String(choice.input.checked));
  }
  const choice=selected();
  buy.disabled=busy||!choice?.available;
  buy.textContent=choice?.product.plan==='remove_ads'
   ?window.VQAdCopy.text('purchase')+' · '+choice.product.formattedPrice:native.message('buy');
  voucher?.disable(busy);
  restore.disabled=loading||restoring||(purchaseAttempt!==null&&!purchaseAttempt.launched);
 }
 function select(productId){
  if(loading||restoring||purchaseAttempt!==null||paymentPending)return;
  const choice=choices.find(item=>item.product.productId===productId);
  if(!choice?.available)return;
  needsSelection=false;selectedId=productId;terms.textContent=planTerms(choice.product.plan);updateControls();
 }
 async function purchase(){
  const choice=selected();
  if(!choice?.available||loading||restoring||purchaseAttempt!==null||paymentPending)return;
  const attempt={launched:false};purchaseAttempt=attempt;updateControls();
  try{
   const result=await native.controller.purchase(choice.product.productId);
   // A callback can finish before the native launch promise resolves.
   if(purchaseAttempt!==attempt)return;
   if(result.responseCode!==0){purchaseAttempt=null;notice(result.responseCode===1?'cancelled':'failed');}
   else attempt.launched=true;
   // Launch OK does not establish a payment or unlock another purchase.
  }catch(error){
   if(purchaseAttempt===attempt){purchaseAttempt=null;if(error.nativeAge||error.message==='age_signals_restricted'){
    notice('');if(error.nativeAge)window.VQNativeAge?.show();else window.VQNativeAge?.recheckRequired();
   }else notice(error.message==='pass_repurchase_pending'?'passRepurchasePending':'failed');}
  }finally{updateControls();}
 }
 buy.onclick=purchase;
 function render(value){
  list.replaceChildren();choices=[];
  signIn.hidden=true;memberAccess.hidden=value.active!==true;
  // The generic Premium comparison excludes the standalone non-consumable.
  // A returned Play product alone cannot make a closed offer visible.
  const products=value.catalog.filter(product=>product.plan!=='remove_ads'||value.removeAdsPurchasesEnabled===true);
  premiumScope.hidden=products.some(product=>product.plan==='remove_ads');
  offers.hidden=value.active===true||!products.length;buy.hidden=offers.hidden;
  // This comparison contains benefits and durations only. Prices and checkout
  // remain exclusive to the signed context and native product catalog.
  planPreview.hidden=value.active===true||products.length>0;
  if(value.active===true){notice('membershipActive');return;}
  for(const product of products){
   const passWaiting=product.plan==='three_day'&&value.passRepurchasePending===true;
   const available=(product.plan==='remove_ads'?value.removeAdsPurchasesEnabled===true:value.purchasesEnabled===true)&&!passWaiting;
   const card=document.createElement('label');card.className='native-plan-option';card.setAttribute('data-unavailable',String(!available));
   const input=document.createElement('input');input.type='radio';input.name='native-plan';input.value=product.productId;input.setAttribute('aria-describedby','native-selected-terms');
   input.onchange=()=>select(product.productId);
   const content=document.createElement('span');content.className='native-plan-label';
   const name=document.createElement('span');name.className='native-plan-name';name.textContent=product.plan==='remove_ads'?window.VQAdCopy.text('purchase'):native.message(product.plan);
   const price=document.createElement('span');price.className='native-plan-price';price.textContent=product.formattedPrice;
   const period=document.createElement('span');period.className='native-plan-period';period.textContent=native.message(product.plan==='monthly'?'monthlyPeriod':product.plan==='annual'?'annualPeriod':'once');
   content.append(name,price,period);
   for(const [suffix,className] of [['Tag','native-plan-tag'],['Summary','native-plan-summary']]){
    const text=product.plan==='remove_ads'?window.VQAdCopy.text(suffix==='Tag'?'noRenewal':'premiumSeparate'):VQLocale.message?.('premiumValue.'+product.plan+suffix);
    if(text){const detail=document.createElement('span');detail.className=className;detail.textContent=text;content.append(detail);}
   }
   if(passWaiting){const waiting=document.createElement('span');waiting.className='native-plan-waiting';waiting.textContent=native.message('passRepurchasePending');content.append(waiting);}
   card.append(input,content);list.append(card);
   choices.push({card,input,product,available});
  }
  // A newly owned remove-ads option disappears on the next signed read.
  // Never silently change the buyer's choice into a renewing subscription,
  // including across a second refresh or an automatic resume.
  if(selectedId!==null&&!selected()?.available){selectedId=null;needsSelection=true;}
  if(selectedId===null&&!needsSelection)selectedId=choices.find(choice=>choice.available)?.product.productId??null;
  terms.textContent=selected()?planTerms(selected().product.plan):'';
  notice(!choices.some(choice=>choice.available)?'unavailable':null);
 }
 function previewMembership(){
  if(!loading)return;
  // Native restoration and the presentation read can finish after this page
  // starts loading. Their event only updates this locked loading view; a late
  // cache event cannot replace the final signed catalog response.
  const active=!!window.VQNativeSession?.presentationRevision&&window.VQNativeMemberState?.read()?.status==='active';
  memberAccess.hidden=!active;notice(active?'membershipActive':'loading');
 }
 window.addEventListener('vq:member-state',previewMembership);
 async function load(resultNotice){
  const revision=++loadRevision;loading=true;list.replaceChildren();choices=[];offers.hidden=true;buy.hidden=true;memberAccess.hidden=true;planPreview.hidden=true;signIn.hidden=true;updateControls();notice('loading');
  try{
   // Presentation only: show a recent account-bound member state immediately.
   // The purchase controls remain locked until the signed catalog is loaded.
   previewMembership();
   const value=await native.controller.load();
   if(revision!==loadRevision)return;
   render(value);
   if(value.active!==true&&resultNotice&&(resultNotice!=='restored'||(value.purchasesEnabled&&value.catalog.length)))notice(resultNotice);
  }catch(error){if(revision===loadRevision){const loginRequired=error.message==='login_required';memberAccess.hidden=true;planPreview.hidden=false;signIn.hidden=!loginRequired;notice(loginRequired?'signIn':'unavailable');}}
  finally{if(revision===loadRevision){loading=false;updateControls();}}
 }
 async function refreshMemberPresentation(){
  // A Play restore can return no receipts or fail without a progress event.
  // Re-read the shared Premium authority instead of inferring free/paid state
  // from that result or from the Google catalog alone.
  const state=window.VQNativeMemberState;
  try{if(state)await (state.refreshAuthoritative?.()??state.refresh?.());}catch{}
 }
 restore.onclick=async()=>{
  if(loading||restoring||(purchaseAttempt!==null&&!purchaseAttempt.launched))return;
  restoring=true;updateControls();notice('restoring');
  try{
   const value=await native.controller.restore();paymentPending=value.pending===true;
   if(value.purchaseFlowFinished===true)purchaseAttempt=null;
   await Promise.all([load(paymentPending?'pending':'restored'),refreshMemberPresentation()]);
  }catch(error){
   if(error.message==='login_required'){
    choices=[];list.replaceChildren();offers.hidden=true;buy.hidden=true;memberAccess.hidden=true;planPreview.hidden=false;signIn.hidden=false;notice('signIn');
   }else notice('failed');
   await refreshMemberPresentation();
  }
  finally{restoring=false;updateControls();}
 };
 window.addEventListener('vq:native-purchase-result',event=>{
  purchaseAttempt=null;
  if(event.detail?.cancelled||event.detail?.failed){notice(event.detail.cancelled?'cancelled':'failed');updateControls();return;}
  paymentPending=event.detail?.pending===true;
  // Only a fresh authoritative context can display active membership.
  void load(paymentPending?'pending':'restored');
 });
 // Resume only re-reads signed context; it never repeats a purchase.
 window.addEventListener('pageshow',event=>{if(event.persisted&&window.VQNativeSession)void load();});
 let wasHidden=document.visibilityState==='hidden';
 document.addEventListener?.('visibilitychange',()=>{
  if(document.visibilityState==='hidden'){wasHidden=true;return;}
  if(wasHidden){wasHidden=false;if(window.VQNativeSession)void load();}
 });
 void load();
})();
