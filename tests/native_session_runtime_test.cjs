'use strict';
// Synthetic vault and network only. No account, token or device is accessed.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../mobile/native/web/native-session.js'),'utf8');
const training=fs.readFileSync(require.resolve('../training-api.js'),'utf8');
const KEY='viralquiz_auth_tab_session';
const OLD=Object.freeze({token:'old.jwt.signature',refresh:'old-refresh-fixture'});
const NEXT=Object.freeze({token:'new.jwt.signature',refresh:'new-refresh-fixture'});
const OTHER=Object.freeze({token:'other.jwt.signature',refresh:'other-refresh-fixture'});
const response=(status,data={})=>({ok:status>=200&&status<300,status,json:async()=>data});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const tick=async()=>{for(let i=0;i<32;i++)await Promise.resolve();};
function vault(session=OLD){
 let value=session?{...session}:null,revision='revision-1',sequence=1;
 const calls=[],hooks={};
 const plugin={
  async load(){calls.push('load');if(hooks.load)await hooks.load();return {session:value?{...value}:null,revision};},
  async save(input){
   calls.push('save');if(hooks.save)await hooks.save();
   if(input.expectedRevision!==revision)throw Error('session_conflict');
   value={token:input.token,refresh:input.refresh};revision='revision-'+(++sequence);return {revision};
  },
  async clear(input){
   calls.push('clear');if(hooks.clear)await hooks.clear();
   if(input?.expectedRevision!==undefined&&input.expectedRevision!==revision)throw Error('session_conflict');
   value=null;revision='revision-'+(++sequence);return {revision};
  }
 };
 return {plugin,calls,hooks,read:()=>value?{...value}:null,replace(next){value=next?{...next}:null;revision='revision-'+(++sequence);}};
}
function fixture({store=vault(),platform='android',native=true,fetch=async()=>{throw Error('Unexpected fixture request');},legacy=OLD}={}){
 const values=new Map(legacy?[[KEY,JSON.stringify(legacy)],['unrelated-tab-value','kept']]:[]),requests=[],events=new Map(),documentEvents=new Map(),signals=[];
 const box={Capacitor:{getPlatform:()=>platform,isNativePlatform:()=>native,registerPlugin:name=>{assert.equal(name,'ViralQuizSession');return store.plugin;}},
  CustomEvent:class{constructor(type,{detail}){this.type=type;this.detail=detail;}},dispatchEvent:event=>{signals.push(event);events.get(event.type)?.(event);},
  addEventListener:(name,handler)=>events.set(name,handler),document:{visibilityState:'visible',addEventListener:(name,handler)=>documentEvents.set(name,handler)},
  sessionStorage:{getItem:key=>values.get(key)??null,removeItem:key=>values.delete(key),setItem(){throw Error('Native credentials must not be written to WebView storage');}},
  localStorage:{getItem(){throw Error('No durable plaintext token reads');},setItem(){throw Error('No durable plaintext token writes');}},
  fetch:async(url,options)=>{requests.push({url,options});return fetch(url,options);},AbortController,setTimeout,clearTimeout};
 box.window=box;vm.createContext(box);vm.runInContext(source,box);
 return {box,api:box.VQNativeSession,store,values,requests,signals,event:(name,detail)=>events.get(name)?.(detail),visibility(value){box.document.visibilityState=value;documentEvents.get('visibilitychange')?.();}};
}
const plain=value=>value?JSON.parse(JSON.stringify(value)):value;

test('Android cold WebView recreation restores the vault before a protected training read',async()=>{
 const store=vault(),gate=deferred();store.hooks.load=()=>gate.promise;
 const first=fixture({store,fetch:async()=>response(200,{ok:true,tracks:[]})});
 vm.runInContext(training,first.box);
 const reading=first.box.VQTrainingAPI.request('overview');await tick();
 assert.equal(first.requests.length,0);assert.equal(first.api.read(),null);
 gate.resolve();await reading;
 assert.equal(first.requests[0].options.headers.Authorization,'Bearer '+OLD.token);
 assert.deepEqual(plain(first.api.read()),OLD);assert.equal(first.values.has(KEY),false);
 assert.equal(first.values.get('unrelated-tab-value'),'kept');
 delete store.hooks.load;
 const reopened=fixture({store,legacy:null});await reopened.api.ready;
 assert.deepEqual(plain(reopened.api.read()),OLD,'A new WebView uses durable state, without another login');
});

