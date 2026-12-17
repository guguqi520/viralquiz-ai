'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {eventFor,makeRound,copy,languages}=require('../holiday-challenges.js');
const strings=require('../puzzle-lab-copy.js');
const source=fs.readFileSync(require.resolve('../holiday-challenges.js'),'utf8');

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
 const numbers=q=>q.display.match(/\d+/g).map(Number);
 for(let i=0;i<200;i++){
  const x=makeRound('christmas'),y=makeRound('newyear');
  assert.equal(x.length,5);assert.equal(y.length,5);assert.equal(new Set([...x,...y].map(q=>q.key)).size,10);
  for(const q of [...x,...y]){
   assert.equal(new Set(q.options).size,4);assert.ok(q.options.includes(q.answer));
   assert.ok(q.explain.includes(q.answer)||q.explain.replaceAll(' ','').includes(q.answer));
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
  document:{visibilityState:'visible',createElement:tag=>new Node(tag),getElementById:()=>app,addEventListener:on},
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
 assert.match(f.app.textContent,/Christmas/);
 f.setDate(new Date(2026,11,27));assert.match(f.app.textContent,/New Year/);assert.equal(f.app.children.length,2);
 f.setDate(new Date(2027,0,8));assert.equal(f.action('play'),undefined);f.api.start();assert.equal(f.calls.begin.length,0);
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
  const round=makeRound(kind,()=>0.42);
  for(const [i,q] of round.entries()){
   const pick=f.app.all().find(n=>n.dataset.holidayAction==='answer'&&((n.textContent===q.answer)===(i!==1)));
   pick.onclick();pick.onclick();assert.ok(f.app.textContent.includes(q.explain));assert.equal(f.calls.answer.length,i+1);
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
 const correct=makeRound('christmas',()=>0.42)[0].answer;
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
