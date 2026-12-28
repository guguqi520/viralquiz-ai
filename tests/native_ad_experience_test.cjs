// Execute the shipped policy and orchestration in a VM. The harness supplies
// browser/native boundaries only; all eligibility and timing decisions are made
// by the actual application scripts, not a duplicate implementation.
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const ROOT=path.resolve(__dirname,'..');
const POLICY=fs.readFileSync(path.join(ROOT,'mobile/native/web/native-ad-policy.js'),'utf8');
const RUNTIME=fs.readFileSync(path.join(ROOT,'mobile/native/web/native-ad-experience.js'),'utf8');
const BILLING=require('../mobile/native/web/native-billing.js');
const SESSION='vq_ad_session_v1',COUNTS='vq_ad_counts_v1',OFFER='vq_ad_offer_day_v1';
const START=Date.UTC(2026,11,13,12,0,0),FIVE_MINUTES=300000;
const RealDate=Date;
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();await new Promise(setImmediate);};
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
class Storage{
 constructor(entries={}){this.values=new Map(Object.entries(entries));this.failRead=false;this.failWrite=false;}
 getItem(key){if(this.failRead)throw Error('synthetic storage read unavailable');return this.values.has(key)?this.values.get(key):null;}
 setItem(key,value){if(this.failWrite)throw Error('synthetic storage write unavailable');this.values.set(key,String(value));}
 removeItem(key){this.values.delete(key);}
}
function events(target={}){
 const listeners=new Map();
 target.addEventListener=(type,fn)=>{if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn);};
 target.removeEventListener=(type,fn)=>{listeners.set(type,(listeners.get(type)||[]).filter(value=>value!==fn));};
 target.dispatchEvent=event=>{for(const fn of [...(listeners.get(event.type)||[])])fn(event);return true;};
 return target;
}
function freshFree(now){return {ok:true,verified:true,isAdFree:false,activeMembership:false,reason:'none',expiresAt:null,environment:'production',checkedAt:new RealDate(now).toISOString()};}
function owned(now,reason='permanent_monthly',active=false,expiresAt=null){return {...freshFree(now),isAdFree:true,activeMembership:active,reason,expiresAt};}
function harness(options={}){
 const clock={now:options.now??START},timerJobs=new Map();let timerId=0;
 class ClockDate extends RealDate{constructor(...args){super(...(args.length?args:[clock.now]));}static now(){return clock.now;}}
 const local=options.local??new Storage(),sessionStore=options.sessionStore??new Storage();
 const calls={readiness:[],fetch:[],catalog:[],offers:[],discard:[],suspend:[],load:[],show:[],consent:[],purchase:[],restore:[],events:[]};
 const ready={configured:true,mode:'test',firstSession:false,consentReady:true,interstitialReady:true,privacyOptionsRequired:false,...options.ready};
 const doc=events({body:{dataset:{nativePage:options.page??'home'}},visibilityState:'visible',readyState:'complete',
  getElementById:()=>null,createElement:()=>({append(){}})});
 const owner={token:'fixture-account-token',refresh:'fixture-refresh-token'};
 let currentOwner=options.anonymous?null:owner;
 const root=events({document:doc,localStorage:local,sessionStorage:sessionStore,navigator:{onLine:options.online!==false}});
 const state={home:options.page!=='game',safeBreak:options.safeBreak===true,entitlement:options.entitlement??freshFree};
 const product={plan:'remove_ads',productId:'general_remove_ads_google',formattedPrice:'US$4.99'};
 const catalog={active:false,removeAdsPurchasesEnabled:true,catalog:[product]};
 const plugin={
  readiness:async()=>{calls.readiness.push(clock.now);return options.readiness?options.readiness(calls.readiness.length):ready;},
  discard:()=>{calls.discard.push(clock.now);return Promise.resolve({});},
  suspendPresentation:()=>{calls.suspend.push(clock.now);return Promise.resolve({});},
  requestConsent:async args=>{calls.consent.push(args);return options.consent?options.consent(args):ready;},
  loadInterstitial:async args=>{calls.load.push(args);return {state:'ready'};},
  showInterstitial:async args=>{calls.show.push({args,at:clock.now});return options.show?options.show(args):{state:'shown'};},
  privacyOptions:async()=>ready,
 };
 root.Capacitor={isNativePlatform:()=>true,getPlatform:()=>options.platform??'android',registerPlugin:()=>plugin};
 root.VQNativeSession={ready:options.sessionReady??Promise.resolve(),read:()=>currentOwner};
 root.VQPlayer={identityScope:options.identity??'fixture-user-a',ensure:async()=>options.anonymous?false:true};
 root.VQIsHome=()=>state.home;
 root.VQIsSafeAdBreak=()=>state.safeBreak;
 root.VQNative={controller:{
  load:async()=>{calls.catalog.push(clock.now);return options.catalog?options.catalog(calls.catalog.length):catalog;},
  purchase:async id=>{calls.purchase.push(id);return options.purchase?options.purchase(id):{responseCode:0};},
  restore:async()=>{calls.restore.push(clock.now);return options.restore?options.restore():{};},
 }};
 root.VQAdCopy={text:key=>key};
 root.VQAdOffer={open:config=>{
  const dialog={config,closed:false,busy:false,status:null,
   close(){if(!this.closed){this.closed=true;config.onClose();}},setBusy(value){this.busy=value;},setStatus(value){this.status=value;}};
  calls.offers.push({at:clock.now,dialog});return dialog;
 }};
 root.fetch=async(url,request)=>{
  calls.fetch.push({url,request,at:clock.now});
  if(options.fetch)return options.fetch(url,request,calls.fetch.length);
  const value=typeof state.entitlement==='function'?state.entitlement(clock.now):state.entitlement;
  return {ok:options.responseOK!==false,json:async()=>value};
 };
 class CustomEvent{constructor(type,init={}){this.type=type;this.detail=init.detail;}}
 const context=vm.createContext({window:root,globalThis:root,Date:ClockDate,CustomEvent,AbortController,
  setTimeout:(fn,ms)=>{const id=++timerId;timerJobs.set(id,{at:clock.now+ms,fn});return id;},
  clearTimeout:id=>timerJobs.delete(id),console});
 vm.runInContext(POLICY,context,{filename:'native-ad-policy.js'});
 vm.runInContext(RUNTIME,context,{filename:'native-ad-experience.js'});
 const emit=(type,detail)=>{calls.events.push(type);root.dispatchEvent(new CustomEvent(type,{detail}));};
 const advance=async ms=>{clock.now+=ms;for(const [id,job] of [...timerJobs])if(job.at<=clock.now){timerJobs.delete(id);job.fn();}await flush();};
 return {root,doc,calls,clock,local,sessionStore,state,ready,product,catalog,emit,advance,flush,
  closeOffer:()=>calls.offers.at(-1)?.dialog.close(),
  complete:async(id,details={})=>{emit('vq:game-state',{type:'start',id});await flush();
   emit('vq:game-state',{type:'finish',id,completed:true,surface:'quick',perfect:false,...details});await flush();},
  between:async()=>{emit('vq:between-rounds');await flush();},
  changeOwner:()=>{currentOwner={token:'fixture-other-token',refresh:'fixture-other-refresh'};root.VQPlayer.identityScope='fixture-user-b';emit('vq:native-session-changed');},
 };
}
function dueSession(now=START){return new Storage({[SESSION]:JSON.stringify({startedAt:now-FIVE_MINUTES-1,rounds:4,lastAdAt:0,lastOfferAt:0,opportunity:true,protectedResult:false})});}

