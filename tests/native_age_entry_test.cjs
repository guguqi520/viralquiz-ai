'use strict';
// Executes prepared native assets with synthetic age/auth/network contracts.
// It is not Google verification, device purchase or real account acceptance.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
let directory=process.argv[2];
if(!directory){
 const temporary=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'vq-native-age-entry-'));
 directory=path.join(temporary,'www');
 process.on('exit',()=>fs.rmSync(temporary,{recursive:true,force:true}));
 require('node:child_process').execFileSync('python3',['-c',
  'from pathlib import Path; from mobile import prepare_app; import sys; prepare_app.prepare(Path(sys.argv[1]))',directory],
  {cwd:path.resolve(__dirname,'..'),stdio:'pipe'});
}
const source=name=>fs.readFileSync(path.join(directory,name),'utf8');
const tick=async()=>{for(let i=0;i<60;i++)await Promise.resolve();};
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const result=data=>({ok:true,status:200,json:async()=>data});
function age(){
 let allowed=false,revision=1;const calls=[];
 const error=()=>Object.assign(Error('native_age_required'),{nativeAge:true});
 const api={enabled:true,allowed:()=>allowed,require:resume=>{calls.push('require');return allowed;},
  guard:async options=>{calls.push(options);if(!allowed)throw error();return revision;},
  assertCurrent:r=>{if(!allowed||revision!==r)throw error();},show(){},error};
 return {api,calls,set(v){allowed=v;revision++;}};
}
function player(session=true){
 const gate=age(),events=new Map(),calls=[],redirects=[];let stopped=0;
 const add=(k,f)=>{if(!events.has(k))events.set(k,[]);events.get(k).push(f);};
 const node=()=>({children:[],setAttribute(){},append(...v){this.children.push(...v);},replaceChildren(...v){this.children=v;},prepend(){},remove(){}});
 const body=node(),doc={visibilityState:'visible',hasFocus:()=>true,body,querySelector:()=>body,getElementById:()=>null,createElement:node,addEventListener:(k,f)=>add('document:'+k,f)};
 const stored=session?JSON.stringify({token:'synthetic.jwt.signature',refresh:'synthetic-refresh'}):null;
 const box={document:doc,VQNativeAge:gate.api,location:{origin:'https://localhost',href:'https://localhost/index.html',assign:v=>redirects.push(v)},URL,URLSearchParams,AbortController,Date,
  sessionStorage:{getItem:()=>stored},localStorage:{getItem:()=>null},crypto:{randomUUID:()=> 'synthetic-round'},
  VQPlayerClock:{create:()=>({stop(){stopped++;},start(){},seconds:()=>0,visibility(){},focus(){},input(){}})},
  setInterval:f=>add('tick',f),setTimeout:()=>1,clearTimeout(){},addEventListener:(k,f)=>add(k,f),
  fetch:async(url,options)=>{calls.push({url,body:options.body?JSON.parse(options.body):null});return result(url.includes('/auth/')?{id:'synthetic-user',email:'synthetic@example.invalid',email_confirmed_at:'2026-12-12T00:00:00Z'}:{ok:true});}};
 box.window=box;vm.createContext(box);vm.runInContext(source('player-client.js'),box);
 return {api:box.VQPlayer,gate,calls,redirects,event:k=>{for(const f of events.get(k)||[])f({});},stopped:()=>stopped};
}
function training(){
 const gate=age(),calls=[];let handler=async()=>result({ok:true});
 const box={VQNativeAge:gate.api,sessionStorage:{getItem:()=>JSON.stringify({token:'synthetic.jwt.signature',refresh:'synthetic-refresh'})},AbortController,setTimeout:()=>1,clearTimeout(){},
  fetch:async(url,options)=>{calls.push(JSON.parse(options.body));return handler(url,options);}};
 box.window=box;vm.createContext(box);vm.runInContext(source('training-api.js'),box);
 return {api:box.VQTrainingAPI,gate,calls,handler:value=>{handler=value;}};
}
(async()=>{
 const anonymous=player(false);assert.equal(anonymous.api.require(()=>{throw Error('must not start');}),false);await tick();
 assert.equal(anonymous.gate.calls.length,0);assert.equal(anonymous.calls.length,0);assert.match(anonymous.redirects[0],/^member-login\.html/);
 const p=player();await p.api.ensure();assert.equal(p.gate.calls.length,0,'Auth remains available to Restore/account management');
 assert.equal(p.api.require(()=>{},undefined,{ageInteractive:false}),false);assert.equal(p.gate.calls.length,0,'Protected bootstrap never upgrades a failed passive read to a sharing prompt');
 assert.equal(p.api.require(()=>{}),false);assert.equal(p.gate.calls.length,1,'ready shortcut must check age');
 p.api.begin('logic');await tick();assert.equal(p.calls.filter(x=>x.body?.action==='event_batch').length,0);
 p.gate.set(true);await p.api.ensure();p.api.begin('logic');await tick();assert.equal(p.calls.filter(x=>x.body?.action==='event_batch').length,1);
 p.gate.set(false);p.event('vq:native-age-state');p.api.answer(true);p.event('tick');p.event('pagehide');await tick();
 assert.equal(p.calls.filter(x=>x.body?.action==='event_batch').length,1);assert.ok(p.stopped()>0,'Age loss stops measurement clock and clears queue');
 for(const action of ['overview','get','start','hint','answer']){
  const t=training();await assert.rejects(t.api.request(action),e=>e.nativeAge===true);assert.equal(t.calls.length,0,action);
  assert.equal(t.gate.calls[0].interactive,!['overview','get'].includes(action));
 }
 const reset=training();await reset.api.request('reset',{confirmation:'RESET_MY_TRAINING'});assert.equal(reset.gate.calls.length,0);assert.equal(reset.calls[0].action,'reset');
 const stale=training(),pending=deferred();stale.gate.set(true);stale.handler(()=>pending.promise);const reading=stale.api.request('get');await tick();stale.gate.set(false);pending.resolve(result({ok:true,question:'not delivered'}));await assert.rejects(reading,e=>e.nativeAge===true);
 // Exercise the actual prepared Premium request function separately from UI.
 const premium=source('premium-library.js'),gate=age();let network=0;
 const b={VQNativeAge:gate.api,BASE:'https://synthetic.invalid',PUB:'synthetic',token:()=> 'synthetic.jwt.signature',AbortController,setTimeout:()=>1,clearTimeout(){},READ_ONLY_ACTIONS:new Set(['list','get']),fetch:async()=>{network++;return result({ok:true});}};
 b.window=b;vm.createContext(b);vm.runInContext(premium.slice(premium.indexOf('async function request(action'),premium.indexOf('function node(tag')),b);
 for(const action of ['list','get','answer'])await assert.rejects(b.request(action),e=>e.nativeAge===true);assert.equal(network,0);
 gate.set(true);await b.request('get');assert.equal(network,1);
 // Billing requires a fresh gate before the final native call, while original
 // receipts remain recoverable without this new-purchase gate.
 const billing=require('../mobile/native/web/native-billing.js'),pid=billing.PRODUCTS.monthly;
 const context={ok:true,active:false,mode:'test',purchasesEnabled:true,obfuscatedAccountId:'a'.repeat(64),catalog:{monthly:{productId:pid,basePlanId:'monthly'}}};
 const offer={basePlanId:'monthly',offerToken:'synthetic-offer',formattedPrice:'€8.99',currency:'EUR',billingPeriod:'P1M'};
 let bought=0,restored=0,requests=0;const purchaseAge=age();
 const controller=billing.create({session:()=>({token:'synthetic',refresh:'synthetic-refresh'}),ensure:async()=>true,
  beforePurchase:()=>purchaseAge.api.guard({interactive:true}),checkPurchase:r=>purchaseAge.api.assertCurrent(r),
  request:async()=>{requests++;if(requests===2)purchaseAge.set(false);return context;},
  plugin:{readiness:async()=>({platform:'google_play',purchaseMode:'test',purchasesEnabled:true}),queryProducts:async()=>({purchaseMode:'test',purchasesEnabled:true,products:[{id:pid,type:'subs',offers:[offer]}]}),purchase:async()=>{bought++;return {responseCode:0};},restore:async()=>{restored++;return {purchases:[],purchaseFlowFinished:true};}}});
 await controller.load();await assert.rejects(controller.purchase(pid),e=>e.nativeAge===true);assert.equal(bought,0);assert.equal(requests,1);
 purchaseAge.set(true);await assert.rejects(controller.purchase(pid),e=>e.nativeAge===true);assert.equal(bought,0,'Fresh context wait cannot reuse invalidated age');
 await controller.restore();assert.equal(restored,1);
 assert.equal(source('password-reset.html').includes('native-age-signals.js'),false);
 assert.equal(source('index.html').indexOf('native-age-signals.js')<source('index.html').indexOf('player-client.js'),true);
 console.log(JSON.stringify({synthetic:true,anonymousNavigation:true,readyGate:true,measurementPaused:true,trainingActionsBlocked:5,managementReset:true,staleTrainingSuppressed:true,premiumActionsBlocked:3,newPurchaseAgeFence:true,existingRestore:true,realGoogleAgeSignals:false}));
})().catch(e=>{console.error(e);process.exitCode=1;});
