// Node-only offline regression for the deterministic, already-published free mix.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source=fs.readFileSync(new URL("../free-daily-mix.js",import.meta.url),"utf8");
const context=vm.createContext({});
vm.runInContext(source,context);
const select=(groups,date,visitor)=>vm.runInContext("dailyFreeMix",context)(groups,date,visitor);
const make=(id,n)=>({id,q:Array.from({length:n},(_,i)=>[
  id+" original question "+i+"?",id+" 第 "+i+" 题？",
  ["Alpha|甲","Beta|乙","Gamma|丙","Delta|丁"],i%4,
])});
const groups=[make("logic",25),make("trivia",18),make("visual",15),make("adult",30)];

test("perth-day selection is 5 unique published general-audience references",()=>{
  const round=select(groups,"2026-12-08");
  assert.equal(round.length,5);
  assert.equal(new Set(round.map(q=>q[0])).size,5);
  assert.equal(round.filter(q=>q[0].startsWith("logic")).length,2);
  assert.equal(round.filter(q=>q[0].startsWith("trivia")).length,2);
  assert.equal(round.filter(q=>q[0].startsWith("visual")).length,1);
  assert.ok(round.every(q=>!q[0].startsWith("adult")));
  for(const q of round)assert.ok(groups.some(g=>g.q.includes(q)));
});

test("same day gives same five questions and never mutates bank",()=>{
  const snapshot=JSON.stringify(groups);
  const one=select(groups,"2026-12-08").map(q=>q[0]);
  const two=select(groups,"2026-12-08").map(q=>q[0]);
  assert.deepEqual(one,two);
  assert.equal(JSON.stringify(groups),snapshot);
});

test("adjacent days have no repeated questions while the category banks have enough options",()=>{
  const days=["2026-12-08","2026-12-09","2026-12-10","2026-12-11"];
  const rounds=days.map(date=>select(groups,date));
  for(let i=1;i<rounds.length;i++){
    const previous=new Set(rounds[i-1].map(q=>q[0]));
    assert.equal(rounds[i].filter(q=>previous.has(q[0])).length,0,
      "Consecutive days should not repeat previously displayed questions.");
    assert.equal(rounds[i].length,5);
  }
});

test("nonexistent calendar dates are rejected",()=>{
  assert.equal(select(groups,"2026-02-30").length,0);
});

test("next day can change the selection without paid generation",()=>{
  const dates=["2026-12-08","2026-12-09","2026-12-10","2026-12-11"];
  const picks=dates.map(day=>JSON.stringify(select(groups,day).map(q=>q[0])));
  assert.ok(new Set(picks).size>=2);
  assert.ok(!source.includes("fetch("));
  assert.ok(!source.includes("OPENAI_API_KEY"));
});

test("visitor-specific picks vary between devices without generation",()=>{
  const visitors=["aabbccddeeff001122334455","11223344556677889900aabb","fedcba9876543210aabbccdd"];
  const first=visitors.map(id=>select(groups,"2026-12-09",id));
  // The test's shared select helper must forward the optional anonymous visitor id.
  for(const round of first)assert.equal(round.length,5);
  assert.ok(new Set(first.map(round=>round.map(q=>q[0]).join("|"))).size>=2);
  const same=select(groups,"2026-12-09",visitors[0]);
  assert.deepEqual(first[0].map(q=>q[0]),same.map(q=>q[0]));
  for(const visitor of visitors){
    const today=select(groups,"2026-12-09",visitor);
    const tomorrow=select(groups,"2026-12-10",visitor);
    assert.equal(new Set([...today,...tomorrow].map(q=>q[0])).size,10,
      "Enough content means a person's consecutive days should not repeat.");
  }
  assert.equal(select(groups,"2026-12-09","invalid seed!").length,0);
});

test("invalid or incomplete free data fails closed",()=>{
  assert.equal(select(groups,"2026/12/08").length,0);
  assert.equal(select(groups.filter(g=>g.id!=="visual"),"2026-12-08").length,0);
  assert.equal(select([make("logic",1),make("trivia",4),make("visual",4)],"2026-12-08").length,0);
});


test("duplicate puzzle across categories is replaced by a distinct option",()=>{
  const duplicate=["Shared puzzle?","重复题？",["A","B","C"],0];
  const g=[make("logic",6),make("trivia",6),make("visual",3)];
  g[0].q[0]=duplicate;
  g[1].q[0]=duplicate;
  const round=select(g,"2026-12-08");
  assert.equal(round.length,5);
  const fingerprints=round.map(q=>JSON.stringify([q[0].trim().toLowerCase(),q[2],q[3]]));
  assert.equal(new Set(fingerprints).size,5);
});

test("insufficient distinct questions across categories fails closed",()=>{
  const duplicate=["Repeated?","重复？",["A","B"],0];
  const g=[{id:"logic",q:[duplicate,duplicate]},{id:"trivia",q:[duplicate,duplicate]},{id:"visual",q:[duplicate]}];
  assert.equal(select(g,"2026-12-08").length,0);
});