test('daily promotion displays once after a verified free first entry, stays dismissed across pages, and becomes eligible the next day',async()=>{
 const a=harness();await a.flush();assert.equal(a.calls.offers.length,1);assert.equal(a.calls.offers[0].dialog.config.formattedPrice,'US$4.99');
 a.closeOffer();for(let n=0;n<3;n++){a.emit('vq:home');await a.flush();}assert.equal(a.calls.offers.length,1);
 a.emit('pagehide');await a.flush();
 const b=harness({local:a.local,sessionStore:a.sessionStore,now:a.clock.now});await b.flush();assert.equal(b.calls.offers.length,0);
 const c=harness({local:a.local,sessionStore:a.sessionStore,now:a.clock.now+86400000});await c.flush();assert.equal(c.calls.offers.length,1);
});

test('daily promotion caps are account-bound and survive cold launches across a local date boundary',async()=>{
 const beforeMidnight=new RealDate(2026,11,13,23,59,59,990).getTime(),local=new Storage();
 const a=harness({now:beforeMidnight,local});await a.flush();assert.equal(a.calls.offers.length,1);a.closeOffer();
 const b=harness({now:beforeMidnight,local,identity:'fixture-user-b'});await b.flush();assert.equal(b.calls.offers.length,1);b.closeOffer();
 for(const identity of ['fixture-user-a','fixture-user-b']){
  const reopened=harness({now:beforeMidnight+1,local,identity,sessionStore:new Storage()});await reopened.flush();
  assert.equal(reopened.calls.offers.length,0,identity+' keeps its own dismissal after a cold launch');
 }
 const nextDay=harness({now:beforeMidnight+20,local,sessionStore:new Storage()});await nextDay.flush();
 assert.equal(nextDay.calls.offers.length,1,'the next local calendar day is eligible without waiting 24 hours');
});

