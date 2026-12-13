/* Controlled presentation only: no auth requests, credentials or capability discovery. */
(function(root){'use strict';
 const providers=Object.freeze(['google','facebook','apple']);
 const names=Object.freeze({google:'Google',facebook:'Facebook',apple:'Apple'});
 const notices=new Set(['linked','unavailable','cancelled','signInFailed','linkFailed','accountChanged','linkedElsewhere']);
 function text(key,vars={}){
  const locale=root.VQLocale?.get?.()||'en';
  const template=root.VQSocialAuthCopy?.[locale]?.[key]??root.VQSocialAuthCopy?.en?.[key];
  if(typeof template!=='string')return '';
  return template.replace(/\{([A-Za-z0-9_]+)\}/g,(_,name)=>Object.hasOwn(vars,name)?String(vars[name]):'');
 }
 function nativeEnvironment(){
  try{return !!root.VQNative||root.location?.protocol==='capacitor:'||
   root.Capacitor?.isNativePlatform?.()===true||['android','ios'].includes(root.Capacitor?.getPlatform?.());}
  catch{return true;}
 }
 function normalize(value){
  const source=value&&typeof value==='object'?value:{};
  const signedIn=source.signedIn===true;
  const enabled=providers.filter(provider=>source.providers?.[provider]===true);
  const linked=signedIn&&Array.isArray(source.linkedProviders)?source.linkedProviders.filter(provider=>providers.includes(provider)):[];
  const raw=source.pending;
  let pending=null;
  if(raw!=null){
   const action=['signin','link'].includes(raw.action)?raw.action:null;
   const provider=providers.includes(raw.provider)?raw.provider:null;
   // A stale link operation must not survive a transition to signed out.
   if(!(action==='link'&&!signedIn))pending={action,provider};
  }
  let notice=notices.has(source.notice?.key)?source.notice.key:null;
  if(!signedIn&&['linked','linkFailed','linkedElsewhere'].includes(notice))notice=null;
  return {available:source.ready===true&&source.platform==='web'&&enabled.length>0&&!nativeEnvironment(),
   signedIn,enabled,linked,pending,notice,busy:source.busy===true};
 }
 function mount({signInHost,accountHost,controller}={}){
  const document=signInHost?.ownerDocument||root.document;
  if(!document?.createElement||!signInHost?.replaceChildren||!accountHost?.replaceChildren||signInHost===accountHost)
   throw new TypeError('social_auth_hosts_required');
  if(!controller||['beginSignIn','beginLink','cancel'].some(name=>typeof controller[name]!=='function'))
   throw new TypeError('social_auth_controller_required');
  if(!root.VQSocialAuthCopy?.en)throw new TypeError('social_auth_copy_required');
  let view=normalize(null),destroyed=false,command=null,cancelling=false,revision=0;
  const listeners=[];
  function node(tag,className){const value=document.createElement(tag);if(className)value.className=className;return value;}
  function replace(element,children){
   const current=Array.from(element.children);
   if(current.length!==children.length||current.some((child,index)=>child!==children[index]))element.replaceChildren(...children);
  }
  function listen(element,handler){element.addEventListener('click',handler);listeners.push([element,handler]);}
  function button(className){const value=node('button',className);value.type='button';return value;}
  function status(){const value=node('p','social-auth-status');value.setAttribute('role','status');value.setAttribute('aria-live','polite');value.setAttribute('aria-atomic','true');return value;}
  const signInBlock=node('section','social-auth');signInBlock.setAttribute('role','group');
  const signInButtons=node('div','social-auth-buttons'),signInNote=node('p','social-auth-note'),signInStatus=status();
  const signInCancel=button('social-auth-cancel');
  signInBlock.append(signInButtons,signInNote,signInStatus,signInCancel);
  const details=node('details','social-auth-details'),summary=node('summary');
  const linkNote=node('p','social-auth-note'),list=node('ul','social-auth-list'),accountStatus=status(),accountCancel=button('social-auth-cancel');
  details.append(summary,linkNote,list,accountStatus,accountCancel);
  const controls=new Map();
  for(const provider of providers){
   const signIn=button('social-auth-provider'),link=button('social-auth-link');
   for(const [element,action] of [[signIn,'signin'],[link,'link']]){
    element.setAttribute('data-social-provider',provider);element.setAttribute('data-social-action',action);
    listen(element,()=>invoke(action,provider));
   }
   const row=node('li','social-auth-row'),name=node('span','social-auth-name'),linked=node('span','social-auth-linked');
   name.textContent=names[provider];row.setAttribute('data-social-row',provider);
   controls.set(provider,{signIn,link,row,name,linked});
  }
  function pending(){return view.pending||command;}
  function socialBusy(){return !!pending()||cancelling;}
  function busy(){return view.busy||socialBusy();}
  function allowed(action,provider){return !destroyed&&view.available&&view.enabled.includes(provider)&&!busy()&&
   (action==='signin'?!view.signedIn:view.signedIn&&!view.linked.includes(provider));}
  function announce(){
   if(view.notice)return text(view.notice);
   const operation=pending();
   return operation?.provider&&operation.action?text(operation.action==='link'?'workingLink':'workingSignIn',{provider:names[operation.provider]}):'';
  }
  function render(){
   if(destroyed)return;
   const showSignIn=view.available&&!view.signedIn,showAccount=view.available&&view.signedIn;
   signInHost.hidden=!showSignIn;accountHost.hidden=!showAccount;
   replace(signInHost,showSignIn?[signInBlock]:[]);
   replace(accountHost,showAccount?[details]:[]);
   signInBlock.setAttribute('aria-label',text('methodsTitle'));
   signInBlock.setAttribute('aria-busy',String(busy()));details.setAttribute('aria-busy',String(busy()));
   summary.textContent=text('securityTitle');list.setAttribute('aria-label',text('methodsTitle'));
   signInNote.textContent=showSignIn?text('existingAccountWarning'):'';
   linkNote.textContent=showAccount?text('linkWarning'):'';
   const signInNodes=[],rows=[];
   for(const provider of providers){
    const item=controls.get(provider),variables={provider:names[provider]};
    item.signIn.textContent=text('signIn',variables);item.link.textContent=text('link',variables);
    item.signIn.disabled=busy();item.link.disabled=busy();
    item.linked.textContent=showAccount&&view.linked.includes(provider)?text('linked'):'';
    replace(item.row,showAccount&&view.enabled.includes(provider)?[item.name,view.linked.includes(provider)?item.linked:item.link]:[]);
    if(!view.enabled.includes(provider))continue;
    if(showSignIn)signInNodes.push(item.signIn);
    if(showAccount)rows.push(item.row);
   }
   replace(signInButtons,signInNodes);replace(list,rows);
   const message=announce();signInStatus.textContent=showSignIn?message:'';accountStatus.textContent=showAccount?message:'';
   for(const cancel of [signInCancel,accountCancel]){cancel.textContent=text('cancel');cancel.hidden=!socialBusy();cancel.disabled=cancelling;}
   if(showAccount&&(pending()?.action==='link'||['linked','linkFailed','linkedElsewhere','accountChanged'].includes(view.notice)))details.open=true;
  }
  function settle(result,operationRevision,finish){
   // The controller publishes fixed notice keys through update(). Never display
   // raw exception text or let a rejected async controller create an unhandled rejection.
   Promise.resolve(result).then(()=>undefined,()=>undefined).then(()=>{
    if(destroyed||operationRevision!==revision)return;finish();render();
   });
  }
  function invoke(action,provider){
   if(!allowed(action,provider))return;
   const operationRevision=++revision;command={action,provider};render();
   let result;
   try{result=controller[action==='signin'?'beginSignIn':'beginLink'](provider);}
   catch{result=undefined;}
   settle(result,operationRevision,()=>{command=null;});
  }
  function cancel(){
   if(destroyed||!view.available||!socialBusy()||cancelling)return;
   const operationRevision=++revision;command=null;cancelling=true;render();
   let result;try{result=controller.cancel();}catch{result=undefined;}
   settle(result,operationRevision,()=>{cancelling=false;});
  }
  listen(signInCancel,cancel);listen(accountCancel,cancel);
  function update(value){
   if(destroyed)return;
   const next=normalize(value);
   if(view.signedIn&&!next.signedIn){revision++;command=null;cancelling=false;details.open=false;}
   view=next;render();
  }
  function destroy(){
   if(destroyed)return;destroyed=true;revision++;command=null;view=normalize(null);
   for(const [element,handler] of listeners)element.removeEventListener('click',handler);
   details.open=false;list.replaceChildren();signInStatus.textContent='';accountStatus.textContent='';
   signInHost.replaceChildren();accountHost.replaceChildren();signInHost.hidden=true;accountHost.hidden=true;
  }
  render();return Object.freeze({update,destroy});
 }
 const api=Object.freeze({mount});root.VQSocialAuthUI=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