test('web and iOS remain tab-scoped and never register or read the Android vault',async()=>{
 for(const options of [{platform:'web',native:false},{platform:'ios'}]){
  const f=fixture(options);await tick();assert.equal(f.api,undefined);assert.deepEqual(f.store.calls,[]);assert.ok(f.values.has(KEY));
 }
});

test('native persistence never refreshes or replays a rejected training write',async()=>{
 for(const action of ['start','hint','answer','reset']){
  const f=fixture({fetch:async()=>response(401,{reason:'login_required'})});await f.api.ready;
  vm.runInContext(training,f.box);
  await assert.rejects(f.box.VQTrainingAPI.request(action,{selected_index:1}),/login_required/);
  assert.equal(f.requests.length,1);assert.ok(f.requests[0].url.endsWith('/functions/v1/premium-training'));
  assert.equal(f.store.calls.includes('save'),false);assert.deepEqual(f.store.read(),OLD);
 }
});

test('new sign-in waits for durable save before publishing the session',async()=>{
 const store=vault(null),f=fixture({store});await f.api.ready;
 const gate=deferred();store.hooks.save=()=>gate.promise;let done=false;
 const saving=f.api.save(NEXT).then(()=>{done=true;});await tick();
 assert.equal(done,false);assert.equal(f.api.read(),null);assert.equal(store.read(),null);
 assert.equal(f.signals.some(event=>event.detail.reason==='saved'),false);
 gate.resolve();await saving;assert.deepEqual(plain(f.api.read()),NEXT);
 const reopened=fixture({store,legacy:null});await reopened.api.ready;assert.deepEqual(plain(reopened.api.read()),NEXT);
});

test('presentation lifecycle signals contain no credentials and clear synchronously before durable logout finishes',async()=>{
 const f=fixture();await f.api.ready;await f.api.save(NEXT);
 const gate=deferred();f.store.hooks.clear=()=>gate.promise;
 const clearing=f.api.clear();assert.equal(f.api.read(),null);
 assert.equal(f.signals.at(-1).detail.reason,'cleared');
 gate.resolve();await clearing;
 f.event('pageshow',{persisted:true});assert.equal(f.signals.at(-1).detail.reason,'invalidated');await f.api.ready;
 assert.equal(f.signals.at(-1).detail.reason,'loaded');
 for(const event of f.signals){assert.equal(event.type,'vq:native-session-changed');assert.deepEqual(Object.keys(event.detail),['reason']);}
 assert.equal(JSON.stringify(f.signals).includes(OLD.token),false);assert.equal(JSON.stringify(f.signals).includes(NEXT.refresh),false);
});

test('concurrent consumers share one refresh and persist the rotated refresh token',async()=>{
 const gate=deferred(),f=fixture({fetch:()=>gate.promise});await f.api.ready;
 const a=f.api.refresh(f.api.read()),b=f.api.refresh(f.api.read());await tick();
 assert.equal(f.requests.length,1);assert.equal(JSON.parse(f.requests[0].options.body).refresh_token,OLD.refresh);
 gate.resolve(response(200,{access_token:NEXT.token,refresh_token:NEXT.refresh}));
 assert.deepEqual(await Promise.all([a,b]),[NEXT.token,NEXT.token]);
 assert.equal(f.store.calls.filter(x=>x==='save').length,1);assert.deepEqual(f.store.read(),NEXT);
 const reopened=fixture({store:f.store,legacy:null});await reopened.api.ready;assert.deepEqual(plain(reopened.api.read()),NEXT);
});

test('only the authenticated internal refresh preserves the read-only in-memory identity scope',async()=>{
 const gate=deferred(),f=fixture({fetch:()=>gate.promise});await f.api.ready;
 const initial=f.api.identityScope;assert.equal(typeof initial,'number');
 const refreshing=f.api.refresh(f.api.read());await tick();assert.equal(f.api.identityScope,initial);
 gate.resolve(response(200,{access_token:NEXT.token,refresh_token:NEXT.refresh}));await refreshing;
 assert.equal(f.api.identityScope,initial);assert.deepEqual(plain(f.api.read()),NEXT);
 assert.equal(Object.getOwnPropertyDescriptor(f.api,'identityScope').set,undefined);
 assert.equal(Object.isFrozen(f.api),true);
 // Extra public arguments cannot request preservation for an explicit new login.
 await f.api.save(OTHER,f.api.read(),true);
 assert.notEqual(f.api.identityScope,initial);assert.deepEqual(plain(f.api.read()),OTHER);
 assert.deepEqual(Object.keys(f.store.read()).sort(),['refresh','token']);
});

