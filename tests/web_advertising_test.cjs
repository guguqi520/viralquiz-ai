/* Actual website controller with isolated DOM, network and CMP boundaries.
 * No browser, ad network, user account or production service is contacted. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {createController,enabled,freeEntitlement,tcfAllows,gppAllows}=require('../web-advertising.js');
const productionConfig=JSON.parse(fs.readFileSync(path.join(__dirname,'../monetization-config.json'),'utf8'));
const config=()=>{const c=structuredClone(productionConfig);Object.assign(c.adsense,{enabled:true,site_approved:true,cmp_ready:true});return c;};
const free=()=>({ok:true,verified:true,isAdFree:false,activeMembership:false,reason:'none',expiresAt:null,environment:'production',checkedAt:new Date().toISOString()});
const consent=()=>({gdprApplies:true,cmpStatus:'loaded',eventStatus:'tcloaded',tcString:'CMP-generated-string',isServiceSpecific:true,
 purpose:{consents:Object.fromEntries([1,2,3,4,7,9,10].map(p=>[p,true])),legitimateInterests:Object.fromEntries([2,7,9,10].map(p=>[p,true]))},
 vendor:{consents:{755:true},legitimateInterests:{755:true},disclosedVendors:{755:true}},publisher:{restrictions:{}}});
const gpp=()=>({cmpStatus:'loaded',signalStatus:'ready',cmpDisplayStatus:'hidden',applicableSections:[-1]});
const settle=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
function deferred(){let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};}

function fixture(){
 const observers=new Set(),timers=new Map(),intervals=new Map(),network=[];let counter=0;
 function notify(node,type){for(const observer of observers){if(observer.active&&(observer.node===node||observer.options.subtree&&observer.node.contains(node))&&
  ((type==='attributes'&&observer.options.attributes)||(type==='childList'&&observer.options.childList)))queueMicrotask(()=>{if(observer.active)observer.callback([{target:node,type}]);});}}
 class Node{
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.parentNode=null;this.attributes={};this.style={};this.listeners={};this.textContent='';this.className='';this.id='';this.hidden=false;
   this.classList={contains:name=>this.className.split(/\s+/).includes(name),add:name=>{if(!this.classList.contains(name))this.className+=(this.className?' ':'')+name;}};}
  get isConnected(){return this===doc.documentElement||!!this.parentNode?.isConnected;}
  append(...nodes){for(const node of nodes){node.remove();node.parentNode=this;this.children.push(node);}notify(this,'childList');}
  remove(){const parent=this.parentNode;if(parent){parent.children=parent.children.filter(n=>n!==this);this.parentNode=null;notify(parent,'childList');}}
  contains(node){return this===node||this.children.some(child=>child.contains(node));}
  setAttribute(name,value){this.attributes[name]=String(value);if(name==='id')this.id=String(value);if(name==='class')this.className=String(value);notify(this,'attributes');}
  getAttribute(name){if(name==='id')return this.id||null;if(name==='class')return this.className||null;return this.attributes[name]??null;}
  matches(selector){
   if(selector.startsWith('#'))return this.id===selector.slice(1);
   if(selector.startsWith('.'))return this.classList.contains(selector.slice(1));
   const match=/^(\w+)(?:\.([\w-]+))?(?:\[([\w-]+)(\*=|=)?"?([^\]"]*)"?\])?$/.exec(selector);
   if(!match)return false;const [,tag,cls,attr,op,value]=match;
   if(this.tagName!==tag.toUpperCase()||cls&&!this.classList.contains(cls))return false;
   if(!attr)return true;const actual=this.getAttribute(attr)??this[attr];
   return op==='*='?typeof actual==='string'&&actual.includes(value):op==='='?actual===value:actual!==undefined&&actual!==null;
  }
  querySelector(selector){for(const child of this.children){if(child.matches(selector))return child;const found=child.querySelector(selector);if(found)return found;}return null;}
  closest(selector){return selector.split(',').some(s=>this.matches(s))?this:this.parentNode?.closest(selector)||null;}
  addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);}
 }
 const doc={visibilityState:'visible',listeners:{},createElement:tag=>new Node(tag),
  addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);},
  querySelector(selector){return this.documentElement.querySelector(selector);},getElementById(id){return this.querySelector('#'+id);}};
 doc.documentElement=new Node('html');doc.head=new Node('head');doc.body=new Node('body');doc.documentElement.append(doc.head,doc.body);
 const host=new Node('div');host.id='app';const hero=new Node('h1');hero.id='hero-title';host.append(hero);
 const foot=new Node('footer');foot.id='foot';doc.body.append(host,foot);
 const meta=new Node('meta');meta.setAttribute('name','referrer');meta.setAttribute('content','no-referrer');doc.head.append(meta);
 let saved={token:'test.token.a',refresh:'refresh-a'},owner='owner-a',mode='home',locale='en';
 const root={document:doc,location:{origin:'https://playviralquiz.com',pathname:'/'},navigator:{},listeners:{},
  sessionStorage:{getItem:()=>saved?JSON.stringify(saved):null},
  setTimeout(fn,ms){const id=++counter;timers.set(id,{fn,ms});return id;},clearTimeout(id){timers.delete(id);},
  setInterval(fn,ms){const id=++counter;intervals.set(id,{fn,ms});return id;},clearInterval(id){intervals.delete(id);},
  addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);},
  MutationObserver:class{constructor(callback){this.callback=callback;this.active=false;observers.add(this);}observe(node,options){this.node=node;this.options=options;this.active=true;}disconnect(){this.active=false;}},
  VQLocale:{get:()=>locale,withLocale:url=>{const u=new URL(url,'https://playviralquiz.com/');u.searchParams.set('lang',locale);return u.pathname+u.search+u.hash;}},
  ensureCalls:0,VQPlayer:{get identityScope(){return saved?owner:null;},async ensure(){root.ensureCalls++;return !!saved;}},
  responses:[],async fetch(url,options){network.push({url,options});const item=root.responses.length?root.responses.shift():free();const value=await item;
   if(value instanceof Error)throw value;return {ok:value?.httpOK!==false,json:async()=>value};}
 };
 root.googlefc={callbackQueue:[],usstatesoptout:{InitialUsStatesOptOutStatusEnum:{UNKNOWN:0,DOES_NOT_APPLY:1,NOT_OPTED_OUT:2,OPTED_OUT:3},getInitialUsStatesOptOutStatus:()=>root.usStatus},showRevocationMessage:()=>{root.revocations++;}};
 root.usStatus=1;root.revocations=0;root.tcData={gdprApplies:false};root.gppData=gpp();root.tcfVersion=null;
 root.__tcfapi=(command,version,callback)=>{assert.equal(command,'addEventListener');root.tcfVersion=version;root.tcfCallback=callback;callback(root.tcData,true);};
 root.__gpp=(command,callback)=>{assert.equal(command,'addEventListener');root.gppCallback=callback;callback({eventName:'listenerRegistered',data:true,listenerId:1,pingData:root.gppData},true);};
 const api=createController(root),context={host,isHome:()=>mode==='home'};
 const fireFC=key=>{for(const entry of root.googlefc.callbackQueue)if(entry[key])entry[key]();};
 async function bootstrap(c=config()){api.sync(c,context);await settle();return doc.querySelector('script[data-vq-adsense]');}
 async function allow(c=config()){const tag=await bootstrap(c);assert.ok(tag,'eligible free user gets paused bootstrap');tag.onload();fireFC('CONSENT_API_READY');fireFC('INITIAL_US_STATES_OPT_OUT_DATA_READY');await settle();return tag;}
 return {root,doc,host,hero,foot,meta,api,context,network,timers,intervals,bootstrap,allow,fireFC,
  setIdentity(value){saved=value?{token:'test.token.'+value,refresh:'refresh-'+value}:null;owner='owner-'+value;},setMode(value){mode=value;},setLocale(value){locale=value;},
  click(node){for(const fn of doc.listeners.click||[])fn({target:node});for(const fn of node.listeners.click||[])fn({target:node});},
  event(name,event={}){for(const fn of root.listeners[name]||[])fn(event);},
  visibility(value){doc.visibilityState=value;for(const fn of doc.listeners.visibilitychange||[])fn();},tick(){for(const timer of [...intervals.values()])timer.fn();}};
}

test('prepared configuration remains false; every strict release/unit gate rejects independently',()=>{
 assert.equal(enabled(productionConfig),false);
 for(const key of ['enabled','site_approved','cmp_ready']){
  assert.equal(productionConfig.adsense[key],false);
  for(const value of [false,'true',1,null]){const c=config();c.adsense[key]=value;assert.equal(enabled(c),false);}
 }
 for(const mutation of [{slot_id:5447604386},{slot_id:'3140285064'},{placement:'result'},{full_width_responsive:1},{format:'autorelaxed'},{name:'other'},{extra:true}]){
  const c=config();Object.assign(c.adsense.ad_unit,mutation);assert.equal(enabled(c),false);
 }
 const wrong=config();wrong.adsense.publisher_id='pub-5562307363801558';assert.equal(enabled(wrong),false);assert.equal(enabled(config()),true);
});
test('closed preparation makes zero account, entitlement or ad requests and leaves referrer untouched',async()=>{
 const f=fixture();await f.bootstrap(productionConfig);assert.equal(f.root.ensureCalls,0);assert.equal(f.network.length,0);
 assert.equal(f.doc.querySelector('script'),null);assert.equal(f.meta.getAttribute('content'),'no-referrer');assert.equal(f.host.children.length,1);
});
test('native, preview, non-home, social and privacy signals never initialize ads',async()=>{
 for(const mutate of [f=>{f.root.Capacitor={};},f=>{f.root.VQNativeSession={};},f=>{f.root.location.origin='https://localhost';},
  f=>{f.root.location.origin='https://preview.example';},f=>{f.root.location.pathname='/member-login.html';},f=>f.setMode('quiz'),
  f=>f.doc.body.classList.add('native-shell'),f=>f.doc.body.classList.add('social-play'),f=>{f.root.navigator.globalPrivacyControl=true;},f=>f.hero.remove()]){
  const f=fixture();mutate(f);await f.bootstrap();assert.equal(f.network.length,0);assert.equal(f.doc.querySelector('script'),null);
 }
});
test('only bare home, known locales and public home anchors may start advertising',async()=>{
 for(const [search,hash] of [['',''],['?lang=zh-CN','#games'],['?lang=pt-BR','#app'],['','#think-games']]){
  const f=fixture();Object.assign(f.root.location,{search,hash});await f.allow();
  assert.equal(f.root.adsbygoogle.length,1);
 }
 for(const [search,hash] of [['?code=stub',''],['?lang=en&%63ode=stub',''],['?lang=en&lang=en',''],
  ['?lang=unknown',''],['?email=test%40example.invalid',''],['','#access_token=stub'],
  ['?lang=en','#games?refresh_token=stub'],['','#%61ccess_token%3Dstub'],['?next=/private','']]){
  const f=fixture();Object.assign(f.root.location,{search,hash});
  assert.equal(await f.bootstrap(),null);assert.equal(f.root.ensureCalls,0);assert.equal(f.network.length,0);
  assert.equal(f.meta.getAttribute('content'),'no-referrer');assert.equal(f.root.adsbygoogle,undefined);
 }
});
test('a private URL arriving during either entitlement check cancels the pending action',async()=>{
 for(const first of [true,false]){
  const f=fixture(),wait=deferred();
  if(first){f.root.responses.push(wait.promise);await f.bootstrap();}
  else{f.root.responses.push(free(),wait.promise);await f.allow();}
  f.root.location.hash='#access_token=stub';wait.resolve(free());await settle();
  assert.equal(f.api.getState().requested,false);assert.equal(f.host.querySelector('ins.adsbygoogle'),null);
  if(first)assert.equal(f.doc.querySelector('script'),null);
  else assert.equal(f.root.adsbygoogle.pauseAdRequests,1);
 }
});
test('anonymous, failed account verification and authoritative member states do not load Google',async()=>{
 const anonymous=fixture();anonymous.setIdentity(null);await anonymous.bootstrap();assert.equal(anonymous.network.length,0);
 const denied=fixture();denied.root.VQPlayer.ensure=async()=>false;await denied.bootstrap();assert.equal(denied.network.length,0);
 for(const state of [{isAdFree:true,reason:'permanent_monthly'},{isAdFree:true,reason:'permanent_annual'},
  {isAdFree:true,activeMembership:true,reason:'three_day',expiresAt:new Date(Date.now()+86400000).toISOString()},
  {activeMembership:true},{verified:false},{environment:'test'},{checkedAt:new Date(Date.now()-300001).toISOString()},{httpOK:false},new Error('offline')]){
  const f=fixture();f.root.responses.push(state instanceof Error?state:{...free(),...state});await f.bootstrap();assert.equal(f.doc.querySelector('script'),null);assert.equal(f.network.length,1);
 }
});
test('only fresh production-free responses pass; no truthy booleans or contradictory state',()=>{
 const n=Date.now();assert.equal(freeEntitlement(free(),n),true);
 for(const mutate of [{ok:1},{verified:'true'},{isAdFree:0},{activeMembership:null},{expiresAt:''},{reason:'three_day'},{checkedAt:new Date(n+5001).toISOString()},{checkedAt:0}])assert.equal(freeEntitlement({...free(),...mutate},n),false);
});
test('free verification precedes paused NPA bootstrap; actual consent precedes exactly one manual push',async()=>{
 const f=fixture();const tag=await f.bootstrap();assert.equal(f.network.length,1);assert.equal(f.root.adsbygoogle.pauseAdRequests,1);
 assert.equal(f.root.adsbygoogle.requestNonPersonalizedAds,1);assert.equal(f.root.adsbygoogle.length,0);assert.equal(f.meta.getAttribute('content'),'strict-origin');
 assert.equal(tag.crossOrigin,'anonymous');assert.equal(tag.referrerPolicy,'strict-origin');assert.match(tag.src,/client=ca-pub-5375565155568595$/);
 tag.onload();f.fireFC('CONSENT_API_READY');await settle();assert.equal(f.root.adsbygoogle.length,0);
 f.fireFC('INITIAL_US_STATES_OPT_OUT_DATA_READY');await settle();assert.equal(f.network.length,2);assert.equal(f.root.tcfVersion,2);
 assert.equal(f.root.adsbygoogle.length,1);assert.equal(f.root.adsbygoogle.pauseAdRequests,0);
 const ins=f.host.querySelector('ins.adsbygoogle');assert.equal(ins.getAttribute('data-ad-slot'),'5447604386');assert.equal(ins.style.display,'block');
 for(const request of f.network){assert.deepEqual(JSON.parse(request.options.body),{action:'ad_entitlement'});assert.equal(request.options.cache,'no-store');assert.equal(request.options.credentials,'omit');assert.equal(request.options.referrerPolicy,'no-referrer');assert.equal(request.options.headers.Authorization,'Bearer test.token.a');}
 f.api.sync(config(),f.context);f.fireFC('INITIAL_US_STATES_OPT_OUT_DATA_READY');await settle();assert.equal(f.root.adsbygoogle.length,1);assert.equal(f.network.length,2);
});
test('identity change or home departure during authority response cannot load a late tag',async()=>{
 for(const mutate of [f=>f.setIdentity('b'),f=>f.setMode('quiz'),f=>f.hero.remove(),f=>f.event('pagehide')]){
  const f=fixture(),wait=deferred();f.root.responses.push(wait.promise);f.api.sync(config(),f.context);await settle();mutate(f);wait.resolve(free());await settle();
  assert.equal(f.doc.querySelector('script'),null);assert.equal(f.api.getState().requested,false);
 }
});
test('payment during CMP wait is rechecked before push, even when the same account remains signed in',async()=>{
 const f=fixture();f.root.responses.push(free(),{...free(),isAdFree:true,reason:'permanent_purchase'});await f.allow();
 assert.equal(f.network.length,2);assert.equal(f.root.adsbygoogle.length,0);assert.equal(f.root.adsbygoogle.pauseAdRequests,1);assert.equal(f.host.querySelector('ins.adsbygoogle'),null);
});
test('account change or consent withdrawal during final authority response cancels the pending push',async()=>{
 for(const mutate of [f=>f.setIdentity('b'),f=>f.root.tcfCallback({gdprApplies:true,eventStatus:'cmpuishown'},true)]){
  const f=fixture(),wait=deferred();f.root.responses.push(free(),wait.promise);await f.allow();mutate(f);wait.resolve(free());await settle();
  assert.equal(f.root.adsbygoogle.length,0);assert.equal(f.root.adsbygoogle.pauseAdRequests,1);assert.equal(f.host.querySelector('ins.adsbygoogle'),null);
 }
});
test('duplicate approvals during the final account check preserve one request and two reads',async()=>{
 const f=fixture(),wait=deferred();f.root.tcData=consent();f.root.responses.push(free(),wait.promise);await f.allow();
 const repeat=()=>{
  f.root.tcfCallback(structuredClone(f.root.tcData),true);
  f.root.gppCallback({eventName:'signalStatus',pingData:gpp()},true);
  f.fireFC('INITIAL_US_STATES_OPT_OUT_DATA_READY');
 };
 repeat();repeat();await settle();assert.equal(f.root.adsbygoogle.length,0);
 wait.resolve(free());await settle();repeat();await settle();
 assert.equal(f.network.length,2);assert.equal(f.root.adsbygoogle.length,1);
 assert.equal(f.api.getState().stopped,false);assert.ok(f.host.querySelector('ins.adsbygoogle'));
});
test('changed approval, withdrawal and renewed consent still invalidate an in-flight check',async()=>{
 for(const change of [
  f=>{f.root.tcData.tcString='changed';f.root.tcfCallback(f.root.tcData,true);},
  f=>f.root.gppCallback({eventName:'signalStatus',pingData:{...gpp(),applicableSections:[2]}},true),
  f=>{f.root.tcfCallback({gdprApplies:true,eventStatus:'cmpuishown'},true);f.root.tcfCallback(f.root.tcData,true);},
  f=>{f.root.usStatus=3;f.fireFC('INITIAL_US_STATES_OPT_OUT_DATA_READY');f.root.usStatus=1;f.fireFC('INITIAL_US_STATES_OPT_OUT_DATA_READY');},
  f=>f.root.gppCallback({eventName:'signalStatus',pingData:{...gpp(),signalStatus:'not ready'}},true)
 ]){
  const f=fixture(),wait=deferred();f.root.tcData=consent();f.root.responses.push(free(),wait.promise);await f.allow();
  change(f);wait.resolve(free());await settle();
  assert.equal(f.root.adsbygoogle.length,0);assert.equal(f.root.adsbygoogle.pauseAdRequests,1);
  assert.equal(f.host.querySelector('ins.adsbygoogle'),null);assert.equal(f.api.getState().stopped,true);
 }
});
test('TCF requires real consent, disclosed Google and publisher legal-basis restrictions',()=>{
 assert.equal(tcfAllows({gdprApplies:false},true),true);assert.equal(tcfAllows({gdprApplies:false},false),false);assert.equal(tcfAllows(consent(),true),true);
 for(const mutate of [c=>{c.gdprApplies=undefined;},c=>{c.eventStatus='cmpuishown';},c=>{c.cmpStatus='stub';},c=>{c.tcString='';},
  c=>{c.isServiceSpecific=false;},c=>{c.vendor.consents[755]=false;},c=>{delete c.vendor.disclosedVendors;},c=>{c.publisher.restrictions=null;},
  c=>{c.purpose.consents[1]=false;},c=>{c.purpose.consents[9]=false;},c=>{c.publisher.restrictions[7]={755:0};},
  c=>{c.publisher.restrictions[3]={755:2};},c=>{c.publisher.restrictions[4]={755:'1'};},c=>{c.publisher.restrictions[2]=[];},
  c=>{c.purpose.legitimateInterests[2]=false;},c=>{c.vendor.legitimateInterests[755]=false;}]){
  const c=consent();mutate(c);assert.equal(tcfAllows(c,true),false);
 }
 const restriction=consent();restriction.publisher.restrictions[2]={755:1};restriction.purpose.legitimateInterests[2]=false;assert.equal(tcfAllows(restriction,true),true);
});
test('missing/unknown/rejected consent and applicable US states always stay paused',async()=>{
 for(const mutate of [f=>{f.root.tcData={gdprApplies:true,eventStatus:'cmpuishown'};},f=>{f.root.tcData={};},
  f=>{f.root.usStatus=0;},f=>{f.root.usStatus=2;},f=>{f.root.usStatus=3;},f=>{f.root.usStatus='1';},
  f=>{f.root.googlefc.usstatesoptout.getInitialUsStatesOptOutStatus=undefined;},f=>{f.root.__gpp=undefined;},
  f=>{f.root.gppData.signalStatus='not ready';},f=>{f.root.gppData.applicableSections=[7];},f=>{f.root.gppData.applicableSections=[999];},
  f=>{f.root.gppData.cmpStatus='stub';},f=>{f.root.gppData.cmpDisplayStatus='visible';}]){
  const f=fixture();mutate(f);await f.allow();assert.equal(f.root.adsbygoogle.length,0);assert.equal(f.root.adsbygoogle.pauseAdRequests,1);
 }
 assert.equal(gppAllows({...gpp(),applicableSections:[2]}),true);assert.equal(gppAllows({...gpp(),applicableSections:[]}),false);
});
test('post-request TCF/GPP changes remove the slot and cannot restart this document',async()=>{
 for(const mutate of [f=>f.root.tcfCallback({gdprApplies:true,eventStatus:'cmpuishown'},true),
  f=>f.root.tcfCallback(consent(),true),
  f=>{const data=consent();data.circular=data;f.root.tcfCallback(data,true);},
  f=>f.root.gppCallback({eventName:'signalStatus',pingData:{...gpp(),applicableSections:[2]}},true),
  f=>f.root.gppCallback({eventName:'sectionChange',data:'usnat',pingData:gpp()},true),
  f=>f.root.gppCallback({eventName:'signalStatus',pingData:{...gpp(),signalStatus:'not ready'}},true)]){
  const f=fixture();await f.allow();mutate(f);await settle();assert.equal(f.root.adsbygoogle.pauseAdRequests,1);assert.equal(f.host.querySelector('ins.adsbygoogle'),null);
  f.api.sync(config(),f.context);f.fireFC('CONSENT_API_READY');f.fireFC('INITIAL_US_STATES_OPT_OUT_DATA_READY');await settle();assert.equal(f.root.adsbygoogle.length,1);
 }
});
test('GPP no-display states are valid, but unsuccessful or removed listeners never authorize a request',async()=>{
 for(const display of [null,undefined]){const f=fixture();f.root.gppData.cmpDisplayStatus=display;await f.allow();assert.equal(f.root.adsbygoogle.length,1);}
 for(const id of [0,-1,1.5,'1']){
  const f=fixture();f.root.__gpp=(_command,callback)=>callback({eventName:'listenerRegistered',data:true,listenerId:id,pingData:gpp()},true);
  await f.allow();assert.equal(f.root.adsbygoogle.length,0);assert.equal(f.root.adsbygoogle.pauseAdRequests,1);
 }
 const removed=fixture();await removed.allow();removed.root.gppCallback({eventName:'listenerRemoved',data:true,listenerId:1,pingData:gpp()},true);
 assert.equal(removed.api.getState().stopped,true);assert.equal(removed.root.adsbygoogle.pauseAdRequests,1);assert.equal(removed.host.querySelector('ins.adsbygoogle'),null);
});
test('existing Google tags or queued requests are not adopted or unpaused',async()=>{
 const existing=fixture(),script=existing.doc.createElement('script');script.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=other';existing.doc.head.append(script);
 await existing.bootstrap();assert.equal(existing.doc.querySelector('script[data-vq-adsense]'),null);assert.equal(existing.api.getState().requested,false);
 const queued=fixture();queued.root.adsbygoogle=[{unknown:true}];await queued.bootstrap();assert.equal(queued.doc.querySelector('script'),null);assert.equal(queued.root.adsbygoogle.length,1);assert.equal(queued.root.adsbygoogle.pauseAdRequests,1);
});
test('game clicks, hidden tabs, history restores and identity polling remove ads without cancelling play',async()=>{
 for(const mutate of [f=>{const button=f.doc.createElement('button');f.host.append(button);f.click(button);},
  f=>f.visibility('hidden'),f=>f.event('pageshow',{persisted:true}),f=>{f.setIdentity('b');f.tick();},f=>f.hero.remove()]){
  const f=fixture();await f.allow();mutate(f);await settle();assert.equal(f.root.adsbygoogle.pauseAdRequests,1);assert.equal(f.host.querySelector('ins.adsbygoogle'),null);
  f.setMode('home');f.api.sync(config(),f.context);await settle();assert.equal(f.root.adsbygoogle.length,1);
 }
});
test('no-fill, optimized fallback, failed loader and pending timeout leave no blank box',async()=>{
 for(const status of ['unfilled','unfill-optimized']){const f=fixture();await f.allow();f.host.querySelector('ins.adsbygoogle').setAttribute('data-ad-status',status);await settle();assert.equal(f.host.children.length,1);assert.equal(f.root.adsbygoogle.pauseAdRequests,1);}
 const timeout=fixture();await timeout.allow();for(const timer of [...timeout.timers.values()])if(timer.ms===20000)timer.fn();assert.equal(timeout.host.children.length,1);
 const failed=fixture(),tag=await failed.bootstrap();tag.onerror();assert.equal(failed.root.adsbygoogle.length,0);assert.equal(failed.host.children.length,1);
 const filled=fixture();await filled.allow();const ins=filled.host.querySelector('ins.adsbygoogle');ins.setAttribute('data-ad-status','filled');await settle();assert.equal(ins.parentNode.classList.contains('is-filled'),true);assert.equal(ins.parentNode.children[0].hidden,false);
});
test('ten-language captions and EU privacy button use one locale, preserve locale links and pause on revocation',async()=>{
 const labels={en:'Advertisement','zh-CN':'广告','zh-TW':'廣告',es:'Publicidad','pt-BR':'Publicidade',ja:'広告',de:'Anzeige',fr:'Publicité',id:'Iklan',ko:'광고'};
 for(const [locale,label] of Object.entries(labels)){
  const f=fixture();f.setLocale(locale);f.root.tcData=consent();await f.allow();const box=f.host.querySelector('ins.adsbygoogle').parentNode;
  assert.equal(box.getAttribute('aria-label'),label);assert.match(box.children[0].children[1].href,new RegExp('lang='+locale));
  const button=f.foot.querySelector('button');assert.ok(button);assert.ok(button.textContent);f.click(button);assert.equal(f.root.adsbygoogle.pauseAdRequests,1);assert.equal(f.root.revocations,0);
  f.fireFC('CONSENT_API_READY');assert.equal(f.root.revocations,1);assert.equal(f.host.querySelector('ins.adsbygoogle'),null);
 }
});
test('returning to a visible home restores only the privacy control',async()=>{
 const f=fixture();f.root.tcData=consent();await f.allow();const reads=f.network.length;
 f.visibility('hidden');assert.equal(f.foot.querySelector('button'),null);
 f.visibility('visible');const button=f.foot.querySelector('button');assert.ok(button);
 f.visibility('visible');assert.equal(f.foot.querySelector('button'),button);
 f.click(button);f.fireFC('CONSENT_API_READY');assert.equal(f.root.revocations,1);
 f.visibility('hidden');f.setMode('quiz');f.visibility('visible');await settle();
 assert.equal(f.foot.querySelector('button'),null);assert.equal(f.network.length,reads);
 assert.equal(f.host.querySelector('ins.adsbygoogle'),null);assert.equal(f.root.adsbygoogle.length,1);
 assert.equal(f.root.adsbygoogle.pauseAdRequests,1);
});
test('privacy withdrawal stays available after expiry, sign-out, account changes and GPC',async()=>{
 for(const change of [
  f=>{for(const timer of [...f.timers.values()])if(timer.ms>290000)timer.fn();},
  f=>{f.setIdentity(null);f.tick();},f=>{f.setIdentity('b');f.tick();},
  f=>{f.root.navigator.globalPrivacyControl=true;f.tick();},
  f=>f.api.sync(productionConfig,f.context)
 ]){
  const f=fixture();f.root.tcData=consent();await f.allow();change(f);await settle();
  assert.equal(f.api.getState().stopped,true);assert.equal(f.host.querySelector('ins.adsbygoogle'),null);
  const button=f.foot.querySelector('button');assert.ok(button,'existing browser consent can still be revoked');
  const previousRequests=f.network.length;f.click(button);f.fireFC('CONSENT_API_READY');
  let allowed=null;f.root.googlefc.controlledMessagingFunction({proceed:value=>{allowed=value;}});
  assert.equal(allowed,true);assert.equal(f.root.revocations,1);assert.equal(f.network.length,previousRequests);
  assert.equal(f.root.adsbygoogle.pauseAdRequests,1);assert.equal(f.root.adsbygoogle.length,1);
 }
});
test('an explicit privacy choice cannot produce a delayed message after navigation',async()=>{
 const f=fixture();f.root.tcData=consent();await f.allow();f.click(f.foot.querySelector('button'));
 const play=f.doc.createElement('button');f.host.append(play);f.click(play);f.setMode('quiz');await settle();
 assert.equal(f.foot.querySelector('button'),null);
 f.fireFC('CONSENT_API_READY');assert.equal(f.root.revocations,0);
 f.setMode('home');f.api.sync(config(),f.context);f.fireFC('CONSENT_API_READY');
 let allowed=null;f.root.googlefc.controlledMessagingFunction({proceed:value=>{allowed=value;}});
 assert.equal(allowed,false);assert.equal(f.root.revocations,0);assert.equal(f.root.adsbygoogle.length,1);
 assert.ok(f.foot.querySelector('button'),'returning home restores only the privacy control');
});
test('a failed privacy API does not throw or leave permission for a later unsolicited message',async()=>{
 const f=fixture();f.root.tcData=consent();await f.allow();
 f.root.googlefc.showRevocationMessage=()=>{throw Error('CMP unavailable');};
 f.click(f.foot.querySelector('button'));assert.doesNotThrow(()=>f.fireFC('CONSENT_API_READY'));
 let allowed=null;f.root.googlefc.controlledMessagingFunction({proceed:value=>{allowed=value;}});
 assert.equal(allowed,false);assert.equal(f.root.adsbygoogle.pauseAdRequests,1);
});
test('delayed CMP messaging cannot open over a game',async()=>{
 const f=fixture();await f.bootstrap();f.setMode('quiz');let permitted=null;
 f.root.googlefc.controlledMessagingFunction({proceed:value=>{permitted=value;}});assert.equal(permitted,false);
});
test('monetization closed gate does not load controller; ad scheduling is independent of support',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../monetization.js'),'utf8');
 for(const support of [true,false]){
  const f=fixture(),c=structuredClone(productionConfig);c.support.enabled=support;const calls=[];
  const box={window:f.root,document:f.doc,location:f.root.location,app:f.host,mode:'home',VQLocale:f.root.VQLocale,fetch:async()=>({json:async()=>c})};
  vm.createContext(box);vm.runInContext(source,box);vm.runInContext('money.settings='+JSON.stringify(c)+'; moneyAdMount()',box);assert.equal(f.doc.querySelector('script'),null);
  f.root.VQWebAdvertising={sync:(cfg,context)=>calls.push({cfg,context})};vm.runInContext('moneyAdMount()',box);assert.equal(calls.length,1);assert.equal(calls[0].cfg.support.enabled,support);assert.equal(calls[0].context.isHome(),true);
 }
});
test('configuration HTTP failure cannot enable advertising even with a valid-looking body',async()=>{
 const f=fixture(),source=fs.readFileSync(path.join(__dirname,'../monetization.js'),'utf8');let options;
 const box={window:f.root,document:f.doc,location:f.root.location,app:f.host,mode:'home',VQLocale:{...f.root.VQLocale,t:en=>en},
  fetch:async(_url,opts)=>{options=opts;return {ok:false,json:async()=>config()};}};
 vm.createContext(box);vm.runInContext(source,box);await vm.runInContext('moneyBoot()',box);
 assert.equal(options.cache,'no-store');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
 assert.equal(f.doc.querySelector('script'),null);assert.equal(f.network.length,0);assert.equal(f.root.ensureCalls,0);
});
