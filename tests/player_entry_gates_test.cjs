"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const html=fs.readFileSync("index.html","utf8");
function part(start,end){return html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));}
function blocked(url="https://playviralquiz.com/?play=1&quiz=logic"){
 const attempts=[],elements=new Map();
 const ctx={URL,URLSearchParams,location:new URL(url),
  localStorage:{getItem:()=>null},document:{documentElement:{},querySelectorAll:()=>[],getElementById(id){if(!elements.has(id))elements.set(id,{});return elements.get(id);}},
  VQPlayer:{route:id=>"index.html?quiz="+id,require(_resume,url){attempts.push(url);return false;},begin(){throw Error("Must not start measurement before account gate")}},
  fetch(){throw Error("Must not fetch playable questions before the gate")},addEventListener(){},active:"memory"};
 ctx.window=ctx;vm.createContext(ctx);return {ctx,attempts};
}
(async()=>{
 const cases=[
  [part("function start(id,s)","function quizCoachStatus()"),"start('logic')"],
  [part("function extraStart()","function react()"),"extraStart()"],
  [fs.readFileSync("daily.js","utf8"),"dailyFeaturedStart()"],
  [fs.readFileSync("daily.js","utf8"),"aiDailyStart()"],
  [fs.readFileSync("ai.js","utf8"),"aiStart()"],
  [fs.readFileSync("fortune-play.js","utf8"),"VQFortune.start('doors')"],
  [fs.readFileSync("visual-arcade.js","utf8"),"VQVisualArcade.start()"],
  [fs.readFileSync("relationship.js","utf8"),"coupleStart()"],
  [fs.readFileSync("video.js","utf8"),"videoOpen(0)"],
  [fs.readFileSync("social.js","utf8"),"sInit()"],
 ];
 for(const [source,invocation] of cases){const f=blocked();vm.runInContext(source,f.ctx);await vm.runInContext(invocation,f.ctx);assert.equal(f.attempts.length,1,invocation+" must stop at the account gate");}
 for(const [query,mode] of [["","challenge"],["?mode=learn","learn"],["?mode=challenge","challenge"],["?mode=admin","challenge"]]){
  const premium=blocked("https://playviralquiz.com/premium-library.html"+query);
  vm.runInContext(fs.readFileSync("premium-library.js","utf8"),premium.ctx);
  assert.deepEqual(premium.attempts,["premium-library.html?mode="+mode],
   "Premium must preserve a valid chosen mode at sign-in while stopping before gameplay");
 }
 for(const file of ["index.html","free-library.html","premium-library.html"]){const page=fs.readFileSync(file,"utf8");assert(page.includes('player-client.js?v=1'));assert(page.includes('player-clock.js?v=1'));}
 console.log("PASS: core, daily, AI, shared social, arcade, fortune, couple, video, mini-game and Premium entry paths stop before gameplay when signed out.");
})().catch(error=>{console.error(error);process.exitCode=1});
