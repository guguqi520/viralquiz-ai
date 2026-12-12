/* Normal Supabase password authentication for existing accounts, native only.
 * No review bypass, universal credential, stored password or special entitlement. */
(()=>{'use strict';
 const form=document.getElementById('request'),native=window.VQNative;
 if(!form||!native)return;
 const intro=document.querySelector?.('.account-intro');
 if(intro){for(const key of ['data-i18n','data-en','data-zh'])intro.removeAttribute(key);intro.textContent=native.message('signInIntro');}
 let passwordMode=false,working=false;
 const management=window.VQNativeAge?.managementOnly()===true;
 if(management){
  document.body.dataset.nativeAgeManagement='true';
  const preferences=document.getElementById('preferences');if(preferences)preferences.hidden=true;
  const ageFields=document.getElementById('login-age-fields');if(ageFields)ageFields.hidden=true;
  const info=document.createElement('p');info.className='native-age-management-note';info.textContent=window.VQNativeAge.message('management');
  const play=document.createElement('a');play.href=native.link('member-login.html');play.textContent=window.VQNativeAge.message('playSignIn');
  form.prepend(info,play);
 }
 const otpSubmit=form.onsubmit;
 const toggle=document.createElement('button');toggle.type='button';toggle.className='native-password-toggle';toggle.textContent=native.message('usePassword');
 const box=document.createElement('div');box.className='native-password-panel';box.hidden=true;
 const label=document.createElement('label');label.htmlFor='native-password';label.textContent=native.message('password');
 const input=document.createElement('input');input.type='password';input.id='native-password';input.autocomplete='current-password';input.maxLength=1024;input.disabled=true;
 const note=document.createElement('p');note.textContent=native.message('passwordNote');
 const submit=document.createElement('button');submit.type='submit';submit.textContent=native.message('passwordSubmit');
 const status=document.createElement('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 box.append(label,input,note,submit,status);form.append(box,toggle);
 input.addEventListener('input',()=>input.setCustomValidity(''));
 input.addEventListener('invalid',()=>input.setCustomValidity(native.message('passwordRequired')));
 toggle.onclick=()=>{
  if(working)return;
  passwordMode=!passwordMode;box.hidden=!passwordMode;input.required=passwordMode;input.disabled=!passwordMode;input.setCustomValidity('');input.value='';
  document.getElementById('send').hidden=passwordMode;
  const ageFields=document.getElementById('login-age-fields');if(ageFields)ageFields.hidden=passwordMode||management;
  toggle.textContent=native.message(passwordMode?'useCode':'usePassword');
 };
 form.onsubmit=async event=>{
  if(!passwordMode){return otpSubmit?.call(form,event);}
  event.preventDefault();if(working)return;
  if(!form.reportValidity())return;
  working=true;submit.disabled=true;toggle.disabled=true;busy(true);status.textContent=native.message('passwordWorking');
  const generation=typeof authGeneration==='number'?authGeneration:null;
  try{
   if(window.VQNativeSession)await window.VQNativeSession.ready;
   if(generation!==null&&generation!==authGeneration)throw Error('session_changed');
   const result=await call('/auth/v1/token?grant_type=password','POST',{email:document.getElementById('email').value.trim(),password:input.value});
   if(generation!==null&&generation!==authGeneration)throw Error('session_changed');
   if(!result?.user?.email_confirmed_at)throw Error('email_not_verified');
   await clear();await save(result);input.value='';await restore();status.textContent='';
  }catch{status.textContent=native.message('passwordFailed');}
  finally{input.value='';working=false;submit.disabled=false;toggle.disabled=false;busy(false);}
 };
 // The shared member controller already consumes receipt progress. Do not
 // start a second legacy membership request for every restored receipt.
 window.addEventListener('vq:native-purchase-checked',()=>{if(token&&!window.VQNativeMemberState)void refreshMembership();});
 const account=document.getElementById('account');
 if(account&&typeof MutationObserver==='function')new MutationObserver(()=>{
  if(!account.classList.contains('hidden')){void native.refreshOwned();void window.VQNativeMemberState?.refresh();}
 }).observe(account,{attributes:true,attributeFilter:['class']});
 // Also invalidate tab-scoped iOS presentation synchronously on local sign-out.
 const logout=document.getElementById('logout');
 if(logout){const signOut=logout.onclick;logout.onclick=event=>{
  const operation=signOut?.call(logout,event);
  window.dispatchEvent(new CustomEvent('vq:native-session-changed',{detail:{reason:'cleared'}}));
  return operation;
 };}
 document.getElementById('refresh-membership').onclick=async()=>{
  if(!token)return;const button=document.getElementById('refresh-membership');button.disabled=true;
  try{await native.controller?.restore();}catch{}finally{
   try{
    const memberState=window.VQNativeMemberState;
    // An empty receipt list after a refund emits no purchase-progress event.
    // The player's explicit refresh must still bypass the navigation cache.
    if(memberState)await (memberState.refreshAuthoritative?.()??memberState.refresh());
    else await refreshMembership();
   }
   finally{button.disabled=false;}
  }
 };
})();
