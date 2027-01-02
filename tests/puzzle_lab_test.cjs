'use strict';
// Original generators plus the real browser controller in an isolated DOM.
// Account, age, identity and analytics are synthetic. No network or Play calls.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const base=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(base,'puzzle-lab.js'),'utf8'),copySource=fs.readFileSync(path.join(base,'puzzle-lab-copy.js'),'utf8');
const {makeRound}=require('../puzzle-lab.js'),copy=require('../puzzle-lab-copy.js');
const languages=['en','zh-CN','es','pt-BR','ja','de','fr'];

test('rule generators have four distinct choices and the independently computed answer for 640 questions',()=>{
 for(let seed=0;seed<128;seed++){
  const questions=makeRound('rules',seed);assert.equal(questions.length,5);assert.equal(new Set(questions.map(q=>q.signature)).size,5);
  for(const q of questions){
   assert.equal(q.options.length,4);assert.equal(new Set(q.options).size,4);
   let direction=q.input%4,hollow=q.input>=4;
   q.operations.forEach((operation,i)=>{
    if(operation==='toggleFill')hollow=!hollow;
    else direction=(direction+({turnCW:1,turnCCW:-1,turnHalf:2}[operation])+4)%4;
    assert.equal(q.steps[i].value,direction+(hollow?4:0));
   });
   const solution=direction+(hollow?4:0);assert.equal(q.options[q.answer],solution);assert.equal(q.options.filter(v=>v===solution).length,1);
  }
 }
});

test('both balance clues determine one positive integer pair and one answer for 640 questions',()=>{
 for(let seed=0;seed<128;seed++)for(const q of makeRound('balance',seed)){
  assert.equal(new Set(q.shapes).size,2);assert.equal(new Set(q.options).size,4);assert.equal(q.options.length,4);
  const [first,second]=q.clues;assert.notEqual(first.a*second.b-first.b*second.a,0);
  const solutions=[];
  for(let a=1;a<=20;a++)for(let b=1;b<=20;b++)if(q.clues.every(c=>c.a*a+c.b*b===c.total))solutions.push([a,b]);
  assert.equal(solutions.length,1);assert.deepEqual(solutions[0],q.values);
  const value=q.target.a*solutions[0][0]+q.target.b*solutions[0][1];assert.equal(q.options[q.answer],value);
  assert.ok(q.options.every(v=>Number.isInteger(v)&&v>0));assert.equal(q.steps.length,2);
 }
});

const parityValid=cells=>[0,1,2].every(i=>
 (cells[i*3]+cells[i*3+1]+cells[i*3+2])%2===0&&(cells[i]+cells[i+3]+cells[i+6])%2===0);
test('every repair grid has exactly one valid single-tile repair for 640 questions',()=>{
 for(let seed=0;seed<128;seed++){
  const questions=makeRound('repair',seed);assert.equal(new Set(questions.map(q=>q.signature)).size,5);
  for(const q of questions){
   assert.equal(q.cells.length,9);assert.ok(!parityValid(q.cells));assert.ok(parityValid(q.original));
   const answers=[];
   for(let i=0;i<9;i++){const proposed=[...q.cells];proposed[i]^=1;if(parityValid(proposed))answers.push(i);}
   assert.deepEqual(answers,[q.answer]);assert.equal(q.cells.filter((v,i)=>v!==q.original[i]).length,1);
  }
 }
});

test('rounds are deterministic, vary across seeds, and reject invalid input',()=>{
 for(const kind of ['rules','balance','repair']){
  assert.deepEqual(makeRound(kind,42),makeRound(kind,42));
  const signatures=new Set(Array.from({length:32},(_,seed)=>JSON.stringify(makeRound(kind,seed).map(q=>q.signature))));assert.equal(signatures.size,32);
 }
 assert.throws(()=>makeRound('video',1),TypeError);assert.throws(()=>makeRound('rules',NaN),TypeError);
});