test('a retained home document can offer on the next daily reopening without interrupting a resumed round',async()=>{
 for(const resumedBy of ['visibility','pageshow']){
  const h=harness({now:new RealDate(2026,11,13,23,59,59,990).getTime()});await h.flush();h.closeOffer();
  if(resumedBy==='visibility'){h.doc.visibilityState='hidden';h.doc.dispatchEvent({type:'visibilitychange'});}
  else h.emit('pagehide');
  await h.advance(20);h.doc.visibilityState='visible';
  if(resumedBy==='visibility')h.doc.dispatchEvent({type:'visibilitychange'});
  else h.root.dispatchEvent({type:'pageshow',persisted:true});
  await h.flush();assert.equal(h.calls.offers.length,2,resumedBy+' uses the new local day');h.closeOffer();
  h.doc.visibilityState='hidden';h.doc.dispatchEvent({type:'visibilitychange'});
  h.doc.visibilityState='visible';h.doc.dispatchEvent({type:'visibilitychange'});await h.flush();
  assert.equal(h.calls.offers.length,2,'same-day foregrounding cannot replay the dismissed offer');
 }
 const playing=harness({now:new RealDate(2026,11,13,23,59,59,990).getTime()});await playing.flush();playing.closeOffer();
 playing.emit('vq:game-state',{type:'start',id:'overnight-round'});
 playing.doc.visibilityState='hidden';playing.doc.dispatchEvent({type:'visibilitychange'});await playing.advance(20);
 playing.doc.visibilityState='visible';playing.doc.dispatchEvent({type:'visibilitychange'});await playing.flush();
 playing.emit('vq:game-state',{type:'finish',id:'overnight-round',completed:true,surface:'quick'});playing.emit('vq:home');await playing.flush();
 assert.equal(playing.calls.offers.length,1,'foregrounding a round cannot queue a sales card for its result or return');
 for(const protection of ['result','share','billing','owned','unknown']){
  const h=harness({now:new RealDate(2026,11,13,23,59,59,990).getTime()});await h.flush();h.closeOffer();
  if(protection==='result')h.state.home=false;
  if(protection==='share')h.emit('vq:share-open');
  if(protection==='billing')h.emit('vq:native-billing-activity',{busy:true,kind:'purchase'});
  if(protection==='owned')h.state.entitlement=now=>owned(now,'permanent_purchase');
  if(protection==='unknown')h.state.entitlement={ok:false,verified:false};
  h.doc.visibilityState='hidden';h.doc.dispatchEvent({type:'visibilitychange'});await h.advance(20);
  h.doc.visibilityState='visible';h.doc.dispatchEvent({type:'visibilitychange'});await h.flush();
  assert.equal(h.calls.offers.length,1,protection+' remains protected when the app resumes');
  if(protection==='billing')h.emit('vq:native-billing-activity',{busy:false,kind:'purchase'});
  h.state.home=true;h.emit('vq:home');await h.flush();
  assert.equal(h.calls.offers.length,1,protection+' does not leave a delayed daily promotion');
 }
});

test('native session initialization retries the first home check after invalidating the pending login read',async()=>{
 const sessionReady=deferred(),h=harness({sessionReady:sessionReady.promise});await h.flush();
 assert.equal(h.calls.fetch.length,0);assert.equal(h.calls.offers.length,0);
 h.emit('vq:native-session-changed',{reason:'loaded'});sessionReady.resolve();await h.flush();
 assert.equal(h.calls.offers.length,1,'the first eligible home entry is not lost behind its stale task');
});

test('restore completion queues one fresh home check while an older store-price read is settling',async()=>{
 const price=deferred();let h;
 h=harness({catalog:n=>n===1?price.promise:Promise.resolve(h.catalog)});await h.flush();
 h.emit('vq:native-billing-activity',{busy:true,kind:'restore'});
 h.emit('vq:native-billing-activity',{busy:false,kind:'restore'});
 h.emit('vq:home');price.resolve(h.catalog);await h.flush();
 assert.equal(h.calls.offers.length,1);assert.equal(h.calls.catalog.length,2,'overlapping events coalesce into one replacement check');
});

test('the replacement home check waits for restored rights and never promotes a restored owner',async()=>{
 const price=deferred(),h=harness({catalog:()=>price.promise});await h.flush();
 h.emit('vq:native-billing-activity',{busy:true,kind:'restore'});
 h.state.entitlement=now=>owned(now,'permanent_purchase');
 h.emit('vq:native-billing-activity',{busy:false,kind:'restore'});price.resolve(h.catalog);await h.flush();
 assert.equal(h.calls.offers.length,0);assert.equal(h.calls.show.length,0);assert.equal(h.local.getItem(OFFER),null);
 assert.equal(h.root.VQNativeAds.read().isAdFree,true);
});

test('a queued home recheck cannot promote after the player starts or returns from a round',async()=>{
 const price=deferred(),h=harness({catalog:()=>price.promise});await h.flush();
 h.emit('vq:native-billing-activity',{busy:true,kind:'restore'});
 h.emit('vq:native-billing-activity',{busy:false,kind:'restore'});
 await h.complete('already-playing');price.resolve(h.catalog);await h.flush();
 h.emit('vq:home');await h.flush();assert.equal(h.calls.offers.length,0);
 assert.equal(h.local.getItem(OFFER),null,'skipping an interrupted entry does not consume the next launch');
});

test('a delayed store price rechecks the latest durable day and preserves other accounts',async()=>{
 for(const sameAccount of [true,false]){
  const local=new Storage(),price=deferred(),waiting=harness({local,catalog:()=>price.promise});await waiting.flush();
  const newer=harness({local,identity:sameAccount?'fixture-user-a':'fixture-user-b'});await newer.flush();
  assert.equal(newer.calls.offers.length,1);newer.closeOffer();
  price.resolve(waiting.catalog);await waiting.flush();
  assert.equal(waiting.calls.offers.length,sameAccount?0:1,'a stale page cannot replay the same account offer');
  const days=JSON.parse(local.getItem(OFFER)),today=waiting.root.VQAdPolicy.day();
  assert.equal(days['fixture-user-a'],today);
  if(!sameAccount)assert.equal(days['fixture-user-b'],today,'a late write preserves the other account day');
 }
});

