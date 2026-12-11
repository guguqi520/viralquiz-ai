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
  constructor(tag){this.tagName=tag;this.children=[];this.disabled=false;this.hidden=false;this.textContent='';this.attributes={};}
  append(...items){this.children.push(...items);}
  replaceChildren(...items){this.children=[...items];}
  setAttribute(key,value){this.attributes[key]=value;}
 }
 const ids=['native-billing-status','native-products','native-restore','native-quantity','native-purchase','native-offer-section','native-selected-terms','native-account-action','native-member-access'];
 const elements=Object.fromEntries(ids.map(id=>[id,new Element(id)]));
 const listeners=new Map(),calls={load:0,purchase:[],restore:0};
 let current=context();
 const controller={
  load:async()=>{calls.load++;return load?load():current;},
  purchase:async productId=>{calls.purchase.push(productId);return purchase?purchase(productId):{responseCode:0};},
  restore:async()=>{calls.restore++;return restore?restore():{pending:false,purchaseFlowFinished:true};}
 };
 const window={VQNative:{message:key=>key,controller},addEventListener:(name,fn)=>listeners.set(name,fn)};
 vm.runInNewContext(source,{window,document:{title:'',getElementById:id=>elements[id],createElement:tag=>new Element(tag)},VQLocale:{isExtended:()=>false}});
 const options=()=>elements['native-products'].children.map(card=>card.children[0]);
 return {calls,elements,setContext:value=>current=value,options,
  choose:index=>options()[index].onchange(),
  buy:()=>elements['native-purchase'].onclick(),
  locked:()=>elements['native-purchase'].disabled,
  status:()=>elements['native-billing-status'].textContent,
  emit:detail=>listeners.get('vq:native-purchase-result')({detail}),
  restore:()=>elements['native-restore'].onclick()};
}
function assertActive(p){
 assert.equal(p.status(),'membershipActive');
 assert.equal(p.options().length,0);
 assert.equal(p.elements['native-offer-section'].hidden,true);
 assert.equal(p.elements['native-purchase'].hidden,true);
 assert.equal(p.elements['native-member-access'].hidden,false);
}

test('keeps the single purchase action and selection locked until the Play callback, including after launch OK',async()=>{
 const p=page();await tick();await p.buy();
 assert.equal(p.calls.purchase.length,1);
 assert.equal(p.locked(),true);assert.ok(p.options().every(option=>option.disabled));
 assert.equal(p.elements['native-restore'].disabled,false);
 p.choose(1);await p.buy();
 assert.equal(p.calls.purchase.length,1);assert.equal(p.calls.restore,0);
 assert.equal(p.options()[0].checked,true);
 p.emit({cancelled:true});
 assert.equal(p.status(),'cancelled');assert.equal(p.locked(),false);
 assert.ok(p.options().every(option=>!option.disabled));assert.equal(p.elements['native-restore'].disabled,false);
});

test('restore remains available to recover a completed payment whose callback was missed',async()=>{
 const launch=deferred();const p=page({purchase:()=>launch.promise});await tick();
 const click=p.buy();assert.equal(p.elements['native-restore'].disabled,true);
 await p.restore();assert.equal(p.calls.restore,0);
 launch.resolve({responseCode:0});await click;
 assert.equal(p.elements['native-restore'].disabled,false);
 p.setContext(context({active:true,purchasesEnabled:false,catalog:[]}));
 await p.restore();
 assert.equal(p.calls.restore,1);assertActive(p);
});

test('successful restore after a missed cancellation callback allows a fresh selected purchase',async()=>{
 const p=page();await tick();await p.buy();await p.restore();
 assert.equal(p.locked(),false);
 p.choose(1);await p.buy();
 assert.deepEqual(p.calls.purchase,['general_premium_monthly_google','general_premium_annual_google']);
});

test('restore cannot unlock a payment panel the native gate still considers open',async()=>{
 const p=page({restore:()=>({pending:false,purchaseFlowFinished:false})});await tick();await p.buy();
 await p.restore();assert.equal(p.locked(),true);assert.ok(p.options().every(option=>option.disabled));
 p.choose(1);await p.buy();assert.equal(p.calls.purchase.length,1);
});

test('refreshes authoritative membership after verification and removes stale purchase offers',async()=>{
 const p=page();await tick();await p.buy();
 p.setContext(context({active:true,purchasesEnabled:false,catalog:[]}));
 p.emit({verifiedRequests:1,pending:false});await tick();
 assert.equal(p.calls.load,2);assertActive(p);
});

test('restore refreshes the server context before showing active membership',async()=>{
 const p=page();await tick();p.setContext(context({active:true,purchasesEnabled:false,catalog:[]}));
 await p.restore();
 assert.equal(p.calls.restore,1);assert.equal(p.calls.load,2);assertActive(p);
});

test('a callback or restored receipt cannot grant access when the server still reports inactive',async()=>{
 const p=page();await tick();
 p.emit({verifiedRequests:1,active:true,entitlementGranted:true,pending:false});await tick();
 assert.equal(p.status(),'restored');assert.equal(p.options().length,3);assert.equal(p.calls.load,2);
 assert.equal(p.elements['native-member-access'].hidden,true);assert.notEqual(p.status(),'membershipActive');
});

