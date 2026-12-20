'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../mobile/native/ios/community-entry.js'),'utf8');
const copySource=fs.readFileSync(path.join(__dirname,'../community-copy.js'),'utf8');
const extraSource=fs.readFileSync(path.join(__dirname,'../i18n-new-locales.js'),'utf8');
const copy=require('../community-copy.js');
const KEY='vq_community_prompt_seen_v1',WEEK=7*24*60*60*1000;
const profiles=['https://www.facebook.com/ViralQuizAI','https://www.instagram.com/playviralquiz/'].sort();
const descendants=node=>node?[node,...node.children.flatMap(descendants)]:[];
class Element{
 constructor(tag,doc){this.tagName=tag.toUpperCase();this.doc=doc;this.children=[];this.parentElement=null;this.dataset={};this.attributes={};this.events=new Map();this.className='';this.id='';this._hidden=false;this._text='';}
 get hidden(){return this._hidden;}
 set hidden(value){const changed=this._hidden!==Boolean(value);this._hidden=Boolean(value);if(changed)this.doc.changed(this,'attributes');}
 get textContent(){return this._text+this.children.map(child=>child.textContent).join('');}
 set textContent(value){this._text=String(value);this.replaceChildren();}
 get classList(){return {contains:value=>this.className.split(/\s+/).includes(value)};}
 setAttribute(key,value){this.attributes[key]=String(value);}
 getAttribute(key){return this.attributes[key]??null;}
 addEventListener(name,fn){const handlers=this.events.get(name)||[];handlers.push(fn);this.events.set(name,handlers);}
 click(){for(const fn of this.events.get('click')||[])fn({target:this});this.onclick?.();}
 append(...children){for(const child of children){child.parentElement=this;this.children.push(child);}this.doc.changed(this);}
 replaceChildren(...children){for(const child of this.children)child.parentElement=null;this.children=[];this.append(...children);}
 remove(){const parent=this.parentElement;if(!parent)return;parent.children.splice(parent.children.indexOf(this),1);this.parentElement=null;this.doc.changed(parent);}
 focus(){throw Error('Community presentation must preserve focus');}
 scrollIntoView(){throw Error('Community presentation must not scroll');}
}
function fixture({locale='en',page='home',screen='result',native=true,platform='ios',previous=null,storageFailure=false,intersection=true,ready=true}={}){
 let now=1902312000000;
 const mutationObservers=[],visibilityObservers=[],changed=new Map(),windowEvents=new Map(),documentEvents=new Map(),writes=[];
 const storage=new Map([['unrelated-preference','preserve']]);if(previous!==null)storage.set(KEY,String(typeof previous==='function'?previous(now):previous));
 const doc={readyState:ready?'complete':'loading',createElement:tag=>new Element(tag,doc),changed:(node,type='childList')=>{const types=changed.get(node)||new Set();types.add(type);changed.set(node,types);},
  getElementById:id=>descendants(doc.body).find(node=>node.id===id)||null,
  querySelector(selector){
   if(selector==='#app > .result-panel')return this.getElementById('app')?.children.find(node=>node.classList.contains('result-panel'))||null;
   if(selector==='#app > .lobby-hero')return this.getElementById('app')?.children.find(node=>node.classList.contains('lobby-hero'))||null;
   if(selector==='.account-card')return descendants(doc.body).find(node=>node.classList.contains('account-card'))||null;
   if(selector==='main'||selector==='footer')return descendants(doc.body).find(node=>node.tagName===selector.toUpperCase())||null;
   throw Error('Unrecognized fixture selector '+selector);
  },addEventListener(name,fn){documentEvents.set(name,fn);}
 };
 const make=(tag,id='',className='')=>{const node=doc.createElement(tag);node.id=id;node.className=className;return node;};
 doc.body=make('body','','');doc.body.className=native?'native-shell':'';doc.body.dataset.nativePage=page;
 const main=make('main');doc.body.append(main);
 let app=null,result=null,controls=[];let controlClicks=0;
 function complete(){
  result=make('section','','panel result-panel');
  const heading=make('h1');heading.textContent='4 / 5';const actions=make('div','','actions');
  controls=['Play again','Share challenge','Home'].map(label=>{const node=make('button');node.textContent=label;node.onclick=()=>controlClicks++;return node;});
  actions.append(...controls);result.append(heading,actions);app.replaceChildren(result);return result;
 }
 function renderHome(){const hero=make('section','','lobby-hero');hero.dataset.nativeCompact='true';app.replaceChildren(hero);return hero;}
 if(page==='home'){
  app=make('div','app');main.append(app);
  if(screen==='result')complete();else if(screen==='home')renderHome();else app.append(make('section','','game-panel'));
 }else if(page==='free-library'){
  result=make('section','result','panel');result.hidden=true;
  const actions=make('div','','actions'),again=make('button');again.textContent='Play another round';again.onclick=()=>controlClicks++;actions.append(again);controls=[again];result.append(actions);main.append(result);
 }else if(page==='account')main.append(make('section','','account-card'));
 else if(page==='contact')main.append(make('footer'));
 const pathname=page==='home'?'index.html':page==='account'?'member-login.html':page==='contact'?'contact.html':page+'.html';
 const root={document:doc,location:new URL((platform==='android'?'https://localhost/':'capacitor://localhost/')+pathname+'?lang='+locale),URL};root.window=root;
 root.Date=class extends Date{static now(){return now;}};
 root.VQLocale={get:()=>locale,withLocale:value=>{const url=new URL(value,root.location.href);url.searchParams.set('lang',locale);return url.href;}};
 root.VQNative={link:root.VQLocale.withLocale};
 for(const name of ['session','plugin','controller','readMembership'])Object.defineProperty(root.VQNative,name,{get(){throw Error('Community read native '+name);}});
 for(const name of ['VQPlayer','VQTrainingAPI','sessionStorage'])Object.defineProperty(root,name,{get(){throw Error('Community read '+name);}});
 for(const name of ['fetch','XMLHttpRequest','WebSocket','scrollTo','setTimeout','requestAnimationFrame'])root[name]=()=>{throw Error('Community invoked '+name);};
 root.localStorage={getItem(key){if(storageFailure)throw Error('Storage unavailable');return storage.get(key)??null;},setItem(key,value){if(storageFailure)throw Error('Storage unavailable');writes.push([key,value]);storage.set(key,value);}};
 root.MutationObserver=class{constructor(callback){this.callback=callback;}observe(target,options){
  assert(!options.subtree,'no whole-subtree observation');
  if(options.childList){assert.equal(target,app,'child-list observer belongs to the game surface');assert.deepEqual(Object.keys(options),['childList']);}
  else{assert.equal(page,'free-library');assert.equal(target,result);assert.equal(options.attributes,true);assert.deepEqual(Array.from(options.attributeFilter),['hidden']);}
  mutationObservers.push({target,options,callback:this.callback});
 }disconnect(){}};
 if(intersection)root.IntersectionObserver=class{constructor(callback,options){this.callback=callback;this.options=options;this.active=true;visibilityObservers.push(this);}observe(target){this.target=target;}disconnect(){this.active=false;}};
 root.addEventListener=(name,fn)=>windowEvents.set(name,fn);
 const context=vm.createContext(root);vm.runInContext(extraSource,context);vm.runInContext(copySource,context);changed.clear();vm.runInContext(source,context);
 function flush(){let budget=10;while(changed.size&&budget--){const batch=new Map(changed);changed.clear();for(const observer of mutationObservers){const types=batch.get(observer.target);if(!types)continue;const records=[...types].filter(type=>observer.options[type]).map(type=>({target:observer.target,type,attributeName:type==='attributes'?'hidden':null}));if(records.length)observer.callback(records);}}assert.equal(changed.size,0,'no mutation-observer loop');}
 function visible(ratio=1){for(const observer of visibilityObservers){if(!observer.active)continue;let target=observer.target,hidden=false;while(target){hidden||=target.hidden;target=target.parentElement;}observer.callback([{target:observer.target,isIntersecting:!hidden&&ratio>0,intersectionRatio:hidden?0:ratio}]);}}
 function fire(name){windowEvents.get(name)?.();}
 function readyDocument(){doc.readyState='complete';documentEvents.get('DOMContentLoaded')?.();flush();}
 flush();
 return {root,doc,main,app,context,storage,writes,visibilityObservers,flush,visible,fire,readyDocument,
  make,complete,renderHome,get result(){return result;},get controls(){return controls;},get controlClicks(){return controlClicks;},
  prompt:()=>doc.getElementById('ios-social-prompt'),entry:()=>doc.getElementById('ios-community-entry'),advance:value=>{now+=value;}};
}

