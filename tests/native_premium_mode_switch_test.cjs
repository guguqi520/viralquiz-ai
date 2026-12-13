'use strict';
// Synthetic questions, membership and Android age signals only. These execute
// the actual web client and its Android adapter; no account or payment is used.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const web=fs.readFileSync(path.join(root,'premium-library.js'),'utf8');
const android=execFileSync('python',['-c',"from pathlib import Path; from mobile.adapt_age_signals import premium; print(premium(Path('premium-library.js').read_text()))"],{cwd:root,encoding:'utf8'});
const settle=async()=>{for(let i=0;i<100;i++)await Promise.resolve();};
function fixture({source=web,mode='challenge',hold=[],locale='en'}={}){
 const elements=new Map(),events=new Map(),intervals=new Map(),calls=[],pending=[],reports=[];
 let clockId=0,allowed=true,revision=1,primed=false,deny=false;
 const held=new Set(hold),fire=(name,value={})=>{for(const fn of events.get(name)||[])fn(value);};
 function node(tag='div'){
  const classes=new Set(),attrs=new Map();return {tag,children:[],textContent:'',disabled:false,dataset:{},
   classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k)},
   setAttribute:(k,v)=>attrs.set(k,String(v)),getAttribute:k=>attrs.get(k),
   replaceChildren(...v){this.children=v;this.textContent='';},append(...v){this.children.push(...v);},prepend(...v){this.children.unshift(...v);},
   click(){if(!this.disabled)this.onclick?.();},
   querySelectorAll(s){return this.children.flatMap(n=>[...((s==='button.option'?n.tag==='button'&&n.className==='option':n.tag===s)?[n]:[]),...n.querySelectorAll(s)]);},
   querySelector(s){return this.querySelectorAll(s)[0]||null;}};
 }
 const byId=id=>{if(!elements.has(id))elements.set(id,node());return elements.get(id);};
 const ageError=()=>Object.assign(Error('native_age_required'),{nativeAge:true});
 const box={URL,URLSearchParams,Intl,AbortController,console,location:new URL('https://localhost/premium-library.html?mode='+mode+'&lang='+locale),navigator:{language:locale},
  document:{documentElement:{dataset:{}},getElementById:byId,createElement:node,querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}},
  localStorage:{getItem:()=>null,setItem(){}},sessionStorage:{getItem:()=>JSON.stringify({token:'synthetic.jwt.signature'})},
  setTimeout:()=>1,clearTimeout(){},setInterval:fn=>{const id=++clockId;intervals.set(id,fn);return id;},clearInterval:id=>intervals.delete(id),
  addEventListener:(name,fn)=>{if(!events.has(name))events.set(name,[]);events.get(name).push(fn);},
  VQPlayer:{require:()=>true,begin(){},answer:(...args)=>reports.push(args),end(){}},
  fetch:async(url,options)=>{
   const body=JSON.parse(options.body);calls.push(body);
   if(held.has(body.action))await new Promise(resolve=>pending.push({action:body.action,resolve}));
   if(deny)return {ok:false,status:403,json:async()=>({ok:false,reason:'membership_not_available'})};
   const question={question_en:'Synthetic puzzle',question_zh:'测试题目',options_en:['A','B','C','D'],options_zh:['甲','乙','丙','丁'],hints_en:['First hint','Second hint'],hints_zh:['提示一','提示二']};
   if(!['en','zh-CN'].includes(locale))Object.assign(question,{locale,question:locale+' puzzle',options:['A','B','C','D'],hints:[locale+' hint']});
   const data=body.action==='list'?{ok:true,locale,question_ids:['gq-synthetic-1','gq-synthetic-2']}:
    body.action==='get'?{ok:true,question}:{ok:true,is_correct:true,locale,explanation:locale+' explanation',explanation_en:'Synthetic explanation',explanation_zh:'测试解析'};
   return {ok:true,status:200,json:async()=>data};
  }};
 if(source===android){
  box.VQNativeSession={ready:Promise.resolve(),identityScope:1,read:()=>({token:'synthetic.jwt.signature'})};
  box.VQNativeAge={enabled:true,allowed:()=>allowed,error:ageError,show(){},message:key=>key,require:()=>allowed,
   guard:async()=>{if(!allowed)throw ageError();if(!primed){primed=true;Promise.resolve().then(()=>fire('vq:native-age-state'));}return revision;},
   assertCurrent:r=>{if(!allowed||r!==revision)throw ageError();}};
 }
 box.window=box;vm.createContext(box);
 for(const file of ['i18n.js','i18n-core.js','i18n-pages.js','premium-learning-copy.js','premium-adaptive-clock.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),box);
 vm.runInContext(source,box);
 return {box,byId,calls,intervals,reports,fire,pending,
  release(action){held.delete(action);for(const p of pending.filter(p=>p.action===action))p.resolve();},
  tick(n=1){for(let i=0;i<n;i++)for(const fn of [...intervals.values()])fn();},
  restrict(){allowed=false;revision++;fire('vq:native-age-state');},allow(){allowed=true;revision++;fire('vq:native-age-state');},deny(){deny=true;}};
}
const text=n=>n.textContent+n.children.map(text).join(' '),options=f=>f.byId('question').querySelectorAll('button.option');
const choose=(f,mode)=>f.byId('mode-'+mode).click(),timer=f=>f.byId('question').children[0].textContent;
for(const [platform,source] of [['web',web],['android',android]]){
 test(platform+': repeated mode switches keep the question, hints, score and remaining timer without extra requests',async()=>{
  const f=fixture({source});await settle();assert.equal(f.intervals.size,1);f.tick(3);
  const remaining=timer(f),question=options(f)[0],progress=text(f.byId('progress')),oldTick=[...f.intervals.values()][0];
  f.byId('hints').querySelector('button').click();const hints=text(f.byId('hints')),count=f.calls.length;
  assert.equal(f.byId('mode-learn').disabled,false,'Learn must be actionable during a round');
  choose(f,'learn');choose(f,'learn');assert.equal(f.intervals.size,0);assert.equal(timer(f),'No countdown');
  assert.equal(f.byId('mode-learn').getAttribute('aria-pressed'),'true');oldTick();
  choose(f,'challenge');choose(f,'challenge');assert.equal(f.intervals.size,1);assert.equal(timer(f),remaining);
  const currentTimer=timer(f);oldTick();assert.equal(timer(f),currentTimer,'A cleared interval cannot tick after resuming');
  for(let i=0;i<8;i++){choose(f,'learn');choose(f,'challenge');assert.equal(f.intervals.size,1);}
  assert.equal(timer(f),remaining);assert.equal(options(f)[0],question);assert.equal(f.calls.length,count);
  assert.equal(text(f.byId('hints')),hints);assert.match(text(f.byId('progress')),/Score 0/);assert.match(progress,/Score 0/);
  f.tick();assert.notEqual(timer(f),remaining,'Only an actual countdown tick consumes remaining time');
 });
 test(platform+': last choice wins during list/get loading and an untimed first question can start its clock',async()=>{
  const f=fixture({source,hold:['list','get']});await settle();choose(f,'learn');choose(f,'challenge');choose(f,'learn');
  f.release('list');await settle();choose(f,'challenge');choose(f,'learn');f.release('get');await settle();
  assert.equal(f.byId('mode-learn').getAttribute('aria-pressed'),'true');assert.equal(f.intervals.size,0);assert.equal(timer(f),'No countdown');
  choose(f,'challenge');assert.equal(f.intervals.size,1);assert.match(timer(f),/45/);
  assert.deepEqual(f.calls.map(c=>c.action),['list','get']);
 });
 test(platform+': mode changes during and after grading preserve the answer and only affect the next question',async()=>{
  const f=fixture({source,hold:['answer']});await settle();options(f)[0].click();await settle();choose(f,'learn');choose(f,'challenge');choose(f,'learn');
  assert.equal(f.intervals.size,0);assert.ok(options(f).every(b=>b.disabled));f.release('answer');await settle();
  assert.equal(f.reports.length,1);assert.match(text(f.byId('progress')),/Score 1/);assert.equal(f.intervals.size,0);
  const feedback=text(f.byId('feedback'));choose(f,'challenge');choose(f,'learn');
  assert.equal(text(f.byId('feedback')),feedback);assert.ok(options(f).every(b=>b.disabled));assert.equal(f.intervals.size,0);
  f.byId('feedback').querySelector('button').click();await settle();assert.equal(f.intervals.size,0);assert.match(text(f.byId('progress')),/Score 1/);
  choose(f,'challenge');assert.equal(f.intervals.size,1);assert.match(timer(f),/35/,'Grading retains the mode in which the answer was submitted');
  assert.equal(f.calls.filter(c=>c.action==='answer').length,1);
 });
 test(platform+': timeout stays answered through switches, and navigation or server denial cannot restore play',async()=>{
  const f=fixture({source});await settle();f.tick(60);assert.equal(f.reports.length,1);assert.equal(f.reports[0][1],true);
  choose(f,'learn');choose(f,'challenge');assert.equal(f.intervals.size,0);assert.ok(options(f).every(b=>b.disabled));
  f.fire('pagehide');choose(f,'learn');choose(f,'challenge');assert.equal(f.byId('question').children.length,0);assert.equal(f.intervals.size,0);
  const denied=fixture({source,mode:'learn'});await settle();denied.deny();options(denied)[0].click();await settle();
  choose(denied,'challenge');assert.equal(denied.byId('question').children.length,0);assert.equal(denied.intervals.size,0);
 });
}
test('Android: selecting a mode does not bypass an expired age decision or consume time while restricted',async()=>{
 const f=fixture({source:android});await settle();f.tick(4);const remaining=timer(f);f.restrict();assert.equal(f.intervals.size,0);
 choose(f,'learn');choose(f,'challenge');assert.equal(f.intervals.size,0);assert.equal(timer(f),remaining);
 const count=f.calls.length;f.tick(20);assert.equal(f.calls.length,count);f.allow();await settle();
 assert.equal(f.intervals.size,1);assert.equal(timer(f),remaining);f.tick();assert.notEqual(timer(f),remaining);
});
test('mode labels and retained-answer feedback exist in all seven locales',async()=>{
 for(const locale of ['en','zh-CN','es','pt-BR','ja','de','fr']){
  const f=fixture({locale});await settle();choose(f,'learn');assert.equal(f.byId('mode-learn').getAttribute('aria-pressed'),'true');
  choose(f,'challenge');assert.equal(f.byId('mode-challenge').getAttribute('aria-pressed'),'true');
  options(f)[0].click();await settle();choose(f,'learn');assert.ok(f.byId('mode-help').textContent.trim());
  assert.equal(f.box.VQLocale.getMissing().length,0);
 }
});
