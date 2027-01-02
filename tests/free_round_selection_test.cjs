"use strict";
const assert=require("node:assert/strict");
const {pick,template}=require("../free-round-selection.js");
const q=(id,stem)=>({id,question:[stem,"中文提示",[ "A","B"],0]});
const bank=[
 ...Array.from({length:50},(_,i)=>q("sum-"+i,"What is "+i+" squared plus 3?")),
 ...Array.from({length:50},(_,i)=>q("coin-"+i,"You have "+i+" coins and give away 3. Then you receive 2. How many remain?")),
 ...Array.from({length:30},(_,i)=>q("logic-"+i,"Five people stand in order "+i+". Who is second?")),
 q("novel-1","A traveller may open one of three gates. Which cannot be crossed?"),
 q("novel-2","In the circular route every alternate step is blocked. How many paths?")];
let seed=1;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const five=pick(bank,5,rand);
assert.equal(five.length,5);
assert.equal(new Set(five.map(x=>x.id)).size,5);
assert.equal(new Set(five.map(template)).size,5,"Every five-question round should use a different method when available.");
const long=pick(bank,20,rand);
assert.equal(long.length,20);
assert.equal(new Set(long.map(x=>x.id)).size,20);
assert.equal(pick([],5).length,0);
assert.equal(pick(bank,-1).length,0);
assert.equal(template(bank[0]),template(bank[2]));
assert.notEqual(template(bank[0]),template(bank[53]));
console.log("PASS: 5-item rounds diversify methods, long rounds fill safely, no duplicate question IDs.");

// Changing the UI language or shuffling options cannot create a fresh puzzle.
{
 const vm=require('node:vm'),fs=require('node:fs');
 const read=name=>fs.readFileSync(require.resolve('../'+name+'.js'),'utf8');
 const persisted=new Map(),localStorage={getItem:key=>persisted.get(key),setItem:(key,value)=>persisted.set(key,value)};
 const boot=()=>{const window={localStorage};vm.runInNewContext(read('free-question-history'),{window});return window.VQFreeQuestionHistory;};
 const box={window:{}};
 vm.runInNewContext(read('relationship')+';window.social=coupleQuestions;',box);
 vm.runInNewContext(read('fortune-play'),box);
 for(const name of ['doors','luck','couple']){
  const pool=name==='couple'?box.window.social:box.window.VQFortune.items.filter(x=>x.mode===name);
  for(const language of [0,1]){
   const prompts=pool.map(q=>(q.prompt||q)[language]);
   assert.equal(new Set(prompts).size,20);
   for(const q of pool){
    const choices=q.choices?q.choices.map(c=>c[language]):q[2].map(c=>c.split('|')[language]);
    assert.equal(new Set(choices).size,3);
    assert.ok(choices.every(t=>t.trim()));
    if(q.replies)assert.ok(q.replies.length===3&&q.replies.every(c=>c[language].trim()));
   }
  }
  const pick=(day,user='one',take=true)=>boot().dailyFive(name,pool,user,take,new Date(2026,11,day,23,59));
  const first=pick(31),second=pick(31);
  assert.ok(!first.replay&&!second.replay&&pick(31,'one',false).replay);
  assert.equal(pick(31,'two').replay,false);
  const all=[...first.items,...second.items,...pick(32).items,...pick(32).items];
  assert.equal(new Set(all).size,20);
 }
 const sprint=require('../speed-reasoning.js');
 const keyed=new Map();
 for(let seed=0;seed<100;seed++){
  const rows=sprint.build(seed);
  assert.equal(new Set(rows.map(row=>row.canonicalSourceId)).size,20);
  for(const q of rows){
   const id=q.canonicalSourceId;
   assert.match(id,/^sprint:(grid|line|lock|wheel):[0-9.]+$/);
   const description=[q[0],q[1],q[2][q[3]]];
   if(keyed.has(id))assert.deepEqual(description,keyed.get(id));
   keyed.set(id,description);
  }
 }
 console.log('PASS: 60 social prompts, 2 days, 2 players and 2,000 shuffled sprint identities.');
}
