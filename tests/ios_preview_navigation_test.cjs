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

function browser({pathname='/',mode='extra',preventBack=false}={}){
 const root=new Events(),document=new Events(),frames=new Map(),mutations=[],scrolls=[];
 let nextFrame=0,homeCalls=0,hero=false;
 const location={href:'capacitor://localhost'+pathname+'?lang=en'};
 Object.defineProperty(location,'pathname',{get:()=>new URL(location.href).pathname});
 location.assign=value=>{location.href=new URL(value,location.href).href};
 document.readyState='loading';
 document.body={dataset:{nativeScreen:mode==='home'?'home':'game'}};
 document.getElementById=()=>null;
 document.querySelector=selector=>selector==='#app > .lobby-hero'&&hero?{}:null;
 Object.assign(root,{
  window:root,document,location,URL,navigator:{onLine:true},
  sessionStorage:{getItem:()=>null},
  scrollY:34,scrollX:0,
  requestAnimationFrame(callback){const id=++nextFrame;frames.set(id,callback);return id},
  cancelAnimationFrame(id){frames.delete(id)},
  scrollTo(options){
   scrolls.push({top:options.top,left:options.left,behavior:options.behavior});
   root.scrollY=options.top;root.scrollX=options.left;
  },
  __renderHome(){
   homeCalls++;hero=true;
   // The real shared native shell compacts the rebuilt #app in a MutationObserver.
   // Delaying this callback lets the test expose a reset performed too early.
   mutations.push(()=>{document.body.dataset.nativeScreen='home';root.scrollY=34});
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
  frame(){const pending=[...frames.values()];frames.clear();for(const callback of pending)callback()},
  rebuild(){for(const callback of mutations.splice(0))callback()},
  pending:()=>frames.size,
  homeCalls:()=>homeCalls
 };
}

test('real iOS runtime returns a scrolled game home to top after the native shell rebuild',()=>{
 for(const pathname of ['/','/index.html']){
  const app=browser({pathname}),back=app.back();
  assert.equal(back.defaultPrevented,true);assert.equal(app.homeCalls(),1);
  assert.equal(app.root.scrollY,34);assert.equal(app.scrolls.length,0);
  app.frame(); // The first frame must not compete with the shell's DOM rebuild.
  assert.equal(app.scrolls.length,0);
  app.rebuild();app.frame();
  assert.equal(app.document.body.dataset.nativeScreen,'home');
  assert.equal(app.root.scrollY,0);
  assert.deepEqual(app.scrolls,[{top:0,left:0,behavior:'instant'}]);
  assert.equal(app.pending(),0);
 }
});

test('a More-back already handled by the shell keeps its focused summary scroll',()=>{
 const app=browser({mode:'home',preventBack:true}),back=app.back();
 assert.equal(back.defaultPrevented,true);assert.equal(app.homeCalls(),0);
 app.rebuild();app.frame();app.frame();
 assert.equal(app.root.scrollY,34);assert.deepEqual(app.scrolls,[]);assert.equal(app.pending(),0);
});

test('non-home routes are not consumed even if game globals exist',()=>{
 for(const pathname of ['/plans.html','/member-login.html','/premium-library.html','/nested/index.html']){
  const app=browser({pathname}),back=app.back();
  assert.equal(back.defaultPrevented,false,pathname);assert.equal(app.homeCalls(),0);
  app.frame();app.frame();assert.deepEqual(app.scrolls,[]);
 }
});

test('Back on an existing homepage does not reset ordinary user scrolling',()=>{
 const app=browser({mode:'home'});app.root.scrollY=180;
 assert.equal(app.back().defaultPrevented,false);
 app.input('wheel');app.frame();app.frame();
 assert.equal(app.homeCalls(),0);assert.equal(app.root.scrollY,180);assert.deepEqual(app.scrolls,[]);
});

test('new user input cancels the pending transition reset',()=>{
 for(const type of ['wheel','touchmove','pointerdown','keydown']){
  const app=browser();app.back();app.frame();app.rebuild();
  app.root.scrollY=160;app.input(type);app.frame();
  assert.equal(app.root.scrollY,160,type);assert.deepEqual(app.scrolls,[]);
  assert.equal(app.pending(),0);assert.equal(app.root.count(type),0);
 }
});

test('completed return-home reset never installs a global scroll correction',()=>{
 const app=browser();app.back();app.rebuild();app.frame();app.frame();
 assert.equal(app.scrolls.length,1);
 app.root.scrollY=220;app.input('wheel');app.input('scroll');app.frame();app.frame();
 assert.equal(app.root.scrollY,220);assert.equal(app.scrolls.length,1);
 for(const type of ['wheel','touchmove','pointerdown','keydown','pagehide'])assert.equal(app.root.count(type),0);
});

test('a new route, game, or page exit prevents a stale home reset',()=>{
 for(const change of [app=>app.navigate('/plans.html'),app=>app.setMode('quiz'),app=>app.input('pagehide')]){
  const app=browser();app.back();app.frame();app.rebuild();
  app.root.scrollY=90;change(app);app.frame();
  assert.equal(app.root.scrollY,90);assert.deepEqual(app.scrolls,[]);assert.equal(app.pending(),0);
 }
});
