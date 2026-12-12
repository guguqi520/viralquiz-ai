'use strict';
// Synthetic sessions and responses only. No account, purchase or backend state.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../mobile/native/web/native-member-state.js'),'utf8');
const OLD=Object.freeze({token:'old.jwt.signature',refresh:'old-refresh-fixture'});
const NEXT=Object.freeze({token:'next.jwt.signature',refresh:'next-refresh-fixture'});
const OTHER=Object.freeze({token:'other.jwt.signature',refresh:'other-refresh-fixture'});
const copy=value=>value?{...value}:null;
const response=(status,data={})=>({ok:status>=200&&status<300,status,json:async()=>data});
const allowed=()=>response(200,{ok:true,active:true,question_ids:['gq-synthetic-fixture'],count:1});
// This helper represents an authoritative free account in either transport.
const denied=()=>Object.assign(response(403,{ok:false,reason:'entitlement_not_available'}),{fixtureEntitlement:false});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const tick=async()=>{for(let i=0;i<80;i++)await Promise.resolve();};
function fixture({initial=OLD,native=true,account=false,accountHidden=false,ready=async()=>{},fetch=async()=>allowed(),renew,accountRenew,ensure,premiumRenew,training=false,sharedCache=null,revision='revision-a'}={}){
 let stored=copy(initial),clock=1000,sequence=0,hidden=accountHidden;
 const events=new Map(),documentEvents=new Map(),sent=[],requests=[],renewals=[],timeouts=new Map(),intervals=new Map();
 const add=(collection,type,listener)=>{if(!collection.has(type))collection.set(type,[]);collection.get(type).push(listener);};
 const accountNode={classList:{contains:name=>name==='hidden'&&hidden}};
 const box={
  Date:class extends Date{static now(){return clock;}},AbortController,
  CustomEvent:class{constructor(type,options={}){this.type=type;this.detail=options.detail;}},
  document:{readyState:'complete',visibilityState:'visible',getElementById:id=>account&&id==='account'?accountNode:null,
   addEventListener:(type,listener)=>add(documentEvents,type,listener)},
  navigator:{onLine:true},VQLocale:{get:()=> 'ja'},
  addEventListener:(type,listener)=>add(events,type,listener),
  dispatchEvent(event){sent.push(event);for(const listener of events.get(event.type)||[])listener(event);},
  setTimeout:(fn,ms)=>{const id=++sequence;timeouts.set(id,{fn,ms});return id;},clearTimeout:id=>timeouts.delete(id),
  setInterval:(fn,ms)=>{const id=++sequence;intervals.set(id,{fn,ms});return id;},
  sessionStorage:{getItem:()=>stored?JSON.stringify(stored):null,setItem(){throw Error('Member presentation must not persist credentials or entitlements');},removeItem(){throw Error('Member presentation must not mutate auth storage');}},
  localStorage:{getItem(){throw Error('No persistent membership cache');},setItem(){throw Error('No persistent membership cache');}},
  VQNative:{session:()=>copy(stored)},
  fetch:async(url,options)=>{requests.push({url,options});const result=await fetch(url,options,requests.length);return sharedCache&&result.fixtureEntitlement===false?response(200,{ok:true,active:false}):result;},
 };
 if(sharedCache){box.Capacitor={getPlatform:()=> 'android',isNativePlatform:()=>true};box.sessionStorage={getItem:key=>sharedCache.get(key)??null,setItem:(key,value)=>sharedCache.set(key,value),removeItem:key=>sharedCache.delete(key)};}
 box.window=box;
 const event=(type,detail={})=>box.dispatchEvent({type,...detail});
 const setSession=(value,reason)=>{stored=copy(value);if(reason)event('vq:native-session-changed',{detail:{reason}});};
 if(native)box.VQNativeSession={get presentationRevision(){return stored?revision:null;},get ready(){return ready();},read:()=>copy(stored),refresh:async expected=>{
  renewals.push(copy(expected));
  if(renew)return renew({expected,setSession});
  setSession(NEXT,'saved');return NEXT.token;
 }};
 if(accountRenew)box.renewSession=()=>accountRenew({setSession});
 if(premiumRenew)box.renewMemberSession=()=>premiumRenew({setSession});
 if(training)box.VQTrainingAPI={request:async()=>{throw Error('Presentation must not trigger training actions');}};
 if(ensure)box.VQPlayer={ensure:()=>ensure({setSession})};
 vm.createContext(box);vm.runInContext(source,box);
 return {box,api:box.VQNativeMemberState,sent,requests,renewals,event,setSession,timeouts,intervals,
  status:()=>box.VQNativeMemberState.read().status,stored:()=>copy(stored),setAccountVisible:()=>{hidden=false;},
  advance:ms=>{clock+=ms;},poll:()=>{for(const timer of intervals.values())timer.fn();},
  visibility(value){box.document.visibilityState=value;for(const listener of documentEvents.get('visibilitychange')||[])listener();}};
}

