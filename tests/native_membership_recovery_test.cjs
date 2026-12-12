'use strict';
// Controlled synthetic receipts and promises; no account, network or purchase.
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const billing=require('../mobile/native/web/native-billing.js');
const membership=require('../mobile/native/web/native-membership.js');
const runtime=fs.readFileSync(require.resolve('../mobile/native/web/native-runtime.js'),'utf8');
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const tick=async()=>{for(let n=0;n<100;n++)await Promise.resolve();};
const purchase=(id,productId=billing.PRODUCTS.annual)=>({productId,purchaseToken:'fixture_token_'+id,state:'purchased',quantity:1});
const allowed=()=>({ok:true,question_ids:['server-authorized-fixture']});
const verified=()=>({ok:true,status:'verified',active:true});
function fixture(owned=[]){
 let owner={token:'owner-a',refresh:'refresh-a'},identity=0,active=0,maximum=0,restores=0;
 const requests=[],listeners=new Set(),events=[];
 const app=billing.create({
  plugin:{restore:async()=>{restores++;return {purchases:owned,purchaseFlowFinished:true};}},
  ensure:async()=>!!owner,session:()=>owner,
  request:async body=>{
   assert.equal(body.action,'verify');const gate=deferred();requests.push({body,gate});active++;maximum=Math.max(maximum,active);
   try{return await gate.promise;}finally{active--;}
  },changed:event=>{events.push(event);for(const notify of [...listeners])void notify();}
 });
 return {app,requests,events,listeners,scope:()=>owner?identity:null,
  subscribe:notify=>{listeners.add(notify);return ()=>listeners.delete(notify);},
  notify:()=>{for(const notify of [...listeners])void notify();},
  switchOwner:()=>{identity++;owner={token:'owner-b',refresh:'refresh-b'};},
  rotate:()=>{owner={token:'rotated-a',refresh:'rotated-refresh-a'};},
  gate:id=>requests.find(item=>item.body.purchaseToken==='fixture_token_'+id)?.gate,
  maximum:()=>maximum,restores:()=>restores};
}

test('restore deduplicates its batch and waits for every independent receipt after an old one fails',async()=>{
 const a=purchase('old'),s=fixture([a,a,purchase('current'),purchase('pass'),purchase('later')]);
 let settled=false;
 const work=s.app.restore().then(value=>{settled=true;return value;},error=>{settled=true;return error;});
 await tick();assert.equal(s.requests.length,3);assert.equal(s.maximum(),3);
 s.gate('old').reject(Error('old_receipt_denied'));await tick();
 assert.equal(s.requests.length,4);assert.equal(settled,false);
 s.gate('current').resolve(verified());s.gate('pass').resolve(verified());await tick();assert.equal(settled,false);
 s.gate('later').resolve(verified());assert.match((await work).message,/old_receipt_denied/);
 assert.equal(s.requests.filter(item=>item.body.purchaseToken===a.purchaseToken).length,1);
 assert.equal(s.events.length,3);assert.equal(s.restores(),1);
});

test('the three-request limit and same-owner single flight also apply across restore and purchase callbacks',async()=>{
 const a=purchase('a'),s=fixture([a,purchase('b'),purchase('c')]);
 const restore=s.app.restore();await tick();
 const event=s.app.handleEvent({responseCode:0,purchases:[a,purchase('d'),purchase('e')]});await tick();
 assert.equal(s.requests.length,3);
 s.gate('a').resolve(verified());await tick();assert.equal(s.requests.length,4);
 s.gate('b').resolve(verified());await tick();assert.equal(s.requests.length,5);
 for(const id of ['c','d','e'])s.gate(id).resolve(verified());
 await Promise.all([restore,event]);assert.equal(s.maximum(),3);assert.equal(s.events.length,5);
 assert.equal(s.requests.filter(item=>item.body.purchaseToken===a.purchaseToken).length,1);
});

