'use strict';
const assert=require('node:assert/strict');
const billing=require('../mobile/native/web/native-billing.js');
const messages=require('../mobile/native/web/native-messages.js');
const privacy=require('../mobile/native/web/native-privacy.js');
const membership=require('../mobile/native/web/native-membership.js');
const expectedLocales=['en','zh-CN','es','pt-BR','ja','de','fr',...require('../i18n-new-locales.js').ready];
assert.deepEqual(Object.keys(messages.catalog),expectedLocales);
for(const locale of expectedLocales){for(const key of messages.keys)assert.ok(messages.catalog[locale][key]?.trim(),locale+':'+key);for(const key of ['privacy_017','privacy_018','privacy_020','privacy_024','privacy_025'])assert.ok(privacy[locale][key]?.trim(),locale+':'+key);}
const binding='a'.repeat(64);
const context=()=>({ok:true,mode:'test',purchasesEnabled:true,obfuscatedAccountId:binding,catalog:{
 monthly:{productId:billing.PRODUCTS.monthly,basePlanId:'monthly'},
 annual:{productId:billing.PRODUCTS.annual,basePlanId:'annual'},
 three_day:{productId:billing.PRODUCTS.three_day,purchaseOptionId:'three-day'}
}});
const products=()=>Object.entries(billing.PRODUCTS).map(([plan,id])=>({id,type:plan==='three_day'?'inapp':'subs',offers:[{
 offerToken:'play-offer-'+plan,basePlanId:plan==='three_day'?undefined:plan,purchaseOptionId:plan==='three_day'?'three-day':undefined,
 formattedPrice:plan==='monthly'?'€8,99':plan==='annual'?'€69,99':'€2,49',currency:'EUR',billingPeriod:plan==='monthly'?'P1M':plan==='annual'?'P1Y':'P3D'
}]}));
let cases=0;
function scenario(){
 let current={token:'user-A',refresh:'refresh-A'},signedIn=true,nativeGate=true,nativeMode='test',queriedMode='test',server=context(),owned=[],eventCount=0;
 const calls=[];let purchaseHook=null,requestHook=null,restoreHook=null,nativeModes,queriedModes;
 const plugin={readiness:async()=>({platform:'google_play',purchaseMode:nativeMode,purchasesEnabled:nativeGate,supportedPurchaseModes:nativeModes}),queryProducts:async()=>({products:products(),purchaseMode:queriedMode,purchasesEnabled:nativeGate,supportedPurchaseModes:queriedModes}),
  purchase:async value=>{calls.push(['purchase',value]);return purchaseHook?purchaseHook(value):{responseCode:0,entitlementGranted:false};},
  restore:async()=>{calls.push(['restore']);return restoreHook?restoreHook():{purchases:owned,purchaseFlowFinished:true};}};
 const app=billing.create({plugin,request:async(body,token)=>{calls.push(['request',body,token]);return requestHook?requestHook(body,token):body.action==='context'?server:{ok:true,status:'verified',active:true};},session:()=>current,ensure:async()=>signedIn,changed:()=>eventCount++});
 return {app,calls,setSession:x=>current=x,loggedIn:x=>signedIn=x,gate:x=>nativeGate=x,server:x=>server=x,owned:x=>owned=x,
  mode:x=>{nativeMode=x;queriedMode=x;},queryMode:x=>queriedMode=x,
  capabilities:(...values)=>{nativeModes=values[0];queriedModes=values.length>1?values[1]:values[0];},
  requestHook:x=>requestHook=x,purchaseHook:x=>purchaseHook=x,restoreHook:x=>restoreHook=x,events:()=>eventCount};
}
const purchase=(state='purchased')=>({productId:billing.PRODUCTS.monthly,purchaseToken:'valid_token_123',state,quantity:1});
(async()=>{
 let s=scenario();let result=await s.app.load();assert.equal(result.catalog.length,3);assert.equal(result.catalog[0].formattedPrice,'€8,99');assert.equal(result.entitlementGranted,false);cases++;
 s=scenario();s.gate(false);result=await s.app.load();assert.equal(result.purchasesEnabled,false);await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/not_approved/);assert.equal(s.calls.filter(x=>x[0]==='purchase').length,0);cases++;
 s=scenario();s.server({...context(),purchasesEnabled:false});await s.app.load();await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/not_approved/);cases++;
 s=scenario();s.loggedIn(false);await assert.rejects(s.app.load(),/login_required/);await assert.rejects(s.app.restore(),/login_required/);assert.equal(s.calls.length,0);cases++;
 s=scenario();await s.app.load();result=await s.app.purchase(billing.PRODUCTS.monthly);assert.equal(result.entitlementGranted,false);assert.deepEqual(s.calls.find(x=>x[0]==='purchase')[1],{productId:billing.PRODUCTS.monthly,offerToken:'play-offer-monthly',obfuscatedAccountId:binding,billingMode:'test'});assert.equal(s.calls.filter(x=>x[1]?.action==='context').length,2);await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/in_progress/);cases++;
 result=await s.app.handleEvent({responseCode:1,cancelled:true,purchases:[purchase()]});assert.equal(result.cancelled,true);assert.equal(s.calls.filter(x=>x[1]?.action==='verify').length,0);cases++;
 // Recovery must release the real controller latch, not merely the page's
 // button. Native confirmation is required so an open panel stays exclusive.
 s=scenario();await s.app.load();await s.app.purchase(billing.PRODUCTS.monthly);
 result=await s.app.restore();assert.equal(result.purchaseFlowFinished,true);
 await s.app.load();await s.app.purchase(billing.PRODUCTS.annual);
 assert.equal(s.calls.filter(x=>x[0]==='purchase').length,2);cases++;
 for(const finished of [false,undefined]){
  s=scenario();await s.app.load();await s.app.purchase(billing.PRODUCTS.monthly);
  s.restoreHook(async()=>({purchases:[],purchaseFlowFinished:finished}));
  result=await s.app.restore();assert.equal(result.purchaseFlowFinished,false);
  await assert.rejects(s.app.purchase(billing.PRODUCTS.annual),/in_progress/);cases++;
 }
 s=scenario();await s.app.load();await s.app.purchase(billing.PRODUCTS.monthly);s.owned([purchase()]);
 s.requestHook(async()=>({ok:true,status:'unverified'}));await assert.rejects(s.app.restore(),/verification_unavailable/);
 await assert.rejects(s.app.purchase(billing.PRODUCTS.annual),/in_progress/);cases++;
 // A native restore may finish while server verification is still pending.
 // Its old idle snapshot must not release any purchase started in that gap.
 let finishRestoreVerification;
 s=scenario();await s.app.load();s.owned([purchase()]);
 s.requestHook(body=>body.action==='verify'?new Promise(resolve=>finishRestoreVerification=resolve):context());
 const delayedRestore=s.app.restore();await new Promise(resolve=>setImmediate(resolve));
 await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/in_progress/);
 assert.equal(s.calls.filter(x=>x[0]==='purchase').length,0);
 finishRestoreVerification({ok:true,status:'verified'});await delayedRestore;
 await s.app.purchase(billing.PRODUCTS.monthly);
 await assert.rejects(s.app.purchase(billing.PRODUCTS.annual),/in_progress/);
 assert.equal(s.calls.filter(x=>x[0]==='purchase').length,1);cases++;
 // Restore cannot observe "no native purchase" while the purchase call is
 // still refreshing its signed context, then clear that newer JS attempt.
 let finishPurchaseContext;
 s=scenario();await s.app.load();s.requestHook(()=>new Promise(resolve=>finishPurchaseContext=resolve));
 const preparingPurchase=s.app.purchase(billing.PRODUCTS.monthly);await new Promise(resolve=>setImmediate(resolve));
 await assert.rejects(s.app.restore(),/in_progress/);
 assert.equal(s.calls.filter(x=>x[0]==='restore').length,0);
 finishPurchaseContext(context());await preparingPurchase;s.requestHook(null);
 await s.app.restore();await s.app.purchase(billing.PRODUCTS.annual);
 assert.equal(s.calls.filter(x=>x[0]==='purchase').length,2);cases++;
 // The same boundary holds while native launch has not returned; once it
 // reports OK, a deliberate restore may recover the missed callback.
 let finishNativeLaunch;
 s=scenario();await s.app.load();s.purchaseHook(()=>new Promise(resolve=>finishNativeLaunch=resolve));
 const launchingPurchase=s.app.purchase(billing.PRODUCTS.monthly);await new Promise(resolve=>setImmediate(resolve));
 await assert.rejects(s.app.restore(),/in_progress/);
 assert.equal(s.calls.filter(x=>x[0]==='restore').length,0);
 finishNativeLaunch({responseCode:0});await launchingPurchase;s.purchaseHook(null);
 await s.app.restore();await s.app.purchase(billing.PRODUCTS.annual);
 assert.equal(s.calls.filter(x=>x[0]==='purchase').length,2);cases++;
 // A callback can settle the old flow before its native promise resolves.
 // The later response must not clear a distinct newer purchase reservation.
 s=scenario();await s.app.load();s.purchaseHook(()=>new Promise(resolve=>finishNativeLaunch=resolve));
 const oldLaunch=s.app.purchase(billing.PRODUCTS.monthly);await new Promise(resolve=>setImmediate(resolve));
 await s.app.handleEvent({responseCode:1,cancelled:true});s.purchaseHook(null);
 await s.app.purchase(billing.PRODUCTS.annual);finishNativeLaunch({responseCode:1});await oldLaunch;
 await assert.rejects(s.app.purchase(billing.PRODUCTS.three_day),/in_progress/);
 assert.equal(s.calls.filter(x=>x[0]==='purchase').length,2);cases++;
 s=scenario();await s.app.load();s.setSession({token:'user-B',refresh:'refresh-B'});await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/not_approved/);assert.equal(s.calls.filter(x=>x[0]==='purchase').length,0);cases++;
 s=scenario();await s.app.load();s.server({...context(),obfuscatedAccountId:'b'.repeat(64)});await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/context_changed/);assert.equal(s.calls.filter(x=>x[0]==='purchase').length,0);cases++;
 s=scenario();s.owned([purchase('pending')]);result=await s.app.restore();assert.equal(result.pending,true);assert.equal(result.verifiedRequests,0);assert.equal(s.calls.filter(x=>x[1]?.action==='verify').length,0);cases++;
 s=scenario();s.owned([purchase()]);result=await s.app.restore();assert.equal(result.entitlementGranted,false);assert.equal(s.events(),1);assert.deepEqual(s.calls.find(x=>x[1]?.action==='verify').slice(1),[{action:'verify',productId:billing.PRODUCTS.monthly,purchaseToken:'valid_token_123'},'user-A']);cases++;
 s=scenario();s.owned([{...purchase(),quantity:2},{...purchase(),productId:'unregistered'},{...purchase(),purchaseToken:'bad token'}]);result=await s.app.restore();assert.equal(result.verifiedRequests,0);cases++;
 s=scenario();s.owned([purchase()]);s.requestHook(async()=>({ok:true,status:'unverified',active:true}));await assert.rejects(s.app.restore(),/verification_unavailable/);assert.equal(s.events(),0);cases++;
 s=scenario();s.restoreHook(async()=>{s.setSession({token:'other',refresh:'other'});return {purchases:[purchase()]};});await assert.rejects(s.app.restore(),/session_changed/);assert.equal(s.calls.filter(x=>x[1]?.action==='verify').length,0);cases++;
 s=scenario();s.owned([purchase()]);s.requestHook(async()=>{s.setSession({token:'other',refresh:'other'});return {ok:true,status:'verified',active:true};});await assert.rejects(s.app.restore(),/session_changed/);assert.equal(s.events(),0);cases++;
 s=scenario();s.requestHook(async()=>({ok:true,status:'pending',active:false}));result=await s.app.handleEvent({responseCode:0,purchases:[purchase()]});assert.equal(result.pending,true);assert.equal(result.entitlementGranted,false);cases++;
 const ambiguous=products();ambiguous[0].offers.push({...ambiguous[0].offers[0]});assert.equal(billing.selectProducts(ambiguous,context()).some(x=>x.plan==='monthly'),false);cases++;
 const altered=products();altered[0].offers[0].billingPeriod='P1Y';assert.equal(billing.selectProducts(altered,context()).some(x=>x.plan==='monthly'),false);cases++;
 const wrongConfig=context();wrongConfig.catalog.monthly.productId='another_product';assert.equal(billing.selectProducts(products(),wrongConfig).some(x=>x.plan==='monthly'),false);cases++;
 let release;const held=new Promise(resolve=>release=resolve);s=scenario();s.owned([purchase()]);s.requestHook(async()=>{await held;return {ok:true,status:'verified'};});const one=s.app.handleEvent({responseCode:0,purchases:[purchase()]});const two=s.app.handleEvent({responseCode:0,purchases:[purchase()]});await new Promise(resolve=>setImmediate(resolve));release();await Promise.all([one,two]);assert.equal(s.calls.filter(x=>x[1]?.action==='verify').length,1);cases++;
 s=scenario();s.server({...context(),active:true,purchasesEnabled:false});result=await s.app.load();assert.equal(result.active,true);assert.equal(result.purchasesEnabled,false);assert.equal(result.catalog.length,0);await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/not_approved/);cases++;
 s=scenario();s.server({...context(),passRepurchasePending:true});result=await s.app.load();assert.equal(result.passRepurchasePending,true);assert.equal(result.purchasesEnabled,true);await assert.rejects(s.app.purchase(billing.PRODUCTS.three_day),/pass_repurchase_pending/);assert.equal(s.calls.filter(x=>x[0]==='purchase').length,0);await s.app.purchase(billing.PRODUCTS.monthly);assert.equal(s.calls.filter(x=>x[0]==='purchase').length,1);cases++;
 s=scenario();await s.app.load();s.server({...context(),passRepurchasePending:true});await assert.rejects(s.app.purchase(billing.PRODUCTS.three_day),/pass_repurchase_pending/);s.server(context());await s.app.purchase(billing.PRODUCTS.three_day);assert.equal(s.calls.filter(x=>x[0]==='purchase').length,1);cases++;
 assert.equal(billing.receipt({...purchase(),purchaseToken:'opaque:token+/value='}),true);cases++;
 // A compiled test capability is required. Missing or malformed mode cannot be
 // supplied by remote configuration, even if another flag reports true.
 for(const mode of [undefined,null,'disabled','unknown']){
  s=scenario();s.mode(mode);result=await s.app.load();assert.equal(result.purchasesEnabled,false);
  await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/not_approved/);
  assert.equal(s.calls.filter(x=>x[0]==='purchase').length,0);cases++;
 }
 for(const mode of [undefined,'disabled','unknown']){
  s=scenario();s.server({...context(),mode});await assert.rejects(s.app.load(),/context_unavailable/);
  assert.equal(s.calls.filter(x=>x[0]==='purchase').length,0);cases++;
 }
 s=scenario();s.server({...context(),mode:'production'});result=await s.app.load();assert.equal(result.purchasesEnabled,false);
 await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/not_approved/);cases++;
 s=scenario();s.queryMode('production');result=await s.app.load();assert.equal(result.purchasesEnabled,false);
 await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/not_approved/);cases++;
 // The production candidate is the SAME binary in a bounded license test and
 // after production approval. Actual context and receipt environment stay test
 // for the approved tester; only explicit matching native capabilities allow it.
 for(const serverMode of ['test','production']){
  s=scenario();s.mode('production');s.capabilities(['production','test']);s.server({...context(),mode:serverMode});
  result=await s.app.load();assert.equal(result.buildPurchaseMode,'production');assert.equal(result.purchaseMode,serverMode);assert.equal(result.purchasesEnabled,true);
  await s.app.purchase(billing.PRODUCTS.monthly);
  assert.equal(s.calls.find(x=>x[0]==='purchase')[1].billingMode,serverMode);
  assert.equal(s.calls.filter(x=>x[1]?.action==='context').length,2);cases++;
 }
 // Legacy production metadata can select production only. Missing metadata
 // never invents support for the new production-candidate test-context branch.
 s=scenario();s.mode('production');result=await s.app.load();assert.equal(result.purchasesEnabled,false);cases++;
 s=scenario();s.mode('production');s.server({...context(),mode:'production'});result=await s.app.load();assert.equal(result.purchasesEnabled,true);cases++;
 for(const [mode,capabilities] of [
  ['test',['test','production']],['test',['production']],['disabled',['test']],['disabled',['production','test']],
  ['production',null],['production','test'],['production',{}],['production',[]],['production',['test']],
  ['production',['production','test','test']],['production',['production','unknown']],['production',['production',null]],['production',['production',,]]
 ]){
  s=scenario();s.mode(mode);s.capabilities(capabilities);result=await s.app.load();assert.equal(result.purchasesEnabled,false);
  await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/not_approved/);assert.equal(s.calls.filter(x=>x[0]==='purchase').length,0);cases++;
 }
 for(const [ready,queried] of [[['production','test'],undefined],[undefined,['production','test']],[['production','test'],['production']]]){
  s=scenario();s.mode('production');s.capabilities(ready,queried);result=await s.app.load();assert.equal(result.purchasesEnabled,false);cases++;
 }
 s=scenario();s.server({...context(),mode:'production',supportedPurchaseModes:['production','test']});result=await s.app.load();
 assert.equal(result.purchasesEnabled,false);await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/not_approved/);cases++;
 // Even a binary supporting both contexts cannot change environment during a
 // click, fall back after approval closes, or reuse another account's approval.
 for(const [before,after] of [['test','production'],['production','test']]){
  s=scenario();s.mode('production');s.capabilities(['production','test']);s.server({...context(),mode:before});await s.app.load();
  s.server({...context(),mode:after});await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/context_changed/);
  assert.equal(s.calls.filter(x=>x[1]?.action==='context').length,2);assert.equal(s.calls.filter(x=>x[0]==='purchase').length,0);cases++;
 }
 s=scenario();s.mode('production');s.capabilities(['production','test']);await s.app.load();s.server({...context(),purchasesEnabled:false});
 await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/context_changed/);assert.equal(s.calls.filter(x=>x[0]==='purchase').length,0);cases++;
 s=scenario();s.mode('production');s.capabilities(['production','test']);await s.app.load();s.setSession({token:'user-B',refresh:'refresh-B'});
 await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/not_approved/);assert.equal(s.calls.filter(x=>x[0]==='purchase').length,0);cases++;
 // An earlier successful context is not reusable after a server approval closes,
 // a mode changes, membership starts, or the signed-in account changes.
 for(const change of [{purchasesEnabled:false},{mode:'production'},{mode:undefined},{active:true}]){
  s=scenario();await s.app.load();s.server({...context(),...change});
  await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/context_changed/);
  assert.equal(s.calls.filter(x=>x[1]?.action==='context').length,2);
  assert.equal(s.calls.filter(x=>x[0]==='purchase').length,0);cases++;
 }
 s=scenario();await s.app.load();s.requestHook(async()=>{s.setSession({token:'other',refresh:'other'});return context();});
 await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/session_changed/);
 assert.equal(s.calls.filter(x=>x[0]==='purchase').length,0);cases++;
 // A late response from a replaced catalog request cannot reopen a closed gate.
 let deliverOldContext;s=scenario();s.requestHook(()=>new Promise(resolve=>deliverOldContext=resolve));
 const oldLoad=s.app.load();await new Promise(resolve=>setImmediate(resolve));
 s.requestHook(null);s.server({...context(),purchasesEnabled:false});await s.app.load();
 deliverOldContext(context());await assert.rejects(oldLoad,/context_changed/);
 await assert.rejects(s.app.purchase(billing.PRODUCTS.monthly),/not_approved/);cases++;
 // Nor can a click already refreshing its context reuse the previous catalog
 // after another load invalidates that state, even with the same auth token.
 s=scenario();await s.app.load();s.requestHook(()=>new Promise(resolve=>deliverOldContext=resolve));
 const oldPurchase=s.app.purchase(billing.PRODUCTS.monthly);await new Promise(resolve=>setImmediate(resolve));
 s.requestHook(null);s.server({...context(),purchasesEnabled:false});await s.app.load();
 deliverOldContext(context());await assert.rejects(oldPurchase,/context_changed/);
 assert.equal(s.calls.filter(x=>x[0]==='purchase').length,0);cases++;
 let reads=0,restores=0;
 const web=await membership.read(async()=>{reads++;return {ok:true,question_ids:['server-question']};},async()=>{restores++;throw Error('Play unavailable');});
 assert.equal(web.ok,true);assert.equal(reads,1);assert.equal(restores,0);cases++;
 reads=0;restores=0;
 const native=await membership.read(async()=>{if(++reads===1)throw Error('stale');return {ok:true};},async()=>{restores++;return {verifiedRequests:1,entitlementGranted:false};});
 assert.equal(native.ok,true);assert.equal(reads,2);assert.equal(restores,1);cases++;
 reads=0;await assert.rejects(membership.read(async()=>{reads++;throw Error('server_denied');},async()=>({active:true})),/server_denied/);assert.equal(reads,2);cases++;
 reads=0;await assert.rejects(membership.read(async()=>{reads++;throw Error('server_denied');},async()=>{throw Error('restore_failed');}),/server_denied/);assert.equal(reads,2);cases++;
 await assert.rejects(membership.read(async()=>{throw Error('server_denied');},()=>new Promise(()=>{}),{timeoutMs:5}),/server_denied/);cases++;
 console.log(JSON.stringify({nativeBillingCases:cases,completeLocales:expectedLocales.length,clientGrants:0}));
})().catch(error=>{console.error(error);process.exitCode=1;});