test('active presentation requires a fresh successful protected read and exposes status only',async()=>{
 const gate=deferred(),f=fixture({fetch:()=>gate.promise});
 const a=f.api.refresh(),b=f.api.refresh();assert.equal(a,b);await tick();
 assert.equal(f.status(),'checking');assert.equal(f.requests.length,1);
 const request=f.requests[0];assert.ok(request.url.endsWith('/functions/v1/general-premium-game'));
 assert.deepEqual(JSON.parse(request.options.body),{action:'list',locale:'en'});
 assert.equal(request.options.headers.Authorization,'Bearer '+OLD.token);
 assert.equal(request.options.cache,'no-store');assert.equal(request.options.credentials,'omit');
 gate.resolve(allowed());await a;assert.equal(f.status(),'active');
 assert.deepEqual(Object.keys(f.api.read()),['status']);
 for(const event of f.sent.filter(item=>item.type==='vq:member-state'))assert.deepEqual(Object.keys(event.detail),['status']);
 assert.equal(JSON.stringify(f.sent).includes(OLD.token),false);assert.deepEqual(f.stored(),OLD);
});

test('only explicit entitlement denial is free; publication, transport and malformed success remain unavailable',async()=>{
 const cases=[
  [403,{ok:false,reason:'entitlement_not_available'},'free'],
  [403,{ok:false,reason:'content_not_available'},'unavailable'],
  [403,{ok:false,reason:'locale_not_available'},'unavailable'],
  [403,{ok:true},'unavailable'],[200,{ok:'true'},'unavailable'],
  [200,{ok:false,reason:'entitlement_not_available'},'unavailable'],
  [503,{ok:true},'unavailable'],[200,null,'unavailable'],[429,{ok:false},'unavailable'],
 ];
 for(const [status,data,expected] of cases){
  const f=fixture({fetch:async()=>response(status,data)});await f.api.refresh();
  assert.equal(f.status(),expected,JSON.stringify({status,data}));assert.deepEqual(f.stored(),OLD);
 }
});

test('native restoration completes before reading a session; an unavailable vault is not a free account',async()=>{
 const gate=deferred(),f=fixture({ready:()=>gate.promise});await tick();
 assert.equal(f.status(),'checking');assert.equal(f.requests.length,0);
 gate.resolve();await f.api.refresh();assert.equal(f.status(),'active');
 const failed=fixture({ready:async()=>{throw Error('session_storage_unavailable');}});
 await failed.api.refresh();assert.equal(failed.status(),'unavailable');assert.equal(failed.requests.length,0);
});

test('signed-out presentation makes no protected request and cannot be activated by a purchase event',async()=>{
 const f=fixture({initial:null});await f.api.refresh();assert.equal(f.status(),'signed-out');
 f.event('vq:native-purchase-result',{detail:{active:true,entitlementGranted:true,verifiedRequests:10}});await tick();
 assert.equal(f.status(),'signed-out');assert.equal(f.requests.length,0);
 const signedIn=fixture({fetch:async()=>denied()});await signedIn.api.refresh();
 signedIn.event('vq:native-purchase-checked',{detail:{active:true}});await tick();
 assert.equal(signedIn.status(),'free');assert.equal(signedIn.requests.length,2);
 assert.equal(signedIn.sent.some(event=>event.type==='vq:member-state'&&event.detail.status==='active'),false);
});

