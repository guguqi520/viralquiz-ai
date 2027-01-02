/* Public connected-story catalogue: structure, translation parity and mechanisms. */
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const window={};vm.runInNewContext(fs.readFileSync("midnight-adventures.js","utf8"),{window});const A=window.VQMidnightAdventures;
assert.equal(A.locales.length,10);
const ids=new Set(),starts=new Set(),solutions=new Set(),prompts=new Set();
// Independent editorial answer key, checked against the literal evidence rows.
const expected={
 moonstone:["4","21:14","C","R-08","B","210","D","C","A B C"],
 "blue-envelope":["B","2","C","L","C","2","D","B","C B A"],
 "fourth-bell":["20:13","B C A","C","P-07","2","D","07","C","A B C"],
 "empty-corridor":["B","C","450","B","11 m","B","C","D","M D S"],
 "last-train":["B 0  C 1","C","C3","▲","B","20","A","D","K F V"],
 "lantern-window":["C","A","C","D","B","↓","D","8","L M W"],
 observatory:["C","65","B","C","B","321","D","B P S","A"],
 "clockwork-garden":["B","D","C","(2,2)","C","D","2513","A","↓ S"],
 "weightless-parcel":["160","C","D","B","A B C","C","160","A","B"],
 "silent-applause":["C","D","B","0","C","12","D","A","A B C"],
};
for(const [category,items] of Object.entries(A.files)){
 assert.equal(items.length,2,category);
 for(const [index,item] of items.entries()){
  assert(!ids.has(item.id));ids.add(item.id);assert.equal(item.copy.length,10);
  for(const lang of A.locales){
   const e=A.get(category,index,lang);assert.equal(e.total,10);assert.equal(e.evidence.length,4);assert.equal(e.theories.length,4);
   assert.equal(new Set(e.theories).size,4);assert(e.correct>=0&&e.correct<4);
   for(const str of [e.title,e.intro,...e.evidence,...e.theories,e.ending,...Object.values(A.ui(lang))])assert(typeof str==="string"&&str.trim());
   assert(!starts.has(lang+"|"+e.intro));starts.add(lang+"|"+e.intro);
   for(let i=0;i<10;i++){
    const p=A.puzzle(e,i);
    if(i<9){
     assert.equal(p.solution,expected[item.id][i],item.id+" "+i+" "+lang);
     assert(p.prompt?.trim()&&p.prompt!==A.ui(lang)["p"+i],item.id+" "+i+" "+lang);
     assert(!prompts.has(lang+"|"+p.prompt),"re-used narrative prompt");prompts.add(lang+"|"+p.prompt);
     assert(p.board.length&&A.proof(p).trim());
    }
    if(p.kind==="choice"&&i!==9){assert.equal(p.options.length,4);assert.equal(new Set(p.options).size,4);assert(p.options.includes(p.solution),item.id+" "+i);}
    if(p.kind==="code")assert(/^\d+$/.test(p.solution));
    if(p.kind==="sequence")assert.equal(new Set(p.solution.split(" ")).size,p.options.length);
    if(i===9){assert.equal(p.solution,String(e.correct));assert.equal(p.options.length,4);assert.equal(p.options[e.correct].text,e.theories[e.correct]);}
    if(lang==="en"){const id=JSON.stringify([i,p.board,p.solution]);if(i<9){assert(!solutions.has(id),item.id+" "+i+" duplicate");solutions.add(id);}}
   }
  }
 }
}
assert.equal(prompts.size,900);assert.equal(ids.size,10);assert.equal(starts.size,100);
console.log("PASS 10 original complete story files × 10 languages × 10 stages; unique dilemmas, mechanics and final theories.");

require('./midnight_evidence_test.cjs');

// Free standalone chapters use locale-specific follow-ups. The reader hides
// everything after the final question mark until the player opens that clue.
const freeWindow={};
vm.runInNewContext(fs.readFileSync('midnight-free.js','utf8'),{window:freeWindow});
let read=0,followUps=0;
for(const [file,entries] of Object.entries(freeWindow.VQMidnightFree)){
 assert.equal(entries.length,20);
 for(const {q,a} of entries){
  assert.ok(Number.isInteger(a.k)&&a.k>=0&&a.k<4);
  for(const lang of A.locales){
   const [stem,options,clues]=q[lang];
   assert.ok(stem.trim()&&a[lang].trim());
   assert.equal(options.length,4);
   const labels=options.map(v=>v.normalize('NFKC').trim().toLowerCase());
   assert.equal(new Set(labels).size,4);
   assert.ok(labels.every(Boolean));
   assert.equal(clues.length,file==='twist'?2:0);
   for(const line of clues){
    const split=Math.max(line.lastIndexOf('?'),line.lastIndexOf('？'));
    assert.ok(split>0&&line.slice(split+1).trim());
    followUps++;
   }
   read++;
  }
 }
}
assert.equal(read,1000);
assert.equal(followUps,400);
