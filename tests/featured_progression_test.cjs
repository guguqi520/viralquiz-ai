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
assert.equal(bank.length,85);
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
assert(index.includes("featured-progression.js?v=1"));
assert(index.includes("VQFeaturedProgression.choose(game.q"));
console.log("PASS: 85 featured puzzles tiered, no repeat in a round, predictable 1/2/2 progression, no API use.");