test('local logout invalidates pending success immediately and a late response cannot resurrect member UI',async()=>{
 const gate=deferred(),f=fixture({fetch:()=>gate.promise});await tick();
 f.setSession(null,'cleared');assert.equal(f.status(),'signed-out');
 gate.resolve(allowed());await tick();assert.equal(f.status(),'signed-out');
 assert.equal(f.sent.some(event=>event.type==='vq:member-state'&&event.detail.status==='active'),false);
});

test('an account switch discards the former owner response even when no lifecycle signal was delivered',async()=>{
 const gate=deferred(),f=fixture({fetch:async(url,options)=>options.headers.Authorization==='Bearer '+OLD.token?gate.promise:denied()});
 await tick();f.setSession(OTHER);gate.resolve(allowed());await tick();
 assert.equal(f.status(),'free');assert.equal(f.requests.length,2);
 assert.equal(f.requests[1].options.headers.Authorization,'Bearer '+OTHER.token);
 assert.equal(f.sent.some(event=>event.type==='vq:member-state'&&event.detail.status==='active'),false);
});

test('a new saved identity loses the former member theme before its own protected read completes',async()=>{
 const gate=deferred(),f=fixture({fetch:async(url,options)=>options.headers.Authorization==='Bearer '+OTHER.token?gate.promise:allowed()});
 await f.api.refresh();assert.equal(f.status(),'active');
 f.setSession(OTHER,'saved');assert.equal(f.status(),'checking');await tick();
 gate.resolve(denied());await tick();assert.equal(f.status(),'free');
});

test('routine visible refresh retains a fresh active theme while pending then applies confirmed expiry',async()=>{
 const gate=deferred(),f=fixture({fetch:async(url,options,count)=>count===1?allowed():gate.promise});
 await f.api.refresh();f.advance(30000);f.poll();await tick();
 assert.equal(f.status(),'active');assert.equal(f.requests.length,2);
 gate.resolve(denied());await tick();assert.equal(f.status(),'free');
});

test('an active claim expires within its freshness bound even if an earlier refresh never returns',async()=>{
 const gate=deferred(),f=fixture({fetch:async(url,options,count)=>count===1?allowed():count===2?gate.promise:response(503,{ok:false})});
 await f.api.refresh();f.advance(30000);f.poll();await tick();assert.equal(f.status(),'active');
 f.advance(30001);assert.equal(f.status(),'checking');await tick();assert.equal(f.status(),'unavailable');
 gate.resolve(allowed());await tick();assert.equal(f.status(),'unavailable');
});

test('offline and timed-out reads never report expiry or erase the renewable session',async()=>{
 const f=fixture();await f.api.refresh();f.box.navigator.onLine=false;f.event('offline');
 assert.equal(f.status(),'unavailable');assert.deepEqual(f.stored(),OLD);
 f.box.navigator.onLine=true;f.event('online');await tick();assert.equal(f.status(),'active');
 const timed=fixture({fetch:(url,options)=>new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(Error('fixture_timeout'))))});
 await tick();for(const timer of [...timed.timeouts.values()])timer.fn();await tick();
 assert.equal(timed.status(),'unavailable');assert.deepEqual(timed.stored(),OLD);
});

test('retained pages and foreground restoration discard old presentation before checking the latest identity',async()=>{
 const f=fixture({fetch:async(url,options)=>options.headers.Authorization==='Bearer '+OLD.token?allowed():denied()});
 await f.api.refresh();f.event('pagehide');assert.equal(f.status(),'checking');
 f.setSession(OTHER);f.poll();await tick();assert.equal(f.requests.length,1);
 f.event('pageshow',{persisted:true});assert.equal(f.status(),'checking');await tick();assert.equal(f.status(),'free');
 f.visibility('hidden');f.setSession(OLD);f.visibility('visible');assert.equal(f.status(),'checking');await tick();assert.equal(f.status(),'active');
});

test('a 401 uses the shared native refresh and only a new protected read can make the rotated session active',async()=>{
 const f=fixture({fetch:async(url,options)=>options.headers.Authorization==='Bearer '+OLD.token?response(401,{ok:false}):allowed()});
 await f.api.refresh();await tick();assert.equal(f.status(),'active');
 assert.deepEqual(f.renewals,[OLD]);assert.equal(f.requests.length,2);
 assert.equal(f.requests[1].options.headers.Authorization,'Bearer '+NEXT.token);
 assert.ok(f.requests.every(request=>request.url.endsWith('/functions/v1/general-premium-game')));
});

