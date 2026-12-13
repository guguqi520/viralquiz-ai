'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {createController,mount}=require('../mobile/native/web/native-updates.js');
const catalog=require('../mobile/native/web/native-update-copy.js');
const BASE=Date.parse('2026-12-13T12:00:00Z');
const DAY=24*60*60*1000;
const native=(state='available',extra={})=>({platform:'android',currentVersion:'1.0.21',currentBuild:10021,state,
 latestBuild:10022,latestVersion:'1.0.22',flexibleAllowed:true,storeOnly:false,...extra});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
function storage(){const values=new Map();return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key),values};}
function fixture(options={}){
 const calls=[],events={};let time=options.time??BASE,online=true;
 const local=options.local||storage(),session=options.session||storage();
 const plugin={addListener:(name,fn)=>{assert.equal(name,'updateState');events.update=fn;return {remove:()=>{events.removed=true;}};}};
 for(const method of ['check','startUpdate','completeUpdate'])plugin[method]=async args=>{
  calls.push({method,args});return options[method]?options[method](args):native(method==='check'?'available':method==='startUpdate'?'downloading':'installing');
 };
 const controller=createController({platform:options.platform||'android',plugin,localStorage:local,sessionStorage:session,
  now:()=>time,online:()=>online,timeoutMs:options.timeoutMs||2000,...options.controller});
 return {controller,plugin,calls,events,local,session,advance:ms=>{time+=ms;},offline:()=>{online=false;},online:()=>{online=true;}};
}
test('automatic checks never start a download or install, coalesce, and survive HTML navigation without another check',async()=>{
 const pending=deferred(),f=fixture({check:()=>pending.promise});
 const first=f.controller.resume(),second=f.controller.resume();await flush();
 assert.deepEqual(f.calls.map(x=>x.method),['check']);assert.equal(f.calls[0].args.force,false);
 pending.resolve(native());await Promise.all([first,second]);assert.equal(f.controller.getState().showBanner,true);
 const next=fixture({local:f.local,session:f.session});await next.controller.resume();
 assert.equal(next.calls.length,0);assert.equal(next.controller.getState().action,'update');
 await next.controller.check({manual:true});assert.equal(next.calls.length,1);assert.equal(next.calls[0].args.force,true);
 assert.ok(![...f.calls,...next.calls].some(x=>x.method!=='check'));
});
test('only explicit actions start the flexible flow and complete a verified downloaded update once',async()=>{
 const install=deferred(),f=fixture({completeUpdate:()=>install.promise});await f.controller.resume();
 await f.controller.restart();assert.equal(f.calls.length,1);
 await f.controller.beginUpdate();assert.deepEqual(f.calls.map(x=>x.method),['check','startUpdate']);
 assert.equal(f.controller.getState().state,'downloading');assert.equal(f.controller.getState().action,null);
 f.events.update(native('downloading',{bytesDownloaded:30,totalBytes:100}));
 assert.equal(f.controller.getState().snapshot.bytesDownloaded,30);
 f.events.update(native('downloaded'));assert.equal(f.controller.getState().action,'restart');
 assert.equal(f.calls.length,2,'download completion must not install automatically');
 const first=f.controller.restart(),second=f.controller.restart();await flush();
 assert.equal(f.calls.filter(x=>x.method==='completeUpdate').length,1);
 install.resolve(native('installing'));await Promise.all([first,second]);assert.equal(f.controller.getState().state,'installing');
});
test('Play cancellation is a choice, hides that version for 24 hours, and never reopens consent on resume',async()=>{
 const f=fixture({startUpdate:()=>native('available',{cancelled:true})});await f.controller.resume();await f.controller.beginUpdate();
 assert.equal(f.controller.getState().status,'cancelled');assert.equal(f.controller.getState().showBanner,false);
 await f.controller.resume();assert.deepEqual(f.calls.map(x=>x.method),['check','startUpdate']);
 const next=fixture({local:f.local,session:f.session});await next.controller.resume();assert.equal(next.controller.getState().showBanner,false);
 next.events.update(native('available',{latestBuild:10023,latestVersion:'1.0.23'}));assert.equal(next.controller.getState().showBanner,true,'a different version has its own reminder');
 const after=fixture({local:f.local,session:f.session,time:BASE+DAY+1});await after.controller.resume();
 assert.equal(after.controller.getState().showBanner,true);assert.deepEqual(after.calls.map(x=>x.method),['check']);
});
test('real bridge order: native emits check and cancellation before resolving its promises, with the same 24-hour result',async()=>{
 let f;f=fixture({check:()=>{const value=native();f.events.update(value);return value;},
  startUpdate:()=>{const value=native('available',{cancelled:true});f.events.update(value);return value;}});
 await f.controller.resume();await f.controller.beginUpdate();
 assert.equal(f.controller.getState().status,'cancelled');assert.equal(f.controller.getState().active,false);
 assert.equal(f.controller.getState().showBanner,false);
 const next=fixture({local:f.local,session:f.session});await next.controller.resume();assert.equal(next.controller.getState().showBanner,false);
 f.events.update(native('available',{latestBuild:10023,latestVersion:'1.0.23'}));
 f.events.update(native('available',{cancelled:true}));
 assert.equal(f.controller.getState().snapshot.latestBuild,10023);assert.equal(f.controller.getState().showBanner,true,'a delayed cancellation of build 10022 must not hide build 10023');
});
test('reading the Play consent screen beyond the read timeout neither fails nor creates a second prompt',async()=>{
 let time=0,id=0;const timers=new Map();const consent=deferred();
 const f=fixture({startUpdate:()=>consent.promise,controller:{checkTimeoutMs:12000,interactiveTimeoutMs:120000,
  setTimeout:(fn,ms)=>{timers.set(++id,{fn,at:time+ms});return id;},clearTimeout:key=>timers.delete(key)}});
 await f.controller.resume();const starting=f.controller.beginUpdate();await flush();
 time=13000;for(const [key,timer] of [...timers])if(timer.at<=time){timers.delete(key);timer.fn();}await flush();
 assert.equal(f.controller.getState().busy,true);assert.equal(f.controller.getState().status,'requesting');
 await f.controller.beginUpdate();assert.equal(f.calls.filter(x=>x.method==='startUpdate').length,1);
 const cancelled=native('available',{cancelled:true});f.events.update(cancelled);consent.resolve(cancelled);await starting;
 assert.equal(f.controller.getState().status,'cancelled');assert.equal(f.controller.getState().showBanner,false);assert.equal(timers.size,0);
});
test('Play cancellation during a download clears progress, while a plain stale available event does not',async()=>{
 const f=fixture();await f.controller.resume();await f.controller.beginUpdate();
 f.events.update(native());assert.equal(f.controller.getState().state,'downloading');
 f.events.update(native('available',{cancelled:true}));
 assert.equal(f.controller.getState().state,'available');assert.equal(f.controller.getState().status,'cancelled');
 assert.equal(f.controller.getState().active,false);assert.equal(f.controller.getState().showBanner,false);
 await f.controller.check({manual:true});assert.equal(f.controller.getState().action,'update');
 await f.controller.beginUpdate();assert.equal(f.calls.filter(x=>x.method==='startUpdate').length,2);
});
test('dismissal persists per version but a deliberate manual check can show the update again',async()=>{
 const f=fixture();await f.controller.resume();f.controller.dismiss();assert.equal(f.controller.getState().showBanner,false);
 const next=fixture({local:f.local,session:f.session});await next.controller.resume();assert.equal(next.controller.getState().showBanner,false);
 next.events.update(native('available',{latestVersion:'1.0.22+store-label'}));assert.equal(next.controller.getState().showBanner,false,'the same Android build retains its cooldown when optional version text changes');
 await next.controller.check({manual:true});assert.equal(next.controller.getState().showBanner,true);assert.equal(next.calls.length,1);
});
test('auto-off stops checks and new-version prompts; manual checks and user-started downloads remain usable',async()=>{
 const f=fixture();await f.controller.setAutomatic(false);await f.controller.resume();assert.equal(f.calls.length,0);
 f.events.update(native());assert.equal(f.controller.getState().showBanner,false);
 await f.controller.check({manual:true});assert.equal(f.controller.getState().showBanner,true);
 await f.controller.beginUpdate();await f.controller.setAutomatic(false);
 f.events.update(native('downloaded'));assert.equal(f.controller.getState().action,'restart');assert.equal(f.controller.getState().showBanner,true);
 const next=fixture({local:f.local,session:f.session,check:()=>native('downloaded')});await next.controller.resume();
 assert.deepEqual(next.calls.map(x=>x.method),['check'],'only the already initiated download is recovered while auto-off');
 assert.equal(next.controller.getState().action,'restart');assert.equal(next.controller.getState().automatic,false);
});
test('turning auto-off fences an in-flight automatic result; manual coalescing authorizes only the read',async()=>{
 const pending=deferred(),f=fixture({check:()=>pending.promise});const checking=f.controller.resume();await flush();
 await f.controller.setAutomatic(false);pending.resolve(native());await checking;
 assert.equal(f.controller.getState().showBanner,false);assert.equal(f.controller.getState().state,'idle');
 const other=deferred(),g=fixture({check:()=>other.promise});const first=g.controller.resume();await flush();
 await g.controller.setAutomatic(false);const manual=g.controller.check({manual:true});other.resolve(native());await Promise.all([first,manual]);
 assert.equal(g.calls.length,1);assert.equal(g.controller.getState().showBanner,true);
 const failure=deferred(),h=fixture({check:()=>failure.promise});const late=h.controller.resume();await flush();
 await h.controller.setAutomatic(false);failure.reject(Error('offline'));await late;assert.equal(h.controller.getState().status,'automaticOff');
});
test('a cached downloaded result cannot authorize restart until native has verified it again',async()=>{
 const first=fixture();await first.controller.resume();await first.controller.beginUpdate();first.events.update(native('downloaded'));
 const verify=deferred(),f=fixture({local:first.local,session:first.session,check:()=>verify.promise});
 assert.equal(f.controller.getState().state,'downloaded');assert.equal(f.controller.getState().action,null);
 await f.controller.restart();assert.equal(f.calls.length,0);
 const restoring=f.controller.resume();await flush();await f.controller.restart();assert.deepEqual(f.calls.map(x=>x.method),['check']);
 verify.resolve(native('up_to_date',{currentBuild:10022,currentVersion:'1.0.22',latestBuild:undefined,latestVersion:undefined}));await restoring;
 assert.equal(f.controller.getState().state,'up_to_date');assert.equal(f.controller.getState().action,null);
 assert.equal(f.controller.getState().active,false);
});
test('offline and timeout paths report unavailable rather than latest, leave the game usable, and ignore a late result',async()=>{
 const offline=fixture();offline.offline();await offline.controller.check({manual:true});
 assert.equal(offline.calls.length,0);assert.equal(offline.controller.getState().status,'unavailable');assert.equal(offline.controller.getState().busy,false);
 const pending=deferred(),f=fixture({check:()=>pending.promise,timeoutMs:15});await f.controller.check({manual:true});
 assert.equal(f.controller.getState().status,'unavailable');assert.equal(f.controller.getState().busy,false);
 pending.resolve(native());await flush();assert.equal(f.controller.getState().state,'idle');assert.equal(f.controller.getState().showBanner,false);
 f.advance(1000);await f.controller.resume();assert.equal(f.calls.length,1,'an automatic retry does not loop immediately');
});
test('newer download events win over old check replies and failures',async()=>{
 for(const failure of [false,true]){
  const pending=deferred(),f=fixture({check:()=>pending.promise});const op=f.controller.resume();await flush();
  f.events.update(native('downloaded'));
  if(failure)pending.reject(Error('network'));else pending.resolve(native());await op;
  assert.equal(f.controller.getState().state,'downloaded');assert.equal(f.controller.getState().action,'restart');
  assert.equal(f.controller.getState().status,'downloaded');assert.equal(f.calls.length,1);
 }
});
test('navigation and destruction fence late promise results and events without logging their contents',async()=>{
 const pending=deferred(),f=fixture({check:()=>pending.promise});const op=f.controller.resume();await flush();
 f.controller.pause();pending.resolve(native());await op;f.events.update(native('downloaded'));
 assert.equal(f.controller.getState().state,'idle');assert.equal(f.controller.getState().busy,false);
 f.controller.destroy();await flush();assert.equal(f.events.removed,true);
 await f.controller.beginUpdate();await f.controller.restart();assert.deepEqual(f.calls.map(x=>x.method),['check']);
});
test('a bfcache return clears the old checking presentation and replaces the native listener',async()=>{
 const pending=deferred(),f=fixture({check:()=>pending.promise});const states=[];f.controller.subscribe(value=>states.push(value.status));
 const checking=f.controller.resume();await flush();const oldListener=f.events.update;
 f.controller.pause();pending.resolve(native());await checking;await f.controller.resume();
 assert.equal(states.at(-1),'idle');assert.equal(f.controller.getState().busy,false);
 oldListener(native('downloaded'));assert.equal(f.controller.getState().state,'idle');
 f.events.update(native('downloaded'));assert.equal(f.controller.getState().state,'downloaded');
 f.controller.destroy();
});
test('malformed, cross-platform and downgrade responses never unlock native actions',async()=>{
 for(const reply of [null,native('available',{currentBuild:'10021'}),native('available',{platform:'ios'}),
  native('available',{latestBuild:10020}),native('available',{latestBuild:undefined,latestVersion:undefined}),
  native('available',{flexibleAllowed:false,storeOnly:false}),native('available',{currentVersion:'1\nsecret'})]){
  const f=fixture({check:()=>reply});await f.controller.check({manual:true});
  assert.equal(f.controller.getState().status,'unavailable');assert.equal(f.controller.getState().action,null);assert.equal(f.calls.length,1);
 }
});
test('iOS verified store updates never offer restart or imply installation success',async()=>{
 const reply=native('available',{platform:'ios',flexibleAllowed:false,storeOnly:true,latestBuild:undefined});
 const f=fixture({platform:'ios',check:()=>reply,startUpdate:()=>({...reply,storeOpened:true})});await f.controller.resume();
 assert.equal(f.controller.getState().action,'store');await f.controller.beginUpdate();
 assert.equal(f.controller.getState().status,'storeOpened');assert.equal(f.controller.getState().state,'available');assert.equal(f.controller.getState().showBanner,false);
 await f.controller.restart();assert.deepEqual(f.calls.map(x=>x.method),['check','startUpdate']);
});
test('a storeOpened event before the iOS method result hides that version without claiming installation',async()=>{
 const reply=native('available',{platform:'ios',flexibleAllowed:false,storeOnly:true,latestBuild:undefined});let f;
 f=fixture({platform:'ios',check:()=>{f.events.update(reply);return reply;},startUpdate:()=>{const result={...reply,storeOpened:true};f.events.update(result);return result;}});
 await f.controller.resume();await f.controller.beginUpdate();
 assert.equal(f.controller.getState().status,'storeOpened');assert.equal(f.controller.getState().state,'available');assert.equal(f.controller.getState().showBanner,false);
 await f.controller.restart();assert.equal(f.calls.filter(x=>x.method==='completeUpdate').length,0);
});
test('unavailable storage does not block an explicit update and cache entries contain only public update metadata',async()=>{
 const denied={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');},removeItem(){throw Error('blocked');}};
 const f=fixture({local:denied,session:denied});await f.controller.resume();await f.controller.beginUpdate();assert.equal(f.controller.getState().state,'downloading');
 const g=fixture({check:()=>({...native(),token:'must-not-persist',email:'private@example.test',storeUrl:'https://unknown.test/'})});await g.controller.resume();
 assert.ok(![...g.local.values.values(),...g.session.values.values()].join(' ').match(/must-not-persist|private@example|storeUrl/));
});
test('a store-reported newer Android build without flexible eligibility is honestly unavailable and cannot launch consent',async()=>{
 const f=fixture({check:()=>native('available',{flexibleAllowed:false})});await f.controller.check({manual:true});
 assert.equal(f.controller.getState().state,'unavailable');assert.equal(f.controller.getState().status,'unavailable');
 assert.equal(f.controller.getState().showBanner,false);await f.controller.beginUpdate();await f.controller.restart();assert.deepEqual(f.calls.map(x=>x.method),['check']);
});

class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.hidden=false;this.textContent='';this.classList={contains:name=>this.className?.split(' ').includes(name)};}
 append(...nodes){for(const node of nodes){node.parentNode=this;this.children.push(node);}}
 prepend(node){node.parentNode=this;this.children.unshift(node);}
 after(node){const siblings=this.parentNode.children;node.parentNode=this.parentNode;siblings.splice(siblings.indexOf(this)+1,0,node);}
 setAttribute(key,value){this.attributes[key]=String(value);}
}
function domFixture({platform='android',page='home',screen='home',url,locale='en',reply=native(),nativePlatform=true}={}){
 const body=new Element('body');body.className='native-shell';body.dataset={nativePage:page,nativeScreen:screen};
 const main=new Element('main'),header=new Element('header'),card=new Element('section');header.className='native-shell-header';card.className='account-card';body.append(main);main.append(header,card);
 const events={},observers=[],calls=[];let update;
 const walk=node=>[node,...node.children.flatMap(walk)];
 const doc={body,hidden:false,createElement:tag=>new Element(tag),querySelector:selector=>({'body > main':main,'.native-shell-header':header,'.account-card':card})[selector]||null,
  getElementById:id=>walk(body).find(node=>node.id===id),addEventListener:(name,fn)=>{events[name]=fn;}};
 const plugin={check:async()=>{calls.push('check');return reply;},startUpdate:async()=>{calls.push('start');return native('downloading');},completeUpdate:async()=>{calls.push('complete');return native('installing');},addListener:(_,fn)=>{update=fn;return {remove(){}};}};
 const window={document:doc,location:{href:url||(platform==='ios'?'capacitor://localhost/':'https://localhost/')+(page==='account'?'member-login.html':'index.html')},
  navigator:{onLine:true},localStorage:storage(),sessionStorage:storage(),VQLocale:{get:()=>locale},VQNativeUpdateCopy:catalog,
  Capacitor:{isNativePlatform:()=>nativePlatform,getPlatform:()=>platform,registerPlugin:name=>{assert.equal(name,'ViralQuizUpdates');return plugin;}},
  addEventListener:(name,fn)=>{events[name]=fn;},MutationObserver:class{constructor(fn){observers.push(fn);}observe(){}}};
 return {window,body,doc,events,calls,observers,update:value=>update(value)};
}
test('actual mounted handlers hide the banner during answers and expose manual settings while signed out',async()=>{
 const home=domFixture({screen:'game'});const h=mount(home.window);await flush();
 assert.equal(home.doc.getElementById('native-update-banner').hidden,true);
 home.doc.getElementById('native-update-action').onclick();await flush();assert.deepEqual(home.calls,['check']);
 home.body.dataset.nativeScreen='home';home.observers[0]();assert.equal(home.doc.getElementById('native-update-banner').hidden,false);
 home.doc.getElementById('native-update-action').onclick();await flush();assert.deepEqual(home.calls,['check','start']);
 const account=domFixture({page:'account'});const a=mount(account.window);await flush();
 assert.ok(account.doc.getElementById('native-update-settings'));const checkbox=account.doc.getElementById('native-update-auto');assert.equal(checkbox.checked,true);
 checkbox.checked=false;checkbox.onchange();await flush();assert.equal(a.controller.getState().automatic,false);
 account.doc.getElementById('native-update-check').onclick();await flush();assert.equal(account.calls.filter(x=>x==='check').length,2);
 h.controller.destroy();a.controller.destroy();
});
test('website, reset page and untrusted origins do not even register the update plugin',()=>{
 for(const options of [{nativePlatform:false},{url:'https://playviralquiz.com/member-login.html'},{url:'https://localhost/password-reset.html'},
  {url:'https://localhost.attacker.test/index.html'},{url:'https://localhost:444/index.html'},{platform:'ios',url:'https://localhost/index.html'}]){
  const f=domFixture(options);f.window.Capacitor.registerPlugin=()=>{throw Error('must not register');};
  assert.equal(mount(f.window),null);assert.equal(f.doc.getElementById('native-update-settings'),undefined);assert.equal(f.calls.length,0);
 }
});
test('all ten locales render complete native update controls without fallback keys',async()=>{
 const locales=['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'];assert.deepEqual(Object.keys(catalog).sort(),locales.slice().sort());
 for(const locale of locales){
  assert.deepEqual(Object.keys(catalog[locale]).sort(),Object.keys(catalog.en).sort());
  for(const value of Object.values(catalog[locale]))assert.equal(typeof value,'string');
  const f=domFixture({page:'account',locale});const result=mount(f.window);await flush();
  assert.equal(f.doc.getElementById('native-update-heading').textContent,catalog[locale].settingsTitle);
  assert.equal(f.doc.getElementById('native-update-check').textContent,catalog[locale].check);
  assert.equal(f.doc.getElementById('native-update-action').textContent,catalog[locale].update);
  assert.equal(f.doc.getElementById('native-update-auto-note').textContent,catalog[locale].autoNote);
  result.controller.destroy();
 }
});
