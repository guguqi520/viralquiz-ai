'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {eventFor,makeRound,datedSets,copy,languages,present}=require('../holiday-challenges.js');
const strings=require('../puzzle-lab-copy.js');
const source=['season-calendar','holiday-challenges'].map(name=>fs.readFileSync(require.resolve('../'+name+'.js'),'utf8')).join('\n');

test('device-local inclusive windows repeat each year with no gaps at midnight',()=>{
 for(const year of [2025,2026,2027,2028]){
  const days=[[11,14,null],[11,15,'christmas'],[11,26,'christmas'],[11,27,'newyear'],[11,31,'newyear'],[0,1,'newyear'],[0,7,'newyear'],[0,8,null],[6,15,null]];
  for(const [month,date,expected] of days){
   assert.equal(eventFor(new Date(year,month,date)),expected);
   assert.equal(eventFor(new Date(year,month,date,23,59,59,999)),expected);
  }
 }
 assert.equal(eventFor(new Date(NaN)),null);
});

test('every prompt has the same interpolation variables across the ten locales',()=>{
 assert.deepEqual(languages.slice().sort(),['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'].sort());
 for(const values of Object.values(copy)){
  assert.equal(values.length,languages.length);
  for(const value of values){
   assert.ok(value.trim());assert.deepEqual((value.match(/\{\w+\}/g)||[]).sort(),(values[0].match(/\{\w+\}/g)||[]).sort());
  }
 }
});

test('generated rounds give unique options, explanations and mathematically correct answers',()=>{
 const numbers=q=>present(q,"en").display.match(/\d+/g).map(Number);
 for(let i=0;i<240;i++){
  const x=makeRound('christmas',Math.random,i%24),y=makeRound('newyear',Math.random,i%24);
  assert.equal(x.length,5);assert.equal(y.length,5);assert.equal(new Set([...x,...y].map(q=>q.key)).size,10);
  for(const q of [...x,...y]){
   assert.equal(new Set(q.options).size,4);assert.ok(q.options.includes(q.answer));
   const {explain}=present(q,'en');assert.ok(explain.replaceAll(' ','').includes(q.answer));
  }
  assert.equal(x[0].answer,x[0].display.split(' ')[(x[0].vars.n-1)%4]);
  assert.equal(x[1].answer,numbers(x[1]).reverse().join(''));
  assert.equal(+x[2].answer,numbers(x[2])[1]-numbers(x[2])[0]/2);
  assert.equal(+x[3].answer,numbers(x[3])[0]-x[3].vars.n*3);
  const {a,b}=x[4].vars;let common=1;while(common%a||common%b)common++;
  assert.equal(+x[4].answer,common);
  assert.equal(+y[0].answer,60-numbers(y[0])[2]);
  assert.equal(+y[1].answer,numbers(y[1])[0]+3*y[1].vars.n);
  assert.equal(+y[2].answer,(numbers(y[2])[0]-1)*y[2].vars.a);
  assert.equal(+y[3].answer,y[3].vars.n*(y[3].vars.n-1)/2);
  assert.equal(y[4].answer,'00:'+String((numbers(y[4])[1]+y[4].vars.n)%60).padStart(2,'0'));
 }
 assert.throws(()=>makeRound('other'),RangeError);
});