test('account restore owns initial authentication and its existing refresh coordinator owns later renewal',async()=>{
 let accountRenewals=0;
 const f=fixture({account:true,accountHidden:true,
  renew:async()=>{throw Error('Account must own its authGeneration');},
  accountRenew:async({setSession})=>{accountRenewals++;setSession(NEXT,'saved');return NEXT.token;},
  fetch:async(url,options)=>options.headers.Authorization==='Bearer '+OLD.token?response(401,{ok:false}):allowed()});
 await f.api.refresh();assert.equal(f.status(),'checking');assert.equal(f.requests.length,0);
 f.setAccountVisible();await f.api.refresh();await tick();
 assert.equal(f.status(),'active');assert.equal(accountRenewals,1);assert.equal(f.renewals.length,0);
});

test('account visibility during a completed hidden check starts a protected read before the Android poll',async()=>{
 const f=fixture({account:true,accountHidden:true,sharedCache:new Map()});
 const node=f.box.document.getElementById('account'),contains=node.classList.contains;
 let notified=false,visible;
 node.classList.contains=name=>{
  const hidden=contains(name);
  if(hidden&&!notified){
   notified=true;
   // Model the visible-account MutationObserver in the microtask immediately
   // after the hidden branch, before the current promise's finally cleanup.
   Promise.resolve().then(()=>{f.setAccountVisible();visible=Promise.all([f.api.refresh(),f.api.refresh(),f.api.refresh()]);});
  }
  return hidden;
 };
 await f.api.refresh();await visible;
 assert.equal(notified,true);
 assert.equal(f.requests.length,1,'Account restoration must not wait five minutes for the presentation poll');
 assert.equal(f.status(),'active');
});

test('a hidden-account authoritative check keeps its cache bypass when visibility follows',async()=>{
 const sharedCache=new Map(),seed=fixture({sharedCache});await seed.api.refresh();
 const f=fixture({account:true,accountHidden:true,sharedCache,fetch:async()=>denied()});
 const node=f.box.document.getElementById('account'),contains=node.classList.contains;
 let notified=false,visible;
 node.classList.contains=name=>{
  const hidden=contains(name);
  if(hidden&&!notified){notified=true;Promise.resolve().then(()=>{f.setAccountVisible();visible=f.api.refresh();});}
  return hidden;
 };
 await f.api.refreshAuthoritative();await visible;
 assert.equal(f.requests.length,1,'Visibility must preserve the authoritative request instead of reusing cached access');
 assert.equal(f.status(),'free');
});

test('an account switch before the queued visible check uses only the replacement session',async()=>{
 const f=fixture({account:true,accountHidden:true,sharedCache:new Map(),
  fetch:async(url,options)=>options.headers.Authorization==='Bearer '+OTHER.token?denied():allowed()});
 const node=f.box.document.getElementById('account'),contains=node.classList.contains;
 let notified=false,visible;
 node.classList.contains=name=>{
  const hidden=contains(name);
  if(hidden&&!notified){
   notified=true;Promise.resolve().then(()=>{f.setAccountVisible();visible=f.api.refresh();f.setSession(OTHER,'saved');});
  }
  return hidden;
 };
 await f.api.refresh();await visible;await tick();
 assert.equal(f.requests.length,1);
 assert.equal(f.requests[0].options.headers.Authorization,'Bearer '+OTHER.token);
 assert.equal(f.status(),'free');
 assert.equal(f.sent.some(event=>event.type==='vq:member-state'&&event.detail.status==='active'),false);
});

test('leaving before the queued visible check makes no hidden protected request',async()=>{
 const f=fixture({account:true,accountHidden:true,sharedCache:new Map()});
 const node=f.box.document.getElementById('account'),contains=node.classList.contains;
 let notified=false,visible;
 node.classList.contains=name=>{
  const hidden=contains(name);
  if(hidden&&!notified){
   notified=true;Promise.resolve().then(()=>{f.setAccountVisible();visible=f.api.refresh();f.event('pagehide');});
  }
  return hidden;
 };
 await f.api.refresh();await visible;await tick();
 assert.equal(f.requests.length,0);assert.equal(f.status(),'checking');
 f.event('pageshow',{persisted:true});await tick();
 assert.equal(f.requests.length,1);assert.equal(f.status(),'active');
});

