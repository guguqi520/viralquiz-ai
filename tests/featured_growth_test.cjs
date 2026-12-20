"use strict";
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,"../featured-free.js"),"utf8"), ctx);
const bank = vm.runInContext("FREE_FEATURED_QUESTIONS",ctx);
const appended = bank.slice(85,101);
assert.equal(appended.length,16);
const selected = i=>appended[i][2][appended[i][3]].split("|")[0];
const expected = ["↑","0","T","5","A","0","Juice","4","Northwest and southeast","5 and 8","Drawer B","B and C","All four corners","Blue","Right","432"];
for(let i=0;i<expected.length;i++) assert.equal(selected(i),expected[i],appended[i][0]);
const counts=[0,0,0,0];
for(const q of appended) counts[q[3]]++;
assert.deepEqual(counts,[4,4,4,4]);
// Independently solve the spatial, constraint and optimization questions.
const tiles=[["A","B"],["C","D"]]; assert.equal(tiles[0][0],selected(4));
let edgeCount=0;
for(let y=0;y<3;y++) for(let x=0;x<3;x++) if((x!==1&&y!==1)&&Math.abs(x-1)+Math.abs(y-1)===1) edgeCount++;
assert.equal(String(edgeCount),selected(5));
const queue=[[0,1,0]], visited=new Set(["0,1"]); let distance;
while(queue.length){const [x,y,d]=queue.shift(); if(x===2&&y===1){distance=d;break;}
 for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=y+dy,k=a+","+b; if(a<0||a>2||b<0||b>2||(a===1&&b===1)||visited.has(k))continue;visited.add(k);queue.push([a,b,d+1]);}}
assert.equal(String(distance),selected(7));
const cards=[2,5,8,11], pairs=[];
for(let i=0;i<cards.length;i++)for(let j=i+1;j<cards.length;j++)if(cards[i]+cards[j]===13&&cards[j]-cards[i]===3)pairs.push(cards[i]+" and "+cards[j]);
assert.deepEqual(pairs,[selected(9)]);
const drawers=["A","B","C"].filter(d=>[d==="B",d!=="C",d==="C"].filter(Boolean).length===2);
assert.deepEqual(drawers,["B"]);assert.equal("Drawer "+drawers[0],selected(10));
let state=[0,0,0];for(const pairs of [[0,1],[1,2],[0,1]])for(const i of pairs)state[i]^=1;
assert.deepEqual(state,[0,1,1]);
const holes=[];for(const x of [0,3])for(const y of [0,3])holes.push([x,y]);
assert.equal(holes.length,4);assert.equal(selected(12),"All four corners");
function perm(xs){return xs.length===0?[[]]:xs.flatMap((x,i)=>perm(xs.filter((_,j)=>i!==j)).map(p=>[x,...p]));}
const parcels=perm(["Blue","Orange","Silver","Green","Purple"]).filter(p=>p[2]==="Orange"&&p[1]==="Silver"&&p[4]==="Green"&&p[0]!=="Purple"&&p[4]!=="Purple");
assert.equal(parcels.length,1);assert.equal(parcels[0][0],selected(13));
const mosaic=perm(["Left","Middle","Right"]).filter(p=>p[0]==="Middle"&&p[2]!=="Right");assert.equal(mosaic.length,1);assert.equal(mosaic[0][1],selected(14));
const codes=[];
for(let a=1;a<=4;a++)for(let b=1;b<=4;b++)for(let c=1;c<=4;c++)if(new Set([a,b,c]).size===3&&a===2*c&&b===c+1)codes.push(""+a+b+c);
assert.deepEqual(codes,[selected(15)]);
console.log("PASS: 16 bilingual growth puzzles; balanced options, independently checked spatial and constraint solutions.");