test('both native platforms preserve controls and offer exact profiles in all ten locales',()=>{
 for(const platform of ['ios','android'])for(const locale of ['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko']){
  const f=fixture({locale,platform}),card=f.prompt();assert(card);assert.equal(card.parentElement,f.result);
  assert.equal(f.result.children.at(-1),card,'CTA follows results and existing actions');
  assert.equal(f.doc.getElementById('ios-social-title').textContent,copy[locale].resultTitle);
  assert(card.textContent.includes(copy[locale].resultBody));
  const links=descendants(card).filter(node=>node.tagName==='A');assert.deepEqual(links.map(node=>node.href).sort(),profiles);
  for(const link of links){assert.equal(link.target,'_blank');assert.equal(link.rel,'noopener noreferrer');}
  const dismiss=descendants(card).find(node=>node.tagName==='BUTTON');assert(dismiss.getAttribute('aria-label').length>2);assert.equal(dismiss.type,'button');
  if(locale!=='en')assert.notEqual(dismiss.getAttribute('aria-label'),'Dismiss suggestion');
  f.controls.forEach(node=>node.click());assert.equal(f.controlClicks,3);assert.equal(f.writes.length,0,'mounting or playing does not record a seen prompt');
 }
});

test('suggestions never appear during gameplay or on ordinary web pages; permanent home entry is distinct',()=>{
 const game=fixture({screen:'game'});assert.equal(game.prompt(),null);assert.equal(game.entry(),null);assert.equal(game.writes.length,0);
 const home=fixture({screen:'home'});assert.equal(home.prompt(),null);assert(home.entry());assert.equal(home.writes.length,0);
 const target=new URL(home.entry().href);assert.equal(target.pathname,'/community.html');assert.equal(target.searchParams.get('lang'),'en');
 const web=fixture({native:false});assert.equal(web.prompt(),null);assert.equal(web.entry(),null);assert.equal(web.writes.length,0);
 for(const page of ['account','contact']){const f=fixture({page});assert.equal(f.prompt(),null);assert(f.entry());assert.equal(f.writes.length,0);}
});