test('an explicit identity scope changes only after durable save, and failed storage cannot publish the replacement',async()=>{
 const f=fixture();await f.api.ready;const initial=f.api.identityScope,gate=deferred();
 f.store.hooks.save=()=>gate.promise;
 const saving=f.api.save(OTHER);await tick();assert.equal(f.api.identityScope,initial);assert.deepEqual(plain(f.api.read()),OLD);
 gate.resolve();await saving;const replacement=f.api.identityScope;assert.notEqual(replacement,initial);
 f.store.hooks.save=()=>{throw Error('fixture storage failure');};
 await assert.rejects(f.api.save(NEXT),/storage_unavailable/);
 assert.equal(f.api.identityScope,replacement);assert.deepEqual(plain(f.api.read()),OTHER);
 const clearing=f.api.clear();assert.equal(f.api.identityScope,null);await clearing;
});

test('conflicting vault ownership and lifecycle restoration invalidate old identity scopes',async()=>{
 const conflict=fixture();await conflict.api.ready;const original=conflict.api.identityScope;
 conflict.store.replace(OTHER);await assert.rejects(conflict.api.save(NEXT),/session_changed/);
 assert.notEqual(conflict.api.identityScope,original);assert.deepEqual(plain(conflict.api.read()),OTHER);
 const gate=deferred(),f=fixture({fetch:()=>gate.promise});await f.api.ready;const before=f.api.identityScope;
 const refreshing=f.api.refresh(f.api.read());await tick();
 f.visibility('hidden');f.store.replace(OTHER);f.visibility('visible');assert.equal(f.api.identityScope,null);
 await f.api.ready;const after=f.api.identityScope;assert.notEqual(after,before);
 gate.resolve(response(200,{access_token:NEXT.token,refresh_token:NEXT.refresh}));
 await assert.rejects(refreshing,/session_changed/);assert.equal(f.api.identityScope,after);assert.deepEqual(plain(f.api.read()),OTHER);
});

test('explicit logout cannot be resurrected by a delayed refresh response',async()=>{
 const gate=deferred(),f=fixture({fetch:()=>gate.promise});await f.api.ready;
 const refreshing=f.api.refresh(f.api.read());await tick();
 await f.api.clear();assert.equal(f.api.read(),null);assert.equal(f.store.read(),null);
 gate.resolve(response(200,{access_token:NEXT.token,refresh_token:NEXT.refresh}));
 await assert.rejects(refreshing,/session_changed/);assert.equal(f.store.read(),null);
 const reopened=fixture({store:f.store,legacy:null});await reopened.api.ready;assert.equal(reopened.api.read(),null);
});

test('logout serializes behind an in-flight save and immediately hides the old mirror',async()=>{
 const f=fixture();await f.api.ready;const gate=deferred();f.store.hooks.save=()=>gate.promise;
 const saving=f.api.save(NEXT);await tick();let cleared=false;
 const clearing=f.api.clear().then(()=>{cleared=true;});assert.equal(f.api.read(),null);await tick();assert.equal(cleared,false);
 gate.resolve();await assert.rejects(saving,/session_changed/);await clearing;
 assert.equal(f.store.read(),null);assert.equal(f.api.read(),null);
});

test('stale WebView save reloads the newer identity without overwriting it',async()=>{
 const f=fixture();await f.api.ready;f.store.replace(OTHER);
 await assert.rejects(f.api.save(NEXT),/session_changed/);
 assert.deepEqual(f.store.read(),OTHER);assert.deepEqual(plain(f.api.read()),OTHER);
});

test('late invalid grant uses conditional clear and cannot delete a newer identity',async()=>{
 const gate=deferred(),f=fixture({fetch:()=>gate.promise});await f.api.ready;
 const refreshing=f.api.refresh(f.api.read());await tick();f.store.replace(OTHER);gate.resolve(response(400));
 await assert.rejects(refreshing,/session_changed/);
 assert.deepEqual(f.store.read(),OTHER);assert.deepEqual(plain(f.api.read()),OTHER);
});

test('offline, timeout, rate limit and service failures preserve the renewable session',async()=>{
 for(const failure of [TypeError('fixture offline'),Object.assign(Error('fixture timeout'),{name:'AbortError'}),429,500,503]){
  const f=fixture({fetch:async()=>{if(typeof failure==='number')return response(failure);throw failure;}});await f.api.ready;
  await assert.rejects(f.api.refresh(f.api.read()));assert.deepEqual(f.store.read(),OLD);assert.deepEqual(plain(f.api.read()),OLD);
  assert.equal(f.store.calls.includes('clear'),false);assert.equal(f.store.calls.includes('save'),false);
 }
});