class Element{
 constructor(tag,document){this.tagName=tag.toUpperCase();this.document=document;this.children=[];this.parentElement=null;this.dataset={};this.attributes={};this.className='';this._text='';this.disabled=false;}
 get classList(){const node=this;return {add(...names){node.className=[...new Set([...node.className.split(/\s+/).filter(Boolean),...names])].join(' ');},contains(name){return node.className.split(/\s+/).includes(name);}};}
 get textContent(){return this._text+this.children.map(node=>node.textContent).join('');}
 set textContent(value){this._text=String(value);for(const child of this.children)child.parentElement=null;this.children=[];}
 get firstElementChild(){return this.children[0]||null;}
 get isConnected(){return this===this.document.body||this.parentElement?.isConnected===true;}
 prepend(node){this.children.unshift(node);node.parentElement=this;}
 append(...nodes){for(const node of nodes){assert.ok(node instanceof Element,'Fixture expects DOM nodes, not HTML strings');node.remove();node.parentElement=this;this.children.push(node);}}
 replaceChildren(...nodes){for(const node of this.children)node.parentElement=null;this.children=[];this._text='';this.append(...nodes);}
 remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(node=>node!==this);this.parentElement=null;}
 contains(node){return node===this||this.children.some(child=>child.contains(node));}
 setAttribute(key,value){this.attributes[key]=String(value);if(key==='id')this.id=String(value);if(key==='class')this.className=String(value);}
 getAttribute(key){return this.attributes[key]??null;}
 matches(selector){if(selector.startsWith('#'))return this.id===selector.slice(1);if(selector.startsWith('.'))return this.classList.contains(selector.slice(1));if(selector==='[data-puzzle-action]')return !!this.dataset.puzzleAction;return this.tagName.toLowerCase()===selector;}
 querySelectorAll(selector){const result=[];for(const child of this.children){if(child.matches(selector))result.push(child);result.push(...child.querySelectorAll(selector));}return result;}
 querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
 focus(){this.document.activeElement=this;}
 scrollIntoView(){}
 click(){if(!this.disabled)this.onclick?.();}
}
function fixture({quizzy=false,native=true,auth=true,age=true,player=true,seed=97,locale='en',identity='synthetic-owner'}={}){
 const document={visibilityState:'visible',activeElement:null};document.createElement=tag=>new Element(tag,document);document.createElementNS=(_,tag)=>new Element(tag,document);
 document.body=document.createElement('body');const app=document.createElement('main');app.id='app';document.body.append(app);app.append(document.createElement('section'));
 document.getElementById=id=>document.body.querySelector('#'+id);
 const events={},calls={begin:[],answer:[],end:[],auth:[],age:[]},pendingAuth=[],pendingAge=[],registered={};let localeValue=locale,authAllowed=auth,ageAllowed=age,nextSeed=seed;
 const box={document,app,mode:'home',console,Uint32Array,crypto:{getRandomValues(value){value[0]=nextSeed++;return value;}},VQNativeSession:{identityScope:identity},
  VQLocale:{register(namespace,catalog){registered[namespace]=catalog;},get:()=>localeValue,message(key,vars={}){const [namespace,id]=key.split('.');const text=registered[namespace]?.[localeValue]?.[id];assert.equal(typeof text,'string','Missing translation: '+localeValue+':'+key);return text.replace(/\{([A-Za-z0-9_]+)\}/g,(all,name)=>Object.hasOwn(vars,name)?String(vars[name]):all);}},
  addEventListener(type,fn){(events[type]??=[]).push(fn);},quizClockStop(){},
  home(){box.mode='home';app.replaceChildren(document.createElement('section'));},
  VQNativeAge:{enabled:native,allowed:()=>ageAllowed,require(fn){calls.age.push('require');if(ageAllowed)return true;pendingAge.push(fn);return false;}},
 };
 if(player)box.VQPlayer={route:id=>'index.html?quiz='+id,require(fn,route){calls.auth.push(route);if(authAllowed)return true;if(!pendingAuth.length)pendingAuth.push(fn);return false;},begin(...args){calls.begin.push(args);},answer(...args){calls.answer.push(args);},end(...args){calls.end.push(args);}};
 box.window=box;vm.createContext(box);if(quizzy){
  for(const script of ['i18n-new-locales','free-exhaustion-copy','quizzy-copy','quizzy-challenges'])
   vm.runInContext(fs.readFileSync(path.join(base,script+'.js'),'utf8'),box);
  box.location={assign(url){calls.destination=url;}};
  box.VQLocale.withLocale=url=>url+'?lang='+localeValue;
  box.URL=URL;box.navigator={share:({url})=>{calls.shared=url;}};
 }
 vm.runInContext(copySource,box);vm.runInContext(source,box);
 const f={box,app,calls,registered,document,api:box.VQPuzzleLab,pendingAuth,pendingAge,
  auth(value){authAllowed=value;},age(value){ageAllowed=value;},locale(value){localeValue=value;},
  emit(type){for(const fn of events[type]||[])fn();},
  action(name,index){return app.querySelectorAll('[data-puzzle-action]').find(node=>node.dataset.puzzleAction===name&&(index===undefined||node.dataset.puzzleIndex===String(index)));},
  answer(index){const node=f.action('answer',index);assert.ok(node);node.click();},
 };
 return f;
}

