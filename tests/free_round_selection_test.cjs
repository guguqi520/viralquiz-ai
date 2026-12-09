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