test('tab-scoped iOS reuses the player auth coordinator without treating sign-in as membership',async()=>{
 let ensured=0;
 const f=fixture({native:false,ensure:async({setSession})=>{ensured++;setSession(NEXT);return true;},
  fetch:async(url,options)=>options.headers.Authorization==='Bearer '+OLD.token?response(401,{ok:false}):denied()});
 await f.api.refresh();assert.equal(f.status(),'free');assert.equal(ensured,1);assert.equal(f.requests.length,2);
 const noRotation=fixture({native:false,ensure:async()=>true,fetch:async()=>response(401,{ok:false})});
 await noRotation.api.refresh();assert.equal(noRotation.status(),'unavailable');
});

test('iOS Premium reuses its content coordinator and iOS training never starts a competing token refresh',async()=>{
 let premiumRenewals=0,playerRenewals=0;
 const f=fixture({native:false,premiumRenew:async({setSession})=>{premiumRenewals++;setSession(NEXT);return NEXT.token;},
  ensure:async()=>{playerRenewals++;throw Error('Wrong account coordinator');},
  fetch:async(url,options)=>options.headers.Authorization==='Bearer '+OLD.token?response(401,{ok:false}):allowed()});
 await f.api.refresh();assert.equal(f.status(),'active');assert.equal(premiumRenewals,1);assert.equal(playerRenewals,0);
 const training=fixture({native:false,training:true,ensure:async()=>{playerRenewals++;throw Error('Racing training refresh');},
  fetch:async(url,options)=>options.headers.Authorization==='Bearer '+OLD.token?response(401,{ok:false}):allowed()});
 await training.api.refresh();assert.equal(training.status(),'unavailable');assert.equal(playerRenewals,0);
 assert.equal(training.requests.length,1);assert.deepEqual(training.stored(),OLD);
 // The training reader may rotate its own session. The next presentation check
 // uses that session and still waits for an independent entitlement response.
 training.setSession(NEXT);await training.api.refresh();assert.equal(training.status(),'active');
});

test('purchase completion starts a fresh check and cannot reuse a request begun before that event',async()=>{
 const gate=deferred(),f=fixture({fetch:async(url,options,count)=>count===1?gate.promise:denied()});await tick();
 f.event('vq:native-purchase-result',{detail:{active:true}});await tick();
 assert.equal(f.requests.length,2);assert.equal(f.status(),'free');
 gate.resolve(allowed());await tick();assert.equal(f.status(),'free');
});

test('receipt progress bursts keep one running check and require a read after the final event',async()=>{
 const before=deferred(),during=deferred(),after=deferred(),gates=[before,during,after];
 const f=fixture({fetch:(url,options,count)=>{assert.ok(gates[count-1],'Unexpected duplicate membership request');return gates[count-1].promise;}});
 await tick();f.event('vq:native-purchase-checked');await tick();
 assert.equal(f.requests.length,2);assert.equal(f.requests[0].options.signal.aborted,true);
 const running=f.requests[1];
 for(const type of ['vq:native-purchase-checked','vq:native-purchase-checked','vq:native-purchase-result'])
  f.event(type,{detail:{active:true,entitlementGranted:true}});
 await tick();assert.equal(f.requests.length,2);assert.equal(running.options.signal.aborted,false);
 assert.equal(f.status(),'checking');
 let finished=false;const completion=f.api.refresh().then(()=>{finished=true;});
 during.resolve(allowed());await tick();
 assert.equal(f.requests.length,3);assert.equal(running.options.signal.aborted,false);
 assert.equal(f.status(),'checking');assert.equal(finished,false);
 assert.equal(f.sent.some(event=>event.type==='vq:member-state'&&event.detail.status==='active'),false);
 after.resolve(denied());await completion;assert.equal(f.status(),'free');
 before.resolve(allowed());await tick();assert.equal(f.status(),'free');assert.equal(f.requests.length,3);
});

