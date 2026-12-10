"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const source=fs.readFileSync(path.resolve(__dirname,"../premium-library.js"),"utf8");
let requests=[],intervals=0,clears=0;
const elements=new Map();
const element=tag=>({
 tag,textContent:"",disabled:false,children:[],
 classList:{add(){},remove(){}},
 replaceChildren(...args){this.children=[...args]},
 append(...args){this.children.push(...args)},
 prepend(...args){this.children.unshift(...args)},
 querySelector(name){return this.children.find(x=>name==="h3"&&x.tag==="h3")??null},
 querySelectorAll(name){return name==="button.option"?this.children.filter(x=>x.tag==="button"&&x.className==="option"):
 this.children.filter(x=>x.tag==="button")},
 set className(x){this._class=x},get className(){return this._class}
});
function byId(id){if(!elements.has(id))elements.set(id,element("div"));return elements.get(id)}
const question={question_en:"Which number is next?",question_zh:"下一个数字是什么？",
 options_en:["One","Two","Three","Four"],options_zh:["一","二","三","四"]};
const context={
 document:{documentElement:{lang:"en"},title:"",createElement:element,
 getElementById:byId,querySelectorAll:()=>[]},
 localStorage:{getItem:()=>null,setItem(){}},
 sessionStorage:{getItem:()=>JSON.stringify({token:"test.jwt.token"})},
 window:{addEventListener(){}},
 fetch:async (_url,options)=>{
  const body=JSON.parse(options.body);requests.push(body.action);
  const output=body.action==="list"?{ok:true,question_ids:["gq-synthetic0001"]}:
    body.action==="get"?{ok:true,question}:{ok:true,is_correct:true};
  return {ok:true,json:async()=>output};
 },
 setInterval:()=>{intervals++;return intervals},
 clearInterval:()=>{clears++},
 setTimeout:()=>1,clearTimeout:()=>{},
 AbortController:class{abort(){}},
 console
};
vm.createContext(context);
vm.runInContext(source,context);
async function settle(){for(let i=0;i<100;i++)await Promise.resolve();}
(async()=>{
 await settle();
 assert.deepEqual(requests,["list","get"],"initial challenge must load once");
 assert.equal(intervals,1,"initial timer must start once");
 const title=byId("question").querySelector("h3");
 assert.equal(title.textContent,question.question_en);
 const beforeRequests=requests.length,beforeTimers=intervals;
 byId("lang").onclick();
 await settle();
 assert.equal(byId("question").querySelector("h3").textContent,question.question_zh);
 assert.equal(requests.length,beforeRequests,"language change cannot re-request or restart a question");
 assert.equal(intervals,beforeTimers,"language change cannot reset timer");
 assert.equal(byId("question").querySelectorAll("button.option")[0].textContent,"A. 一");
 console.log("PASS: Premium starts one timed round; language switch preserves question and timer.");
})().catch(e=>{console.error(e);process.exitCode=1});
