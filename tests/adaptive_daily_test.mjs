import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source=fs.readFileSync(new URL("../adaptive-daily.js",import.meta.url),"utf8");
const context=vm.createContext({});
vm.runInContext(source,context);
const adaptive=vm.runInContext("VQAdaptiveDaily",context);
const make=(id,n)=>({id,q:Array.from({length:n},(_,i)=>[
  "Which exact arrangement is required in this elaborate multi-clue challenge number "+i+" for "+id+"?",
  "在这个多条件的逻辑挑战中，编号"+i+"的完整排列应当是什么？",
  ["Alpha|甲","Beta|乙","Gamma|丙","Delta|丁"],i%4
])});
const bank=[make("logic",30),make("trivia",30),make("visual",15),make("featured",30),make("adult",100)];
function round(outcomes){
 const deck=adaptive.create(bank,"2026-12-09","device-test-000111222333");
 const picked=[deck.next()];
 for(const o of outcomes)picked.push(deck.next(o));
 return picked;
}
test("routine arithmetic and rote sequences never enter the adaptive daily pool",()=>{
 const rote=[
  ["What is half of 44 plus 7?","44除以2再加7是多少？",["29","31","33"],0],
  ["What is 12 squared plus 3?","12的平方加3是多少？",["147","145","149"],0],
  ["You have 25 coins and give away 6. Then you receive 4. How many remain?","25枚硬币先减6再加4。",["23","21","22"],0],
  ["Complete the sequence: 2, 4, 6, 8, ?","补全数列2 4 6 8",["10","12","14"],0]
 ];
 const groups=[...bank,{id:"logic",q:rote}];
 const d=adaptive.create(groups,"2026-12-09","routine-filter-test");
 const chosen=Array.from({length:5},(_,i)=>d.next(i?{correct:false,elapsed:20}:undefined));
 assert.ok(chosen.every(v=>v&&!rote.some(q=>q[0]===v.q[0])));
});
test("five distinct published non-adult puzzles and four category transitions",()=>{
 const p=round(Array.from({length:4},()=>({correct:true,elapsed:5,timeout:false})));
 assert.equal(p.length,5);
 assert.equal(new Set(p.map(x=>x.q[0])).size,5);
 assert.ok(p.every(x=>x.category!=="adult"));
 for(let i=1;i<p.length;i++)assert.notEqual(p[i].category,p[i-1].category);
 assert.equal(p[0].targetLevel,4);
 assert.equal(p[1].targetLevel,5);
 assert.equal(p[1].signal,"fast-correct");
 assert.equal(p[4].ordinal,5);
});
test("fast success upgrades; misses back down without baby-level humiliation",()=>{
 const fast=round([{correct:true,elapsed:4,timeout:false}]);
 const slow=round([{correct:true,elapsed:19,timeout:false}]);
 const wrong=round([{correct:false,elapsed:19,timeout:false}]);
 const expired=round([{correct:false,elapsed:25,timeout:true}]);
 assert.equal(fast[1].targetLevel,5);
 assert.equal(slow[1].targetLevel,5);
 assert.equal(wrong[1].targetLevel,3);
 assert.equal(expired[1].targetLevel,2);
 assert.ok(fast[1].targetLevel>wrong[1].targetLevel);
 assert.ok(fast[1].level>=wrong[1].level,"Adaptive difficulty should not become easier after a fast correct answer.");
});
test("same performance is deterministic on same device; different users can diverge",()=>{
 const inputs=[{correct:true,elapsed:6,timeout:false},{correct:false,elapsed:20,timeout:false},{correct:true,elapsed:12,timeout:false},{correct:true,elapsed:7,timeout:false}];
 assert.deepEqual(JSON.parse(JSON.stringify(round(inputs).map(x=>x.q[0]))),JSON.parse(JSON.stringify(round(inputs).map(x=>x.q[0]))));
 const a=adaptive.create(bank,"2026-12-09","alpha-555555");
 const b=adaptive.create(bank,"2026-12-09","bravo-666666");
 const labels=x=>{const list=[];for(let i=0;i<5;i++)list.push(x.next(i?inputs[i-1]:undefined).q[0]);return list;};
 assert.notDeepEqual(labels(a),labels(b));
});
test("at most 5 and fail closed without 3 categories",()=>{
 const d=adaptive.create(bank,"2026-12-09","local");
 for(let i=0;i<5;i++)assert.ok(d.next(i?{correct:true,elapsed:10}:undefined));
 assert.equal(d.next({correct:true,elapsed:10}),null);
 assert.equal(adaptive.create([make("logic",30),make("adult",50)],"2026-12-09","local"),null);
 assert.equal(adaptive.create(bank,"invalid","local"),null);
 assert.throws(()=>adaptive.create(bank,"2026-12-09","local").next({correct:"yes",elapsed:2}));
 for(const contradictory of [{correct:true,elapsed:25,timeout:true},{correct:false,elapsed:-1,timeout:false},{correct:false,elapsed:4,timeout:"false"}]){
  assert.throws(()=>adaptive.create(bank,"2026-12-09","local").next(contradictory), "Invalid outcomes must not change player difficulty.");
 }
});
test("identical stems with changed options, correct answers or categories cannot replay",()=>{
 const common=Array.from({length:8},(_,i)=>"Shared reasoning puzzle "+i+" with unique clue pattern");
 const variants=["logic","trivia","featured"].map((id,k)=>({id,q:common.map((stem,i)=>[
  (k===1?"  ":"")+stem+(k===2?"  ":""),
  "Chinese explanation",
  k===0?["A","B","C","D"]:["D","C","B","A"],
  (i+k)%4
 ])}));
 variants[1].q.push(["A distinct trivia category puzzle", "独立知识题", ["A","B","C","D"], 1]);
 variants[2].q.push(["A distinct featured category puzzle", "独立精选题", ["A","B","C","D"], 2]);
 const deck=adaptive.create(variants,"2026-12-09","duplicate-stem-check");
 assert.ok(deck);
 const seen=[];
 for(let i=0;i<5;i++){
  const item=deck.next(i?{correct:true,elapsed:8,timeout:false}:undefined);
  assert.ok(item);
  seen.push(item.q[0].normalize("NFKC").trim().toLowerCase());
 }
 assert.equal(new Set(seen).size,5);
 assert.equal(deck.remaining(),5,"The 26 variants should count as ten distinct puzzles.");
});
test("original timed reasoning questions are independently solvable",()=>{
 const reasoning=requireSpeedReasoning();
 const all=reasoning.build("stable-test-seed");
 assert.equal(all.length,20);
 assert.equal(new Set(all.map(q=>q[0])).size,20);
 for(const q of all){
  assert.equal(q.length,4);
  assert.equal(q[2].length,4);
  assert.equal(new Set(q[2]).size,4);
  assert.ok(q[3]>=0&&q[3]<4);
  assert.ok(q[0].length>25&&q[1].length>10);
 }
 for(const sum of [7,10,11,13,14,15]){
  const valid=[];
  for(let a=1;a<=9;a++)for(let b=1;b<=9;b++)for(let c=1;c<=9;c++)
   if(new Set([a,b,c]).size===3&&a===2*c&&b<c&&a+b+c===sum)valid.push(a*100+b*10+c);
  assert.equal(valid.length,1);
  const q=reasoning.code(sum,()=>0.33);
  assert.equal(Number(q[2][q[3]].split("|")[0]),valid[0]);
 }
 for(const [w,h,bx,by] of [[4,3,2,1],[4,4,2,2],[5,3,3,1],[5,4,2,2],[3,5,1,3],[6,3,3,1]]){
  function dfs(x,y){if(x===bx&&y===by)return 0;if(x===w&&y===h)return 1;return (x<w?dfs(x+1,y):0)+(y<h?dfs(x,y+1):0)}
  const q=reasoning.routes(w,h,bx,by,()=>0.33);
  assert.equal(Number(q[2][q[3]].split("|")[0]),dfs(0,0));
 }
 assert.equal(Number(reasoning.lineups(5,()=>0.33)[2][reasoning.lineups(5,()=>0.33)[3]].split("|")[0]),9);
 assert.equal(Number(reasoning.lineups(6,()=>0.33)[2][reasoning.lineups(6,()=>0.33)[3]].split("|")[0]),48);
 for(const [start,mult,add,mod] of [[1,5,7,17],[3,4,2,11],[7,3,4,13],[2,5,1,11],[8,4,3,13],[5,3,2,17],[6,5,2,17]]){
  const q=reasoning.codewheel(start,mult,add,mod,()=>0.33);
  assert.match(q[0],/exactly 3 rounds/);
  assert.match(q[0],/remainder as the starting number of the next round/);
  assert.match(q[1],/下一轮从上一轮的余数开始/);
  let answer=start;for(let step=0;step<3;step++)answer=(answer*mult+add)%mod;
  assert.equal(Number(q[2][q[3]].split("|")[0]),answer);
 }
 assert.notDeepEqual(reasoning.build("A").map(q=>q[0]),reasoning.build("B").map(q=>q[0]));
});
function requireSpeedReasoning(){
 const context=vm.createContext({});
 vm.runInContext(fs.readFileSync(new URL("../speed-reasoning.js",import.meta.url),"utf8"),context);
 return vm.runInContext("VQSpeedReasoning",context);
}
test("public homepage adaptive integration does not introduce paid API/adult sources",()=>{
 const homepage=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
 const daily=fs.readFileSync(new URL("../daily.js",import.meta.url),"utf8");
 assert.match(homepage,/adaptive-daily\.js\?v=3/);
 assert.match(homepage,/speed-reasoning\.js\?v=1/);
 assert.match(homepage,/adaptiveDailyAddNext\(\)/);
 assert.match(homepage,/adaptiveDailyOutcome=\{correct:/);
 assert.match(daily,/VQAdaptiveDaily\.create/);
 assert.match(daily,/VQSpeedReasoning\.build/);
 assert.match(daily,/adaptiveDailyMessage/);
 assert.ok(!source.includes("fetch("));
 assert.ok(!source.includes("premium_private"));
 assert.ok(!source.includes("adult-questions.json"));
});
