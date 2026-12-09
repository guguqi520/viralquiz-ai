"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.resolve(__dirname,"..");
const store=new Map();
const localStorage={
 getItem:key=>store.has(key)?store.get(key):null,
 setItem:(key,value)=>store.set(key,String(value)),
 removeItem:key=>store.delete(key),
};
const context=vm.createContext({
 localStorage,Math,JSON,Map,Set,Number,Array,console,
 shuffle:(items,r)=>{const out=[...items];for(let i=out.length-1;i>0;i--){
   const j=Math.floor(r()*(i+1));[out[i],out[j]]=[out[j],out[i]];
 }return out;},
});
vm.runInContext(fs.readFileSync(path.join(root,"smart.js"),"utf8"),context);
vm.runInContext(fs.readFileSync(path.join(root,"questions.js"),"utf8"),context);
const fingerprint=q=>JSON.stringify([q[0].normalize("NFKC").toLowerCase()
 .replace(/[^\p{L}\p{N}]/gu,""),q[2],q.length===4?q[3]:null]);
const uniqueIndices=pool=>vm.runInContext("uniqueQuestionIndices",context)(pool);
const uniquePool=pool=>vm.runInContext("uniqueQuizPool",context)(pool);
const fresh=(pool,key,persist=true)=>vm.runInContext("freshRound",context)(pool,key,persist);
const groups=vm.runInContext("data",context);
const visual=groups.find(group=>group.id==="visual").q;
assert.equal(visual.length,130);
assert.equal(uniqueIndices(visual).length,126,
 "Four repeated 16-symbol boards must be identified as exact duplicates");
assert.equal(uniquePool(visual).length,126);
const seen=new Set();
for(let round=0;round<5;round++){
 const dealt=fresh(visual,"visual-dedupe-test");
 assert.equal(dealt.length,5);
 const keys=dealt.map(fingerprint);
 assert.equal(new Set(keys).size,5,"One round must not contain the same board twice");
 for(const key of keys){
  assert(!seen.has(key),"Until deck exhausts, no exact board may appear twice");
  seen.add(key);
 }
}
const sample=[
 ["Puzzle α","题目甲",["a","b","c","d"],1],
 ["Puzzle β","题目乙",["a","b","c","d"],2],
 ["Puzzle α","题目甲",["a","b","c","d"],1],
 ["Puzzle γ","题目丙",["a","b","c","d"],1],
 ["Puzzle δ","题目丁",["a","b","c","d"],1],
 ["Puzzle ε","题目戊",["a","b","c","d"],2],
 ["Puzzle ζ","题目己",["a","b","c","d"],1],
 ["Puzzle β","题目乙",["a","b","c","d"],2],
];
assert.equal(uniqueIndices(sample).length,6);
store.set("vq29deck:legacy",JSON.stringify([2,7]));
const dealt=fresh(sample,"legacy");
assert.equal(dealt.length,5);
assert.equal(new Set(dealt.map(fingerprint)).size,5);
const saved=JSON.parse(store.get("vq29deck:legacy"));
assert(saved.every(index=>uniqueIndices(sample).includes(index)),
 "Old duplicate-index deck state must normalize to original canonical indices");
assert.equal(saved.length,new Set(saved).size);
const seededDaily=uniquePool(groups.filter(group=>group.id!=="personality")
 .flatMap(group=>group.q));
assert.equal(new Set(seededDaily.map(fingerprint)).size,seededDaily.length,
 "Seeded daily selection must draw from unique content");
const home=fs.readFileSync(path.join(root,"index.html"),"utf8");
assert(home.includes("id==='daily'?uniqueQuizPool(game.q):game.q"),
 "Daily gameplay must use stable unique-question pool");
assert(home.includes("ix.map(i=>game.q[i])"),
 "Old shared rounds must retain original question indices");
console.log("OK: 4 exact duplicates excluded from live deck; no-repeat rotation and old share indices preserved.");
