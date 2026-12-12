'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const test=require('node:test');
const source=fs.readFileSync(require.resolve('../mobile/native/web/native-runtime.js'),'utf8');
const billing=require('../mobile/native/web/native-billing.js');
const CACHE='vq_android_restore_attempt_v1';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function fixture({storage=new Map(),revision='account-a',stored={token:'token-a',refresh:'refresh-a'},storageError=false,realBilling=false}={}){
 let now=200000,hidden=false,calls=0,hook=null;
 const events=new Map(),intervals=[];
 const add=(name,fn)=>{const list=events.get(name)||[];list.push(fn);events.set(name,list);};
 const controller={restore:async()=>{calls++;return hook?hook():{verifiedRequests:0};},handleEvent:async()=>({})};
 const document={visibilityState:'visible',readyState:'loading',addEventListener:add,
  getElementById:id=>id==='account'?{classList:{contains:()=>hidden}}:null};
 const box={document,navigator:{onLine:true},location:{href:'https://localhost/index.html',origin:'https://localhost',pathname:'/index.html'},
  URL,AbortController,CustomEvent:class{constructor(type,options={}){this.type=type;this.detail=options.detail;}},
  Date:class extends Date{static now(){return now;}},setTimeout,clearTimeout,
  setInterval:fn=>{intervals.push(fn);return intervals.length;},
  addEventListener:add,removeEventListener:()=>{},dispatchEvent:event=>{for(const fn of events.get(event.type)||[])fn(event);},
  sessionStorage:{getItem:key=>{if(storageError)throw Error('blocked');return storage.get(key)||null;},setItem:(key,value)=>{if(storageError)throw Error('blocked');storage.set(key,value);}},
  Capacitor:{isNativePlatform:()=>true,registerPlugin:()=>({addListener:()=>{},restore:async()=>{calls++;return hook?hook():{purchases:[],purchaseFlowFinished:true};}})},
  VQPlayer:{ensure:async()=>true},VQNativeBilling:realBilling?billing:{create:()=>controller},
  VQNativeSession:{ready:Promise.resolve(),read:()=>stored,get presentationRevision(){return stored?revision:null;}}};
 box.window=box;vm.runInNewContext(source,box);
 return {box,storage,refresh:()=>box.VQNative.refreshOwned(),calls:()=>calls,
  advance:ms=>{now+=ms;},switchAccount:(value,rev)=>{stored=value;revision=rev;},
  accountHidden:value=>{hidden=value;},hook:value=>{hook=value;},event:name=>box.dispatchEvent({type:name}),intervals};
}
test('navigation shares a bounded attempt timestamp without tokens, receipts or entitlement',async()=>{
 const storage=new Map(),first=fixture({storage});await first.refresh();assert.equal(first.calls(),1);
 assert.deepEqual(JSON.parse(storage.get(CACHE)),{revision:'account-a',at:200000});
 assert.doesNotMatch(storage.get(CACHE),/token|refresh|purchase|active|entitlement/);
 const next=fixture({storage});await next.refresh();assert.equal(next.calls(),0);
 next.advance(110000);await next.refresh();assert.equal(next.calls(),1);
});
test('a different account on the same page does not inherit the old attempt throttle',async()=>{
 const f=fixture();await f.refresh();assert.equal(f.calls(),1);
 f.switchAccount({token:'token-b',refresh:'refresh-b'},'account-b');await f.refresh();assert.equal(f.calls(),2);
 assert.equal(JSON.parse(f.storage.get(CACHE)).revision,'account-b');
 await f.refresh();assert.equal(f.calls(),2);
});
test('a session event checks the new account after the old in-flight restore settles',async()=>{
 const gate=deferred(),f=fixture();let first=true;
 f.hook(()=>{if(first){first=false;return gate.promise;}return {verifiedRequests:0};});
 const old=f.refresh();await flush();assert.equal(f.calls(),1);
 f.switchAccount({token:'token-b',refresh:'refresh-b'},'account-b');f.event('vq:native-session-changed');
 await f.refresh();assert.equal(f.calls(),1);
 gate.resolve({verifiedRequests:0});await old;await flush();assert.equal(f.calls(),2);
 await f.refresh();assert.equal(f.calls(),2);
});
test('simultaneous background events coalesce while a restore is in flight',async()=>{
 const f=fixture(),gate=deferred();f.hook(()=>gate.promise);
 const pending=f.refresh();await flush();f.event('focus');f.event('vq:native-session-changed');await f.refresh();
 assert.equal(f.calls(),1);gate.resolve({});await pending;await flush();assert.equal(f.calls(),1);
});
test('signed-out, offline and hidden account or document cannot start a background restore',async()=>{
 const f=fixture();f.box.navigator.onLine=false;await f.refresh();
 f.box.navigator.onLine=true;f.box.document.visibilityState='hidden';await f.refresh();
 f.box.document.visibilityState='visible';f.accountHidden(true);await f.refresh();
 f.accountHidden(false);f.switchAccount(null,null);await f.refresh();
 assert.equal(f.calls(),0);assert.equal(f.storage.size,0);
});
test('storage failures retain the per-account in-document guard and permit account changes',async()=>{
 const f=fixture({storageError:true});await f.refresh();await f.refresh();assert.equal(f.calls(),1);
 f.switchAccount({token:'token-b',refresh:'refresh-b'},'account-b');await f.refresh();assert.equal(f.calls(),2);
 f.advance(110000);await f.refresh();assert.equal(f.calls(),3);
});
test('future, malformed, missing and wrong-account timestamps do not suppress a check',async()=>{
 for(const value of ['invalid',JSON.stringify({revision:'account-a',at:300000}),JSON.stringify({revision:'account-a',at:'200000'}),JSON.stringify({revision:'account-b',at:200000})]){
  const f=fixture({storage:new Map([[CACHE,value]])});await f.refresh();assert.equal(f.calls(),1);
 }
});
test('manual restore remains available and background failures remain throttled',async()=>{
 const f=fixture();f.hook(()=>Promise.reject(Error('offline')));await f.refresh();assert.equal(f.calls(),1);
 f.hook(null);await f.refresh();assert.equal(f.calls(),1);
 await f.box.VQNative.controller.restore();assert.equal(f.calls(),2);
});
test('a signed-out account is not retried after its in-flight query settles',async()=>{
 const f=fixture(),gate=deferred();f.hook(()=>gate.promise);const pending=f.refresh();await flush();
 f.switchAccount(null,null);f.event('vq:native-session-changed');gate.resolve({});await pending;await flush();
 assert.equal(f.calls(),1);
});
test('a backward clock change cannot extend the same-page restore throttle',async()=>{
 const f=fixture();await f.refresh();f.advance(-120000);await f.refresh();assert.equal(f.calls(),2);
});
test('the real controller finishes an old manual restore before checking the new account',async()=>{
 const f=fixture({realBilling:true}),gate=deferred();let first=true;
 f.hook(()=>{if(first){first=false;return gate.promise;}return {purchases:[],purchaseFlowFinished:true};});
 const old=f.box.VQNative.controller.restore(),rejected=assert.rejects(old,/session_changed/);
 await flush();assert.equal(f.calls(),1);
 f.switchAccount({token:'token-b',refresh:'refresh-b'},'account-b');
 const current=f.refresh();await flush();assert.equal(f.calls(),1);
 gate.resolve({purchases:[],purchaseFlowFinished:true});await rejected;await current;await flush();
 assert.equal(f.calls(),2);assert.equal(JSON.parse(f.storage.get(CACHE)).revision,'account-b');
 await f.refresh();assert.equal(f.calls(),2);
});
test('same-owner session errors allow at most one immediate restore retry',async()=>{
 const f=fixture();f.hook(()=>Promise.reject(Error('session_changed')));
 await f.refresh();await flush();assert.equal(f.calls(),2);
 await f.refresh();assert.equal(f.calls(),2);
});
