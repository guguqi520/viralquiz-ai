'use strict';
// Actual adapted free-game functions with synthetic age/time/DOM state only.
// No Play calls, real account, network, database write or provider evidence.
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const sources=JSON.parse(execFileSync('python3',['-c',
 "import json; from pathlib import Path; from mobile import adapt_age_free as a; print(json.dumps({n:f(Path(n).read_text()) for n,f in [('quick-round-clock.js',a.countdown),('index.html',a.index),('free-library-player.js',a.library),('social.js',a.social)]}))"
],{cwd:root,encoding:'utf8'}));
function section(source,start,end){const first=source.indexOf(start),last=source.indexOf(end,first+start.length);assert.ok(first>=0&&last>first);return source.slice(first,last);}
function ageFixture(extra={}){
 let permitted=false,pending=null,requests=0,prompts=0;
 const box={...extra};box.window=box;
 box.VQNativeAge={enabled:true,allowed:()=>permitted,require:fn=>{requests++;pending=fn;return false;},show:()=>{prompts++;}};
 vm.createContext(box);
 return {box,allow:value=>{permitted=value;},resume:()=>{const fn=pending;pending=null;fn?.();},requests:()=>requests,prompts:()=>prompts};
}

test('quiz countdown freezes remaining time during restricted states and never reports a false timeout',()=>{
 let time=0,tick=null,expired=0;const listeners=new Set(),seen=[];
 const f=ageFixture({Date,addEventListener:(name,fn)=>listeners.add(fn),removeEventListener:(name,fn)=>listeners.delete(fn)});
 vm.runInContext(sources['quick-round-clock.js'],f.box);f.allow(true);
 const c=f.box.VQQuizClock.createQuizCountdown({seconds:20,now:()=>time,onTick:left=>seen.push(left),onExpire:()=>expired++,repeat:fn=>{tick=fn;return 1;},cancel:()=>{tick=null;}});
 c.start();time=7000;tick();assert.equal(c.remaining(),13);assert.equal(c.elapsed(),7);
 f.allow(false);for(const fn of [...listeners])fn();time=67000;tick();
 assert.equal(c.remaining(),13);assert.equal(c.elapsed(),7);assert.equal(expired,0);assert.equal(f.requests(),0);assert.equal(f.prompts(),1);
 f.allow(true);for(const fn of [...listeners])fn();assert.equal(c.remaining(),13);
 time=79000;tick();assert.equal(c.remaining(),1);assert.equal(expired,0);
 time=80000;tick();assert.equal(expired,1);assert.equal(listeners.size,0);
});

test('core quiz answer and next cannot mutate the current round before the age gate succeeds',()=>{
 const round=[{q:['q','q',['a','b'],0],opts:[{i:0},{i:1}]}];let measurements=0;
 const f=ageFixture({round,n:0,mode:'quiz',picked:-1,kind:'logic',game:{id:'logic'},score:0,streak:0,bestStreak:0,
  quizClock:null,quizClockStop(){},quiz(){},finish(){},VQPlayer:{answer(){measurements++;}}});
 vm.runInContext(section(sources['index.html'],'function answer(i){','function result()'),f.box);
 f.box.answer(0);assert.equal(f.box.picked,-1);assert.equal(f.box.score,0);assert.equal(measurements,0);
 f.allow(true);f.resume();assert.equal(f.box.picked,0);assert.equal(f.box.score,1);assert.equal(measurements,1);
 f.allow(false);f.box.next();assert.equal(f.box.n,0);
 f.allow(true);f.resume();assert.equal(f.box.n,1);assert.equal(f.box.picked,-1);
});

test('leaving or replacing a core round cancels its delayed answer continuation',()=>{
 const round=[{q:['q','q',['a','b'],0],opts:[{i:0},{i:1}]}];
 const f=ageFixture({round,n:0,mode:'quiz',picked:-1,kind:'logic',game:{id:'logic'},score:0,streak:0,bestStreak:0,
  quizClock:null,quizClockStop(){},quiz(){},VQPlayer:{answer(){throw Error('stale answer');}}});
 vm.runInContext(section(sources['index.html'],'function answer(i){','function next()'),f.box);
 f.box.answer(0);f.box.mode='home';f.allow(true);f.resume();assert.equal(f.box.score,0);assert.equal(f.box.picked,-1);
 f.box.mode='quiz';f.allow(false);f.box.answer(0);f.box.round=[...round];f.allow(true);f.resume();assert.equal(f.box.score,0);
});

test('adaptive difficulty receives active answer time, excluding time waiting for age verification',()=>{
 const round=[{q:['q','q',['a','b'],0],opts:[{i:0},{i:1}]}];
 const f=ageFixture({round,n:0,mode:'quiz',picked:-1,kind:'daily-adaptive',game:{id:'logic'},score:0,streak:0,bestStreak:0,
  adaptiveDailyOutcome:null,adaptiveDailyStarted:0,dailyFreshScope:null,performance:{now:()=>67000},
  quizClock:{isActive:()=>true,elapsed:()=>7},quizClockStop(){f.box.quizClock=null;},quiz(){},VQPlayer:{answer(){}}});
 vm.runInContext(section(sources['index.html'],'function answer(i){','function next()'),f.box);
 f.allow(true);f.box.answer(0);assert.equal(f.box.adaptiveDailyOutcome.elapsed,7);assert.equal(f.box.adaptiveDailyOutcome.correct,true);
});

