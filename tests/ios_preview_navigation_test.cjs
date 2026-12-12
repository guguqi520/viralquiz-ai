'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(path.join(__dirname,'../mobile/native/ios/preview-runtime.js'),'utf8');

class Events{
 constructor(){this.listeners=new Map()}
 addEventListener(type,listener){
  if(!this.listeners.has(type))this.listeners.set(type,new Set());
  this.listeners.get(type).add(listener);
 }
 removeEventListener(type,listener){this.listeners.get(type)?.delete(listener)}
 dispatchEvent(event){
  for(const listener of [...(this.listeners.get(event.type)||[])])listener(event);
  return !event.defaultPrevented;
 }
 count(type){return this.listeners.get(type)?.size||0}
}
function event(type){return {type,defaultPrevented:false,preventDefault(){this.defaultPrevented=true}}}

function browser({pathname='/',mode='extra',preventBack=false,smoothFocus=false,scrollThrows=false,compact=true}={}){
 const root=new Events(),document=new Events(),frames=new Map(),microtasks=[],scrolls=[];
 let nextFrame=0,homeCalls=0,hero=null,pendingFocusScroll=smoothFocus?193:null;
 const location={href:'capacitor://localhost'+pathname+'?lang=en'};
 Object.defineProperty(location,'pathname',{get:()=>new URL(location.href).pathname});
 location.assign=value=>{location.href=new URL(value,location.href).href};
 document.readyState='loading';
 document.body={dataset:{nativeScreen:mode==='home'?'home':'game'}};
 document.getElementById=()=>null;
 document.querySelector=selector=>selector==='#app > .lobby-hero'?hero:null;
 Object.assign(root,{
  window:root,document,location,URL,navigator:{onLine:true},
  sessionStorage:{getItem:()=>null},
  scrollY:34,scrollX:0,
  requestAnimationFrame(callback){const id=++nextFrame;frames.set(id,callback);return id},
  cancelAnimationFrame(id){frames.delete(id)},
  queueMicrotask(callback){microtasks.push(callback)},
  scrollTo(options){
   scrolls.push({top:options.top,left:options.left,behavior:options.behavior});
   if(scrollThrows)throw new TypeError('unit-only browser scroll rejection');
   // CSSOM's instant request interrupts a prior programmatic smooth scroll.
   // This is a browser contract model, not evidence of a WebKit rendering pass.
   if(options.behavior==='instant')pendingFocusScroll=null;
   root.scrollY=options.top;root.scrollX=options.left;
  },
  __renderHome(){
   homeCalls++;hero={dataset:{}};
   const rebuilt=hero;
   // Actual home() writes #app synchronously. Its already-registered shell
   // observer therefore queues this delivery before the caller's next microtask.
   microtasks.push(()=>{
    if(compact){rebuilt.dataset.nativeCompact='true';document.body.dataset.nativeScreen='home';}
   });
  }
 });
 if(preventBack)root.addEventListener('vq:native-back',value=>{
  value.preventDefault();root.scrollY=34; // Existing More handler focuses its summary.
 });
 const context=vm.createContext(root);
 vm.runInContext(`let mode=${JSON.stringify(mode)};function home(){mode='home';__renderHome()}`,context);
 vm.runInContext(source,context);
 return {
  root,document,scrolls,
  back(){const value=event('vq:native-back');root.dispatchEvent(value);return value},
  input(type){root.dispatchEvent(event(type))},
  setMode(value){vm.runInContext(`mode=${JSON.stringify(value)}`,context)},
  navigate(pathname){location.href='capacitor://localhost'+pathname+'?lang=en'},
  replaceHero(){hero={dataset:{nativeCompact:'true'}}},
  microtask(){microtasks.shift()?.()},
  checkpoint(){let budget=20;while(microtasks.length&&budget-->0)microtasks.shift()();assert.equal(microtasks.length,0)},
  advanceFocusScroll(){if(pendingFocusScroll!==null)root.scrollY=pendingFocusScroll},
  pending:()=>microtasks.length+frames.size,
  framesRequested:()=>nextFrame,
  state:()=>root.VQNative.navigationDiagnostics(),
  homeCalls:()=>homeCalls
 };
}

test('real iOS runtime returns a scrolled game home to top after compaction without animation frames',()=>{
 for(const pathname of ['/','/index.html']){
  const app=browser({pathname}),back=app.back();
  assert.equal(back.defaultPrevented,true);assert.equal(app.homeCalls(),1);
  assert.equal(app.root.scrollY,34);assert.equal(app.scrolls.length,0);
  app.microtask(); // Deliver the actual shell's earlier mutation notification.
  assert.equal(app.scrolls.length,0);
  app.checkpoint();
  assert.equal(app.document.body.dataset.nativeScreen,'home');
  assert.equal(app.root.scrollY,0);
  assert.deepEqual(app.scrolls,[{top:0,left:0,behavior:'instant'}]);
  assert.equal(app.framesRequested(),0);
  assert.equal(app.state().stage,'reset_returned');
  assert.equal(app.state().microtask_completed,true);
  assert.equal(app.pending(),0);
 }
});