test('pending payment prevents another purchase while still allowing restore',async()=>{
 const p=page();await tick();await p.buy();
 p.emit({pending:true});await tick();
 assert.equal(p.status(),'pending');assert.equal(p.locked(),true);assert.ok(p.options().every(option=>option.disabled));
 assert.equal(p.elements['native-restore'].disabled,false);
 p.choose(1);await p.buy();assert.equal(p.calls.purchase.length,1);
 await p.restore();assert.equal(p.locked(),false);assert.equal(p.status(),'restored');
});

test('failed context refresh leaves no stale purchase action or active-membership claim',async()=>{
 let loads=0;const p=page({load:async()=>{if(++loads>1)throw Error('offline');return context();}});
 await tick();await p.restore();
 assert.equal(p.status(),'unavailable');assert.equal(p.options().length,0);
 assert.equal(p.elements['native-purchase'].hidden,true);assert.equal(p.locked(),true);
 assert.equal(p.elements['native-member-access'].hidden,true);
 assert.equal(p.elements['native-restore'].disabled,false);
});

test('a late launch response cannot overwrite a completed purchase callback',async()=>{
 const launch=deferred();const p=page({purchase:()=>launch.promise});await tick();
 const click=p.buy();
 p.setContext(context({active:true,purchasesEnabled:false,catalog:[]}));
 p.emit({pending:false});await tick();
 launch.resolve({responseCode:1});await click;assertActive(p);
});

test('a late catalog response cannot replace a newer authoritative membership result',async()=>{
 const first=deferred();let loads=0;
 const p=page({load:()=>++loads===1?first.promise:context({active:true,purchasesEnabled:false,catalog:[]})});
 assert.equal(p.elements['native-restore'].disabled,true);
 p.emit({pending:false});await tick();assertActive(p);
 first.resolve(context());await tick();assertActive(p);
});

test('closed purchase gates remain closed after selecting plans, callbacks and restore',async()=>{
 const p=page({load:()=>context({purchasesEnabled:false})});await tick();
 assert.equal(p.locked(),true);p.choose(1);await p.buy();assert.equal(p.calls.purchase.length,0);
 p.emit({cancelled:true});assert.equal(p.locked(),true);
 await p.restore();assert.equal(p.locked(),true);assert.equal(p.status(),'unavailable');
 await p.buy();assert.equal(p.calls.purchase.length,0);
});

test('a rejected or unsuccessful launch releases controls without claiming a purchase',async()=>{
 for(const launch of [async()=>({responseCode:1}),async()=>({responseCode:6}),async()=>{throw Error('billing_unavailable');}]){
  const p=page({purchase:launch});await tick();await p.buy();
  assert.ok(['cancelled','failed'].includes(p.status()));assert.equal(p.locked(),false);
  assert.ok(p.options().every(option=>!option.disabled));assert.equal(p.elements['native-restore'].disabled,false);
 }
});

test('compact offers preserve each exact store price and billing period',async()=>{
 const products=context().catalog.map((product,index)=>({...product,formattedPrice:['9,99 €','79,99 €','2,99 €'][index]}));
 const p=page({load:()=>context({catalog:products})});await tick();
 const rows=p.elements['native-products'].children;
 assert.equal(rows.length,3);
 rows.forEach((row,index)=>{
  const [name,price,period]=row.children[1].children;
  assert.equal(name.textContent,products[index].plan);assert.equal(price.textContent,products[index].formattedPrice);
  assert.equal(period.textContent,['monthlyPeriod','annualPeriod','once'][index]);
 });
 assert.equal(p.elements['native-selected-terms'].textContent,'renewal');
 assert.equal(p.elements['native-billing-status'].hidden,true);
});

test('selecting the pass shows its nonrenewing terms and sends only that product',async()=>{
 const p=page();await tick();p.choose(2);
 assert.equal(p.elements['native-selected-terms'].textContent,'passTerms');
 assert.deepEqual(p.options().map(option=>option.checked),[false,false,true]);
 await p.buy();assert.deepEqual(p.calls.purchase,['general_pass_3d_google']);
});

test('selection survives an authoritative inactive refresh',async()=>{
 const p=page();await tick();p.choose(1);await p.restore();
 assert.deepEqual(p.options().map(option=>option.checked),[false,true,false]);
 await p.buy();assert.deepEqual(p.calls.purchase,['general_premium_annual_google']);
});

test('a pass awaiting reconciliation cannot be selected or purchased',async()=>{
 const p=page({load:()=>context({passRepurchasePending:true})});await tick();
 assert.equal(p.options()[2].disabled,true);p.choose(2);
 assert.equal(p.options()[0].checked,true);assert.equal(p.options()[2].checked,false);
 await p.buy();assert.deepEqual(p.calls.purchase,['general_premium_monthly_google']);
});

test('login required shows the local account action with no purchase offer',async()=>{
 const p=page({load:()=>{throw Error('login_required');}});await tick();
 assert.equal(p.status(),'signIn');assert.equal(p.elements['native-account-action'].hidden,false);
 assert.equal(p.elements['native-offer-section'].hidden,true);assert.equal(p.elements['native-purchase'].hidden,true);
 await p.buy();assert.equal(p.calls.purchase.length,0);
});

test('an expired session during restore removes stale offers and exposes sign in',async()=>{
 const p=page({restore:()=>{throw Error('login_required');}});await tick();await p.restore();
 assert.equal(p.status(),'signIn');assert.equal(p.elements['native-account-action'].hidden,false);
 assert.equal(p.elements['native-offer-section'].hidden,true);assert.equal(p.elements['native-purchase'].hidden,true);
 assert.equal(p.options().length,0);assert.equal(p.locked(),true);
 await p.buy();assert.equal(p.calls.purchase.length,0);
});