test('cooldown starts only after meaningful visibility, then suppresses repeated result renders and later page visits for seven days',()=>{
 const f=fixture();assert(f.prompt());assert.equal(f.writes.length,0);
 f.visible(.1);assert.equal(f.writes.length,0,'barely intersecting below threshold is not seen');
 f.visible(.25);assert.equal(f.writes.length,1);assert.equal(f.writes[0][0],KEY);assert.equal(f.storage.get('unrelated-preference'),'preserve');
 f.visible(1);assert.equal(f.writes.length,1,'observer disconnects after recording');
 f.complete();f.flush();assert.equal(f.prompt(),null,'later round in same page has no prompt');
 const recent=fixture({previous:now=>now-WEEK+1});assert.equal(recent.prompt(),null);
 const boundary=fixture({previous:now=>now-WEEK});assert(boundary.prompt(),'exactly seven days permits the next completed-round suggestion');
});

test('free-library suggestion stays inside the hidden result panel and cannot consume cooldown before completion',()=>{
 const f=fixture({page:'free-library'}),card=f.prompt();assert(card);assert.equal(card.parentElement,f.result);assert(f.result.hidden);
 f.visible();assert.equal(f.writes.length,0,'hidden result is not seen');
 const original=f.controls[0];f.result.hidden=false;f.visible();assert.equal(f.writes.length,1);
 assert.equal(f.controls[0],original);original.click();assert.equal(f.controlClicks,1);
 f.result.hidden=true;assert.equal(card.parentElement,f.result,'existing result visibility also hides the suggestion');
});

test('the reused free-library result cannot show a seen suggestion again on the next round',()=>{
 const f=fixture({page:'free-library'});f.result.hidden=false;f.flush();f.visible();assert.equal(f.writes.length,1);
 f.result.hidden=true;f.flush();
 f.result.hidden=false;f.flush();
 assert(!f.prompt()||f.prompt().hidden,'the next completed round respects the cooldown even when the result DOM is reused');
 assert.equal(f.writes.length,1);
});

test('dismiss, profile click and repeated observer deliveries behave without duplication or forced navigation',()=>{
 const f=fixture(),first=f.prompt();f.doc.changed(f.app);f.flush();assert.equal(f.prompt(),first);assert.equal(descendants(f.doc.body).filter(node=>node.id==='ios-social-prompt').length,1);
 const close=descendants(first).find(node=>node.tagName==='BUTTON');close.click();f.flush();assert.equal(f.prompt(),null);assert.equal(f.writes.length,1);
 f.complete();f.flush();assert.equal(f.prompt(),null);
 const clicked=fixture();descendants(clicked.prompt()).find(node=>node.tagName==='A').click();assert.equal(clicked.writes.length,1);
 const delayed=fixture({ready:false});assert.equal(delayed.prompt(),null);delayed.readyDocument();assert(delayed.prompt());
 delayed.fire('pagehide');assert(delayed.visibilityObservers.every(observer=>!observer.active));
});