test('progress arriving during the trailing read cannot be acknowledged by that older response',async()=>{
 const first=deferred(),trailing=deferred(),latest=deferred(),gates=[first,trailing,latest];
 const f=fixture({fetch:(url,options,count)=>count===1?denied():gates[count-2].promise});
 await f.api.refresh();assert.equal(f.status(),'free');
 f.event('vq:native-purchase-checked');await tick();
 f.event('vq:native-purchase-checked');first.resolve(denied());await tick();
 assert.equal(f.requests.length,3);
 f.event('vq:native-purchase-result',{detail:{active:true}});await tick();
 assert.equal(f.requests[2].options.signal.aborted,false);assert.equal(f.requests.length,3);
 trailing.resolve(allowed());await tick();assert.equal(f.requests.length,4);assert.equal(f.status(),'checking');
 assert.equal(f.sent.some(event=>event.type==='vq:member-state'&&event.detail.status==='active'),false);
 latest.resolve(denied());await f.api.refresh();assert.equal(f.status(),'free');
});

for(const delivery of ['synchronously','in the next microtask'])test('receipt progress after publication '+delivery+' still gets a new protected read',async()=>{
 const checking=deferred();let queued=false;
 const f=fixture({fetch:(url,options,count)=>count===2?checking.promise:denied()});
 await f.api.refresh();assert.equal(f.status(),'free');
 f.box.addEventListener('vq:member-state',event=>{
  if(event.detail.status==='active'&&!queued){
   queued=true;
   if(delivery==='synchronously')f.event('vq:native-purchase-checked');
   else Promise.resolve().then(()=>f.event('vq:native-purchase-checked'));
  }
 });
 f.event('vq:native-purchase-checked');await tick();assert.equal(f.requests.length,2);
 checking.resolve(allowed());await tick();
 assert.equal(queued,true);assert.equal(f.requests.length,3,'A receipt event during cleanup must not disappear');
 assert.equal(f.status(),'free','The later authoritative denial replaces the earlier active presentation');
});

test('an account switch immediately invalidates a purchase check with queued progress',async()=>{
 const oldRead=deferred(),newRead=deferred();
 const f=fixture({fetch:(url,options,count)=>count===1?allowed():options.headers.Authorization==='Bearer '+OLD.token?oldRead.promise:newRead.promise});
 await f.api.refresh();assert.equal(f.status(),'active');
 f.event('vq:native-purchase-checked');await tick();f.event('vq:native-purchase-result');
 f.setSession(OTHER,'saved');assert.equal(f.status(),'checking');
 assert.equal(f.requests[1].options.signal.aborted,true);await tick();
 assert.equal(f.requests.length,3);assert.equal(f.requests[2].options.headers.Authorization,'Bearer '+OTHER.token);
 oldRead.resolve(allowed());await tick();assert.equal(f.status(),'checking');assert.equal(f.requests.length,3);
 newRead.resolve(denied());await f.api.refresh();assert.equal(f.status(),'free');
 assert.equal(f.sent.filter(event=>event.type==='vq:member-state'&&event.detail.status==='active').length,1);
});

test('hiding or leaving a page cancels a dirty purchase check without a hidden trailing request',async()=>{
 for(const lifecycle of ['visibility','pagehide']){
  const pending=deferred();
  const f=fixture({fetch:(url,options,count)=>count===1?allowed():count===2?pending.promise:denied()});
  await f.api.refresh();f.event('vq:native-purchase-checked');await tick();f.event('vq:native-purchase-result');
  if(lifecycle==='visibility')f.visibility('hidden');else f.event('pagehide');
  assert.equal(f.status(),'checking',lifecycle);assert.equal(f.requests[1].options.signal.aborted,true,lifecycle);
  pending.resolve(allowed());await tick();assert.equal(f.status(),'checking',lifecycle);assert.equal(f.requests.length,2,lifecycle);
  assert.equal(f.sent.filter(event=>event.type==='vq:member-state'&&event.detail.status==='active').length,1,lifecycle);
  if(lifecycle==='visibility')f.visibility('visible');else f.event('pageshow',{persisted:true});
  await tick();assert.equal(f.status(),'free',lifecycle);assert.equal(f.requests.length,3,lifecycle);
 }
});

