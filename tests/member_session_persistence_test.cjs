'use strict';
// Public UI + synthetic auth responses. No real identity or network.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../member-login.js'),'utf8');
const html=fs.readFileSync(require.resolve('../member-login.html'),'utf8');
const KEY='viralquiz_auth_tab_session',OLD={token:'old.jwt.signature',refresh:'old-fixture-refresh'},NEXT={token:'new.jwt.signature',refresh:'new-fixture-refresh'};
const user={id:'fixture-owner',email:'owner@example.invalid',email_confirmed_at:'2026-01-01'};
const response=(status,data={})=>({status,ok:status>=200&&status<300,json:async()=>data});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const tick=async()=>{for(let i=0;i<50;i++)await Promise.resolve();};
function fixture({session=OLD,native=null,handler=async()=>response(200,user)}={}){
 const values=new Map(session?[[KEY,JSON.stringify(session)]]:[]),nodes=new Map(),calls=[],events=new Map(),documentEvents=new Map();
 class Element{
  constructor(id=''){this.id=id;this.textContent='';this.value='';this.disabled=false;this.checked=false;this.hidden=false;this.dataset={};const hidden=new Set(['account','verify'].includes(id)?['hidden']:[]);this.classList={toggle:(name,on)=>on?hidden.add(name):hidden.delete(name),contains:name=>hidden.has(name)};}
  append(...items){for(const item of items)if(item.id)nodes.set(item.id,item);}
 }
 for(const match of html.matchAll(/\bid="([^"]+)"/g))nodes.set(match[1],new Element(match[1]));
 const box={document:{documentElement:{},visibilityState:'visible',getElementById:id=>nodes.get(id)||null,querySelectorAll:()=>[],createElement:()=>new Element(),addEventListener:(name,handler)=>documentEvents.set(name,handler)},
  addEventListener:(name,handler)=>events.set(name,handler),
  sessionStorage:{getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)},localStorage:{getItem:()=>null,setItem(){}},
  VQPlayer:{continuation:()=>null,forget(){}},location:{href:'https://localhost/member-login.html'},URL,AbortController,setTimeout,clearTimeout,
  fetch:async(url,options)=>{
   calls.push({url,options});
   if(url.endsWith('/functions/v1/player-analytics'))return response(200,{ok:true,profile:{marketing_opt_in:false,preferred_categories:[]}});
   if(url.endsWith('/functions/v1/general-premium-game'))return response(403,{reason:'membership_not_available'});
   return handler(url,options);
  }};
 if(native)box.VQNativeSession=native;
 box.window=box;vm.createContext(box);vm.runInContext(source,box);
 return {box,nodes,values,calls,run:script=>vm.runInContext(script,box),event:(name,detail)=>events.get(name)?.(detail),visibility(value){box.document.visibilityState=value;documentEvents.get('visibilitychange')?.();}};
}

test('account restore waits for native loading and performs no new sign-in',async()=>{
 const gate=deferred();let current=null;
 const native={ready:gate.promise,read:()=>current};
 const f=fixture({session:null,native});await tick();assert.equal(f.calls.length,0);
 current=OLD;gate.resolve();await tick();
 assert.equal(f.nodes.get('account').classList.contains('hidden'),false);
 assert.equal(f.nodes.get('user-email').textContent,user.email);
 assert.equal(f.calls.some(c=>/\/otp|\/verify|grant_type=password/.test(c.url)),false);
 assert.equal(f.calls.find(c=>c.url.endsWith('/auth/v1/user')).options.headers.Authorization,'Bearer '+OLD.token);
});

test('offline restore retains the session and the visible retry restores it without login',async()=>{
 let offline=true;
 const f=fixture({handler:async()=>{if(offline)throw TypeError('fixture offline');return response(200,user);}});await tick();
 assert.ok(f.values.has(KEY));assert.equal(f.nodes.get('account').classList.contains('hidden'),true);
 assert.ok(f.nodes.get('retry-session'));assert.match(f.nodes.get('status').textContent,/could not check/);
 offline=false;await f.nodes.get('retry-session').onclick();await tick();
 assert.equal(f.nodes.get('account').classList.contains('hidden'),false);assert.ok(f.values.has(KEY));
 assert.equal(f.calls.some(c=>/\/otp|\/verify|grant_type=password/.test(c.url)),false);
});

