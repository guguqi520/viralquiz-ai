"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const script=fs.readFileSync(path.join(root,"featured-free.js"),"utf8");
const context=vm.createContext({});
vm.runInContext(script,context);
const bank=vm.runInContext("FREE_FEATURED_QUESTIONS",context);
assert.equal(bank.length,15);
const explanations=vm.runInContext("FREE_FEATURED_EXPLANATIONS",context);
assert.equal(explanations.size,bank.length);
assert.equal(new Set(bank.map(q=>q[0])).size,15);
assert.equal(new Set(bank.map(q=>q[1])).size,15);
for(const [i,q] of bank.entries()){
 assert.equal(q.length,4,`row ${i} malformed`);
 assert.ok(q[0].length>=12 && q[1].length>=6);
 assert.equal(q[2].length,4);
 assert.ok(Number.isInteger(q[3])&&q[3]>=0&&q[3]<4);
 assert.equal(new Set(q[2].map(v=>v.split("|")[0])).size,4);
 assert.equal(new Set(q[2].map(v=>v.split("|")[1])).size,4);
 assert.ok(q[2].every(v=>v.split("|").length===2));
 assert.ok(!/[<>&]/.test(q[0]+q[1]+q[2].join("")));
 assert.ok(explanations.get(q[0]).every(x=>x.length>12));
}
const index=fs.readFileSync(path.join(root,"index.html"),"utf8");
for(const term of ['featured-free.js?v=1',"function featuredFreeTile()","start('featured')","game=id==='featured'","featuredFreeExplanation(q,l)","else if(id==='featured'"]){
 assert(index.includes(term),term);
}
assert(!script.includes("fetch(") && !script.includes("localStorage"));
assert(!script.toLowerCase().includes("adult")||script.includes("adult bank"));
console.log("PASS: 15 bilingual distinct original featured puzzles, mapped explanations, local-only timed game entry.");
