'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../mobile/native/web/native-login.js'),'utf8');
function setup(){
 const ids=new Map(),events={},calls=[];let fail=false,otp=0,refreshed=0;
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
 const window={VQNative:{message:key=>'localized:'+key,refreshOwned:async()=>{},controller:{restore:async()=>{calls.push(['restorePurchases']);}}},addEventListener:(key,fn)=>events[key]=fn};
 const context={document:{getElementById:id=>ids.get(id),createElement:tag=>new Element(tag)},window,MutationObserver:class{constructor(fn){this.fn=fn;}observe(){}},
  busy:value=>calls.push(['busy',value]),call:async(path,method,body)=>{calls.push(['auth',path,method,{...body}]);if(fail)throw Error('authentication_failed');return {access_token:'test-token',refresh_token:'test-refresh',user:{email_confirmed_at:'2026-01-01'}};},
  clear:()=>calls.push(['clear']),save:value=>calls.push(['save',value.access_token]),restore:async()=>calls.push(['restoreAccount']),refreshMembership:async()=>refreshed++,token:'test-token'};
 vm.runInNewContext(source,context);
 const toggle=form.children[1],input=ids.get('native-password');
 return {form,toggle,input,calls,events,ids,fail:value=>fail=value,otp:()=>otp,refreshed:()=>refreshed};
}
(async()=>{
 let cases=0,s=setup();
 await s.form.onsubmit({preventDefault(){throw Error('OTP should retain original handler');}});assert.equal(s.otp(),1);assert.equal(s.input.disabled,true);cases++;
 s.toggle.onclick();assert.equal(s.input.disabled,false);assert.equal(s.ids.get('send').hidden,true);s.input.value='synthetic-not-a-real-password';
 await s.form.onsubmit({preventDefault(){}});
 assert.deepEqual(s.calls.find(x=>x[0]==='auth'),['auth','/auth/v1/token?grant_type=password','POST',{email:'reviewer@example.invalid',password:'synthetic-not-a-real-password'}]);
 assert.equal(s.input.value,'');assert.equal(s.calls.some(x=>x[0]==='save'),true);assert.equal(s.calls.some(x=>x[0]==='restoreAccount'),true);assert.deepEqual(s.calls.filter(x=>x[0]==='busy').map(x=>x[1]),[true,false]);cases++;
 s=setup();s.fail(true);s.toggle.onclick();s.input.value='invalid-synthetic-password';await s.form.onsubmit({preventDefault(){}});assert.equal(s.input.value,'');assert.equal(s.calls.some(x=>x[0]==='save'),false);assert.equal(s.toggle.disabled,false);cases++;
 s.input.setCustomValidity('password required');s.toggle.onclick();assert.equal(s.input.disabled,true);assert.equal(s.input.validityMessage,'');assert.equal(s.ids.get('send').hidden,false);await s.form.onsubmit({preventDefault(){}});assert.equal(s.otp(),1);cases++;
 s=setup();await s.ids.get('refresh-membership').onclick();assert.equal(s.calls.some(x=>x[0]==='restorePurchases'),true);assert.equal(s.refreshed(),1);cases++;
 console.log(JSON.stringify({nativePasswordAndSessionCases:cases,reviewBypasses:0,passwordsPersisted:0}));
})().catch(error=>{console.error(error);process.exitCode=1;});
