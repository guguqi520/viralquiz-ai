'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');
const source=fs.readFileSync(path.join(__dirname,'../mobile/native/web/native-plans.js'),'utf8');
const adCopySource=fs.readFileSync(path.join(__dirname,'../mobile/native/web/native-ad-copy.js'),'utf8');
const memberSource=fs.readFileSync(path.join(__dirname,'../mobile/native/web/native-member-state.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
function context(overrides={}){return {active:false,purchasesEnabled:true,catalog:[
 {plan:'monthly',productId:'general_premium_monthly_google',formattedPrice:'A$9.99'},
 {plan:'annual',productId:'general_premium_annual_google',formattedPrice:'A$79.99'},
 {plan:'three_day',productId:'general_pass_3d_google',formattedPrice:'A$2.99'}
],...overrides};}
function page({load,purchase,restore,membership,nativeMember,locale="en"}={}){
 class Element{
  constructor(tag){this.tagName=tag;this.children=[];this.disabled=false;this.hidden=false;this.textContent='';this.attributes={};}
  append(...items){this.children.push(...items);}
  replaceChildren(...items){this.children=[...items];}
  setAttribute(key,value){this.attributes[key]=value;}
 }
 const ids=['native-billing-status','native-products','native-restore','native-quantity','native-purchase','native-offer-section','native-selected-terms','native-account-action','native-member-access','native-plan-preview','native-plan-jump','native-premium-scope'];
 const elements=Object.fromEntries(ids.map(id=>[id,new Element(id)]));
 elements['native-plan-preview'].hidden=true;
 const listeners=new Map(),calls={load:0,purchase:[],restore:0};
 const add=(name,fn)=>{const values=listeners.get(name)||[];values.push(fn);listeners.set(name,values);};
 const dispatch=event=>{for(const fn of listeners.get(event.type)||[])fn(event);};
 let current=context();
 const controller={
  load:async()=>{calls.load++;return load?load():current;},
  purchase:async productId=>{calls.purchase.push(productId);return purchase?purchase(productId):{responseCode:0};},
  restore:async()=>{calls.restore++;return restore?restore():{pending:false,purchaseFlowFinished:true};}
 };
 const window={VQLocale:{get:()=>locale},VQNative:{message:key=>key,controller},addEventListener:add,dispatchEvent:dispatch};
 if(membership){
  window.VQNativeSession={get presentationRevision(){return membership.revision;}};
  window.VQNativeMemberState={read:()=>({status:membership.status})};
 }
 const document={title:'',readyState:'complete',visibilityState:'visible',getElementById:id=>elements[id],createElement:tag=>new Element(tag)};
 const sandbox={window,document,VQLocale:{isExtended:()=>false},AbortController,setTimeout,clearTimeout};
 if(nativeMember){
  Object.assign(window,{document,navigator:{onLine:true},fetch:nativeMember.fetch,
   Capacitor:{getPlatform:()=> 'android',isNativePlatform:()=>true},
   CustomEvent:class{constructor(type,{detail}){this.type=type;this.detail=detail;}},setInterval:()=>1,
   sessionStorage:{getItem:key=>nativeMember.storage.get(key)??null,setItem:(key,value)=>nativeMember.storage.set(key,value),removeItem:key=>nativeMember.storage.delete(key)},
   VQNativeSession:{ready:Promise.resolve(),presentationRevision:'synthetic-account-revision',read:()=>({token:'synthetic.jwt.signature',refresh:'synthetic-refresh'})}});
  document.addEventListener=()=>{};
 }
 vm.createContext(sandbox);vm.runInContext(adCopySource,sandbox);if(nativeMember)vm.runInContext(memberSource,sandbox);vm.runInContext(source,sandbox);
 const options=()=>elements['native-products'].children.map(card=>card.children[0]);
 return {calls,elements,copy:window.VQAdCopy,setContext:value=>current=value,options,
  choose:index=>options()[index].onchange(),
  buy:()=>elements['native-purchase'].onclick(),
  locked:()=>elements['native-purchase'].disabled,
  status:()=>elements['native-billing-status'].textContent,
  emit:detail=>dispatch({type:'vq:native-purchase-result',detail}),
  memberChanged:detail=>dispatch({type:'vq:member-state',detail}),
  memberState:()=>window.VQNativeMemberState?.read()?.status,
  restore:()=>elements['native-restore'].onclick()};
}
function assertActive(p){
 assert.equal(p.status(),'membershipActive');
 assert.equal(p.options().length,0);
 assert.equal(p.elements['native-offer-section'].hidden,true);
 assert.equal(p.elements['native-purchase'].hidden,true);
 assert.equal(p.elements['native-member-access'].hidden,false);
 assert.equal(p.elements['native-plan-preview'].hidden,true);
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
 assert.equal(p.elements['native-plan-preview'].hidden,false);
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
 assert.equal(p.elements['native-plan-preview'].hidden,true);
 assert.equal(p.elements['native-plan-jump'].attributes.href,'#native-plan-comparison');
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

test('login required shows unpriced plan comparison and the local account action with no purchase offer',async()=>{
 const p=page({load:()=>{throw Error('login_required');}});await tick();
 assert.equal(p.status(),'signIn');assert.equal(p.elements['native-account-action'].hidden,false);
 assert.equal(p.elements['native-plan-preview'].hidden,false);
 assert.equal(p.elements['native-plan-jump'].attributes.href,'#native-plan-comparison');
 assert.equal(p.elements['native-offer-section'].hidden,true);assert.equal(p.elements['native-purchase'].hidden,true);
 await p.buy();assert.equal(p.calls.purchase.length,0);
});

test('an expired session during restore removes stale offers and exposes sign in',async()=>{
 const p=page({restore:()=>{throw Error('login_required');}});await tick();await p.restore();
 assert.equal(p.status(),'signIn');assert.equal(p.elements['native-account-action'].hidden,false);
 assert.equal(p.elements['native-plan-preview'].hidden,false);
 assert.equal(p.elements['native-offer-section'].hidden,true);assert.equal(p.elements['native-purchase'].hidden,true);
 assert.equal(p.options().length,0);assert.equal(p.locked(),true);
 await p.buy();assert.equal(p.calls.purchase.length,0);
});

test('member presentation arriving after native readiness is shown during catalog load with purchases locked',async()=>{
 const catalog=deferred(),membership={revision:null,status:'checking'};
 const p=page({load:()=>catalog.promise,membership});await tick();
 assert.equal(p.status(),'loading');assert.equal(p.elements['native-member-access'].hidden,true);
 membership.revision='synthetic-account-revision';membership.status='active';p.memberChanged({status:'active'});
 assertActive(p);assert.equal(p.locked(),true);assert.equal(p.elements['native-restore'].disabled,true);
 await p.buy();assert.equal(p.calls.purchase.length,0);assert.equal(p.calls.load,1);
 catalog.resolve(context({purchasesEnabled:false}));await tick();
 assert.equal(p.elements['native-member-access'].hidden,true);assert.equal(p.status(),'unavailable');assert.equal(p.locked(),true);
 p.memberChanged({status:'active'});
 assert.equal(p.elements['native-member-access'].hidden,true,'A late cache event cannot override the final server context');
 assert.equal(p.locked(),true);
});

test('a changed or unavailable session removes the in-flight member preview and event payload cannot reactivate it',async()=>{
 const catalog=deferred(),membership={revision:'synthetic-account-revision',status:'active'};
 const p=page({load:()=>catalog.promise,membership});assertActive(p);
 for(const state of ['checking','free','unavailable','signed-out']){
  membership.status=state;p.memberChanged({status:'active',entitlementGranted:true});
  assert.equal(p.elements['native-member-access'].hidden,true,state);
  assert.equal(p.status(),'loading');assert.equal(p.locked(),true);
 }
 membership.status='active';membership.revision=null;p.memberChanged({status:'active'});
 assert.equal(p.elements['native-member-access'].hidden,true);
 catalog.reject(Error('login_required'));await tick();
 assert.equal(p.status(),'signIn');assert.equal(p.elements['native-account-action'].hidden,false);
 assert.equal(p.elements['native-plan-preview'].hidden,false);
 membership.revision='another-account-revision';p.memberChanged({status:'active'});
 assert.equal(p.elements['native-member-access'].hidden,true);assert.equal(p.status(),'signIn');
});

test('a failed catalog discards the member preview and cannot be replaced by a late active cache event',async()=>{
 const catalog=deferred(),membership={revision:'synthetic-account-revision',status:'active'};
 const p=page({load:()=>catalog.promise,membership});assertActive(p);
 catalog.reject(Error('synthetic offline'));await tick();
 p.memberChanged({status:'active'});
 assert.equal(p.status(),'unavailable');assert.equal(p.elements['native-member-access'].hidden,true);
 assert.equal(p.options().length,0);assert.equal(p.locked(),true);assert.equal(p.calls.load,1);
});

for(const outcome of ['empty','failed'])test('manual '+outcome+' restore refreshes the shared member controller and the next page observes server denial',async()=>{
 const storage=new Map([['vq_android_member_presentation_v1',JSON.stringify({revision:'synthetic-account-revision',status:'active',at:Date.now()})]]);
 let reads=0;const nativeMember={storage,fetch:async(url,options)=>{reads++;assert.match(url,/google-play-billing$/);assert.deepEqual(JSON.parse(options.body),{action:'context'});return {status:200,ok:true,json:async()=>({ok:true,active:false})};}};
 let current=context({active:true,purchasesEnabled:false,catalog:[]});
 const p=page({nativeMember,load:()=>current,restore:async()=>{
  if(outcome==='failed')throw Error('synthetic Play failure');
  return {verifiedRequests:0,pending:false,purchaseFlowFinished:true};
 }});
 await tick();assert.equal(p.memberState(),'active');assert.equal(reads,0);
 current=context({purchasesEnabled:false});await p.restore();
 assert.equal(p.calls.restore,1,'Authoritative presentation refresh must not start another Play restore');
 assert.equal(reads,1);assert.equal(p.memberState(),'free');assert.equal(p.locked(),true);
 assert.equal(JSON.parse(storage.get('vq_android_member_presentation_v1')).status,'free');
 const next=page({nativeMember,load:()=>current});await tick();
 assert.equal(next.memberState(),'free');assert.equal(reads,1,'The next page can reuse the corrected presentation');
 assert.equal(next.elements['native-member-access'].hidden,true);
});


test('an empty signed catalog keeps plan comparison readable without enabling checkout or claiming membership',async()=>{
 const p=page({load:()=>context({catalog:[],purchasesEnabled:false})});await tick();
 assert.equal(p.elements['native-plan-preview'].hidden,false);
 assert.equal(p.elements['native-plan-jump'].attributes.href,'#native-plan-comparison');
 assert.equal(p.elements['native-offer-section'].hidden,true);
 assert.equal(p.elements['native-purchase'].hidden,true);
 assert.equal(p.elements['native-member-access'].hidden,true);
 assert.equal(p.options().length,0);assert.equal(p.locked(),true);assert.equal(p.status(),'unavailable');
 await p.buy();assert.equal(p.calls.purchase.length,0);
});

test('an unavailable catalog replaces an active loading preview with unpriced comparison, never an active claim',async()=>{
 const catalog=deferred(),membership={revision:'synthetic-account-revision',status:'active'};
 const p=page({load:()=>catalog.promise,membership});assertActive(p);
 catalog.reject(Error('offline'));await tick();
 assert.equal(p.elements['native-plan-preview'].hidden,false);
 assert.equal(p.elements['native-member-access'].hidden,true);assert.equal(p.locked(),true);
 p.memberChanged({status:'active'});
 assert.equal(p.elements['native-plan-preview'].hidden,false);
 assert.equal(p.elements['native-member-access'].hidden,true);
 await p.buy();assert.equal(p.calls.purchase.length,0);
});

const removeAds={plan:'remove_ads',productId:'general_remove_ads_google',formattedPrice:'7,49 €'};
function mixedCatalog(overrides={}){
 return context({removeAdsPurchasesEnabled:true,catalog:[...context().catalog,removeAds],...overrides});
}

test('standalone ad removal has distinct terms, exact Play price and an explicit action in all ten languages',async()=>{
 for(const locale of ['en','zh-CN','zh-TW','es','pt-BR','de','fr','ja','id','ko']){
  const p=page({locale,load:()=>mixedCatalog()});await tick();
  assert.equal(p.elements['native-premium-scope'].hidden,true,locale);
  const row=p.elements['native-products'].children[3].children[1].children;
  assert.equal(row[0].textContent,p.copy.text('purchase'));assert.equal(row[1].textContent,removeAds.formattedPrice);
  assert.equal(row[3].textContent,p.copy.text('noRenewal'));
  assert.equal(row[4].textContent,p.copy.text('premiumSeparate'));
  p.choose(3);
  assert.equal(p.elements['native-selected-terms'].textContent,p.copy.text('once')+' '+p.copy.text('premiumSeparate'));
  assert.equal(p.elements['native-purchase'].textContent,p.copy.text('purchase')+' · '+removeAds.formattedPrice);
  await p.buy();assert.deepEqual(p.calls.purchase,[removeAds.productId]);
 }
});

test('when the standalone SKU disappears after a purchase or restore, another purchase needs a deliberate selection',async()=>{
 for(const trigger of ['result','restore']){
  let catalog=mixedCatalog();
  const p=page({load:()=>catalog});await tick();p.choose(3);
  if(trigger==='result')await p.buy();
  catalog=context();
  if(trigger==='result'){p.emit({verifiedRequests:1,pending:false});await tick();}
  else await p.restore();
  assert.equal(p.elements['native-premium-scope'].hidden,false);
  assert.equal(p.elements['native-member-access'].hidden,true);
  assert.equal(p.options().some(option=>option.checked),false);
  assert.equal(p.locked(),true);assert.equal(p.elements['native-selected-terms'].textContent,'');
  await p.buy();await p.restore();await p.buy();
  assert.deepEqual(p.calls.purchase,trigger==='result'?[removeAds.productId]:[]);
  p.choose(0);assert.equal(p.locked(),false);
  assert.equal(p.elements['native-selected-terms'].textContent,'renewal');
  assert.equal(p.elements['native-purchase'].textContent,'buy');
  await p.buy();assert.equal(p.calls.purchase.at(-1),'general_premium_monthly_google');
 }
});

test('a closed standalone gate suppresses its card, even if a bridge still lists the SKU',async()=>{
 const p=page({load:()=>mixedCatalog({removeAdsPurchasesEnabled:false})});await tick();
 assert.equal(p.options().length,3);assert.equal(p.elements['native-premium-scope'].hidden,false);
 assert.equal(p.options().some(option=>option.value===removeAds.productId),false);
});

test('standalone-only billing selects an available option and disables gated membership choices',async()=>{
 const p=page({load:()=>mixedCatalog({purchasesEnabled:false})});await tick();
 assert.deepEqual(p.options().map(option=>option.disabled),[true,true,true,false]);
 assert.deepEqual(p.options().map(option=>option.checked),[false,false,false,true]);
 assert.equal(p.locked(),false);await p.buy();assert.deepEqual(p.calls.purchase,[removeAds.productId]);
});