test('malformed successful refresh is unavailable without deleting existing credentials',async()=>{
 const f=fixture({fetch:async()=>response(200,{access_token:'invalid',refresh_token:NEXT.refresh})});await f.api.ready;
 await assert.rejects(f.api.refresh(f.api.read()),/session_unavailable/);assert.deepEqual(f.store.read(),OLD);assert.deepEqual(plain(f.api.read()),OLD);
});

test('definitively rejected refresh clears only the same saved session',async()=>{
 for(const status of [400,401,403]){
  const f=fixture({fetch:async()=>response(status)});await f.api.ready;
  await assert.rejects(f.api.refresh(f.api.read()),error=>error.message==='login_required'&&error.status===status);
  assert.equal(f.store.read(),null);assert.equal(f.api.read(),null);
 }
});

test('vault load failure never promotes an old tab copy and can be retried',async()=>{
 const store=vault(OTHER);store.hooks.load=()=>{throw Error('unavailable');};
 const f=fixture({store,legacy:OLD});await assert.rejects(f.api.ready,/session_storage_unavailable/);
 assert.equal(f.api.read(),null);assert.deepEqual(store.read(),OTHER);assert.equal(store.calls.includes('clear'),false);
 await assert.rejects(f.api.save(NEXT),/session_storage_unavailable/);assert.deepEqual(store.read(),OTHER);
 assert.equal(f.values.has(KEY),true,'A failed native load does not mutate unrelated legacy state');
 delete store.hooks.load;await f.api.ready;assert.deepEqual(plain(f.api.read()),OTHER);assert.equal(f.values.has(KEY),false);
});

test('storage save and clear failures reject instead of claiming durable success',async()=>{
 const f=fixture();await f.api.ready;
 f.store.hooks.save=()=>{throw Error('disk failure');};
 await assert.rejects(f.api.save(NEXT),/session_storage_unavailable/);assert.deepEqual(f.store.read(),OLD);
 f.store.hooks.clear=()=>{throw Error('disk failure');};
 await assert.rejects(f.api.clear(),/session_storage_unavailable/);assert.equal(f.api.read(),null);assert.deepEqual(f.store.read(),OLD);
});

test('a changed local session cannot be replaced by an old caller snapshot',async()=>{
 const f=fixture();await f.api.ready;await f.api.save(OTHER);
 await assert.rejects(f.api.save(NEXT,OLD),/session_changed/);
 await assert.rejects(f.api.refresh(OLD),/session_changed/);assert.equal(f.requests.length,0);assert.deepEqual(f.store.read(),OTHER);
});

test('a retained page reloads a cleared vault before protected reads',async()=>{
 const f=fixture({fetch:async()=>response(200,{ok:true})});await f.api.ready;vm.runInContext(training,f.box);
 f.store.replace(null);f.event('pageshow',{persisted:true});assert.equal(f.api.read(),null);
 await f.api.ready;await assert.rejects(f.box.VQTrainingAPI.request('overview'),/login_required/);
 assert.equal(f.requests.length,0);assert.equal(f.api.read(),null);assert.equal(f.store.calls.filter(x=>x==='load').length,2);
});

test('foreground restoration uses the latest vault owner and ignores a late old refresh',async()=>{
 const gate=deferred(),f=fixture({fetch:()=>gate.promise});await f.api.ready;
 const refreshing=f.api.refresh(f.api.read());await tick();
 f.visibility('hidden');f.store.replace(OTHER);f.visibility('visible');await f.api.ready;
 gate.resolve(response(200,{access_token:NEXT.token,refresh_token:NEXT.refresh}));
 await assert.rejects(refreshing,/session_changed/);assert.deepEqual(plain(f.api.read()),OTHER);assert.deepEqual(f.store.read(),OTHER);
});

test('a ready waiter follows a newer lifecycle load instead of observing an empty intermediate mirror',async()=>{
 const store=vault(),first=deferred(),second=deferred();let loads=0;
 store.hooks.load=()=>++loads===1?first.promise:second.promise;
 const f=fixture({store});let ready=false;
 const waiting=f.api.ready.then(()=>{ready=true;});await tick();
 f.event('pageshow',{persisted:true});first.resolve();await tick();
 assert.equal(ready,false);assert.equal(loads,2);
 second.resolve();await waiting;assert.deepEqual(plain(f.api.read()),OLD);
});