test('native vault failure shows retry without adopting stale tab credentials',async()=>{
 let failing=true;
 const native={get ready(){return failing?Promise.reject(Error('session_storage_unavailable')):Promise.resolve();},read:()=>failing?null:OLD};
 const f=fixture({native});await tick();assert.equal(f.calls.length,0);assert.ok(f.nodes.get('retry-session'));
 failing=false;await f.nodes.get('retry-session').onclick();await tick();
 assert.equal(f.nodes.get('account').classList.contains('hidden'),false);
});

test('a delayed restored user cannot reopen the account after explicit logout',async()=>{
 const gate=deferred(),f=fixture({handler:async url=>url.endsWith('/auth/v1/user')?gate.promise:response(200)});await tick();
 await f.nodes.get('logout').onclick();gate.resolve(response(200,user));await tick();
 assert.equal(f.values.has(KEY),false);assert.equal(f.nodes.get('account').classList.contains('hidden'),true);
 assert.equal(f.nodes.get('user-email').textContent,'');
 assert.ok(f.calls.some(c=>c.url.endsWith('/auth/v1/logout?scope=local')));
});

test('an old restore failure cannot delete a newer signed-in session',async()=>{
 const gate=deferred(),f=fixture({handler:()=>gate.promise});await tick();
 await f.run('clear()');await f.run('save({access_token:"new.jwt.signature",refresh_token:"new-fixture-refresh"})');
 gate.reject(TypeError('old fixture outage'));await tick();
 assert.deepEqual(JSON.parse(f.values.get(KEY)),NEXT);
});

test('ordinary logout waits for durable clear and scopes server revocation to the old session',async()=>{
 const gate=deferred(),remote=deferred();let current=OLD;
 const native={ready:Promise.resolve(),read:()=>current,clear:async()=>{current=null;await gate.promise;},save:async value=>{current=value;}};
 const f=fixture({native,handler:async url=>url.includes('/logout?')?remote.promise:response(200,user)});await tick();
 const pending=f.nodes.get('logout').onclick();await tick();
 assert.doesNotMatch(f.nodes.get('status').textContent,/Signed out/);assert.equal(f.nodes.get('logout').disabled,true);
 assert.equal(f.calls.some(c=>c.url.includes('/logout?')),false);
 gate.resolve();await tick();assert.match(f.nodes.get('status').textContent,/Signed out/);
 const request=f.calls.find(c=>c.url.includes('/logout?'));assert.ok(request.url.endsWith('/logout?scope=local'));assert.equal(request.options.headers.Authorization,'Bearer '+OLD.token);
 await f.run('save({access_token:"new.jwt.signature",refresh_token:"new-fixture-refresh"})');
 remote.resolve(response(200));await pending;assert.deepEqual(JSON.parse(JSON.stringify(current)),NEXT);
});

test('failed durable logout never claims the device has signed out',async()=>{
 let current=OLD,clears=0;
 const native={ready:Promise.resolve(),read:()=>current,clear:async()=>{current=null;if(++clears===1)throw Error('session_storage_unavailable');}};
 const f=fixture({native});await tick();await f.nodes.get('logout').onclick();await tick();
 assert.doesNotMatch(f.nodes.get('status').textContent,/Signed out/);assert.ok(f.nodes.get('retry-session'));
 assert.match(f.nodes.get('status').textContent,/could not finish signing out/);
 assert.equal(f.nodes.get('retry-session').textContent,'Retry sign out');
 const reads=f.calls.filter(c=>c.url.endsWith('/auth/v1/user')).length;
 await f.nodes.get('retry-session').onclick();await tick();
 assert.equal(clears,2);assert.equal(f.calls.filter(c=>c.url.endsWith('/auth/v1/user')).length,reads,'Retry sign out must never restore the old account');
 assert.match(f.nodes.get('status').textContent,/Signed out/);
});

