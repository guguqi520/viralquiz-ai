'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../mobile/native/web/native-login.js'),'utf8');
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const tick=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
function setup({memberState=true,authoritative=true,ageFields=true,restorePurchases,refreshMemberState,refreshLegacy}={}){
 const ids=new Map(),events={},calls=[],observers=[],signals=[];let fail=false,otp=0,refreshed=0,memberRefreshed=0,authoritativeRefreshed=0;
 class Element{
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.value='';this.hidden=false;this.listeners={};this.classList={contains:()=>false};this.disabled=false;}
  set id(value){this._id=value;ids.set(value,this);}get id(){return this._id;}
  append(...values){this.children.push(...values);}setAttribute(key,value){this[key]=value;}
  addEventListener(name,handler){this.listeners[name]=handler;}
  setCustomValidity(value){this.validityMessage=value;}
  reportValidity(){return true;}
 }
 const add=(id,tag='div')=>{const item=new Element(tag);item.id=id;return item;};
 const form=add('request','form');form.onsubmit=async()=>{otp++;};
 add('send','button');add('email','input').value='reviewer@example.invalid';add('account');add('refresh-membership','button');
 if(ageFields)add('login-age-fields');
 add('logout','button').onclick=async()=>calls.push(['localSignOut']);
 const window={VQNative:{message:key=>'localized:'+key,refreshOwned:async()=>calls.push(['refreshOwned']),controller:{restore:async()=>{calls.push(['restorePurchases']);return restorePurchases?.();}}},
  VQNativeMemberState:{refresh:async()=>{memberRefreshed++;return refreshMemberState?.();}},addEventListener:(key,fn)=>events[key]=fn,dispatchEvent:event=>{signals.push(event);events[event.type]?.(event);}};
 if(authoritative)window.VQNativeMemberState.refreshAuthoritative=async()=>{authoritativeRefreshed++;memberRefreshed++;return refreshMemberState?.();};
 if(!memberState)delete window.VQNativeMemberState;
 const context={document:{getElementById:id=>ids.get(id),createElement:tag=>new Element(tag)},window,MutationObserver:class{constructor(fn){observers.push(fn);}observe(){}},
  CustomEvent:class{constructor(type,{detail}){this.type=type;this.detail=detail;}},
  busy:value=>calls.push(['busy',value]),call:async(path,method,body)=>{calls.push(['auth',path,method,{...body}]);if(fail)throw Error('authentication_failed');return {access_token:'test-token',refresh_token:'test-refresh',user:{email_confirmed_at:'2026-01-01'}};},
  clear:()=>calls.push(['clear']),save:value=>calls.push(['save',value.access_token]),restore:async()=>calls.push(['restoreAccount']),refreshMembership:async()=>{refreshed++;return refreshLegacy?.();},token:'test-token'};
 vm.runInNewContext(source,context);
 const toggle=form.children[1],input=ids.get('native-password');
 return {form,toggle,input,calls,events,ids,observers,signals,fail:value=>fail=value,otp:()=>otp,refreshed:()=>refreshed,memberRefreshed:()=>memberRefreshed,authoritativeRefreshed:()=>authoritativeRefreshed};
}
(async()=>{
 let cases=0,s=setup();
 await s.form.onsubmit({preventDefault(){throw Error('OTP should retain original handler');}});assert.equal(s.otp(),1);assert.equal(s.input.disabled,true);cases++;
 s.toggle.onclick();assert.equal(s.input.disabled,false);assert.equal(s.ids.get('send').hidden,true);assert.equal(s.ids.get('login-age-fields').hidden,true);s.input.value='synthetic-not-a-real-password';
 await s.form.onsubmit({preventDefault(){}});
 assert.deepEqual(s.calls.find(x=>x[0]==='auth'),['auth','/auth/v1/token?grant_type=password','POST',{email:'reviewer@example.invalid',password:'synthetic-not-a-real-password'}]);
 assert.equal(s.input.value,'');assert.equal(s.calls.some(x=>x[0]==='save'),true);assert.equal(s.calls.some(x=>x[0]==='restoreAccount'),true);assert.deepEqual(s.calls.filter(x=>x[0]==='busy').map(x=>x[1]),[true,false]);cases++;
 s=setup();s.fail(true);s.toggle.onclick();s.input.value='invalid-synthetic-password';await s.form.onsubmit({preventDefault(){}});assert.equal(s.input.value,'');assert.equal(s.calls.some(x=>x[0]==='save'),false);assert.equal(s.toggle.disabled,false);cases++;
 s.input.setCustomValidity('password required');s.toggle.onclick();assert.equal(s.input.disabled,true);assert.equal(s.input.validityMessage,'');assert.equal(s.ids.get('send').hidden,false);assert.equal(s.ids.get('login-age-fields').hidden,false);await s.form.onsubmit({preventDefault(){}});assert.equal(s.otp(),1);cases++;
 s=setup({ageFields:false});s.toggle.onclick();assert.equal(s.input.disabled,false);s.toggle.onclick();assert.equal(s.input.disabled,true);cases++;
 s=setup({restorePurchases:async()=>({verifiedRequests:0,pending:false})});await s.ids.get('refresh-membership').onclick();assert.equal(s.calls.some(x=>x[0]==='restorePurchases'),true);assert.equal(s.refreshed(),0);assert.equal(s.memberRefreshed(),1);assert.equal(s.authoritativeRefreshed(),1,'An empty Play restore must still bypass the navigation cache');assert.equal(s.ids.get('refresh-membership').disabled,false);cases++;
 s=setup({authoritative:false});await s.ids.get('refresh-membership').onclick();assert.equal(s.memberRefreshed(),1);assert.equal(s.refreshed(),0);cases++;
 s=setup();for(let i=0;i<4;i++)s.events['vq:native-purchase-checked']({detail:{active:true}});await tick();
 assert.equal(s.refreshed(),0,'Shared member controller owns receipt progress; do not add legacy requests');
 assert.equal(s.memberRefreshed(),0,'The shared controller already subscribes to progress itself');cases++;
 s=setup({memberState:false});s.events['vq:native-purchase-checked']();await tick();assert.equal(s.refreshed(),1);
 await s.ids.get('refresh-membership').onclick();assert.equal(s.refreshed(),2);assert.equal(s.memberRefreshed(),0);assert.equal(s.ids.get('refresh-membership').disabled,false);cases++;
 const restoring=deferred(),checking=deferred();s=setup({restorePurchases:()=>restoring.promise,refreshMemberState:()=>checking.promise});
 const button=s.ids.get('refresh-membership'),operation=button.onclick();assert.equal(button.disabled,true);await tick();
 s.events['vq:native-purchase-checked']();assert.equal(s.refreshed(),0);assert.equal(s.memberRefreshed(),0);
 restoring.resolve();await tick();assert.equal(s.memberRefreshed(),1);assert.equal(s.refreshed(),0);assert.equal(button.disabled,true);
 checking.resolve();await operation;assert.equal(button.disabled,false);cases++;
 s=setup({restorePurchases:async()=>{throw Error('synthetic Play failure');}});await s.ids.get('refresh-membership').onclick();
 assert.equal(s.memberRefreshed(),1);assert.equal(s.refreshed(),0);assert.equal(s.ids.get('refresh-membership').disabled,false);cases++;
 s=setup({refreshMemberState:async()=>{throw Error('synthetic member check failure');}});
 await s.ids.get('refresh-membership').onclick().catch(error=>assert.match(error.message,/synthetic member check failure/));
 assert.equal(s.memberRefreshed(),1);assert.equal(s.refreshed(),0);assert.equal(s.ids.get('refresh-membership').disabled,false);cases++;
 s=setup({memberState:false,refreshLegacy:async()=>{throw Error('synthetic legacy check failure');}});
 await s.ids.get('refresh-membership').onclick().catch(error=>assert.match(error.message,/synthetic legacy check failure/));
 assert.equal(s.refreshed(),1);assert.equal(s.memberRefreshed(),0);assert.equal(s.ids.get('refresh-membership').disabled,false);cases++;
 s=setup();s.observers[0]();assert.equal(s.memberRefreshed(),1);assert.equal(s.authoritativeRefreshed(),0);assert.equal(s.calls.some(x=>x[0]==='refreshOwned'),true);cases++;
 s=setup();await s.ids.get('logout').onclick();assert.equal(s.calls.some(x=>x[0]==='localSignOut'),true);
 assert.equal(s.signals[0].type,'vq:native-session-changed');assert.equal(s.signals[0].detail.reason,'cleared');assert.deepEqual(Object.keys(s.signals[0].detail),['reason']);cases++;
 console.log(JSON.stringify({nativePasswordAndSessionCases:cases,reviewBypasses:0,passwordsPersisted:0}));
})().catch(error=>{console.error(error);process.exitCode=1;});
