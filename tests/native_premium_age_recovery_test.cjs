'use strict';
// The Premium answer RPC is a read-only grade lookup, not training.items' saved
// answer action. These synthetic tests do not use real questions or accounts.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const source=execFileSync('python',['-c',"from pathlib import Path; from mobile.adapt_age_signals import premium; print(premium(Path('premium-library.js').read_text()))"],{cwd:root,encoding:'utf8'});
const tick=async()=>{for(let i=0;i<100;i++)await Promise.resolve();};
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
function fixture(){
 const elements=new Map(),events=new Map(),calls=[],reported=[],held=[],intervals=new Map();let allowed=true,revision=1,scope=1,primed=false,holdAnswer=true,clockId=0;
 const fire=(name,value={})=>{for(const f of events.get(name)||[])f(value);};
 function node(tag='div'){
  const classes=new Set(),attrs=new Map();return {tag,children:[],textContent:'',dataset:{},disabled:false,
   classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k)},
   setAttribute:(k,v)=>attrs.set(k,String(v)),getAttribute:k=>attrs.get(k),
   replaceChildren(...v){this.children=v;this.textContent='';},append(...v){this.children.push(...v);},prepend(...v){this.children.unshift(...v);},
   click(){if(!this.disabled)return this.onclick?.();},
   querySelectorAll(selector){return this.children.flatMap(n=>[...((selector==='button.option'?n.tag==='button'&&n.className==='option':n.tag===selector)?[n]:[]),...n.querySelectorAll(selector)]);},
   querySelector(selector){return this.querySelectorAll(selector)[0]||null;}};
 }
 const byId=id=>{if(!elements.has(id))elements.set(id,node());return elements.get(id);};
 const ageError=()=>Object.assign(Error('native_age_required'),{nativeAge:true});
 const box={URL,URLSearchParams,Intl,AbortController,console,location:new URL('https://localhost/premium-library.html?mode=challenge'),navigator:{language:'en'},
  document:{documentElement:{dataset:{}},getElementById:byId,createElement:node,querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}},
  localStorage:{getItem:()=>null,setItem(){}},sessionStorage:{getItem:()=>null},
  setTimeout:()=>1,clearTimeout(){},setInterval:f=>{const id=++clockId;intervals.set(id,f);return id;},clearInterval:id=>intervals.delete(id),
  addEventListener:(k,f)=>{if(!events.has(k))events.set(k,[]);events.get(k).push(f);},
  VQNativeSession:{ready:Promise.resolve(),get identityScope(){return scope;},read:()=>({token:'synthetic.jwt.signature',refresh:'synthetic-refresh'})},
  VQNativeAge:{enabled:true,allowed:()=>allowed,error:ageError,show(){},message:k=>k,
   require:()=>allowed,guard:async()=>{if(!allowed)throw ageError();if(!primed){primed=true;Promise.resolve().then(()=>fire('vq:native-age-state'));}return revision;},
   assertCurrent:r=>{if(!allowed||r!==revision)throw ageError();}},
  VQPlayer:{require:()=>true,begin(){},answer:(...v)=>reported.push(v),end(){}},
  fetch:async(url,options)=>{
   const body=JSON.parse(options.body);calls.push(body);
   if(body.action==='answer'&&holdAnswer){const wait=deferred();held.push(wait);await wait.promise;}
   const data=body.action==='list'?{ok:true,locale:'en',question_ids:['gq-synthetic-0','gq-synthetic-1']}:
    body.action==='get'?{ok:true,question:{question_en:'Synthetic question',question_zh:'测试',options_en:['A','B','C','D'],options_zh:['甲','乙','丙','丁']}}:
    {ok:true,is_correct:body.selected_index===0,explanation_en:'Synthetic grade',explanation_zh:'测试解析'};
   return {ok:true,status:200,json:async()=>data};
  }};
 box.window=box;vm.createContext(box);
 for(const file of ['i18n.js','i18n-core.js','i18n-pages.js','premium-learning-copy.js','premium-adaptive-clock.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),box);
 vm.runInContext(source,box);
 return {box,calls,reported,held,intervals,byId,fire,release(){holdAnswer=false;held.shift()?.resolve();},
  restrict(){allowed=false;revision++;fire('vq:native-age-state');},allow(){allowed=true;revision++;fire('vq:native-age-state');},switchAccount(){scope++;allowed=false;revision++;fire('vq:native-age-state');}};
}
const text=n=>n.textContent+n.children.map(text).join(' '),options=f=>f.byId('question').querySelectorAll('button.option');
for(const chosen of [0,1])test('a discarded grade locks original choice '+chosen+' until explicit same-choice recovery, with one score and report',async()=>{
 const f=fixture();await tick();assert.equal(options(f).length,4);
 const original=options(f)[chosen],other=options(f)[chosen===0?1:0];original.onclick();await tick();assert.equal(f.held.length,1);
 f.restrict();f.release();await tick();
 assert.equal(f.reported.length,0);assert.ok(options(f).every(b=>b.disabled));assert.match(text(f.byId('feedback')),/answerPaused/);
 f.byId('mode-learn').click();assert.equal(f.intervals.size,0,'Changing mode never reopens an interrupted answer');
 other.onclick();await tick();assert.equal(f.calls.filter(x=>x.action==='answer').length,1,'A different answer stays locked');
 const retry=f.byId('feedback').querySelector('button');assert.equal(retry.textContent,'retryAnswer');retry.onclick();await tick();assert.equal(f.calls.filter(x=>x.action==='answer').length,1,'No grade read while age restricted');
 f.allow();await tick();assert.equal(f.calls.filter(x=>x.action==='answer').length,1,'Age success alone never resubmits the answer');assert.equal(f.intervals.size,0,'Pending answer does not resume a timeout');
 retry.onclick();retry.onclick();await tick();
 assert.deepEqual(f.calls.filter(x=>x.action==='answer').map(x=>x.selected_index),[chosen,chosen]);assert.equal(f.reported.length,1);
 assert.match(text(f.byId('progress')),new RegExp('Score '+(chosen===0?1:0)));
 retry.onclick();other.onclick();await tick();assert.equal(f.calls.filter(x=>x.action==='answer').length,2);assert.equal(f.reported.length,1);
 f.byId('feedback').querySelector('button').click();await tick();
 assert.equal(f.intervals.size,0,'The next question follows the selected Learn mode');
 f.byId('mode-challenge').click();
 assert.match(f.byId('question').children[0].textContent,new RegExp(chosen===0?'35':'55'),'Same-choice recovery keeps the original timed answer context');
});
test('account replacement prevents the old selected answer from being queried or scored for the new identity',async()=>{
 const f=fixture();await tick();options(f)[0].onclick();await tick();f.switchAccount();f.release();await tick();
 const retry=f.byId('feedback').querySelector('button');f.allow();await tick();retry.onclick();await tick();
 assert.equal(f.calls.filter(x=>x.action==='answer').length,1);assert.equal(f.reported.length,0);assert.equal(f.byId('question').children.length,0);assert.equal(f.byId('message').textContent,'answerSessionChanged');
});
test('leaving the round suppresses both a delayed grade and its recovery button',async()=>{
 const f=fixture();await tick();options(f)[0].onclick();await tick();f.fire('pagehide');f.restrict();f.release();await tick();
 assert.equal(f.reported.length,0);assert.equal(f.byId('question').children.length,0);assert.equal(f.byId('feedback').children.length,0);
});
