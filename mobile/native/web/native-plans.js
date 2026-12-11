(()=>{'use strict';
 const native=window.VQNative,status=document.getElementById('native-billing-status'),list=document.getElementById('native-products'),restore=document.getElementById('native-restore');
 document.title=native.message('title')+' · ViralQuiz AI';
 document.getElementById('native-quantity').hidden=!VQLocale.isExtended();
 const notice=key=>{status.textContent=native.message(key);};
 function render(value){
  list.replaceChildren();
  if(value.active===true){notice('membershipActive');return;}
  for(const product of value.catalog){
   const card=document.createElement('section');card.className='native-card';
   const title=document.createElement('h2');title.textContent=native.message(product.plan);card.append(title);
   const price=document.createElement('p');price.className='native-price';price.textContent=product.formattedPrice;card.append(price);
   const period=document.createElement('p');period.className='native-period';period.textContent=native.message(product.plan==='monthly'?'monthlyPeriod':product.plan==='annual'?'annualPeriod':'once');card.append(period);
   const passWaiting=product.plan==='three_day'&&value.passRepurchasePending===true;
   if(passWaiting){const waiting=document.createElement('p');waiting.className='native-muted';waiting.textContent=native.message('passRepurchasePending');card.append(waiting);}
   const action=document.createElement('button');action.type='button';action.textContent=native.message('buy');action.disabled=!value.purchasesEnabled||passWaiting;
   action.onclick=async()=>{action.disabled=true;try{const result=await native.controller.purchase(product.productId);if(result.responseCode===1)notice('cancelled');else if(result.responseCode!==0)notice('failed');}catch(error){notice(error.message==='pass_repurchase_pending'?'passRepurchasePending':'failed');}finally{action.disabled=!value.purchasesEnabled||passWaiting;}};
   card.append(action);list.append(card);
  }
  if(!value.purchasesEnabled||!value.catalog.length)notice('unavailable');else status.textContent=native.message('billingTerms');
 }
 async function load(){
  try{render(await native.controller.load());}catch(error){notice(error.message==='login_required'?'signIn':'unavailable');}
 }
 restore.onclick=async()=>{restore.disabled=true;notice('restoring');try{const value=await native.controller.restore();notice(value.pending?'pending':'restored');}catch(error){notice(error.message==='login_required'?'signIn':'failed');}finally{restore.disabled=false;}};
 window.addEventListener('vq:native-purchase-result',event=>{notice(event.detail?.cancelled?'cancelled':event.detail?.failed?'failed':event.detail?.pending?'pending':'restored');});
 void load();
})();