test('unavailable storage or visibility APIs never block game controls, with a page-local suppression fallback',()=>{
 const f=fixture({storageFailure:true});assert(f.prompt());f.visible();f.complete();f.flush();assert.equal(f.prompt(),null,'memory fallback avoids repeated prompts during one page');f.controls[0].click();assert.equal(f.controlClicks,1);
 const old=fixture({intersection:false});assert(old.prompt());assert.equal(old.writes.length,1,'without visibility APIs, a displayed result conservatively starts the local frequency limit');
 old.complete();old.flush();assert.equal(old.prompt(),null);
 const hidden=fixture({page:'free-library',intersection:false});assert(hidden.prompt());assert.equal(hidden.writes.length,0,'the fallback must not count the initially hidden result');
 hidden.result.hidden=false;hidden.flush();assert.equal(hidden.writes.length,1,'showing the completed result starts the fallback cooldown');
 hidden.result.hidden=true;hidden.flush();hidden.result.hidden=false;hidden.flush();assert.equal(hidden.prompt(),null);assert.equal(hidden.writes.length,1);
 for(const previous of ['malformed',-1,now=>now+WEEK])assert(fixture({previous}).prompt(),'invalid or far-future clock history cannot permanently suppress the UI');
});

test('Android has permanent community access on Home, Account and Contact without changing game or account state',()=>{
 for(const [page,screen] of [['home','home'],['account','result'],['contact','result']]){
  const f=fixture({page,screen,platform:'android',locale:'zh-TW'}),entry=f.entry();
  assert(entry);assert.equal(f.prompt(),null);assert.equal(f.writes.length,0);
  assert.equal(entry.href,'https://localhost/community.html?lang=zh-TW');
  assert(entry.textContent.includes(copy['zh-TW'].entryTitle));
 }
 const f=fixture({platform:'android',screen:'game'});assert.equal(f.entry(),null);assert.equal(f.prompt(),null);
 f.complete();f.flush();assert(f.prompt());f.visible();assert.equal(f.writes.length,1);
 f.renderHome();f.flush();assert(f.entry());assert.equal(f.prompt(),null);
});

test('restoring an unseen library prompt records one impression and respects the next round cooldown',()=>{
 for(const platform of ['android','ios']){
  const f=fixture({platform,page:'free-library'}),original=f.controls[0];
  f.fire('pagehide');f.fire('pageshow');
  assert.equal(f.writes.length,0,'restoring a hidden panel must not count as seen');
  f.result.hidden=false;f.flush();f.visible(.25);
  assert.equal(f.writes.length,1,'restored page must observe the first visible result');
  descendants(f.prompt()).find(node=>node.tagName==='A').click();
  assert.equal(f.writes.length,1,'profile click must not slide an already-recorded cooldown');
  f.result.hidden=true;f.flush();f.result.hidden=false;f.flush();
  assert.equal(f.prompt(),null);assert.equal(f.controls[0],original);
  original.click();assert.equal(f.controlClicks,1);
 }
});

test('a cached card cannot override a newer cooldown from a different public round',()=>{
 for(const platform of ['android','ios']){
  const f=fixture({platform,page:'free-library'});f.fire('pagehide');
  f.storage.set(KEY,String(f.root.Date.now()));
  f.fire('pageshow');f.result.hidden=false;f.flush();f.visible();
  assert.equal(f.prompt(),null);assert.equal(f.writes.length,0);
  assert.equal(f.visibilityObservers.every(observer=>!observer.active),true);
 }
});

test('page restoration without visibility APIs does not consume an unseen library prompt',()=>{
 const f=fixture({page:'free-library',platform:'android',intersection:false});
 f.fire('pagehide');f.fire('pageshow');assert.equal(f.writes.length,0);
 f.result.hidden=false;f.flush();assert.equal(f.writes.length,1);
 f.fire('pagehide');f.fire('pageshow');assert.equal(f.writes.length,1);
 f.result.hidden=true;f.flush();f.result.hidden=false;f.flush();assert.equal(f.prompt(),null);
});