test('Checking can finish on a fresh server success while an unrelated old receipt is still pending',async()=>{
 const s=fixture([purchase('old'),purchase('current')]),readGate=deferred();let reads=0;
 const reading=membership.read(async()=>{if(++reads===1)throw Error('entitlement_not_available');return readGate.promise;},()=>s.app.restore(),{scope:s.scope,subscribe:s.subscribe});
 await tick();let restoreFinished=false;
 const fullRestore=s.app.restore().catch(error=>error).finally(()=>{restoreFinished=true;});
 s.gate('current').resolve(verified());await tick();assert.equal(reads,2);assert.equal(restoreFinished,false);
 readGate.resolve(allowed());assert.deepEqual(await reading,allowed());assert.equal(s.listeners.size,0);
 assert.equal(restoreFinished,false);assert.equal(s.restores(),1);
 // Showing server-authorized content must not release a full restore's purchase reservation.
 await assert.rejects(s.app.purchase(billing.PRODUCTS.annual),/in_progress/);
 s.gate('old').reject(Error('old_receipt_denied'));assert.match((await fullRestore).message,/old_receipt_denied/);
});

test('a verified callback cannot grant access when every fresh authoritative read still denies it',async()=>{
 const s=fixture([purchase('current')]),original=Error('server_denied');let reads=0;
 const reading=membership.read(async()=>{reads++;throw original;},()=>s.app.restore(),{scope:s.scope,subscribe:s.subscribe});
 const rejected=assert.rejects(reading,error=>error===original);await tick();
 s.gate('current').resolve(verified());await rejected;
 assert.ok(reads>=2);assert.equal(s.listeners.size,0);assert.equal(s.events.length,1);
});

test('progress coalesces in-flight reads and keeps the final dirty notification without starting another restore',async()=>{
 const s=fixture(),restoring=deferred(),first=deferred(),last=deferred();let reads=0,restores=0;
 const reading=membership.read(async()=>{if(++reads===1)throw Error('stale');return reads===2?first.promise:last.promise;},()=>{restores++;return restoring.promise;},{scope:s.scope,subscribe:s.subscribe});
 await tick();s.notify();await tick();s.notify();s.notify();await tick();assert.equal(reads,2);
 first.reject(Error('still_not_current'));await tick();assert.equal(reads,3);assert.equal(restores,1);
 last.resolve(allowed());assert.deepEqual(await reading,allowed());assert.equal(s.listeners.size,0);
 restoring.reject(Error('old_receipt_later_failed'));await tick();
});

test('a superseded allowed response cannot skip denial after the latest progress or restore completion',async()=>{
 for(const after of ['progress','completion']){
  const s=fixture(),restoring=deferred(),earlier=deferred(),original=Error('server_denied');let reads=0,settled=false;
  const reading=membership.read(async()=>{
   reads++;if(reads===2)return earlier.promise;throw original;
  },()=>restoring.promise,{scope:s.scope,subscribe:s.subscribe});
  const rejected=assert.rejects(reading,error=>error===original);
  reading.then(()=>{settled=true;},()=>{settled=true;});
  await tick();s.notify();await tick();assert.equal(reads,2);
  if(after==='progress')s.notify();else restoring.resolve();
  await tick();earlier.resolve(allowed());await tick();
  assert.equal(reads,3,'The latest event requires its own authoritative response');
  if(after==='progress'){assert.equal(settled,false);restoring.resolve();}
  await rejected;assert.equal(s.listeners.size,0);
 }
});

test('same-account token rotation and an old-token restore error cannot preempt the renewed server read',async()=>{
 const s=fixture(),restoring=deferred(),readGate=deferred();let reads=0;
 const reading=membership.read(async()=>{
  if(++reads===1)throw Error('stale');
  if(reads===2){s.rotate();s.notify();return readGate.promise;}
  return allowed();
 },()=>restoring.promise,{scope:s.scope,subscribe:s.subscribe});
 let settled=false;reading.then(()=>{settled=true;},()=>{settled=true;});
 await tick();s.notify();await tick();restoring.reject(Error('session_changed'));await tick();assert.equal(settled,false);
 readGate.resolve(allowed());assert.deepEqual(await reading,allowed());assert.equal(reads,3);assert.equal(s.listeners.size,0);
});

