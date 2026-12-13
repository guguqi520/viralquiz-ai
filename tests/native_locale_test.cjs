'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ROOT=path.join(__dirname,'..'),adapter=fs.readFileSync(path.join(ROOT,'mobile/native/web/native-locale.js'),'utf8');
const core=fs.readFileSync(path.join(ROOT,'i18n.js'),'utf8');
function fixture({href='https://localhost/index.html',raw='["zh-Hant-TW","fr-FR"]',ios=false,throwHost=false,storage=new Map()}={}){
 const listeners=new Map(),documentListeners=new Map(),events=[],calls=[];
 const document={readyState:'loading',visibilityState:'visible',documentElement:{dataset:{}},
  addEventListener:(name,fn)=>{const rows=documentListeners.get(name)||[];rows.push(fn);documentListeners.set(name,rows);}};
 const box={URL,Intl,Promise,document,location:{href,origin:new URL(href).origin,pathname:new URL(href).pathname,assign:()=>{throw Error('refresh must not navigate');}},navigator:{languages:['en-US'],language:'en-US'},
  VQNewLocales:{ready:['zh-TW','id','ko']},
  localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>{calls.push(['set',key,value]);storage.set(key,value)},removeItem:key=>{calls.push(['remove',key]);storage.delete(key)}},
  CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail;}},
  addEventListener:(name,fn)=>{const rows=listeners.get(name)||[];rows.push(fn);listeners.set(name,rows);},
  dispatchEvent:event=>{events.push(event);for(const fn of listeners.get(event.type)||[])fn(event);}};
 if(ios)box.__VQ_NATIVE_LANGUAGES__=raw;else box.VQNativeLocaleHost={getLanguages:()=>{if(throwHost)throw Error('host unavailable');return raw;}};
 box.window=box;const context=vm.createContext(box);vm.runInContext(adapter,context);
 return {box,events,calls,storage,core:()=>vm.runInContext(core,context),change:value=>{raw=value;if(ios)box.__VQ_NATIVE_LANGUAGES__=value;},visible:()=>{for(const fn of documentListeners.get('visibilitychange')||[])fn();},context};
}
const plain=value=>JSON.parse(JSON.stringify(value));