test('all seven catalogs register the homepage namespace and have matching keys and variables',()=>{
 const expected=Object.keys(copy.en).sort(),variables=text=>[...text.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map(m=>m[1]).sort();
 for(const language of languages){assert.deepEqual(Object.keys(copy[language]).sort(),expected);for(const key of expected){assert.ok(copy[language][key].trim());assert.deepEqual(variables(copy[language][key]),variables(copy.en[key]));}}
 const f=fixture();assert.deepEqual(Object.keys(f.registered),['puzzleLab']);
 for(const key of ['rulesTitle','rulesNote','balanceTitle','balanceNote','repairTitle','repairNote','sectionTitle','sectionNote','play'])assert.ok(copy.en[key]);
});

test('missing account API fails closed; account verification precedes native age and starts only once',()=>{
 const missing=fixture({player:false});missing.api.start('rules');assert.equal(missing.box.mode,'home');assert.match(missing.app.textContent,/sign-in check is unavailable/);assert.equal(missing.calls.begin.length,0);
 const f=fixture({auth:false,age:false});f.api.start('rules');assert.equal(f.box.mode,'home');assert.equal(f.calls.age.length,0);assert.equal(f.calls.begin.length,0);
 f.api.start('rules');assert.equal(f.pendingAuth.length,1,'Same pending start is not duplicated');
 f.auth(true);const accountResume=f.pendingAuth.shift();accountResume();assert.equal(f.calls.age.length,1);assert.equal(f.calls.begin.length,0);
 f.age(true);const ageResume=f.pendingAge.shift();ageResume();ageResume();accountResume();f.api.start('rules');
 assert.deepEqual(f.calls.begin,[['logic','home',5]]);assert.equal(f.box.mode,'puzzleLab');assert.ok(f.calls.auth.every(route=>route==='index.html?quiz=puzzle-rules'));
});

test('cold session hydration can finish the account gate, but replacing a bound identity cancels it',()=>{
 const cold=fixture({auth:false,identity:null});cold.api.start('balance');cold.box.VQNativeSession.identityScope='synthetic-loaded';cold.emit('vq:native-session-changed');cold.auth(true);cold.pendingAuth.shift()();assert.equal(cold.calls.begin.length,1);
 const changed=fixture({auth:false});changed.api.start('balance');changed.box.VQNativeSession.identityScope='synthetic-other';changed.emit('vq:native-session-changed');changed.auth(true);changed.pendingAuth.shift()();assert.equal(changed.calls.begin.length,0);
});

test('five real answers, next handlers and results record each aggregate once in all three games',()=>{
 for(const kind of ['rules','balance','repair']){
  const f=fixture();f.api.start(kind);const questions=makeRound(kind,97);
  for(let i=0;i<5;i++){
   assert.match(f.app.textContent,new RegExp('Question '+(i+1)+' of 5'));
   const oldAnswer=f.action('answer',questions[i].answer);oldAnswer.click();oldAnswer.onclick();
   assert.equal(f.calls.answer.length,i+1);assert.equal(f.calls.answer[i][0],true);assert.match(f.app.textContent,/Correct — one point/);
   const advance=f.action('next');advance.click();advance.onclick();assert.equal(f.calls.answer.length,i+1);
  }
  assert.equal(f.box.mode,'puzzleLabResult');assert.match(f.app.textContent,/5 \/ 5/);assert.deepEqual(f.calls.end,[[true]]);
  assert.deepEqual(f.calls.begin,[[kind==='repair'?'visual':'logic','home',5]]);f.api.relabel();assert.deepEqual(f.calls.end,[[true]]);
  f.api.stop();f.api.stop();assert.deepEqual(f.calls.end,[[true]]);
 }
});

test('wrong answers remain wrong, reveal the explanation and cannot be overwritten',()=>{
 for(const kind of ['rules','balance','repair']){
  const f=fixture();f.api.start(kind);const q=makeRound(kind,97)[0],wrong=(q.answer+1)%(kind==='repair'?9:4);
  f.answer(wrong);f.answer(q.answer);assert.deepEqual(f.calls.answer,[[false]]);assert.match(f.app.textContent,/Here is the solution/);assert.match(f.app.textContent,/How it works/);
  if(kind==='repair'){
   assert.match(f.app.textContent,/Only row [1-3] and column [1-3] had odd counts of filled tiles/);
   assert.match(f.app.textContent,/changes the counts to [02] and [02]\. Both are now even\./);
  }
 }
});

test('native restricted answers and next are deferred without changing progress or measurements',()=>{
 const f=fixture();f.api.start('rules');const q=makeRound('rules',97)[0];f.age(false);f.answer(q.answer);
 assert.equal(f.calls.answer.length,0);assert.equal(f.action('next'),undefined);
 f.age(true);const resume=f.pendingAge.shift();resume();resume();assert.deepEqual(f.calls.answer,[[true]]);
 f.age(false);f.action('next').click();assert.match(f.app.textContent,/Question 1 of 5/);
 f.age(true);const next=f.pendingAge.shift();next();next();assert.match(f.app.textContent,/Question 2 of 5/);assert.equal(f.calls.answer.length,1);
});

test('stale native callbacks cannot survive Home, a new round, mode change, locale rerender or replaced view',()=>{
 for(const change of ['home','newRound','mode','locale','view']){
  const f=fixture();f.api.start('repair');f.age(false);f.answer(0);const resume=f.pendingAge.shift();
  if(change==='home')f.action('home').click();
  if(change==='newRound'){f.api.stop();f.age(true);f.api.start('rules');}
  if(change==='mode')f.box.mode='otherGame';
  if(change==='locale'){f.locale('de');f.api.relabel();}
  if(change==='view')f.app.replaceChildren(f.document.createElement('section'));
  f.age(true);resume();assert.equal(f.calls.answer.length,0,change);
 }
});

test('pending start is cancelled on navigation, stop, pagehide and bound identity change',()=>{
 for(const change of ['mode','view','stop','pagehide','identity']){
  const f=fixture({age:false});f.api.start('balance');const resume=f.pendingAge.shift();
  if(change==='mode')f.box.mode='otherGame';
  if(change==='view')f.app.replaceChildren(f.document.createElement('section'));
  if(change==='stop')f.api.stop();
  if(change==='pagehide')f.emit('pagehide');
  if(change==='identity'){f.box.VQNativeSession.identityScope='synthetic-other';f.emit('vq:native-session-changed');}
  f.age(true);resume();assert.equal(f.calls.begin.length,0,change);
 }
});

test('background and changed identity cannot submit, and stopped rounds have one incomplete end',()=>{
 for(const change of ['hidden','pagehide','identity']){
  const f=fixture();f.api.start('rules');f.age(false);f.answer(0);const resume=f.pendingAge.shift();
  if(change==='hidden')f.document.visibilityState='hidden';
  if(change==='pagehide')f.emit('pagehide');
  if(change==='identity'){f.box.VQNativeSession.identityScope='synthetic-other';f.emit('vq:native-session-changed');}
  f.age(true);resume();assert.equal(f.calls.answer.length,0);f.api.stop();f.api.stop();assert.deepEqual(f.calls.end,[[false]]);
 }
});

test('non-native play still requires an account but never invokes native age',()=>{
 const f=fixture({native:false,age:false});f.api.start('balance');f.answer(makeRound('balance',97)[0].answer);
 assert.equal(f.calls.begin.length,1);assert.deepEqual(f.calls.answer,[[true]]);assert.equal(f.calls.age.length,0);assert.ok(f.calls.auth.length>0);
});

test('replay and other-game buttons use the same gated start and cancel stale result intent',()=>{
 const f=fixture();f.api.start('repair');const questions=makeRound('repair',97);
 for(const q of questions){f.answer(q.answer);f.action('next').click();}
 f.age(false);f.action('again').click();assert.equal(f.calls.begin.length,1);assert.equal(f.box.mode,'puzzleLabResult');
 f.age(true);f.pendingAge.shift()();assert.equal(f.calls.begin.length,2);assert.equal(f.box.mode,'puzzleLab');
 assert.deepEqual(f.calls.end,[[true]]);
});

test('all game, explanation and result UI renders in seven languages without changing the question on relabel',()=>{
 for(const language of languages)for(const kind of ['rules','balance','repair']){
  const f=fixture({locale:language});f.api.start(kind);assert.ok(f.app.textContent.includes(copy[language][kind+'Title']));
  assert.ok(f.app.querySelectorAll('button').every(node=>node.textContent.trim()||node.getAttribute('aria-label')));
  const q=makeRound(kind,97)[0],before=f.action('answer',q.answer);f.api.relabel();assert.equal(f.calls.begin.length,1);assert.notEqual(before,f.action('answer',q.answer));
  for(const question of makeRound(kind,97)){f.answer(question.answer);assert.ok(f.app.textContent.includes(copy[language].explanation));f.action('next').click();}
  assert.ok(f.app.textContent.includes(copy[language].resultTitle));assert.ok(f.app.textContent.includes('5 / 5'));assert.equal(f.calls.answer.length,5);
 }
});

test('same-owner foreground invalidated/loaded revisions end the old round and expose a gated fresh start in seven languages',()=>{
 for(const language of languages){
  const f=fixture({identity:10,locale:language});f.api.start('repair');f.answer(makeRound('repair',97)[0].answer);
  f.age(false);f.action('next').click();const oldNext=f.pendingAge.shift();
  // Real native-session exposes null while invalidated, then a newer scope
  // after loading, even for a foreground refresh of the same account.
  f.box.VQNativeSession.identityScope=null;f.emit('vq:native-session-changed');
  assert.ok(f.app.textContent.includes(copy[language].interruptedTitle));assert.ok(f.action('restart'));assert.equal(f.action('answer',0),undefined);assert.deepEqual(f.calls.end,[[false]]);
  f.box.VQNativeSession.identityScope=11;f.emit('vq:native-session-changed');f.age(true);oldNext();assert.equal(f.calls.answer.length,1);assert.equal(f.calls.begin.length,1);
  f.auth(false);f.age(false);f.action('restart').click();assert.equal(f.calls.begin.length,1);
  f.auth(true);f.pendingAuth.shift()();assert.equal(f.calls.begin.length,1);f.age(true);f.pendingAge.shift()();
  assert.equal(f.calls.begin.length,2);assert.ok(f.action('answer',0));assert.equal(f.action('next'),undefined);assert.equal(f.calls.answer.length,1);
  oldNext();assert.equal(f.action('next'),undefined);assert.deepEqual(f.calls.end,[[false]]);
 }
});

test('pagehide/pageshow leaves a localized usable restart and Home, without automatic play',()=>{
 const f=fixture();f.api.start('balance');f.emit('pagehide');assert.ok(f.action('restart'));f.action('restart').click();assert.equal(f.calls.begin.length,1);
 f.emit('pageshow');assert.equal(f.calls.begin.length,1);f.locale('fr');f.api.relabel();assert.ok(f.app.textContent.includes(copy.fr.interruptedTitle));
 f.action('home').click();assert.equal(f.box.mode,'home');assert.deepEqual(f.calls.end,[[false]]);
});

function realAccountFixture(){
 const f=fixture({native:false}),outer=f.document.createElement('main');f.app.remove();f.app.tagName='DIV';f.document.body.append(outer);outer.append(f.app);
 Element.prototype.prepend=function(...nodes){for(const node of [...nodes].reverse()){node.remove();node.parentElement=this;this.children.unshift(node);}};
 f.document.querySelector=selector=>selector==='main'?outer:f.document.body.querySelector(selector);f.document.addEventListener=()=>{};
 const requests=[];
 Object.assign(f.box,{URL,URLSearchParams,AbortController,setInterval:()=>1,setTimeout:()=>1,clearTimeout(){},
  location:{href:'https://example.invalid/index.html',origin:'https://example.invalid',assign(){throw Error('Unexpected account navigation');}},
  localStorage:{getItem(){return null;}},
  VQNativeSession:{identityScope:'synthetic-owner',ready:Promise.resolve(),read:()=>({token:'synthetic-test-token',refresh:'synthetic-test-refresh'})},
  fetch:url=>{assert.ok(url.endsWith('/auth/v1/user'),'Only the mocked authentication endpoint is allowed');return new Promise((resolve,reject)=>requests.push({resolve,reject}));}
 });f.box.VQLocale.t=en=>en;
 vm.runInContext(fs.readFileSync(path.join(base,'player-client.js'),'utf8'),f.box,{filename:'real-player-client.js'});
 const actual=f.box.VQPlayer;f.box.VQPlayer=Object.freeze({...actual,begin(...args){f.calls.begin.push(args);actual.begin(...args);}});
 f.requests=requests;f.complete=index=>requests[index].resolve({ok:true,status:200,json:async()=>({id:'synthetic-test-owner',email:'synthetic@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z'})});return f;
}
async function flushTasks(){for(let i=0;i<5;i++)await new Promise(resolve=>setImmediate(resolve));}

test('real single-flight account gate resumes the latest same-view puzzle choice without duplicate authentication',async()=>{
 const f=realAccountFixture();f.api.start('rules');f.api.start('balance');f.api.start('repair');await flushTasks();assert.equal(f.requests.length,1);
 f.complete(0);await flushTasks();assert.equal(f.box.mode,'puzzleLab');assert.equal(f.app.querySelector('.puzzle-lab').dataset.puzzleKind,'repair');assert.equal(f.calls.begin.length,1);
 f.api.start('repair');assert.equal(f.calls.begin.length,1);assert.equal(f.requests.length,1);
});

test('real account network failure leaves an explicit same-game retry usable',async()=>{
 const f=realAccountFixture();f.api.start('rules');await flushTasks();f.requests[0].reject(Error('synthetic offline'));await flushTasks();assert.equal(f.calls.begin.length,0);
 f.api.start('rules');await flushTasks();assert.equal(f.requests.length,2);f.complete(1);await flushTasks();assert.equal(f.calls.begin.length,1);assert.equal(f.app.querySelector('.puzzle-lab').dataset.puzzleKind,'rules');
});

test('real auth completion does not resurrect a choice after its originating view is replaced',async()=>{
 const f=realAccountFixture();f.api.start('rules');f.api.start('balance');await flushTasks();f.box.home();f.complete(0);await flushTasks();assert.equal(f.calls.begin.length,0);assert.equal(f.box.mode,'home');
 f.api.start('balance');assert.equal(f.calls.begin.length,1);assert.equal(f.app.querySelector('.puzzle-lab').dataset.puzzleKind,'balance');assert.equal(f.requests.length,1);
});

const challenges=require('../quizzy-challenges.js');
const messages=require('../quizzy-copy.js');
test('40 Quizzy puzzles have unique independently verified results',()=>{
 for(const kind of challenges.kinds)for(let level=0;level<10;level++){
  const q=challenges.make(kind,level),key=q.options[q.answer];
  assert.equal(new Set(q.options).size,q.options.length);
  if(kind==='foxtrail'){
   let x=q.path[0]%q.n,y=Math.floor(q.path[0]/q.n);
   const seen=new Set();
   while(true){
    assert.ok(x>=0&&x<q.n&&y>=0&&y<q.n);
    const pos=y*q.n+x,c=q.cells[pos];
    assert.ok(!seen.has(pos));seen.add(pos);
    if(/[ABCD]/.test(c)){assert.equal(c,key);break;}
    const [dx,dy]=({'↑':[0,-1],'↓':[0,1],'←':[-1,0],'→':[1,0],'⇈':[0,-2],'⇊':[0,2],'⇇':[-2,0],'⇉':[2,0]})[c];
    x+=dx;y+=dy;
   }
   assert.deepEqual([...seen],q.path);
  }else if(kind==='parcels'){
   const valid=[];
   function arrange(s){
    if(s.length<q.boxes.length){for(const c of q.boxes)if(!s.includes(c))arrange(s+c);return;}
    if(q.clues.every(([a,op,b])=>{
     const m=s.indexOf(a),n=s.indexOf(b);
     return {'<':m<n,'+':s.includes(a+b),'!':!s.includes(a+b)&&!s.includes(b+a),'2':m+2===n||n+2===m}[op];
    }))valid.push(s);
   }
   arrange('');assert.deepEqual(valid,[key]);
  }else if(kind==='oddcoin'){
   const valid=[];
   for(const coin of q.options)for(const d of q.known?[q.known]:[1,-1]){
    const weigh=s=>[...s].reduce((sum,x)=>sum+10+(x===coin?d:0),0);
    if(q.tests.every(t=>Math.sign(weigh(t.left)-weigh(t.right))===t.actual))valid.push(coin);
   }
   assert.deepEqual(valid,[key]);
  }else{
   let total=0,hits=0;
   function draw(picks){
    if(picks.length<q.draws){
     for(let n=0;n<q.stars+q.rings;n++)if(q.replace||!picks.includes(n))draw([...picks,n]);
     return;
    }
    const stars=picks.filter(x=>x<q.stars).length;
    if(q.given&&!stars)return;
    total++;
    if({both:stars===picks.length,one:stars===1,same:new Set(picks.map(x=>x<q.stars)).size===1,any:!!stars}[q.event])hits++;
   }
   draw([]);assert.deepEqual([hits,total],[q.hits,q.total]);
   const winners=q.options.filter(o=>{const [a,b]=o.split('/').map(Number);return a*total===b*hits;});
   assert.deepEqual(winners,[key]);
  }
 }
});
test('ten languages: every board, answer, share link and final plans navigation on web and native',()=>{
 assert.equal(Object.keys(messages).length,10);
 for(const locale of Object.keys(messages)){
  for(const [key,v] of Object.entries(messages[locale])){
   assert.ok(v?.trim());assert.deepEqual(v.match(/\{\w+\}/g)?.sort(),messages.en[key].match(/\{\w+\}/g)?.sort());
  }
  for(const native of [false,true])for(const kind of challenges.kinds){
   const f=fixture({native,locale,quizzy:true});
   const host=f.document.createElement('section');host.id='quizzy-picks';f.app.append(host);
   f.box.VQQuizzy.mount();assert.equal(host.querySelectorAll('button').length,4);
   host.querySelectorAll('button')[challenges.kinds.indexOf(kind)].click();
   assert.equal(f.calls.begin[0][2],10);
   for(let i=0;i<10;i++){
    const q=challenges.make(kind,i);
    assert.ok(f.app.textContent.includes(messages[locale][kind+'Q']));
    assert.ok(!f.action('share'));
    if(kind==='parcels'){
     assert.ok(f.action('check').disabled);
     f.action('gift','A').click();f.action('undo').click();
     for(const c of q.options[0])f.action('gift',c).click();
     f.action('check').click();
    }else f.answer(q.answer);
    assert.ok(f.calls.answer[i][0]);assert.ok(f.app.querySelector('.puzzle-feedback'));
    assert.ok(!/undefined|\{\w+\}/.test(f.app.textContent));
    f.action('share').click();
    assert.equal(f.calls.shared,'https://playviralquiz.com/?quiz=puzzle-'+kind+'&q='+(i+1)+'&lang='+locale);
    f.action('next').click();
   }
   assert.equal(f.calls.destination,'plans.html?lang='+locale);
   assert.deepEqual(f.calls.end,[[true]]);
  }
 }
});
test('Quizzy permalinks retain the requested puzzle through sign-in and native age gates',()=>{
 const f=fixture({quizzy:true,auth:false,age:false});f.api.start('oddcoin',10);
 assert.equal(f.calls.auth[0],'index.html?quiz=puzzle-oddcoin&q=10');assert.equal(f.calls.begin.length,0);
 f.auth(true);f.pendingAuth.shift()();assert.equal(f.calls.begin.length,0);
 f.age(true);f.pendingAge.shift()();assert.equal(f.calls.begin.length,1);
 assert.ok(f.action('answer',11));f.answer(0);assert.equal(f.calls.answer[0][0],false);
 f.action('next').click();assert.ok(!f.action('answer',4));
});
