'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');
const source=fs.readFileSync(path.join(__dirname,'../mobile/native/web/native-plans.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
function context(overrides={}){return {active:false,purchasesEnabled:true,catalog:[
 {plan:'monthly',productId:'general_premium_monthly_google',formattedPrice:'A$9.99'},
 {plan:'annual',productId:'general_premium_annual_google',formattedPrice:'A$79.99'},
 {plan:'three_day',productId:'general_pass_3d_google',formattedPrice:'A$2.99'}
],...overrides};}
function page({load,purchase,restore}={}){
 class Element{
  constructor(tag){this.tagName=tag;this.children=[];this.disabled=false;this.hidden=false;this.textContent='';}
  append(...items){this.children.push(...items);}
  replaceChildren(...items){this.children=[...items];}
 }
 const elements=Object.fromEntries(['native-billing-status','native-products','native-restore','native-quantity'].map(id=>[id,new Element(id)]));
 const listeners=new Map(),calls={load:0,purchase:[],restore:0};
 let current=context();
 const controller={
  load:async()=>{calls.load++;return load?load():current;},
  purchase:async productId=>{calls.purchase.push(productId);return purchase?purchase(productId):{responseCode:0};},
  restore:async()=>{calls.restore++;return restore?restore():{pending:false,purchaseFlowFinished:true};}
 };
 const window={VQNative:{message:key=>key,controller},addEventListener:(name,fn)=>listeners.set(name,fn)};
 vm.runInNewContext(source,{window,document:{title:'',getElementById:id=>elements[id],createElement:tag=>new Element(tag)},VQLocale:{isExtended:()=>false}});
 return {calls,elements,setContext:value=>current=value,
  buttons:()=>elements['native-products'].children.flatMap(card=>card.children.filter(child=>child.tagName==='button')),
  status:()=>elements['native-billing-status'].textContent,
  emit:detail=>listeners.get('vq:native-purchase-result')({detail}),
  restore:()=>elements['native-restore'].onclick()};
}

test('keeps every purchase action locked until the Play callback, including after launch OK',async()=>{
 const p=page();await tick();
 const buttons=p.buttons();await buttons[0].onclick();
 assert.equal(p.calls.purchase.length,1);
 assert.ok(p.buttons().every(button=>button.disabled));
 assert.equal(p.elements['native-restore'].disabled,false);
 await buttons[1].onclick();
 assert.equal(p.calls.purchase.length,1);assert.equal(p.calls.restore,0);
 p.emit({cancelled:true});
 assert.equal(p.status(),'cancelled');assert.ok(p.buttons().every(button=>!button.disabled));
 assert.equal(p.elements['native-restore'].disabled,false);
});

test('restore remains available to recover a completed payment whose callback was missed',async()=>{
 const launch=deferred();const p=page({purchase:()=>launch.promise});await tick();
 const click=p.buttons()[0].onclick();assert.equal(p.elements['native-restore'].disabled,true);
 await p.restore();assert.equal(p.calls.restore,0);
 launch.resolve({responseCode:0});await click;
 assert.equal(p.elements['native-restore'].disabled,false);
 p.setContext(context({active:true,purchasesEnabled:false,catalog:[]}));
 await p.restore();
 assert.equal(p.calls.restore,1);assert.equal(p.status(),'membershipActive');assert.equal(p.buttons().length,0);
});

test('successful restore after a missed cancellation callback allows a fresh purchase',async()=>{
 const p=page();await tick();await p.buttons()[0].onclick();
 await p.restore();
 assert.ok(p.buttons().every(button=>!button.disabled));
 await p.buttons()[1].onclick();assert.equal(p.calls.purchase.length,2);
});

test('restore cannot unlock a payment panel the native gate still considers open',async()=>{
 const p=page({restore:()=>({pending:false,purchaseFlowFinished:false})});await tick();await p.buttons()[0].onclick();
 await p.restore();assert.ok(p.buttons().every(button=>button.disabled));
 await p.buttons()[1].onclick();assert.equal(p.calls.purchase.length,1);
});

test('refreshes authoritative membership after verification and removes stale purchase offers',async()=>{
 const p=page();await tick();await p.buttons()[0].onclick();
 p.setContext(context({active:true,purchasesEnabled:false,catalog:[]}));
 p.emit({verifiedRequests:1,pending:false});await tick();
 assert.equal(p.calls.load,2);assert.equal(p.buttons().length,0);assert.equal(p.status(),'membershipActive');
});

test('restore refreshes the server context before showing active membership',async()=>{
 const p=page();await tick();p.setContext(context({active:true,purchasesEnabled:false,catalog:[]}));
 await p.restore();
 assert.equal(p.calls.restore,1);assert.equal(p.calls.load,2);
 assert.equal(p.status(),'membershipActive');assert.equal(p.buttons().length,0);
});

test('a callback or restored receipt cannot grant access when the server still reports inactive',async()=>{
 const p=page();await tick();
 p.emit({verifiedRequests:1,active:true,entitlementGranted:true,pending:false});await tick();
 assert.equal(p.status(),'restored');assert.equal(p.buttons().length,3);assert.equal(p.calls.load,2);
 assert.notEqual(p.status(),'membershipActive');
});

test('pending payment prevents another purchase while still allowing restore',async()=>{
 const p=page();await tick();await p.buttons()[0].onclick();
 p.emit({pending:true});await tick();
 assert.equal(p.status(),'pending');assert.ok(p.buttons().every(button=>button.disabled));
 assert.equal(p.elements['native-restore'].disabled,false);
 await p.buttons()[1].onclick();assert.equal(p.calls.purchase.length,1);
 await p.restore();assert.ok(p.buttons().every(button=>!button.disabled));
 assert.equal(p.status(),'restored');
});

test('failed context refresh leaves no stale purchase buttons or active-membership claim',async()=>{
 let loads=0;const p=page({load:async()=>{if(++loads>1)throw Error('offline');return context();}});
 await tick();await p.restore();
 assert.equal(p.status(),'unavailable');assert.equal(p.buttons().length,0);
 assert.equal(p.elements['native-restore'].disabled,false);
});

test('a late launch response cannot overwrite a completed purchase callback',async()=>{
 const launch=deferred();const p=page({purchase:()=>launch.promise});await tick();
 const click=p.buttons()[0].onclick();
 p.setContext(context({active:true,purchasesEnabled:false,catalog:[]}));
 p.emit({pending:false});await tick();
 launch.resolve({responseCode:1});await click;
 assert.equal(p.status(),'membershipActive');assert.equal(p.buttons().length,0);
});

test('a late catalog response cannot replace a newer authoritative membership result',async()=>{
 const first=deferred();let loads=0;
 const p=page({load:()=>++loads===1?first.promise:context({active:true,purchasesEnabled:false,catalog:[]})});
 assert.equal(p.elements['native-restore'].disabled,true);
 p.emit({pending:false});await tick();assert.equal(p.status(),'membershipActive');
 first.resolve(context());await tick();
 assert.equal(p.status(),'membershipActive');assert.equal(p.buttons().length,0);
});

test('closed purchase gates remain closed after callbacks and restore',async()=>{
 const p=page({load:()=>context({purchasesEnabled:false})});await tick();
 assert.ok(p.buttons().every(button=>button.disabled));
 p.emit({cancelled:true});assert.ok(p.buttons().every(button=>button.disabled));
 await p.restore();assert.ok(p.buttons().every(button=>button.disabled));assert.equal(p.status(),'unavailable');
});

test('a rejected or unsuccessful launch releases UI controls without claiming a purchase',async()=>{
 for(const launch of [async()=>({responseCode:1}),async()=>({responseCode:6}),async()=>{throw Error('billing_unavailable');}]){
  const p=page({purchase:launch});await tick();await p.buttons()[0].onclick();
  assert.ok(['cancelled','failed'].includes(p.status()));
  assert.ok(p.buttons().every(button=>!button.disabled));assert.equal(p.elements['native-restore'].disabled,false);
 }
});