test('permanent benefits, active trial and complimentary membership suppress promotion and interstitials',async()=>{
 const variants=[now=>owned(now,'permanent_monthly',false),now=>owned(now,'permanent_annual',false),now=>owned(now,'permanent_purchase',false),
  now=>owned(now,'three_day',true,new RealDate(now+3600000).toISOString()),now=>owned(now,'active_membership',true)];
 for(const entitlement of variants){
  const h=harness({entitlement,sessionStore:dueSession()});await h.flush();
  assert.equal(h.calls.offers.length,0);assert.equal(h.calls.show.length,0);assert.equal(h.calls.consent.length,0);
  assert.equal(h.root.VQNativeAds.read().isAdFree,true);
 }
});

test('an expired trial payload is unknown; only a fresh server-free result permits the daily promotion',async()=>{
 const h=harness({entitlement:now=>owned(now,'three_day',true,new RealDate(now-1).toISOString())});
 await h.flush();assert.equal(h.calls.offers.length,0);assert.equal(h.root.VQNativeAds.read(),null);
 h.state.entitlement=freshFree;h.emit('vq:home');await h.flush();assert.equal(h.calls.offers.length,1);
});

test('unknown, unsuccessful, offline, anonymous and failed-network state cannot advertise or promote',async()=>{
 for(const options of [{entitlement:{ok:false,verified:false}},{responseOK:false},{online:false},{anonymous:true},
  {fetch:async()=>{throw Error('synthetic offline');}}]){
  const h=harness({...options,sessionStore:dueSession()});await h.flush();
  assert.equal(h.calls.offers.length,0);assert.equal(h.calls.show.length,0);assert.equal(h.root.VQNativeAds.read(),null);
 }
 const h=harness({fetch:async(_url,request)=>new Promise((_resolve,reject)=>request.signal.addEventListener('abort',()=>reject(Error('aborted'))))});
 await h.flush();await h.advance(8001);assert.equal(h.calls.offers.length,0);assert.equal(h.calls.show.length,0);assert.equal(h.root.VQNativeAds.read(),null);
});

test('late entitlement and price callbacks cannot open a promotion after a game has started',async()=>{
 const pending=deferred();const h=harness({fetch:async()=>pending.promise});await h.flush();
 h.emit('vq:game-state',{type:'start',id:'running'});
 pending.resolve({ok:true,json:async()=>freshFree(h.clock.now)});await h.flush();assert.equal(h.calls.offers.length,0);
 const price=deferred();const p=harness({catalog:async()=>price.promise});await p.flush();assert.equal(p.calls.catalog.length,1);
 p.emit('vq:game-state',{type:'start',id:'running'});price.resolve(p.catalog);await p.flush();assert.equal(p.calls.offers.length,0);
});

test('closing the offer cancels pending entitlement, age and billing-context checks before Play checkout',async()=>{
 for(const phase of ['entitlement','age','context','keep_open']){
  const pending=deferred();let h;
  h=harness({fetch:async(_url,_request,n)=>phase==='entitlement'&&n===2?pending.promise:{ok:true,json:async()=>freshFree(h.clock.now)}});
  await h.flush();assert.equal(h.calls.offers.length,1);
  const product={id:BILLING.PRODUCTS.remove_ads,type:'inapp',offers:[{purchaseOptionId:'remove-ads-lifetime',offerToken:'store-offer',formattedPrice:'US$4.99',currency:'USD',billingPeriod:'lifetime'}]};
  const context={ok:true,mode:'test',active:false,purchasesEnabled:false,removeAdsPurchasesEnabled:true,obfuscatedAccountId:'a'.repeat(64),catalog:{remove_ads:{productId:product.id,purchaseOptionId:'remove-ads-lifetime'}}};
  let contextReads=0,launches=0;
  const ready={platform:'google_play',purchaseMode:'test',supportedPurchaseModes:['test'],purchasesEnabled:true};
  const controller=BILLING.create({
   plugin:{readiness:async()=>ready,queryProducts:async()=>({...ready,products:[product]}),purchase:async()=>{launches++;return {responseCode:0};}},
   ensure:async()=>true,session:()=>h.root.VQNativeSession.read(),
   beforePurchase:()=>phase==='age'?pending.promise:Promise.resolve(0),
   request:async()=>phase==='context'&&++contextReads===2?pending.promise:structuredClone(context),
   activity:detail=>h.emit('vq:native-billing-activity',detail),
  });
  await controller.load();h.root.VQNative.controller=controller;
  const purchase=h.calls.offers[0].dialog.config.onPurchase();await h.flush();
  if(phase!=='keep_open'){
   assert.equal(controller.isBusy(),phase!=='entitlement',phase+' reaches the intended asynchronous boundary');
   h.closeOffer();
   pending.resolve(phase==='entitlement'?{ok:true,json:async()=>freshFree(h.clock.now)}:phase==='age'?0:structuredClone(context));
  }
  await purchase;await h.flush();
  assert.equal(launches,phase==='keep_open'?1:0,phase+' native launch count');
  assert.equal(h.calls.offers[0].dialog.closed,true);
  assert.equal(controller.isBusy(),phase==='keep_open',phase+' leaves no cancelled checkout latch');
  if(phase==='keep_open')await controller.handleEvent({responseCode:1,cancelled:true,purchases:[]});
 }
});

