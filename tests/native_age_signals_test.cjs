'use strict';
// Synthetic plugin contracts only: no real Google age verification or approval.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {evaluate,create,FRESH_MS}=require('../mobile/native/web/native-age-signals.js');
const copy=require('../mobile/native/web/native-age-copy.js');
const optional=()=>({schemaVersion:1,provider:'google_play_age_signals',sdkVersion:'0.0.6',applicability:'optional',accessStatus:null,ageLower:null,ageUpper:null,ageRangeSource:null,significantChangeStatus:null,errorCode:null});
const range=(extra={})=>({...optional(),applicability:'required',ageLower:13,ageUpper:15,ageRangeSource:'TIER_B',...extra});
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const tick=async()=>{for(let i=0;i<40;i++)await Promise.resolve();};
test('strict schema preserves optional baseline and passive received minimum-age range without consent claims',()=>{
 for(const value of [optional(),range(),range({ageLower:18,ageUpper:null,ageRangeSource:'TIER_D'}),range({accessStatus:'SHARED',significantChangeStatus:'APPROVED'})])assert.equal(evaluate(value).allowed,true);
 assert.deepEqual(Object.keys(evaluate(range())),['allowed','reason','required']);
 for(const source of ['TIER_A','TIER_B','TIER_C','TIER_D'])assert.equal(evaluate(range({ageRangeSource:source})).allowed,true);
 assert.equal(evaluate(optional()).reason,'baseline');
 assert.equal(evaluate({...optional(),ageLower:18}).allowed,false);
});
test('unknown, malformed, under13, straddling ranges and actual incomplete verification cannot enable activity',()=>{
 for(const value of [null,{},range({schemaVersion:0}),range({sdkVersion:'0.0.5'}),range({provider:'fake'}),range({applicability:'unknown'}),range({errorCode:'SERVICE_UNAVAILABLE'}),range({ageLower:0,ageUpper:12}),range({ageLower:12,ageUpper:15}),range({ageLower:null,ageUpper:null}),range({ageLower:13.5}),range({ageLower:16,ageUpper:15}),range({ageUpper:19}),range({ageRangeSource:null}),range({ageRangeSource:'UNSPECIFIED'}),range({accessStatus:'NOT_SHARED'}),range({accessStatus:'VERIFICATION_REQUIRED'}),range({significantChangeStatus:'PENDING'}),range({significantChangeStatus:'DECLINED'}),range({significantChangeStatus:'REVOKED'})])assert.equal(evaluate(value).allowed,false,JSON.stringify(value));
 assert.equal(evaluate(range({ageLower:0,ageUpper:12})).reason,'minimumAge');
});
test('single flight, bounded freshness and scope changes do not reuse earlier identity decisions',async()=>{
 let now=100,owner='one',calls=0;const gate=deferred();
 const app=create({plugin:{requestAccess:()=>{calls++;return gate.promise;},read:async()=>range()},clock:()=>now,scope:()=>owner});
 const a=app.ensure({interactive:true}),b=app.ensure({interactive:true});await tick();assert.equal(calls,1);
 gate.resolve(range());assert.equal(await a,true);assert.equal(await b,true);assert.equal(app.allowed(),true);
 now+=FRESH_MS;assert.equal(app.allowed(),false);assert.equal(app.state().allowed,false);
 assert.equal(await app.ensure(),true);owner='two';assert.equal(app.allowed(),false);assert.equal(app.state().allowed,false);
});
test('late old scope and invalidated lifecycle callbacks cannot re-enable new activity',async()=>{
 for(const action of ['owner','invalidate']){
  let owner='one';const gate=deferred(),app=create({plugin:{read:()=>gate.promise},scope:()=>owner});
  const pending=app.ensure();await tick();if(action==='owner')owner='two';else app.invalidate();
  gate.resolve(range());assert.equal(await pending,false);assert.equal(app.allowed(),false);
 }
});
test('errors and deadlines fail closed with no automatic retry or raw error publication',async()=>{
 let count=0;const app=create({plugin:{read:()=>{count++;throw Error('sensitive-provider-detail');}}});
 assert.equal(await app.ensure(),false);assert.equal(count,1);assert.equal(JSON.stringify(app.state()).includes('sensitive'),false);
 const timeout=create({plugin:{read:()=>new Promise(()=>{})},timeoutMs:1});assert.equal(await timeout.ensure(),false);
 assert.equal(timeout.allowed(),false);
});
function browser(plugin){
 const events=new Map(),devents=new Map(),nodes=new Map();let owner=1;
 const on=(map,key,fn)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(fn);};
 const node=()=>({children:[],hidden:false,dataset:{},setAttribute(){},append(...v){this.children.push(...v);},prepend(...v){this.children.unshift(...v);},replaceChildren(...v){this.children=v;},focus(){},closest(){return null;}});
 const body=node(),doc={body,visibilityState:'visible',querySelector:()=>body,createElement:node,addEventListener:(k,f)=>on(devents,k,f)};
 const box={document:doc,URL,Date,setTimeout,clearTimeout,VQNativeAgeCopy:copy,location:{href:'https://localhost/index.html'},
  VQNativeSession:{get identityScope(){return owner;}},Capacitor:{isNativePlatform:()=>true,getPlatform:()=> 'android',registerPlugin:()=>plugin},
  CustomEvent:class{constructor(type){this.type=type;}},addEventListener:(k,f)=>on(events,k,f),dispatchEvent(e){for(const f of events.get(e.type)||[])f(e);}};
 box.window=box;vm.createContext(box);vm.runInContext(fs.readFileSync(require.resolve('../mobile/native/web/native-age-signals.js'),'utf8'),box);
 return {box,api:box.VQNativeAge,event:(type,extra={})=>box.dispatchEvent({type,...extra}),scope(v){owner=v;box.dispatchEvent({type:'vq:native-session-changed'});},visibility(v){doc.visibilityState=v;for(const f of devents.get('visibilitychange')||[])f();}};
}
test('page startup and initial protected auto-read do not request platform age; explicit check does',async()=>{
 let calls=0;const f=browser({read:async()=>{calls++;return optional();},requestAccess:async()=>{calls++;return optional();}});
 await tick();assert.equal(calls,0);await assert.rejects(f.api.guard(),e=>e.nativeAge===true);assert.equal(calls,0);
 assert.equal(await f.api.ensure({interactive:true}),true);assert.equal(calls,1);assert.equal(f.api.allowed(),true);
});
test('an authenticated protected-page intent may passively read, never request access; anonymous intent cannot',async()=>{
 let reads=0,access=0;const f=browser({read:async()=>{reads++;return range();},requestAccess:async()=>{access++;return range();}});
 await f.api.guard({protectedRead:true});assert.equal(reads,1);assert.equal(access,0);
 const guest=browser({read:async()=>{throw Error('anonymous read');},requestAccess:async()=>{throw Error('anonymous access');}});guest.scope(null);
 await assert.rejects(guest.api.guard({protectedRead:true}),e=>e.nativeAge===true);
});
test('rapid hidden→visible invalidates permission and forces a new passive read despite resume throttle',async()=>{
 let calls=0;const next=deferred(),f=browser({requestAccess:async()=>optional(),read:()=>{calls++;return next.promise;}});
 await f.api.ensure({interactive:true});f.event('focus');await tick();next.resolve(optional());await tick();
 const before=calls;f.visibility('hidden');assert.equal(f.api.allowed(),false);f.visibility('visible');await tick();assert.equal(calls,before+1);
});
test('repeated choices share one native request and resume only the latest choice',async()=>{
 const pending=deferred();let calls=0;const selected=[],f=browser({requestAccess:()=>{calls++;return pending.promise;}});
 assert.equal(f.api.require(()=>selected.push('old')),false);assert.equal(f.api.require(()=>selected.push('latest')),false);
 await tick();assert.equal(calls,1);pending.resolve(optional());await tick();assert.deepEqual(selected,['latest']);
});
test('page exit and account switch cancel delayed game continuations',async()=>{
 for(const action of ['pagehide','scope']){
  const pending=deferred(),f=browser({requestAccess:()=>pending.promise});let starts=0;
  f.api.require(()=>starts++);await tick();if(action==='scope')f.scope(2);else f.event('pagehide');pending.resolve(optional());await tick();assert.equal(starts,0);
 }
});
test('native purchase restriction creates a neutral retryable check, never changes entitlement',async()=>{
 const f=browser({requestAccess:async()=>optional()});await f.api.ensure({interactive:true});f.api.recheckRequired();
 assert.equal(f.api.allowed(),false);assert.equal(f.api.state().reason,'unavailable');
});
test('all supported locales have identical complete keys including Android-only purpose/privacy explanation',()=>{
 assert.deepEqual(Object.keys(copy),['en','zh-CN','es','pt-BR','ja','de','fr',...require('../i18n-new-locales.js').ready]);
 for(const [locale,values]of Object.entries(copy)){assert.deepEqual(Object.keys(values),Object.keys(copy.en),locale);for(const value of Object.values(values))assert.ok(value.trim());assert.ok(values.platformPrivacy);}
 assert.match(copy.es.minimumAge,/13 años o más/);assert.doesNotMatch(JSON.stringify(copy),/installId|verified adult|parentApproved/);
});