// Run the actual controller against a local DOM and synthetic gates. No account or device calls.
class Node {
 constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.className='';this.classList={add:name=>this.className+=' '+name};this.label='';}
 get isConnected(){return this.tag==='main'||!!this.parent?.isConnected;}
 set textContent(value){this.label=String(value);}
 get textContent(){return this.label+this.children.map(node=>node.textContent).join('');}
 contains(node){return node===this||this.children.some(child=>child.contains(node));}
 append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
 after(node){node.parent=this.parent;this.parent.children.splice(this.parent.children.indexOf(this)+1,0,node);}
 remove(){if(this.parent)this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=null;}
 replaceChildren(...nodes){for(const node of [...this.children])node.remove();this.append(...nodes);}
 all(){return [this,...this.children.flatMap(node=>node.all())];}
 querySelector(selector){return this.all().find(node=>node.className.split(' ').includes(selector.slice(1)));}
 setAttribute(){}
 focus(){}
}
function fixture(day=20,locale='en'){
 const app=new Node('main'),events={},calls={begin:[],answer:[],end:[]},pending={},gate={auth:true,age:true};
 const on=(name,fn)=>{events[name]=fn;};
 let now=new Date(2026,11,day),timer;
 class Clock extends Date{constructor(){super(now);}static now(){return +now;}}
 const context={Date:Clock,mode:'home',addEventListener:on,
  document:{documentElement:{dataset:{}},visibilityState:'visible',createElement:tag=>new Node(tag),getElementById:()=>app,addEventListener:on},
  setTimeout(fn){timer=fn;},clearTimeout(){timer=null;},
  Math:Object.assign(Object.create(Math),{random:()=>0.42}),
  VQLocale:{get:()=>locale,message(key,vars){const value=strings[locale][key.split('.')[1]];assert.ok(value);return value.replace(/\{(\w+)\}/g,(_,name)=>String(vars[name]));}},
  VQPlayer:{identityScope:'user1',route:key=>'index.html?quiz='+key,require(fn,route){pending.route=route;pending.auth=fn;return gate.auth;},
   begin(...args){calls.begin.push(args);},answer(ok){calls.answer.push(ok);},end(ok){calls.end.push(ok);}},
  VQNativeSession:{identityScope:1},VQNativeAge:{enabled:true,allowed:()=>gate.age,require(fn){pending.age=fn;return gate.age;}},
  home(){context.mode='home';const hero=new Node('section');hero.className='lobby-hero';app.replaceChildren(hero);events['vq:home']();}
 };
 context.window=context;vm.runInNewContext(source,context);context.home();
 const action=key=>app.all().find(node=>node.dataset.holidayAction===key);
 return {app,context,api:context.VQHoliday,events,calls,pending,gate,action,setDate(value){now=value;timer();}};
}

test('mount is idempotent, switches in place and refuses out-of-season direct starts',()=>{
 const f=fixture(14);f.api.start();assert.equal(f.action('play'),undefined);assert.equal(f.calls.begin.length,0);
 f.setDate(new Date(2026,11,15));f.api.mount();f.api.mount();assert.equal(f.app.children.length,2);
 assert.match(f.app.textContent,/Christmas/);assert.equal(f.context.document.documentElement.dataset.vqSeason,'christmas');assert.equal(f.api.portrait(),'art-fox-gift.webp');
 f.setDate(new Date(2026,11,27));assert.match(f.app.textContent,/New Year/);assert.equal(f.context.document.documentElement.dataset.vqSeason,'newyear');assert.equal(f.api.portrait(),'art-fox-party.webp');assert.equal(f.app.children.length,2);
 f.setDate(new Date(2027,0,8));assert.equal(f.context.document.documentElement.dataset.vqSeason,undefined);assert.equal(f.api.portrait(),'art-fox-star.webp');assert.equal(f.action('play'),undefined);f.api.start();assert.equal(f.calls.begin.length,0);
});

test('account and age gates fail closed and ignore old, detached, duplicate or expired callbacks',()=>{
 const f=fixture();f.gate.auth=false;f.gate.age=false;f.api.start();
 assert.equal(f.pending.route,'index.html?quiz=holiday');assert.equal(f.pending.age,undefined);assert.equal(f.calls.begin.length,0);
 f.gate.auth=true;f.pending.auth();assert.equal(f.calls.begin.length,0);
 const resume=f.pending.age;f.gate.age=true;resume();resume();assert.deepEqual(f.calls.begin,[['logic','home',5]]);
 f.gate.age=false;f.action('answer').onclick();assert.equal(f.calls.answer.length,0);
 f.context.VQNativeSession.identityScope++;f.events['vq:native-session-changed']();f.gate.age=true;f.pending.age();
 assert.equal(f.calls.answer.length,0);assert.deepEqual(f.calls.end,[false]);assert.equal(f.context.mode,'home');
 f.gate.auth=false;f.api.start();f.setDate(new Date(2027,0,8));f.gate.auth=true;f.pending.auth();assert.equal(f.calls.begin.length,1);
 const missing=fixture();delete missing.context.VQPlayer;missing.api.start();assert.ok(missing.app.querySelector('.vh-error'));assert.equal(missing.context.mode,'home');
 const changed=fixture();changed.api.start();changed.context.VQPlayer.identityScope='user2';changed.action('answer').onclick();
 assert.deepEqual(changed.calls.end,[false]);assert.deepEqual(changed.calls.answer,[]);
});

