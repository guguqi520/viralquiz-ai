/* The simulator preview can inspect its native closed gate; it cannot buy. */
(()=>{'use strict';
 const native=window.VQNative,status=document.getElementById('native-billing-status');
 document.title=native.message('title')+' · '+(window.VQLocale?.appName?.()||'ViralQuiz');
 window.VQVoucher?.mount('apple_storekit2');
 document.getElementById('native-products').replaceChildren();
 // A description preview never exposes purchase controls or invented prices.
 document.getElementById('native-plan-preview').hidden=false;
 const restore=document.getElementById('native-restore');restore.disabled=true;restore.hidden=true;
 document.getElementById('native-quantity').hidden=true;
 status.textContent=native.message('unavailable');
 const account=document.getElementById('native-account-action');
 account.dataset.native=native.session()?'checkAccount':'signIn';
 account.textContent=native.message(account.dataset.native);
 account.href=native.link('member-login.html?next=plans.html');
 account.hidden=false;
 native.plugin?.readiness?.().then(value=>{
  document.documentElement.dataset.nativePurchaseGate=value.platform==='apple_storekit2'&&value.purchasesEnabled===false?'closed':'unavailable';
 }).catch(()=>{document.documentElement.dataset.nativePurchaseGate='unavailable';});
})();