test('a failed in-flight read still drains later receipt progress through a new protected request',async()=>{
 const pending=deferred(),latest=deferred();
 const f=fixture({fetch:(url,options,count)=>count===1?denied():count===2?pending.promise:latest.promise});
 await f.api.refresh();f.event('vq:native-purchase-checked');await tick();
 f.event('vq:native-purchase-result');pending.reject(Error('synthetic transport failure'));await tick();
 assert.equal(f.requests.length,3);assert.equal(f.status(),'checking');
 latest.resolve(allowed());await f.api.refresh();assert.equal(f.status(),'active');
 assert.ok(f.requests.every(request=>request.url.endsWith('/functions/v1/general-premium-game')));
});

 test('Android navigation reuses only fresh presentation for the exact session revision',async()=>{
 const sharedCache=new Map();const a=fixture({sharedCache});await a.api.refresh();assert.equal(a.status(),'active');assert.equal(a.requests.length,1);
 const b=fixture({sharedCache});await b.api.refresh();assert.equal(b.status(),'active');assert.equal(b.requests.length,0);
 const c=fixture({sharedCache,revision:'revision-b',fetch:async()=>denied()});await c.api.refresh();assert.equal(c.status(),'free');assert.equal(c.requests.length,1);
 assert.equal(JSON.stringify([...sharedCache]).includes(OLD.token),false);
 c.setSession(null,'cleared');assert.equal(sharedCache.size,0);assert.equal(c.status(),'signed-out');
 });
 test('Android receipt progress bypasses presentation cache and applies server denial',async()=>{
 const sharedCache=new Map();const a=fixture({sharedCache});await a.api.refresh();
 const b=fixture({sharedCache,fetch:async()=>denied()});await b.api.refresh();assert.equal(b.requests.length,0);
 b.event('vq:native-purchase-checked');await tick();assert.equal(b.requests.length,1);assert.equal(b.status(),'free');
 b.advance(300001);b.poll();await tick();assert.equal(b.requests.length,2);assert.equal(b.status(),'free');
 });

test('an authoritative refresh upgrades a navigation check waiting for the native session',async()=>{
 const sharedCache=new Map(),first=fixture({sharedCache});await first.api.refresh();
 const ready=deferred(),f=fixture({sharedCache,ready:()=>ready.promise,fetch:async()=>denied()});
 await tick();assert.equal(f.requests.length,0);
 const a=f.api.refreshAuthoritative(),b=f.api.refreshAuthoritative();assert.equal(a,b);
 ready.resolve();await a;
 assert.equal(f.requests.length,1);assert.equal(f.status(),'free');
 const next=fixture({sharedCache});await next.api.refresh();
 assert.equal(next.status(),'free','Confirmed denial must replace the cached active status');
 assert.equal(next.requests.length,0);
});

for(const delivery of ['synchronously','in the next microtask'])test('an authoritative refresh after cached publication '+delivery+' waits for the server',async()=>{
 const sharedCache=new Map(),first=fixture({sharedCache});await first.api.refresh();
 const read=deferred(),f=fixture({sharedCache,fetch:()=>read.promise});let completion,queued=false,finished=false;
 f.box.addEventListener('vq:member-state',event=>{
  if(event.detail.status!=='active'||queued)return;queued=true;
  const force=()=>{completion=f.api.refreshAuthoritative().then(()=>{finished=true;});};
  if(delivery==='synchronously')force();else Promise.resolve().then(force);
 });
 await tick();assert.equal(queued,true);assert.equal(f.requests.length,1);assert.equal(finished,false);
 read.resolve(denied());await completion;
 assert.equal(f.status(),'free');assert.equal(f.requests.length,1);assert.equal(finished,true);
});

test('navigation reads cannot renew a cache timestamp and transport failure removes the cached claim',async()=>{
 const sharedCache=new Map(),first=fixture({sharedCache});await first.api.refresh();
 const original=sharedCache.get('vq_android_member_presentation_v1');
 const next=fixture({sharedCache,fetch:async()=>{throw Error('synthetic offline');}});
 next.advance(299999);await next.api.refresh();
 assert.equal(next.status(),'active');assert.equal(next.requests.length,0);
 assert.equal(sharedCache.get('vq_android_member_presentation_v1'),original);
 await next.api.refreshAuthoritative();assert.equal(next.status(),'unavailable');assert.equal(sharedCache.size,0);
 const later=fixture({sharedCache,fetch:async()=>denied()});await later.api.refresh();
 assert.equal(later.requests.length,1);assert.equal(later.status(),'free');
});
