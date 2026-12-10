"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const policyCode=fs.readFileSync(path.join(root,"premium-adaptive-clock.js"),"utf8");
const clientCode=fs.readFileSync(path.join(root,"premium-library.js"),"utf8");
const context={window:{}};
vm.createContext(context);
vm.runInContext(policyCode,context);
const policy=context.window.VQPremiumTempo;
assert.equal(policy.initial().seconds,45);
let s=policy.advance(policy.initial(),{correct:true,timeout:false,elapsed:5});
assert.equal(s.seconds,35,"fast correct should shorten the next timer");
s=policy.advance(s,{correct:true,timeout:false,elapsed:3});
assert.equal(s.seconds,30,"second rapid correct should increase time pressure");
s=policy.advance(s,{correct:true,timeout:false,elapsed:2});
assert.equal(s.seconds,25,"clock must not go below 25 seconds");
s=policy.advance(s,{correct:false,timeout:false,elapsed:12});
assert.equal(s.seconds,55,"wrong answer should grant more time");
s=policy.advance(s,{correct:false,timeout:true,elapsed:55});
assert.equal(s.seconds,60,"timeout should grant the maximum next duration");
s=policy.advance(s,{correct:true,timeout:false,elapsed:40});
assert.equal(s.seconds,40,"normal correct answer should restore mild pressure");
assert.throws(()=>policy.advance(s,{correct:true,timeout:true,elapsed:4}),/Invalid/);
assert.throws(()=>policy.advance(s,{correct:true,timeout:false,elapsed:200}),/Invalid/);

const elements=new Map();
const element=tag=>({
 tag,textContent:"",disabled:false,children:[],
 classList:{add(){},remove(){}},
 replaceChildren(...args){this.children=[...args]},
 append(...args){this.children.push(...args)},
 prepend(...args){this.children.unshift(...args)},
 querySelector(name){return this.children.find(e=>e.tag===name)??null},
 querySelectorAll(name){return this.children.filter(e=>
  name==="button.option"?e.tag==="button"&&e.className==="option":e.tag==="button")},
 set className(x){this._cls=x},get className(){return this._cls}
});
const byId=id=>{if(!elements.has(id))elements.set(id,element("div"));return elements.get(id)};
const q={
 question_en:"How should the pattern continue?",question_zh:"数列如何继续？",
 options_en:["A","B","C","D"],options_zh:["甲","乙","丙","丁"]
};
const requests=[];
const limits=[];
const endpoints={
 list:{ok:true,question_ids:["gq-fixture-01","gq-fixture-02","gq-fixture-03"]},
 get:{ok:true,question:q},
 answer:{ok:true,is_correct:true}
};
const globals={
 window:{addEventListener(){},VQPremiumTempo:policy},
 document:{documentElement:{lang:"en"},title:"",createElement:element,
  getElementById:byId,querySelectorAll:()=>[]},
 localStorage:{getItem:()=>null,setItem(){}},
 sessionStorage:{getItem:()=>JSON.stringify({token:"test.jwt.token"})},
 fetch:async (url,opts)=>{
  const body=JSON.parse(opts.body);
  requests.push({action:body.action,question_id:body.question_id});
  const result=body.action==="answer"?{...endpoints.answer}:endpoints[body.action];
  return {ok:true,json:async()=>result};
 },
 setInterval:fn=>{limits.push(fn);return limits.length},
 clearInterval:()=>{},setTimeout:()=>1,clearTimeout:()=>{},
 AbortController:class{abort(){}},console
};
vm.createContext(globals);
vm.runInContext(clientCode,globals);
async function settle(){for(let i=0;i<125;i++)await Promise.resolve()}
(async()=>{
 await settle();
 assert.equal(requests.length,2);
 assert.equal(byId("question").children[0].textContent,"Time remaining: 45s");
 byId("question").querySelectorAll("button.option")[0].onclick();
 await settle();
 assert.equal(requests.at(-1).action,"answer");
 assert.equal(byId("feedback").children.some(c=>c.textContent.includes("35s")),true);
 byId("feedback").querySelectorAll("button")[0].onclick();
 await settle();
 assert.equal(byId("question").children[0].textContent,"Time remaining: 35s");
 const count=requests.length;
 byId("lang").onclick();
 await settle();
 assert.equal(requests.length,count,"language switch must not renew question/timer");
 endpoints.answer.is_correct=false;
 byId("question").querySelectorAll("button.option")[0].onclick();
 await settle();
 assert.equal(byId("feedback").children.some(c=>c.textContent.includes("55")),true);
 byId("feedback").querySelectorAll("button")[0].onclick();
 await settle();
 assert.equal(byId("question").children[0].textContent,"剩余时间：55秒");
 const counts=requests.reduce((a,x)=>(a[x.action]=(a[x.action]||0)+1,a),{});
 assert.deepEqual(counts,{list:1,get:3,answer:2},
  "Adaptive timer must not create new API calls, content fetches or payments");
 console.log("PASS: adaptive Premium 45 -> 35 -> 55 timers, trusted answers, language preserved.");
})().catch(e=>{console.error(e);process.exitCode=1});