test('free library rejects answers, next and synthetic timeout during a restriction, with stale category fencing',()=>{
 let measurements=0,draws=0;
 const f=ageFixture({answered:false,selected:-1,round:[{question:['q','q',['a','b'],0]},{question:['q2','q2',['a','b'],0]}],
  n:0,score:0,timeouts:0,loadId:4,ownRound:()=>true,stopClock(){},draw(){draws++;},startQuestion(){},
  VQPlayer:{answer(){measurements++;},end(){}},nativeAgeBlocked:()=>!f.box.VQNativeAge.allowed()});
 vm.runInContext(section(sources['free-library-player.js'],'function choose(i){','function renderResult()'),f.box);
 f.box.choose(-1);assert.equal(f.box.timeouts,0);assert.equal(f.requests(),0);
 f.box.choose(0);assert.equal(f.box.answered,false);assert.equal(f.box.score,0);
 f.box.loadId++;f.allow(true);f.resume();assert.equal(f.box.answered,false);
 f.allow(false);f.box.choose(0);f.allow(true);f.resume();assert.equal(f.box.score,1);assert.equal(measurements,1);assert.equal(draws,1);
 f.allow(false);f.box.advance();assert.equal(f.box.n,0);f.allow(true);f.resume();assert.equal(f.box.n,1);
});

test('free library timer preserves its remaining time without sending an answer while age checking is blocked',()=>{
 let time=0,tick,expired=0;const listeners=[],timerNode={classList:{toggle(){}},textContent:''};
 const f=ageFixture({Date:class extends Date{static now(){return time;}},addEventListener:(type,fn)=>listeners.push(fn),
  setInterval:fn=>{tick=fn;return 1;},clearInterval(){},byId:()=>timerNode,tx:key=>key,choose:()=>expired++});
 vm.runInContext(section(sources['free-library-player.js'],'let lang=0','const validQuestion='),f.box);
 f.allow(true);vm.runInContext('startClock()',f.box);time=7000;tick();assert.equal(vm.runInContext('remaining()',f.box),23);
 f.allow(false);listeners[0]();time=67000;tick();
 assert.equal(vm.runInContext('remaining()',f.box),23);assert.equal(expired,0);assert.equal(f.requests(),0);
 f.allow(true);listeners[0]();time=89000;tick();assert.equal(expired,0);time=90000;tick();assert.equal(expired,1);
});

test('social answer and next handlers are guarded while sharing and navigation stay independent',()=>{
 let measurements=0;const all=[],surface={isConnected:true};
 function node(tag){return {tag,children:[],style:{},classList:{add(){}},append(...items){this.children.push(...items);},replaceChildren(){this.children=[];}};}
 const app=node('main');app.querySelector=()=>surface;app.contains=value=>value===surface&&surface.isConnected;
 const f=ageFixture({URLSearchParams,URL,location:{search:'',href:'https://localhost/index.html',pathname:'/index.html'},
  document:{body:{classList:{add(){}}},createElement:tag=>{const n=node(tag);all.push(n);return n;}},app,
  t:en=>en,l:0,VQLocale:{get:()=> 'en',appName:()=> 'ViralQuiz'},VQPlayer:{answer(){measurements++;},end(){}},navigator:{}});
 vm.runInContext(sources['social.js'],f.box);
 vm.runInContext("sState.type='logic';sState.questions=[{question:['q'],options:[['a'],['b']],correct:0,index:0},{question:['next'],options:[['a'],['b']],correct:0,index:1}];sRender();",f.box);
 const first=all.find(n=>n.className==='s-option');first.onclick();
 assert.equal(vm.runInContext('sState.selected',f.box),-1);assert.equal(measurements,0);
 f.allow(true);f.resume();assert.equal(vm.runInContext('sState.selected',f.box),0);assert.equal(measurements,1);
 const next=all.find(n=>n.textContent==='Next question');f.allow(false);next.onclick();assert.equal(vm.runInContext('sState.at',f.box),0);
 surface.isConnected=false;f.allow(true);f.resume();assert.equal(vm.runInContext('sState.at',f.box),0);
 assert.match(sources['social.js'],/sBtn\(t\('Share question'.*?\(\)=>sShare/);
});

test('non-Android countdown retains normal timing without invoking an age flow',()=>{
 let time=0,tick,expired=0;const f=ageFixture();f.box.VQNativeAge.enabled=false;
 vm.runInContext(sources['quick-round-clock.js'],f.box);
 const c=f.box.VQQuizClock.createQuizCountdown({seconds:2,now:()=>time,onTick(){},onExpire:()=>expired++,repeat:fn=>{tick=fn;return 1;},cancel(){}});
 c.start();time=2000;tick();assert.equal(expired,1);assert.equal(f.requests(),0);assert.equal(f.prompts(),0);
});