test('the initial read and recovery both discard responses after a real account switch',async()=>{
 for(const duringRecovery of [false,true]){
  const s=fixture(),gate=deferred(),restoring=deferred();let reads=0,restores=0;
  const reading=membership.read(async()=>{if(duringRecovery&&++reads===1)throw Error('stale');return gate.promise;},()=>{restores++;return restoring.promise;},{scope:s.scope,subscribe:s.subscribe});
  const rejection=assert.rejects(reading);await tick();if(duringRecovery){s.notify();await tick();}
  s.switchOwner();s.notify();gate.resolve(allowed());await rejection;
  assert.equal(s.listeners.size,0);assert.equal(restores,duringRecovery?1:0);
  restoring.reject(Error('session_changed'));if(duringRecovery)await tick();else await restoring.promise.catch(()=>{});
 }
});

test('recovery timeout removes progress listeners and observes a later restore rejection',async()=>{
 const s=fixture(),restoring=deferred(),original=Error('server_denied');let reads=0;
 await assert.rejects(membership.read(async()=>{reads++;throw original;},()=>restoring.promise,{scope:s.scope,subscribe:s.subscribe,timeoutMs:5}),error=>error===original);
 assert.equal(s.listeners.size,0);const before=reads;s.notify();await tick();assert.equal(reads,before);
 restoring.reject(Error('late_restore_failure'));await tick();
});

test('a complete restore error still requires a final authoritative check and may not override a real success',async()=>{
 let reads=0;
 assert.deepEqual(await membership.read(async()=>{if(++reads===1)throw Error('stale');return allowed();},async()=>{throw Error('old_receipt_denied');}),allowed());
 assert.equal(reads,2);
});

function runtimeFixture(){
 const events=new Map(),restoring=deferred();let scope=0;
 const add=(name,handler)=>{if(!events.has(name))events.set(name,new Set());events.get(name).add(handler);};
 const box={VQNativeMembership:membership,VQNativeBilling:{create:()=>({restore:()=>restoring.promise})},
  VQNativeSession:{ready:Promise.resolve(),read:()=>({token:'fixture',refresh:'fixture-refresh'}),get identityScope(){return scope;}},
  Capacitor:{isNativePlatform:()=>true,registerPlugin:()=>({})},
  addEventListener:add,removeEventListener:(name,handler)=>events.get(name)?.delete(handler),
  AbortController,setTimeout,clearTimeout};
 box.window=box;vm.runInNewContext(runtime,box);
 return {api:box.VQNative,restoring,events,event:name=>{for(const handler of [...events.get(name)||[]])handler();},switchOwner:()=>{scope++;}};
}

test('the real runtime bridge subscribes to progress and removes every listener after success or page exit',async()=>{
 for(const leave of [false,true]){
  const f=runtimeFixture(),gate=deferred();let reads=0;
  const reading=f.api.readMembership(async()=>{if(++reads===1)throw Error('stale');return gate.promise;});
  const result=leave?assert.rejects(reading):reading;await tick();f.event('vq:native-purchase-checked');await tick();
  assert.equal(reads,2);if(leave)f.event('pagehide');gate.resolve(allowed());await result;
  for(const name of ['pagehide','vq:native-purchase-checked','vq:native-session-changed'])assert.equal(f.events.get(name)?.size,0,name);
  f.restoring.reject(Error('late_restore_failure'));await tick();
 }
});

test('runtime scope changes stop old-account recovery without a new authoritative request',async()=>{
 const f=runtimeFixture(),gate=deferred();let reads=0;
 const reading=f.api.readMembership(async()=>{if(++reads===1)throw Error('stale');return gate.promise;});
 const rejection=assert.rejects(reading);await tick();f.switchOwner();f.event('vq:native-session-changed');await rejection;
 assert.equal(reads,1);f.restoring.reject(Error('session_changed'));await tick();
});