test('all transient refresh failures keep web fallback credentials too',async()=>{
 for(const failure of [429,503,TypeError('fixture offline')]){
  const f=fixture({handler:async url=>{
   if(url.endsWith('/auth/v1/user'))return response(401);
   if(url.includes('grant_type=refresh_token')){if(typeof failure==='number')return response(failure);throw failure;}
   throw Error('Unexpected fixture request');
  }});await tick();assert.deepEqual(JSON.parse(f.values.get(KEY)),OLD);assert.ok(f.nodes.get('retry-session'));
 }
});

test('retained account UI drops the old identity after another page signs out',async()=>{
 let current=OLD;
 const native={ready:Promise.resolve(),read:()=>current};
 const f=fixture({native});await tick();assert.equal(f.nodes.get('account').classList.contains('hidden'),false);
 const reads=f.calls.filter(c=>c.url.endsWith('/auth/v1/user')).length;
 current=null;f.event('pageshow',{persisted:true});await tick();
 assert.equal(f.nodes.get('account').classList.contains('hidden'),true);assert.equal(f.nodes.get('user-email').textContent,'');
 assert.equal(f.run('token'),'', 'Page-local bearer is invalidated with the native mirror');
 assert.equal(f.calls.filter(c=>c.url.endsWith('/auth/v1/user')).length,reads);
});

test('foreground account restore uses the latest owner and discards an older pending read',async()=>{
 let current=OLD;const first=deferred();
 const native={ready:Promise.resolve(),read:()=>current};
 const f=fixture({native,handler:async(url,options)=>options.headers.Authorization==='Bearer '+OLD.token?first.promise:response(200,{...user,email:'new-owner@example.invalid'})});await tick();
 f.visibility('hidden');current=NEXT;f.visibility('visible');await tick();
 assert.equal(f.nodes.get('user-email').textContent,'new-owner@example.invalid');
 first.resolve(response(200,user));await tick();
 assert.equal(f.nodes.get('user-email').textContent,'new-owner@example.invalid');assert.equal(f.run('token'),NEXT.token);
});

test('sign-out failure and retry are available in all seven shipped account languages',()=>{
 let catalog;const box={VQLocale:{register(namespace,values){assert.equal(namespace,'account');catalog=values;}}};box.window=box;
 vm.runInNewContext(fs.readFileSync(require.resolve('../i18n-account.js'),'utf8'),box);
 for(const locale of ['en','zh-CN','es','pt-BR','ja','de','fr'])for(const key of ['signOutFailed','retrySignOut']){
  assert.equal(typeof catalog[locale][key],'string');assert.ok(catalog[locale][key].trim());
 }
});

test('switching to email and back preserves the pending OTP form and entered code',async()=>{
 const native={ready:Promise.resolve(),read:()=>null};
 const f=fixture({session:null,native,handler:async()=>response(200)});await tick();
 f.nodes.get('email').value='owner@example.invalid';
 f.nodes.get('login-age-band').value='18_or_over';
 await f.nodes.get('request').onsubmit({preventDefault(){}});await tick();
 assert.equal(f.nodes.get('verify').classList.contains('hidden'),false);
 f.nodes.get('code').value='123456';const generation=f.run('authGeneration'),calls=f.calls.length;
 f.visibility('hidden');f.visibility('visible');await tick();
 assert.equal(f.nodes.get('verify').classList.contains('hidden'),false);
 assert.equal(f.nodes.get('request').classList.contains('hidden'),true);
 assert.equal(f.nodes.get('code').value,'123456');assert.equal(f.nodes.get('email').value,'owner@example.invalid');
 assert.equal(f.run('authGeneration'),generation);assert.equal(f.calls.length,calls,'Foreground must not send another code or attempt a login');
 f.run('clearTimeout(cooldownTimer);cooldownTimer=null');
});
