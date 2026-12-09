"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../quiz-coach.js"),"utf8");
const sandbox={module:{exports:{}},Math:Object.assign(Object.create(Math),{random:()=>0})};
vm.runInNewContext(source,sandbox);
const coach=sandbox.module.exports;
assert.equal(typeof coach.make,"function");
const seen=new Set();
for(let i=0;i<6;i++){
 const msg=coach.make({score:5,total:5,streak:0,timeouts:0});
 assert.equal(msg.length,2);
 assert(msg[0].length>20&&msg[1].length>10);
 assert(!seen.has(msg[0]),"Perfect-score compliments should not repeat within the first six rounds.");
 seen.add(msg[0]);
}
const roast=[];
for(let i=0;i<12;i++)roast.push(coach.make({score:0,total:5,streak:0,timeouts:0})[1]);
for(let i=1;i<roast.length;i++)assert.notEqual(roast[i],roast[i-1],"Never repeat adjacent feedback.");
assert(roast.some(x=>x.includes("菜")||x.includes("翻车")||x.includes("全军覆没")),"Low-score feedback occasionally uses friendly teasing.");
const polite=coach.make({personality:true,score:0})[1];
assert(!/菜|翻车|全军覆没/.test(polite),"Personality polls must never be scored as failures.");
const index=fs.readFileSync(path.join(__dirname,"../index.html"),"utf8");
for(const phrase of ["quiz-coach.js?v=1","resultEncouragement()","coachRefresh()","coachMessage=null;trackGame","你的答题陪练 · 自动生成"])assert(index.includes(phrase),phrase);
assert(!source.includes("fetch("));
console.log("PASS bilingual varied coach phrases, score-based playful teasing, no adjacent repeats, no network calls.");