test('synchronous native snapshot determines first screen before the shared locale core',()=>{
 const f=fixture();f.core();assert.equal(f.box.VQLocale.get(),'zh-TW');assert.equal(f.box.document.documentElement.lang,'zh-TW');
 assert.deepEqual(plain(f.box.VQLocale.getPreference()),{mode:'system',locale:null});assert.deepEqual(f.calls,[]);
 const copy=f.box.VQNativeLocale.getLanguages();copy[0]='en';assert.equal(f.box.VQNativeLocale.getLanguages()[0],'zh-Hant-TW');
 assert.equal(Object.isFrozen(f.box.VQNativeLocale),true);
});
test('iOS document-start array is available synchronously and supports ordered fallback',async()=>{
 const f=fixture({href:'capacitor://localhost/index.html',ios:true,raw:['nl-NL','ko-KR']});f.core();
 assert.equal(f.box.VQLocale.get(),'ko');assert.deepEqual(plain(await f.box.VQNativeLocale.ready),['nl-NL','ko-KR']);
});
test('resume updates only the native snapshot, leaving the active round and preference unchanged',async()=>{
 const f=fixture({raw:'["ja-JP"]'});f.core();f.box.activeQuestion={id:'synthetic-question',answer:null};
 f.change('["de-DE"]');f.box.dispatchEvent({type:'vq:native-locale-snapshot'});
 assert.deepEqual(plain(f.box.VQNativeLocale.getLanguages()),['de-DE']);assert.equal(f.box.VQLocale.get(),'ja');
 assert.deepEqual(f.box.activeQuestion,{id:'synthetic-question',answer:null});assert.deepEqual(f.calls,[]);
 const changed=f.events.filter(event=>event.type==='vq:native-locale-changed');assert.equal(changed.length,1);
 changed[0].detail.languages[0]='fr';assert.equal(f.box.VQNativeLocale.getLanguages()[0],'de-DE');
 await f.box.VQNativeLocale.refresh();assert.equal(f.events.filter(event=>event.type==='vq:native-locale-changed').length,1);
 const next=fixture({raw:'["de-DE"]',storage:f.storage});next.core();assert.equal(next.box.VQLocale.get(),'de');
});
test('manual and legacy choices survive new native pages; Follow system clears the manual pin',()=>{
 for(const storage of [new Map([['vq.locale.mode','manual'],['vq.locale','fr']]),new Map([['vq.locale','fr']])]){
  const f=fixture({storage});f.core();assert.equal(f.box.VQLocale.get(),'fr');assert.equal(f.box.VQLocale.getPreference().mode,'manual');
  f.change('["ko-KR"]');f.visible();assert.equal(f.box.VQLocale.get(),'fr');
  f.box.VQLocale.set('system',{reload:false});assert.equal(f.box.VQLocale.get(),'ko');
  assert.equal(storage.has('vq.locale'),false);assert.equal(storage.get('vq.locale.mode'),'system');
 }
});
test('invalid, oversized and unavailable host data falls back to navigator without side effects',()=>{
 const invalid=['{','["en",1]',JSON.stringify(Array(33).fill('en')),JSON.stringify(['a'.repeat(65)]),'x'.repeat(4097),'["<script>"]','null','{"languages":["ja"]}'];
 for(const raw of invalid){const f=fixture({raw});f.core();assert.deepEqual(plain(f.box.VQNativeLocale.getLanguages()),[]);assert.equal(f.box.VQLocale.get(),'en');assert.deepEqual(f.calls,[]);}
 const absent=fixture({throwHost:true});absent.core();assert.equal(absent.box.VQLocale.get(),'en');
 const dedupe=fixture({raw:'["en-US","EN_us","ja-JP"]'});assert.deepEqual(plain(dedupe.box.VQNativeLocale.getLanguages()),['en-US','ja-JP']);
});
test('native bootstrap does not install on website, port, credential or foreign custom origins',()=>{
 for(const href of ['https://playviralquiz.com/','https://localhost:444/','https://user@localhost/','capacitor://elsewhere/','capacitor://localhost:444/','http://localhost/','file:///index.html']){
  const f=fixture({href});assert.equal(f.box.VQNativeLocale,undefined,href);
 }
});
for(const [name,runtime,href] of [
 ['Android','mobile/native/web/native-runtime.js','https://localhost/index.html'],
 ['iOS','mobile/native/ios/preview-runtime.js','capacitor://localhost/index.html']]){
 test(name+' actual native click handler preserves fixed daily-session lang while generic links follow system',()=>{
  const f=fixture({href});f.core();const listeners=[];
  f.box.document.addEventListener=(type,fn)=>{if(type==='click')listeners.push(fn);};
  f.box.document.getElementById=()=>null;f.box.removeEventListener=()=>{};f.box.sessionStorage={getItem:()=>null};
  f.box.setInterval=()=>0;f.box.setTimeout=setTimeout;f.box.clearTimeout=clearTimeout;f.box.AbortController=AbortController;
  vm.runInContext(fs.readFileSync(path.join(ROOT,runtime),'utf8'),f.context);
  assert.equal(listeners.length,1);
  for(const fixed of [false,true]){
   const anchor={href:new URL('daily-journey.html?lang=fr&session=synthetic',href).href,hasAttribute:key=>key==='data-locale-fixed'&&fixed,removeAttribute:()=>{}};
   listeners[0]({target:{closest:()=>anchor},preventDefault:()=>{throw Error('must remain a local route');},stopImmediatePropagation:()=>{}});
   const target=new URL(anchor.href,href);assert.equal(target.pathname,'/daily-journey.html');assert.equal(target.searchParams.get('lang'),fixed?'fr':'system');
   assert.equal(target.searchParams.get('session'),'synthetic');assert.equal(target.protocol,new URL(href).protocol);
  }
 });
}