test('store cancellation stays dismissible and a successful restore removes the offer without a client-side grant',async()=>{
 const cancelled=harness({purchase:async()=>({responseCode:1})});await cancelled.flush();
 const dialog=cancelled.calls.offers[0].dialog;await dialog.config.onPurchase();await cancelled.flush();
 assert.equal(dialog.status,'cancelled');assert.equal(dialog.busy,false);assert.equal(dialog.closed,false);
 cancelled.closeOffer();await cancelled.complete('free-after-cancel');
 assert.equal(dialog.closed,true);assert.equal(cancelled.calls.offers.length,1);assert.equal(cancelled.calls.show.length,0);
 assert.equal(cancelled.root.VQNativeAds.read().isAdFree,false,'cancellation cannot manufacture an entitlement');
 const restoring=harness();await restoring.flush();
 const restoredDialog=restoring.calls.offers[0].dialog;restoring.state.entitlement=now=>owned(now,'permanent_purchase');
 await restoredDialog.config.onRestore();await restoring.flush();
 assert.equal(restoring.calls.restore.length,1);assert.equal(restoredDialog.closed,true);
 assert.equal(restoring.root.VQNativeAds.read().isAdFree,true,'only the fresh server result establishes restored ad removal');
 restoring.emit('vq:home');await restoring.flush();assert.equal(restoring.calls.offers.length,1);
});

test('a daily promotion requires the standalone product gate and a real localized store price',async()=>{
 const product={plan:'remove_ads',productId:'general_remove_ads_google',formattedPrice:'US$4.99'};
 for(const catalog of [
  {active:false,removeAdsPurchasesEnabled:false,catalog:[product]},
  {active:false,catalog:[product]},
  {active:true,removeAdsPurchasesEnabled:true,catalog:[product]},
  {active:false,removeAdsPurchasesEnabled:true,catalog:[]},
  {active:false,removeAdsPurchasesEnabled:true,catalog:[{...product,formattedPrice:'  '}]},
  {active:false,removeAdsPurchasesEnabled:true,catalog:[{...product,productId:'unrecognized-product'}]},
 ]){
  const h=harness({catalog:async()=>catalog});await h.flush();
  assert.equal(h.calls.offers.length,0);assert.equal(h.local.getItem(OFFER),null,'an unavailable product must not consume the daily offer');
 }
});

test('stale, future or inconsistent entitlement claims remain unknown and test rights cannot drive production ads',async()=>{
 for(const entitlement of [
  now=>({...freshFree(now),checkedAt:new RealDate(now-120001).toISOString()}),
  now=>({...freshFree(now),checkedAt:new RealDate(now+30001).toISOString()}),
  now=>({...freshFree(now),activeMembership:true}),
  now=>({...freshFree(now),reason:'unrecognized'}),
 ]){
  const h=harness({entitlement,sessionStore:dueSession()});await h.flush();
  assert.equal(h.calls.offers.length,0);assert.equal(h.calls.show.length,0);assert.equal(h.root.VQNativeAds.read(),null);
 }
 const h=harness({entitlement:now=>({...freshFree(now),environment:'test'}),ready:{mode:'production'},sessionStore:dueSession()});
 await h.flush();assert.equal(h.calls.offers.length,0);assert.equal(h.calls.show.length,0);
});

test('late native-readiness callback cannot present an interstitial during gameplay',async()=>{
 const pending=deferred(),ready={configured:true,mode:'test',firstSession:false,consentReady:true,interstitialReady:true};
 const h=harness({page:'game',safeBreak:true,sessionStore:dueSession(),readiness:n=>n===1?ready:pending.promise});
 await h.flush();h.emit('vq:between-rounds');await h.flush();assert.equal(h.calls.readiness.length,2);
 h.emit('vq:game-state',{type:'start',id:'new-active-round'});pending.resolve(ready);await h.flush();
 assert.equal(h.calls.show.length,0);assert.ok(h.calls.suspend.length>0);
});

test('answering, countdown and result actions stay clear until the player explicitly reaches a safe break',async()=>{
 const h=harness({page:'game',safeBreak:false,sessionStore:dueSession()});await h.flush();
 h.emit('vq:game-state',{type:'start',id:'timed-round'});await h.flush();
 await h.between();await h.advance(FIVE_MINUTES);await h.between();
 assert.equal(h.calls.offers.length,0);assert.equal(h.calls.show.length,0,'an active timed round is never an ad break');
 h.emit('vq:game-state',{type:'finish',id:'timed-round',completed:true,surface:'free_library',perfect:false});await h.flush();
 h.emit('vq:home');await h.between();
 assert.equal(h.calls.show.length,0,'a result screen and its controls are not a safe break');
 h.state.safeBreak=true;await h.between();assert.equal(h.calls.show.length,1,'the explicit lobby return can consume the ready break');
});

