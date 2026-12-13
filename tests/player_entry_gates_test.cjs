"use strict";
// Synthetic authentication and a delegated puzzle entry only. No real account,
// SDK, media, network request or puzzle-runtime acceptance is claimed here.
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const html=fs.readFileSync("index.html","utf8");
function part(start,end){return html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));}
function blocked(url="https://playviralquiz.com/?play=1&quiz=logic&q=0"){
 const attempts=[],elements=new Map();
 const ctx={URL,URLSearchParams,location:new URL(url),dailyFreshRequest:0,
  localStorage:{getItem:()=>null},document:{documentElement:{},querySelectorAll:()=>[],getElementById(id){if(!elements.has(id))elements.set(id,{});return elements.get(id);}},
  VQPlayer:{route:id=>"index.html?quiz="+id,require(_resume,url){attempts.push(url);return false;},begin(){throw Error("Must not start measurement before account gate")}},
  VQPuzzleLab:{start(){throw Error("Must not start the replacement puzzle before account gate")}},
  fetch(){throw Error("Must not fetch playable questions before the gate")},addEventListener(){},active:"memory"};
 ctx.window=ctx;vm.createContext(ctx);return {ctx,attempts};
}
const settle=async()=>{for(let i=0;i<60;i++)await Promise.resolve();};
function retiredVideo({signedIn=false,confirmed=true,authStatus=200,withPlayer=true}={}){
 const starts=[],requests=[],redirects=[],media=[],storage=new Map(),elements=new Map();
 const session=()=>storage.set("viralquiz_auth_tab_session",JSON.stringify({token:"synthetic.jwt.token",refresh:"synthetic-refresh-token"}));
 if(signedIn)session();
 function node(){return {textContent:"",children:[],setAttribute(){},append(...v){this.children.push(...v)},prepend(...v){this.children.unshift(...v)},replaceChildren(...v){this.children=v},remove(){elements.delete(this.id)}};}
 const noMedia=kind=>{media.push(kind);throw Error("Retired video entry must not load "+kind);};
 const body=node(),document={documentElement:{dataset:{}},body,querySelector:()=>body,getElementById:id=>elements.get(id)||null,addEventListener(){},
  createElement(tag){if(["audio","video","source","track"].includes(tag))return noMedia(tag);const item=node();Object.defineProperty(item,"id",{get(){return this._id},set(id){this._id=id;elements.set(id,this)}});return item;}};
 const ctx={URL,URLSearchParams,AbortController,console,document,app:node(),
  location:{origin:"https://playviralquiz.com",href:"https://playviralquiz.com/index.html?quiz=video",assign:url=>redirects.push(url)},
  localStorage:{getItem:()=>null},sessionStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
  setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,addEventListener(){},
  VQPuzzleLab:{start:kind=>starts.push(kind)},Audio:function(){return noMedia("Audio")},
  speechSynthesis:{speak(){noMedia("speech")}},SpeechSynthesisUtterance:function(){return noMedia("speech")},
  fetch:async(url,options)=>{
   requests.push(url);assert.equal(url,"https://trfnodkchvztuomvvtkm.supabase.co/auth/v1/user","Only the normal synthetic auth lookup is allowed");
   assert.equal(options.method,"GET");assert.equal(options.headers.Authorization,"Bearer synthetic.jwt.token");
   return {ok:authStatus===200,status:authStatus,json:async()=>({id:"synthetic-player",email:"fixture@example.invalid",email_confirmed_at:confirmed?"2026-12-13T00:00:00Z":null})};
  }};
 ctx.window=ctx;vm.createContext(ctx);
 if(withPlayer)vm.runInContext(fs.readFileSync("player-client.js","utf8"),ctx,{filename:"player-client.js"});
 vm.runInContext(fs.readFileSync("video.js","utf8"),ctx,{filename:"video.js"});
 return {ctx,starts,requests,redirects,media,session};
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
 const legacy=retiredVideo();legacy.ctx.videoOpen(0);await settle();
 assert.equal(legacy.starts.length,0,"A signed-out legacy video link cannot start a puzzle");
 assert.equal(legacy.requests.length,0,"No auth or media fetch without a saved session");
 assert.equal(new URL(legacy.redirects[0],legacy.ctx.location.origin).searchParams.get("next"),"index.html?quiz=puzzle-rules","Sign-in continues to the replacement round, not the retired clip");
 legacy.session();legacy.ctx.videoOpen(999);await settle();
 assert.deepEqual(legacy.starts,["rules"],"A verified account continues exactly once to Rule Machine, regardless of the old clip index");
 assert.equal(legacy.requests.length,1);assert.deepEqual(legacy.media,[]);
 for(const id of ["puzzle-rules","puzzle-balance","puzzle-repair"]){
  assert.equal(legacy.ctx.VQPlayer.route(id,17),"index.html?quiz="+id+"&seed=17");
  const target="index.html?quiz="+id+"&seed=17&lang=de";
  assert.equal(legacy.ctx.VQPlayer.continuation(target),target,"Each replacement game survives sign-in sanitization");
  assert.equal(new URL(legacy.ctx.VQPlayer.accountLink(target),legacy.ctx.location.origin).searchParams.get("next"),target);
 }
 assert.equal(legacy.ctx.VQPlayer.continuation("index.html?quiz=puzzle-admin&paid=true"),"index.html","The new routes do not admit arbitrary play IDs");
 assert.equal(legacy.ctx.VQPlayer.continuation("https://untrusted.invalid/index.html?quiz=puzzle-rules"),null);
 for(const options of [{signedIn:true,confirmed:false},{signedIn:true,authStatus:503},{withPlayer:false}]){
  const denied=retiredVideo(options);denied.ctx.videoOpen(0);await settle();
  assert.deepEqual(denied.starts,[],"Unverified, unavailable or missing account gates never delegate to gameplay");
  assert.deepEqual(denied.media,[]);
 }
 assert(!/<script\b[^>]*\bsrc=["'][^"']*\bvoice\.js(?:[?"'])/i.test(html),"The homepage must not load the retired voice player");
 for(const file of ["index.html","free-library.html","premium-library.html"]){const page=fs.readFileSync(file,"utf8");assert(page.includes('player-client.js?v=1'));assert(page.includes('player-clock.js?v=1'));}
 console.log("PASS: existing entry gates remain closed when signed out; retired video delegates only after verified login, never loads media, and all three puzzle routes survive safe continuation.");
})().catch(error=>{console.error(error);process.exitCode=1});
