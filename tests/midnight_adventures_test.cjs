/* Public connected-story catalogue: structure, translation parity and mechanisms. */
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const window={};vm.runInNewContext(fs.readFileSync("midnight-adventures.js","utf8"),{window});const A=window.VQMidnightAdventures;
assert.equal(A.locales.length,10);
const ids=new Set(),starts=new Set(),solutions=new Set();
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
    if(p.kind==="choice"&&i!==9){assert.equal(p.options.length,4);assert.equal(new Set(p.options).size,4);assert(p.options.includes(p.solution),item.id+" "+i);}
    if(p.kind==="code")assert(/^\d+$/.test(p.solution));
    if(p.kind==="sequence")assert.equal(new Set(p.solution.split(" ")).size,p.options.length);
    if(i===9){assert.equal(p.solution,String(e.correct));assert.equal(p.options.length,4);assert.equal(p.options[e.correct].text,e.theories[e.correct]);}
    if(lang==="en"){const id=JSON.stringify([i,p.board,p.solution]);if(i<9){assert(!solutions.has(id),item.id+" "+i+" duplicate");solutions.add(id);}}
   }
  }
 }
}
assert.equal(ids.size,10);assert.equal(starts.size,100);
console.log("PASS 10 original complete story files × 10 languages × 10 stages; unique dilemmas, mechanics and final theories.");