test('native billing activity blocks both delayed promotion and an otherwise ready interstitial',async()=>{
 const pending=deferred();const h=harness({catalog:async()=>pending.promise});await h.flush();
 h.emit('vq:native-billing-activity',{busy:true});pending.resolve(h.catalog);await h.flush();assert.equal(h.calls.offers.length,0);
 h.emit('vq:native-billing-activity',{busy:false});await h.flush();assert.equal(h.calls.offers.length,1);
 const b=harness({page:'game',safeBreak:true,sessionStore:dueSession()});await b.flush();
 b.emit('vq:native-billing-activity',{busy:true});await b.between();assert.equal(b.calls.show.length,0);
});

test('offline, share, achievement and hidden-page transitions revoke a previously ready presentation opportunity',async()=>{
 for(const transition of ['offline','vq:share-open','vq:achievement','hidden']){
  const h=harness({page:'game',safeBreak:true,sessionStore:dueSession()});await h.flush();
  assert.equal(h.root.VQNativeAds.read().reason,'none');
  if(transition==='hidden'){h.doc.visibilityState='hidden';h.doc.dispatchEvent({type:'visibilitychange'});}
  else h.emit(transition);
  await h.between();assert.equal(h.calls.show.length,0,transition);assert.ok(h.calls.discard.length>0,transition);
  if(transition==='offline')assert.equal(h.root.VQNativeAds.read(),null);
 }
});

test('interstitials require four completed rounds, five minutes, and never exceed three on one day',async()=>{
 const h=harness({page:'game',safeBreak:true});await h.flush();
 for(let n=1;n<=3;n++){await h.complete('first-'+n);await h.between();}assert.equal(h.calls.show.length,0);
 await h.advance(FIVE_MINUTES-1);await h.complete('fourth-too-soon');await h.between();assert.equal(h.calls.show.length,0);
 await h.advance(1);await h.complete('next-safe-opportunity');await h.between();assert.equal(h.calls.show.length,1);
 for(let n=0;n<4;n++)await h.complete('second-'+n);await h.between();assert.equal(h.calls.show.length,1,'four rounds alone cannot bypass the interval');
 await h.advance(FIVE_MINUTES);await h.complete('second-safe-opportunity');await h.between();assert.equal(h.calls.show.length,2);
 await h.advance(FIVE_MINUTES);for(let n=0;n<4;n++)await h.complete('third-'+n);await h.between();assert.equal(h.calls.show.length,3);
 await h.advance(FIVE_MINUTES);for(let n=0;n<4;n++)await h.complete('fourth-'+n);await h.between();assert.equal(h.calls.show.length,3);
 assert.equal(JSON.parse(h.local.getItem(COUNTS)).count,3);
 for(let n=1;n<h.calls.show.length;n++)assert.ok(h.calls.show[n].at-h.calls.show[n-1].at>=FIVE_MINUTES);
});

test('incomplete, duplicate or Premium-library finishes do not earn ad rounds; protected achievements and first session stay clear',async()=>{
 const h=harness({page:'game',safeBreak:true});await h.flush();await h.advance(FIVE_MINUTES);
 await h.complete('unfinished',{completed:false});
 await h.complete('premium',{surface:'premium_library'});
 for(let n=0;n<3;n++)await h.complete('normal-'+n);
 h.emit('vq:game-state',{type:'finish',id:'normal-2',completed:true,surface:'quick'});await h.flush();
 await h.between();assert.equal(h.calls.show.length,0);
 await h.complete('perfect',{perfect:true});await h.between();assert.equal(h.calls.show.length,0);
 const first=harness({page:'game',safeBreak:true,sessionStore:dueSession(),ready:{firstSession:true}});await first.flush();await first.between();assert.equal(first.calls.show.length,0);
 const abandoned=harness({page:'game',safeBreak:true,sessionStore:dueSession()});await abandoned.flush();
 await abandoned.complete('abandoned-after-an-earlier-completion',{completed:false});await abandoned.between();
 assert.equal(abandoned.calls.show.length,0,'abandoning a new round cannot reuse an earlier completed-round opportunity');
});

test('safe-break opportunity and frequency state survive pagehide and navigation without replay',async()=>{
 const home=harness();await home.flush();assert.equal(home.calls.offers.length,1);home.closeOffer();home.emit('pagehide');await home.flush();
 const game=harness({page:'game',local:home.local,sessionStore:home.sessionStore,now:home.clock.now});await game.flush();await game.advance(FIVE_MINUTES);
 for(let n=0;n<4;n++)await game.complete('nav-'+n);
 game.emit('pagehide');await game.flush();assert.equal(game.calls.show.length,0);
 const returned=harness({local:game.local,sessionStore:game.sessionStore,now:game.clock.now});await returned.flush();
 assert.equal(returned.calls.offers.length,0);assert.equal(returned.calls.show.length,1);
 const saved=JSON.parse(returned.sessionStore.getItem(SESSION));assert.equal(saved.rounds,0);assert.equal(saved.opportunity,false);assert.equal(saved.lastAdAt,returned.clock.now);
 returned.emit('pagehide');await returned.flush();
 const again=harness({local:returned.local,sessionStore:returned.sessionStore,now:returned.clock.now});await again.flush();assert.equal(again.calls.show.length,0);
});

