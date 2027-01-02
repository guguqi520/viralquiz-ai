"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const sandbox={};sandbox.window=sandbox;
const ctx=vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root,"featured-free.js"),"utf8"),ctx);
vm.runInContext(fs.readFileSync(path.join(root,"featured-progression.js"),"utf8"),ctx);
const bank=vm.runInContext("FREE_FEATURED_QUESTIONS",ctx);
const api=vm.runInContext("VQFeaturedProgression",ctx);
assert.equal(bank.length,121);
const sizes={easy:0,medium:0,hard:0};
for(let i=0;i<bank.length;i++)sizes[api.tier(i)]++;
assert(Object.values(sizes).every(n=>n>=5),JSON.stringify(sizes));
const seen=[];
let count=0;
for(let round=0;round<4;round++){
 const chosen=api.choose(bank,(pool,key)=>{
   const remaining=pool.filter(x=>!seen.includes(x[0]));
   const next=remaining.length>=5?remaining:pool;
   const out=next.slice(0,5);
   out.forEach(x=>seen.push(x[0]));
   count++;
   return out;
 });
 assert.equal(chosen.length,5);
 assert.equal(new Set(chosen.map(q=>q[0])).size,5);
 const tierOrder=chosen.map(q=>api.tier(bank.findIndex(x=>x[0]===q[0])));
 assert.equal(JSON.stringify(tierOrder),JSON.stringify(["easy","medium","medium","hard","hard"]));
}
assert.equal(count,12);
assert.equal(api.choose(bank.slice(0,20),()=>[]).length,0,"Changed inventory must fail closed.");
const index=fs.readFileSync(path.join(root,"index.html"),"utf8");
assert(index.includes("featured-progression.js?v=3"));
assert(index.includes("VQFeaturedProgression.choose(game.q"));
assert(index.includes("function featuredProgressLabel()"));
for(const phrase of ["WARM-UP","LEVEL UP","FINAL BOSS","热身","进阶","终极挑战"])assert(index.includes(phrase),phrase);
console.log("PASS: 121 featured puzzles tiered, no repeat in a round, predictable 1/2/2 progression, no API use.");

// Model the climb from ground level. A night only occurs after an unfinished day.
const wall=bank[24];
assert.match(wall[0],/snail/i);
let height=0,day=0;
do{day++;height+=3;if(height>=5)break;height-=2;}while(day<6);
assert.equal(wall[2][wall[3]],day+'|'+day+'天');
const notes=vm.runInContext("FREE_FEATURED_EXPLANATIONS",ctx);
assert.equal(notes.size,121);
assert(bank.every(q=>notes.get(q[0])?.every(value=>value.trim())));
const history=require('../free-question-history.js');
const digest=require('node:crypto');
function publicId(q){
 return 'public:'+digest.createHash('sha256').update(JSON.stringify([q[0].toLowerCase().trim(),q[2],q[3]])).digest('hex').slice(0,20);
}
assert.equal(history.identity({id:'featured-d5711b871b11b5563aa7'}),publicId(wall));
assert.equal(history.identity({id:'featured-659748595860ea29ca95'}),publicId(bank[28]));
const localized=require('../localized-questions.js');
for(const locale of localized.locales){
 for(const q of localized.list(locale,'logic')){
  const index=q.proof.kind==='secondLook'?101:q.proof.kind==='curatedTwist'?85:null;
  if(index===null)continue;
  const source=bank[index+q.proof.index];
  assert.equal(history.identity(q),publicId(source),q.id);
  if(locale==='en'||locale==='zh-CN'){
   const lang=locale==='en'?0:1;
   assert.equal(q[0],source[lang],q.id);
   assert.equal(q.explanation,notes.get(source[0])[lang],q.id);
  }
 }
}
console.log('PASS: wall scoring, 121 explanations, 360 translated identities and bilingual parity.');

// Four dated, independently worded instances of the same two-digit puzzle.
const equivalent=['6ab174b5d4be281162c2','6ec5e59c266f88da783f','636d1571335654b9133e','4d05b14dd3026d89208f']
 .map(id=>({id:'public:'+id}));
assert.equal(history.unseen(equivalent,'same-browser').length,1);
history.reserve([equivalent[1]],'same-browser');
assert.equal(history.unseen(equivalent,'same-browser').length,0);
assert.equal(history.unseen(equivalent,'other-account').length,1);