test('a More-back already handled by the shell keeps its focused summary scroll',()=>{
 const app=browser({mode:'home',preventBack:true}),back=app.back();
 assert.equal(back.defaultPrevented,true);assert.equal(app.homeCalls(),0);
 app.checkpoint();
 assert.equal(app.root.scrollY,34);assert.deepEqual(app.scrolls,[]);assert.equal(app.pending(),0);
 assert.equal(app.state().stage,'skipped_prevented');
});

test('non-home routes are not consumed even if game globals exist',()=>{
 for(const pathname of ['/plans.html','/member-login.html','/premium-library.html','/nested/index.html']){
  const app=browser({pathname}),back=app.back();
  assert.equal(back.defaultPrevented,false,pathname);assert.equal(app.homeCalls(),0);
  app.checkpoint();assert.deepEqual(app.scrolls,[]);assert.equal(app.state().stage,'skipped_route');
 }
});

test('Back on an existing homepage does not reset ordinary user scrolling',()=>{
 const app=browser({mode:'home'});app.root.scrollY=180;
 assert.equal(app.back().defaultPrevented,false);
 app.input('wheel');app.checkpoint();
 assert.equal(app.homeCalls(),0);assert.equal(app.root.scrollY,180);assert.deepEqual(app.scrolls,[]);
 assert.equal(app.state().stage,'skipped_mode');
});

test('new user input cancels the pending transition reset',()=>{
 for(const type of ['wheel','touchmove','pointerdown','keydown']){
  const app=browser();app.back();app.microtask();
  app.root.scrollY=160;app.input(type);app.checkpoint();
  assert.equal(app.root.scrollY,160,type);assert.deepEqual(app.scrolls,[]);
  assert.equal(app.pending(),0);assert.equal(app.root.count(type),0);
  assert.equal(app.state().stage,'cancelled');assert.equal(app.state().action,type);
 }
});

test('completed return-home reset never installs a global scroll correction',()=>{
 const app=browser();app.back();app.checkpoint();
 assert.equal(app.scrolls.length,1);
 app.root.scrollY=220;app.input('wheel');app.input('scroll');app.checkpoint();
 assert.equal(app.root.scrollY,220);assert.equal(app.scrolls.length,1);
 assert.equal(app.state().scroll_after_request,0);assert.equal(app.state().scroll_y,220);
 for(const type of ['wheel','touchmove','pointerdown','keydown','pagehide'])assert.equal(app.root.count(type),0);
});

test('a new route, game, hero or page exit prevents a stale home reset',()=>{
 for(const change of [app=>app.navigate('/plans.html'),app=>app.setMode('quiz'),app=>app.replaceHero(),app=>app.input('pagehide')]){
  const app=browser();app.back();app.microtask();
  app.root.scrollY=90;change(app);app.checkpoint();
  assert.equal(app.root.scrollY,90);assert.deepEqual(app.scrolls,[]);assert.equal(app.pending(),0);
 }
});

test('one navigation request interrupts modeled smooth focus scrolling and absent compaction cannot reset',()=>{
 const app=browser({smoothFocus:true});app.back();app.checkpoint();app.advanceFocusScroll();
 assert.equal(app.root.scrollY,0);assert.equal(app.scrolls.length,1);
 const more=browser({mode:'home',preventBack:true,smoothFocus:true});more.back();more.checkpoint();more.advanceFocusScroll();
 assert.equal(more.root.scrollY,193);assert.deepEqual(more.scrolls,[]);
 const missing=browser({compact:false});missing.back();missing.checkpoint();
 assert.deepEqual(missing.scrolls,[]);assert.equal(missing.state().stage,'guard_changed');
 assert.equal(missing.state().requested_scroll_y,null);
});

test('a superseding Back cancels the prior reset without repeating navigation',()=>{
 const app=browser();app.back();app.back();app.checkpoint();
 assert.equal(app.homeCalls(),1);assert.deepEqual(app.scrolls,[]);
 assert.equal(app.state().attempt,2);assert.equal(app.state().stage,'skipped_mode');
 for(const type of ['wheel','touchmove','pointerdown','keydown','pagehide'])assert.equal(app.root.count(type),0);
});

test('read-only primitive diagnostics record scroll rejection and later drift without claiming acceptance',()=>{
 const app=browser({scrollThrows:true});app.back();app.checkpoint();
 const state=app.state();
 assert.equal(state.schema_version,1);assert.equal(state.stage,'scroll_failed');assert.equal(state.mode_at_attempt,'extra');
 assert.equal(state.requested_scroll_y,0);assert.equal(state.scroll_before_request,34);assert.equal(state.scroll_after_request,null);
 assert.equal(state.microtask_completed,true);assert.equal(app.scrolls.length,1);assert.equal(app.pending(),0);
 assert.equal(Object.isFrozen(state),true);assert.throws(()=>{state.stage='reset_returned'},TypeError);
 assert.equal(app.state().stage,'scroll_failed');assert.equal(app.root.VQNative.controller,null);
 assert.equal('passed' in state,false);assert.equal('final_acceptance' in state,false);
 assert.equal(JSON.stringify(state).includes('unit-only browser scroll rejection'),false);
 app.setMode('private-value-must-not-leak');app.root.scrollY=Number.NaN;
 assert.equal(app.state().mode,'other');assert.equal(app.state().scroll_y,null);
 assert.equal(JSON.stringify(app.state()).includes('private-value'),false);
 for(const type of ['wheel','touchmove','pointerdown','keydown','pagehide'])assert.equal(app.root.count(type),0);
});