test('malformed daily-offer storage suppresses promotion instead of treating corruption as a new day',async()=>{
 for(const value of ['{broken','[]','42','"text"']){
  const h=harness({local:new Storage({[OFFER]:value})});await h.flush();assert.equal(h.calls.offers.length,0,`malformed offer storage: ${value}`);
 }
});

test('malformed daily-count storage cannot reset an ad cap',async()=>{
 for(const value of ['{broken','[]','42','"text"']){
  const h=harness({page:'game',safeBreak:true,sessionStore:dueSession(),local:new Storage({[COUNTS]:value})});await h.flush();await h.between();
  assert.equal(h.calls.show.length,0,`malformed count storage: ${value}`);
 }
});

test('failed durable writes suppress presentation for both storage areas',async()=>{
 const offerLocal=new Storage();offerLocal.failWrite=true;const p=harness({local:offerLocal});await p.flush();assert.equal(p.calls.offers.length,0);
 const countLocal=new Storage();countLocal.failWrite=true;
 const a=harness({page:'game',safeBreak:true,sessionStore:dueSession(),local:countLocal});await a.flush();await a.between();assert.equal(a.calls.show.length,0);
 const brokenSession=dueSession();brokenSession.failWrite=true;
 const b=harness({page:'game',safeBreak:true,sessionStore:brokenSession});await b.flush();await b.between();assert.equal(b.calls.show.length,0,'cannot present when cross-page frequency state is not durable');
});

test('late entitlement for an earlier account is discarded and session change removes the previous benefit state',async()=>{
 const pending=deferred();let reads=0;
 const h=harness({fetch:async()=>++reads===1?pending.promise:{ok:true,json:async()=>({ok:false,verified:false})}});await h.flush();
 h.changeOwner();pending.resolve({ok:true,json:async()=>freshFree(h.clock.now)});await h.flush();
 assert.equal(h.calls.offers.length,0);assert.equal(h.calls.show.length,0);assert.equal(h.root.VQNativeAds.read(),null);
});

test('daily cap prevents further automatic consent and preload work until the next local day',async()=>{
 const h=harness({catalog:async()=>null});await h.flush();
 assert.equal(h.calls.load.length,1,'a fresh eligible session may warm inventory');
 await h.advance(FIVE_MINUTES);
 for(let n=0;n<3;n++){
  if(n)await h.advance(FIVE_MINUTES);
  for(let i=0;i<4;i++)await h.complete('round-'+n+'-'+i);
  h.emit('vq:home');await h.flush();
 }
 assert.equal(h.calls.show.length,3);assert.equal(JSON.parse(h.local.getItem(COUNTS)).count,3);
 const loads=h.calls.load.length,consents=h.calls.consent.length;
 for(let i=0;i<4;i++){await h.complete('capped-'+i);h.emit('vq:home');await h.flush();}
 assert.equal(h.calls.show.length,3);assert.equal(h.calls.load.length,loads);assert.equal(h.calls.consent.length,consents);
 const next=harness({now:h.clock.now+86400000,local:h.local,catalog:async()=>null});await next.flush();
 assert.equal(next.calls.load.length,1,'next day permits preloading again');
});

test('malformed counts, clock rollback, first session or mismatched eligibility suppress automatic ad requests',async()=>{
 const date=new RealDate(START),today=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
 const invalid=['{}','null','{broken',...[
  {day:'2020-02-31',count:3},{day:'2999-12-31',count:2},{day:today,count:-1},{day:today,count:'1'},{day:today,count:3}
 ].map(item=>JSON.stringify(item))];
 for(const options of [...invalid.map(value=>({local:new Storage({[COUNTS]:value})})),
  {ready:{firstSession:true}},{ready:{mode:'production'},entitlement:now=>({...freshFree(now),environment:'test'})}]){
  const h=harness({...options,catalog:async()=>null,sessionStore:dueSession()});await h.flush();
  await h.complete('uncertain');h.emit('vq:home');await h.flush();
  assert.equal(h.calls.consent.length,0);assert.equal(h.calls.load.length,0);assert.equal(h.calls.show.length,0);
 }
});

test('recheck the daily limit between starting consent or a rights refresh and the actual preload',async()=>{
 for(const path of ['consent','round']){
  const pending=deferred();let h;
  h=harness({page:path==='round'?'game':'home',catalog:async()=>null,
    consent:()=>pending.promise,fetch:async(_url,_request,n)=>path==='round'&&n===2?pending.promise:{ok:true,json:async()=>freshFree(h.clock.now)}});
  await h.flush();
  if(path==='round'){await h.complete('refresh-in-flight');assert.equal(h.calls.fetch.length,2);}
  else assert.equal(h.calls.consent.length,1);
  h.local.setItem(COUNTS,JSON.stringify({day:h.root.VQAdPolicy.day(),count:3}));
  pending.resolve(path==='round'?{ok:true,json:async()=>freshFree(h.clock.now)}:h.ready);
  await h.flush();assert.equal(h.calls.load.length,0,path);
 }
});

