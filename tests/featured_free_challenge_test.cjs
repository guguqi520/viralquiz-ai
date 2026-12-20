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
assert.equal(bank.length,121);
const explanations=vm.runInContext("FREE_FEATURED_EXPLANATIONS",context);
assert.equal(explanations.size,bank.length);
assert.equal(new Set(bank.map(q=>q[0])).size,121);
assert.equal(new Set(bank.map(q=>q[1])).size,121);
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
// Audit concrete trick questions for unique answers, not just valid option indexes.
const lock=bank.find(q=>q[0].startsWith("A locked door has two clues:"));
assert(lock && lock[0].includes("less than 60"));
assert.equal(lock[2][lock[3]].split("|")[0],"45");
const validCodes=lock[2].map(v=>Number(v.split("|")[0])).filter(n=>n>40&&n<60&&n%5===0&&[...String(n)].reduce((a,d)=>a+Number(d),0)===9);
assert.equal(JSON.stringify(validCodes),JSON.stringify([45]),"Only one displayed answer may satisfy the lock clues.");
const timer=bank.find(q=>q[0].startsWith("A lighthouse flashes every"));
assert(timer && timer[2][timer[3]].startsWith("12:00:35"));
const selectPool=vm.runInContext("featuredFreeLogicPool",context);
const spam=[
 ["Complete the sequence: 1, 2, 3?","补全数列？",["1","2","3","4"],3],
 ["What is half of 40 plus 6?","四十的一半加六？",["1","2","3","4"],2],
 ["You have 6 coins and give away 5. Then you receive 4. How many remain?","剩余硬币？",["1","2","3","4"],1]
];
const distinct=[["Three people stand in line. Who is first?","谁在前面？",["A","B","C","D"],0]];
const good=selectPool([...spam,...distinct]);
assert.equal(good.length,122);
assert.ok(good.some(q=>q[0]===distinct[0][0]));
assert.ok(spam.every(q=>!good.some(item=>item[0]===q[0])));
const index=fs.readFileSync(path.join(root,"index.html"),"utf8");
for(const term of ['featured-free.js?v=3',"function featuredFreeTile()","start('featured')","game=id==='featured'","featuredFreeExplanation(q,l)","featuredFreeLogicPool(game.q)","else if(id==='featured'"]){
 assert(index.includes(term),term);
}
assert(index.includes("game.id!=='personality'&&featuredFreeExplanation(q,l)"),"Curated explanations should also be available in regular logic and daily rounds.");
assert(index.includes("random-diverse-v1"),"Random rounds should use the curated diverse deck.");
assert(index.includes("concat(FREE_FEATURED_QUESTIONS)"),"Random share indices preserve the existing base order.");
assert(index.includes("function freePoolSize(id)"),"Homepage category count must be derived from playable bank.");
assert(index.includes("uniqueQuizPool(pool).length"),"Category inventory should exclude exact duplicate question fingerprints.");
assert(!index.includes("freeLibraryMeta(freePoolSize(g.id)"),"Category cards must not expose bank sizes.");
assert(!index.includes("freeLibraryMeta(VQVisualArcade.items.length,15)"),"Visual arcade must not expose level inventory.");
assert(index.includes("选一关，敢不敢拿满分？"),"Keep the home entry concise and challenge-focused.");
assert(index.includes("不服？再来一局"),"Result screen should invite a rematch.");

assert(!script.includes("fetch(") && !script.includes("localStorage"));
assert(!script.toLowerCase().includes("adult")||script.includes("adult bank"));
console.log("PASS: 121 bilingual distinct original featured puzzles, mapped explanations, local-only timed game entry.");

require("./featured_growth_test.cjs");
require("./second_look_test.cjs");
