"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const source=fs.readFileSync(path.join(root,"fortune-play.js"),"utf8");
const visual=fs.readFileSync(path.join(root,"visual.js"),"utf8");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
const app={innerHTML:""};
let chinese=0;
const context={window:null,app,mode:"home",t:(en,zh)=>chinese?zh:en,quizClockStop(){},trackGame(){},home(){},VQVisualArcade:{start(){},stop(){}}};
context.window=context;
vm.createContext(context);
vm.runInContext(source,context);
vm.runInContext(visual,context);
const game=context.VQFortune;
assert.equal(game.items.length,40,"Twenty doors plus twenty luck situations.");
for(const type of ["doors","luck"]){
 const pool=game.items.filter(q=>q.mode===type);
 assert.equal(pool.length,20);
 assert.equal(new Set(pool.map(q=>q.id)).size,20);
 for(const q of pool){
  assert.equal(q.prompt.length,2);
  assert(q.prompt.every(x=>x.length>=12));
  assert.equal(q.choices.length,3);
  assert.equal(q.replies.length,3);
  assert.equal(new Set(q.choices.map(v=>v[0])).size,3);
  for(const item of [...q.choices,...q.replies]){
   assert.equal(item.length,2);
   assert(item[0].length>4&&item[1].length>3);
  }
 }
 const seen=new Set();
 for(let round=0;round<4;round++){
  game.start(type);
  assert.equal(context.mode,"fortunePlay");
  for(let n=0;n<5;n++){
   const question=pool.find(q=>app.innerHTML.includes(q.prompt[0]));
   assert(question,"A full localized scenario must display.");
   assert(!seen.has(question.id),"The fallback deck should use each scenario once before repeating.");
   seen.add(question.id);
   const before=app.innerHTML;
   chinese=1;
   game.relabel();
   assert(app.innerHTML.includes(question.prompt[1]),"Language switch retains the same question.");
   chinese=0;
   game.relabel();
   assert.equal(app.innerHTML,before,"Switching languages must not change the selected question.");
   game.choose(n%3);
   assert(app.innerHTML.includes(question.replies[n%3][0]),"Answer must produce scenario-specific humor.");
   game.choose((n+1)%3);
   assert(app.innerHTML.includes(question.replies[n%3][0]),"Players cannot select twice for same prompt.");
   game.next();
  }
  assert.equal(context.mode,"fortuneResult");
  assert(app.innerHTML.includes("MAKE-BELIEVE FORTUNE"));
  chinese=1;game.relabel();
  assert(app.innerHTML.includes("虚构趣味运势"));
  chinese=0;game.relabel();
 }
 assert.equal(seen.size,20,"Four local rounds offer twenty distinct scenarios per category.");
}
const tiles=context.visualTiles();
assert(tiles.includes("VQFortune.start('doors')"));
assert(!tiles.includes("onclick=\"visualPlay('doors')\""),"One-off entry should be retired.");
assert(html.includes("fortune-play.js?v=1"));
assert(html.includes("VQFortune.start('luck')"));
require("./locale_surface_test.cjs").assertSharedLocaleReload({from:"zh-CN",to:"fr",quiz:"fortune-luck"});
assert(!/fetch\s*\(|https?:\/\//.test(source),"No network requests or paid API needed.");
assert(source.includes("no real predictions or guarantees"),"Disclose that fortunes are fictional.");
for(const outcome of ["大吉（娱乐版）","小吉","吉凶参半","小凶（搞笑限定）","大吉到离谱","好运加载中"])assert(source.includes(outcome),"Missing comic fortune tier: "+outcome);
console.log("PASS: 40 bilingual fictional fortune/door scenarios; four five-question rounds, humor, non-repeat and language switching.");
