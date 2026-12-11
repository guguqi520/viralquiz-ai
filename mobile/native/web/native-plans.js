(()=>{'use strict';
 const native=window.VQNative,status=document.getElementById('native-billing-status'),list=document.getElementById('native-products'),restore=document.getElementById('native-restore');
 document.title=native.message('title')+' · ViralQuiz AI';
 document.getElementById('native-quantity').hidden=!VQLocale.isExtended();
 const notice=key=>{status.textContent=native.message(key);};
 let buttons=[],loading=false,restoring=false,purchaseAttempt=null,paymentPending=false,loadRevision=0;
 function updateControls(){
  for(const {button,available} of buttons)button.disabled=!available||loading||restoring||purchaseAttempt!==null||paymentPending;
  restore.disabled=loading||restoring||(purchaseAttempt!==null&&!purchaseAttempt.launched);
 }
 async function purchase(productId){
  if(loading||restoring||purchaseAttempt!==null||paymentPending)return;
  const attempt={launched:false};purchaseAttempt=attempt;updateControls();
  try{
   const result=await native.controller.purchase(productId);
   // The Play callback can arrive before the launch promise. It owns the
   // final result; a late launch response must not overwrite that result.
   if(purchaseAttempt!==attempt)return;
   if(result.responseCode!==0){purchaseAttempt=null;notice(result.responseCode===1?'cancelled':'failed');}
   else attempt.launched=true;
   // OK only means the payment panel opened. Keep purchases unavailable
   // until the purchase callback has been processed by the server.
  }catch(error){
   if(purchaseAttempt===attempt){purchaseAttempt=null;notice(error.message==='pass_repurchase_pending'?'passRepurchasePending':'failed');}
  }finally{updateControls();}
 }
 function render(value){
  list.replaceChildren();buttons=[];
  if(value.active===true){notice('membershipActive');return;}
  for(const product of value.catalog){
   const card=document.createElement('section');card.className='native-card';
   const title=document.createElement('h2');title.textContent=native.message(product.plan);card.append(title);
   const price=document.createElement('p');price.className='native-price';price.textContent=product.formattedPrice;card.append(price);
   const period=document.createElement('p');period.className='native-period';period.textContent=native.message(product.plan==='monthly'?'monthlyPeriod':product.plan==='annual'?'annualPeriod':'once');card.append(period);
   const passWaiting=product.plan==='three_day'&&value.passRepurchasePending===true;
   if(passWaiting){const waiting=document.createElement('p');waiting.className='native-muted';waiting.textContent=native.message('passRepurchasePending');card.append(waiting);}
   const action=document.createElement('button');action.type='button';action.textContent=native.message('buy');
   buttons.push({button:action,available:value.purchasesEnabled===true&&!passWaiting});
   action.onclick=()=>purchase(product.productId);
   card.append(action);list.append(card);
  }
  if(!value.purchasesEnabled||!value.catalog.length)notice('unavailable');else status.textContent=native.message('billingTerms');
 }
 async function load(resultNotice){
  const revision=++loadRevision;loading=true;list.replaceChildren();buttons=[];updateControls();notice('loading');
  try{
   const value=await native.controller.load();
   if(revision!==loadRevision)return;
   render(value);
   if(value.active!==true&&resultNotice&&(resultNotice!=='restored'||(value.purchasesEnabled&&value.catalog.length)))notice(resultNotice);
  }catch(error){if(revision===loadRevision)notice(error.message==='login_required'?'signIn':'unavailable');}
  finally{if(revision===loadRevision){loading=false;updateControls();}}
 }
 restore.onclick=async()=>{
  if(loading||restoring||(purchaseAttempt!==null&&!purchaseAttempt.launched))return;
  restoring=true;updateControls();notice('restoring');
  try{
   const value=await native.controller.restore();paymentPending=value.pending===true;
   if(value.purchaseFlowFinished===true)purchaseAttempt=null;
   await load(paymentPending?'pending':'restored');
  }catch(error){notice(error.message==='login_required'?'signIn':'failed');}
  finally{restoring=false;updateControls();}
 };
 window.addEventListener('vq:native-purchase-result',event=>{
  purchaseAttempt=null;
  if(event.detail?.cancelled||event.detail?.failed){notice(event.detail.cancelled?'cancelled':'failed');updateControls();return;}
  paymentPending=event.detail?.pending===true;
  // Receipts never activate membership in the UI. Reload the authoritative
  // server context to remove stale offers only when access is confirmed.
  void load(paymentPending?'pending':'restored');
 });
 void load();
})();