test('each event scores just once per answer, shows feedback, replays and returns in every locale',()=>{
 for(const locale of languages)for(const [day,kind] of [[20,'christmas'],[29,'newyear']]){
  const f=fixture(day,locale);f.action('play').onclick();assert.equal(f.context.mode,'holiday');
  const round=makeRound(kind,()=>0.42,datedSets(kind,new Date(2026,11,day))[0].slot);
  for(const [i,q] of round.entries()){
   const pick=f.app.all().find(n=>n.dataset.holidayAction==='answer'&&((n.textContent===q.answer)===(i!==1)));
   pick.onclick();pick.onclick();assert.ok(f.app.textContent.includes(present(q,locale).explain));assert.equal(f.calls.answer.length,i+1);
   const next=f.action('next');next.onclick();next.onclick();
  }
  assert.equal(f.context.mode,'holidayResult');assert.deepEqual(f.calls.answer,[true,false,true,true,true]);assert.deepEqual(f.calls.end,[true]);
  f.api.relabel();f.action('again').onclick();assert.equal(f.calls.begin.length,2);
  f.action('home').onclick();assert.deepEqual(f.calls.end,[true,false]);assert.equal(f.context.mode,'home');
 }
});

test('retries use the latest answer, old pages and suspended callbacks cannot commit',()=>{
 const f=fixture();f.api.start();f.gate.auth=false;
 const choices=f.app.all().filter(node=>node.dataset.holidayAction==='answer');
 const correct=makeRound('christmas',()=>0.42,datedSets('christmas',new Date(2026,11,20))[0].slot)[0].answer;
 choices.find(node=>node.textContent!==correct).onclick();
 const resume=f.pending.auth;
 choices.find(node=>node.textContent===correct).onclick();
 f.gate.auth=true;resume();assert.deepEqual(f.calls.answer,[true]);
 f.gate.age=false;f.action('next').onclick();
 const advance=f.pending.age;
 f.context.document.visibilityState='hidden';f.events.visibilitychange();
 f.context.document.visibilityState='visible';f.events.visibilitychange();
 f.gate.age=true;advance();assert.ok(f.action('next'));
 f.events.pagehide();advance();assert.deepEqual(f.calls.end,[false]);assert.equal(f.context.mode,'home');
});


test('quantities, intervals and head counts have explicit units, with no icon-count notation',()=>{
 const units={
  en:['gifts','seconds','strikes','people'], 'zh-CN':['件礼物','秒','声','人'], 'zh-TW':['件禮物','秒','聲','人'],
  es:['regalos','segundos','campanadas','personas'], 'pt-BR':['presentes','segundos','badaladas','pessoas'],
  ja:['個','秒','回','人'], de:['Geschenke','Sekunden','Schläge','Personen'],
  fr:['cadeaux','secondes','coups','personnes'], id:['kado','detik','kali','orang'], ko:['개','초','번','명']
 };
 for(const lang of languages)for(const seed of [0,0.2,0.4,0.6,0.8,0.99999]){
  const qs=[...makeRound('christmas',()=>seed),...makeRound('newyear',()=>seed)];
  for(const q of qs){
   const {prompt,display,explain}=present(q,lang);
   for(const v of [prompt,display,explain]){
    assert.ok(v?.trim());assert.doesNotMatch(v,/undefined|null|NaN|[{}]/);
   }
   assert.doesNotMatch(prompt+display,/×|[xX]\s*\d/);
   assert.ok(explain.replaceAll(' ','').includes(q.answer),lang+' '+q.key);
   assert.ok(q.options.every(v=>v.trim()&&!v.includes('×')));
  }
  const [load,seconds,strikes,people]=units[lang];
  for(const [i,unit,value] of [[3,load,qs[3].vars.load],[7,strikes,qs[7].vars.n],[8,people,qs[8].vars.n]]){
   const board=present(qs[i],lang).display;
   assert.ok(board.includes(unit),board);
   assert.deepEqual(board.match(/\d+/g).map(Number),[value]);
  }
  const {a,b}=qs[4].vars;
  const bell=present(qs[4],lang);
  assert.equal(bell.display.split('\n').length,2);
  for(const [i,line] of bell.display.split('\n').entries()){
   assert.ok(line.includes('AB'[i])&&line.includes(seconds),line);
   assert.deepEqual(line.match(/\d+/g).map(Number),[[a,b][i]]);
  }
  const [A,B]=bell.explain.split('\n').map(s=>s.match(/\d+/g).map(Number));
  assert.equal(A.find(t=>B.includes(t)),Number(qs[4].answer));
  assert.equal(+qs[3].answer,qs[3].vars.load-3*qs[3].vars.n);
  assert.equal(+qs[7].answer,(qs[7].vars.n-1)*qs[7].vars.a);
 }
});