const coldLibrary={page:'content',ready:{consentReady:false,interstitialReady:false}};
async function libraryLobby(h){
 await h.flush();
 for(let i=1;i<=4;i++) {
  h.state.safeBreak=false;
  await h.advance(FIVE_MINUTES/4);
  await h.complete('library-'+i,{surface:'free_library'});
  if(i<4){h.state.safeBreak=true;await h.between();}
 }
 assert.equal(h.calls.consent.length,0,'no prompt during a game or on its result screen');
 assert.equal(h.calls.show.length,0);
 h.state.safeBreak=true;
}

test('a cold free-library return silently prepares only a future break, even after the old rights lease expires',async()=>{
 const h=harness({...coldLibrary,consent:async()=>({state:'ready',consentReady:true})});
 await libraryLobby(h);const reads=h.calls.fetch.length;await h.between();
 assert.equal(h.calls.consent.length,1);
 assert.equal(h.calls.consent[0].allowForm,false);
 assert.equal(h.calls.fetch.length,reads+1);
 assert.equal(h.calls.load.length,1);
 assert.equal(h.calls.show.length,0);
 assert.equal(h.calls.offers.length,0);
 assert.equal(h.local.getItem(COUNTS),null);
 h.ready.consentReady=true;h.ready.interstitialReady=true;
 await h.between();assert.equal(h.calls.show.length,0,'duplicate event cannot present fresh inventory');
 h.state.safeBreak=false;await h.complete('another',{surface:'free_library'});
 assert.equal(h.calls.show.length,0);
 h.state.safeBreak=true;await h.between();assert.equal(h.calls.show.length,1);
 const home=harness({catalog:async()=>null});await home.flush();
 assert.equal(home.calls.consent[0].allowForm,true,'interactive consent remains on home');
});

test('library consent refresh skips first launch, disabled, member, unknown, capped and interrupted returns',async()=>{
 for(const reason of ['first','disabled','member','unknown','paid','error','mismatch','offline','cap','sharing','award','start','billing','hidden','switch','not_safe','perfect','premium','abandoned']){
  const h=harness(coldLibrary);await libraryLobby(h);
  if(reason==='first')h.ready.firstSession=true;
  if(reason==='disabled')h.ready.configured=false;
  if(reason==='member')h.state.entitlement=now=>owned(now,'active_membership',true);
  if(reason==='unknown')h.state.entitlement={ok:false};
  if(reason==='paid')h.state.entitlement=now=>owned(now,'permanent_purchase');
  if(reason==='error')h.root.fetch=async()=>{throw Error('network');};
  if(reason==='mismatch'){h.ready.mode='production';h.state.entitlement=now=>({...freshFree(now),environment:'test'});}
  if(reason==='offline')h.root.navigator.onLine=false;
  if(reason==='cap')h.local.setItem(COUNTS,JSON.stringify({day:h.root.VQAdPolicy.day(),count:3}));
  if(reason==='sharing')h.emit('vq:share-open');
  if(reason==='award')h.emit('vq:achievement');
  if(reason==='start')h.emit('vq:game-state',{type:'start',id:'other'});
  if(reason==='billing')h.emit('vq:native-billing-activity',{busy:true});
  if(reason==='hidden')h.doc.visibilityState='hidden';
  if(reason==='switch')h.changeOwner();
  if(reason==='not_safe')h.state.safeBreak=false;
  if(reason==='perfect')await h.complete('perfect',{surface:'free_library',perfect:true});
  if(reason==='premium')await h.complete('premium',{surface:'premium_library'});
  if(reason==='abandoned')await h.complete('abandoned',{surface:'free_library',completed:false});
  await h.between();
  assert.deepEqual([h.calls.consent.length,h.calls.load.length,h.calls.show.length],[0,0,0],reason);
 }
});

test('library preload cancels if consent is required, refused, interrupted, or the eligible context changes',async()=>{
 for(const reason of ['required','refused','start','click','share','hidden','switch','payment','cap','expiry','unsafe']){
  const pending=deferred(),h=harness({...coldLibrary,consent:()=>pending.promise});
  await libraryLobby(h);await h.between();assert.equal(h.calls.consent.length,1,reason);
  if(reason==='start')h.emit('vq:game-state',{type:'start',id:'next'});
  if(reason==='click')h.doc.dispatchEvent({type:'click',target:{closest:selector=>selector.includes('button')?{}:null}});
  if(reason==='share')h.emit('vq:share-open');
  if(reason==='hidden')h.emit('pagehide');
  if(reason==='switch')h.changeOwner();
  if(reason==='payment')h.emit('vq:native-billing-activity',{busy:true});
  if(reason==='cap')h.local.setItem(COUNTS,JSON.stringify({day:h.root.VQAdPolicy.day(),count:3}));
  if(reason==='expiry')await h.advance(120001);
  if(reason==='unsafe')h.state.safeBreak=false;
  pending.resolve(['required','refused'].includes(reason)?{state:'skipped',consentReady:false}:{state:'ready',consentReady:true});
  await h.flush();assert.equal(h.calls.load.length,0,reason);assert.equal(h.calls.show.length,0,reason);
 }
});
