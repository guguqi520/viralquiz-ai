"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../visual-arcade.js"),"utf8");
const html=fs.readFileSync(path.join(__dirname,"../index.html"),"utf8");
const render={innerHTML:""};
const timer={textContent:"",classList:{toggle(){}}};
const ctx={window:null,app:render,mode:"home",t:(a)=>a,
 document:{getElementById:id=>id==="vq-visual-time"?timer:null},
 VQQuizClock:{createQuizCountdown:({onTick,onExpire,seconds})=>({start(){onTick(seconds);this.expire=onExpire},stop(){},remaining(){return seconds;}})},
 trackGame(){},quizClockStop(){},home(){}};
ctx.window=ctx;
vm.createContext(ctx);
vm.runInContext(source,ctx);
const arcade=ctx.VQVisualArcade;
assert.equal(arcade.items.length,15,"Only unambiguous approved arcade items are public");
assert.equal(new Set(arcade.items.map(q=>q.id)).size,15);
for(const q of arcade.items){
 assert(["odd","pattern"].includes(q.kind));
 assert(q.prompt[0].length>=12 && q.prompt[1].length>=8,"Each bilingual prompt must be legible and complete.");
 assert(q.why.every(v=>v.length>=12));
 const options=q.kind==="odd"?q.cells:q.options;
 assert(options && options.length===(q.kind==="odd"?9:4));
 assert(q.answer>=0&&q.answer<options.length);
 if(q.kind==="odd"){
   const counts=options.reduce((m,v)=>(m.set(v,(m.get(v)||0)+1),m),new Map());
   assert.equal(counts.size,2);
   assert.equal(counts.get(options[q.answer]),1);
 }else{
   assert.equal(new Set(options).size,4);
   assert(q.sequence.includes("?"));
 }
}
assert(html.includes('visual-arcade.js?v=1'));
assert(html.includes("VQVisualArcade.start()"));
assert(html.includes("VQVisualArcade.stop()"));
assert(!/fetch\s*\(|https?:\/\//.test(source),"Arcade needs no API or remote assets");
arcade.start();
assert.equal(ctx.mode,"visualArcade");
assert(render.innerHTML.includes("VISUAL ARCADE"));
const firstQuestion=render.innerHTML;
arcade.relabel();
assert.equal(render.innerHTML,firstQuestion,"Changing language must not change question or reset progress.");

for(let n=0;n<5;n++){
 const question=arcade.items.find(q=>render.innerHTML.includes(q.prompt[0]));
 assert(question);
 arcade.choose(question.answer);
 assert(render.innerHTML.includes("Nicely spotted!"));
 arcade.advance();
}
assert.equal(ctx.mode,"visualArcadeResult");
assert(render.innerHTML.includes("5/5"));
arcade.renderResult();
assert(render.innerHTML.includes("5/5"),"Language rerender must preserve the result.");
assert(html.includes("mode==='visualArcade'?VQVisualArcade.relabel()"));
assert(html.includes("mode==='visualArcadeResult'?VQVisualArcade.renderResult()"));
assert(source.includes("Math.random()*(i+1)"),"Unbiased Fisher-Yates shuffle expected.");
const seen=new Set();
for(let round=0;round<2;round++){
 arcade.start();
 for(let step=0;step<5;step++){
  const question=arcade.items.find(q=>render.innerHTML.includes(q.prompt[0]));
  assert(question);
  assert(!seen.has(question.id),"Visual replay should prefer unseen questions.");
  seen.add(question.id);
  arcade.choose(question.answer);
  arcade.advance();
 }
}
assert.equal(seen.size,10,"Two replay rounds should show ten different visual questions.");
arcade.stop();
console.log("PASS: 15 accessible visual arcade puzzles, five-question scoring, 10 distinct questions across 2 replays.");