test('secondary screens follow local midnight and resume without touching player state',()=>{
 const calendar=fs.readFileSync(require.resolve('../season-calendar.js'),'utf8');
 let now=new Date(2026,11,26,23,59,59,950),timer;
 class LocalClock extends Date {constructor(...args){super(...(args.length?args:[+now]));}}
 const events={},on=(k,v)=>{events[k]=v;};
 const dataset={screen:'daily-journey'},document={documentElement:{dataset},readyState:'interactive',addEventListener:on};
 const window={document,addEventListener:on,clearTimeout(){timer=null;},setTimeout(fn,ms){timer={fn,ms};return 1;}};
 vm.runInNewContext(calendar,{window,Date:LocalClock});
 assert.equal(dataset.vqSeason,'christmas');assert.equal(timer.ms,100);
 now=new Date(2026,11,27,0,0,0,50);timer.fn();assert.equal(dataset.vqSeason,'newyear');
 document.hidden=true;events.visibilitychange();assert.equal(timer,null);
 now=new Date(2027,0,8);document.hidden=false;events.visibilitychange();
 assert.deepEqual(dataset,{screen:'daily-journey'});
 events.pagehide();assert.equal(timer,null);
 events.pageshow();assert.ok(timer);
 for(const page of ['index','free-library','daily-journey','premium-library','premium-curriculum','plans','community']){
  const html=fs.readFileSync(require.resolve('../'+page+'.html'),'utf8');
  const revision=require('node:crypto').createHash('sha256').update(calendar).digest('hex').slice(0,16);
  const scripts=html.match(/src="season-calendar\.js[^"]*"/g)||[];
  assert.equal(scripts.length,1,page);
  assert.ok(['src="season-calendar.js"','src="season-calendar.js?v=vq-'+revision+'"'].includes(scripts[0]),page);
  assert.match(html,/visual-system\.css/);
 }
});

test('trim is served from this origin even when Premium disallows inline image data',()=>{
 const css=fs.readFileSync(require.resolve('../visual-system.css'),'utf8');
 const worker=fs.readFileSync(require.resolve('../service-worker.js'),'utf8');
 const art=[...css.matchAll(/--winter-(?:pin|ribbon): url\("([^"]+)"\)/g)].map(m=>m[1]);
 assert.equal(new Set(art).size,4);
 for(const name of art){
  assert.match(name,/^holiday-[a-z]+\.svg$/);
  assert.match(fs.readFileSync(require.resolve('../'+name),'utf8'),/^<svg /);
  assert.ok(worker.includes('"/'+name+'"'));
 }
});

test('all 12 dates include two disjoint sets per event, even after translating and reshuffling',()=>{
 for(const kind of ['christmas','newyear'])for(const year of [2026,2027,2028]){
  const seen=new Set(),ids=new Set();
  for(let day=0;day<12;day++){
   const start=new Date(year,11,(kind==='christmas'?15:27)+day);
   const sets=datedSets(kind,start);
   assert.equal(sets.length,2);
   for(const {id,slot} of sets){
    assert.ok(!ids.has(id));ids.add(id);
    for(const lang of languages){
     const round=makeRound(kind,()=>0,slot),again=makeRound(kind,()=>0.99,slot);
     for(const [i,q] of round.entries()){
      const shown=present(q,lang);
      assert.deepEqual(shown,present(again[i],lang));
      const key=JSON.stringify([lang,shown.prompt,shown.display]);
      assert.ok(!seen.has(key),key);seen.add(key);
     }
    }
   }
  }
  assert.equal(seen.size,1200);
 }
});
test('reopening or changing languages consumes no new set until a player actually starts',()=>{
 const f=fixture(29,'en');
 f.api.start();f.action('home').onclick();
 assert.match(f.action('play').textContent,/Next five/);
 f.api.relabel();f.api.start();f.action('home').onclick();
 assert.match(f.action('play').textContent,/Replay/);
 f.setDate(new Date(2026,11,30));assert.doesNotMatch(f.action('play').textContent,/Replay|Next five/);
});
