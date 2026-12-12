"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const args=process.argv.slice(2);
assert(args.length===0||(args.length===3&&args.every(value=>value.length>0)),
 "Usage: native_social_sharing_test.cjs [source-path origin expected-origin]");
// The native_* CI glob runs this file directly; Python also supplies packaged sources.
const [path,origin,expected]=args.length?args:[require("node:path").join(__dirname,"..","social.js"),"https://preview.example","https://preview.example"];
const source=fs.readFileSync(path,"utf8");
const start=source.indexOf("function sUrl(card){"),end=source.indexOf("\nfunction sRows",start);
assert(start>=0&&end>start,"Expected the actual social-game share URL builder");
let count=0;
for(const locale of ["en","zh-CN","es","pt-BR","ja","de","fr"]){
 for(const type of ["logic","trivia","visual","personality","daily","aidaily","ai"]){
  for(const index of [0,38]){
   const box={URL,location:{href:origin+"/index.html?private=drop-me#old"},sState:{type},VQLocale:{get:()=>locale}};
   vm.createContext(box);vm.runInContext(source.slice(start,end),box);
   const url=new URL(vm.runInContext(`sUrl({index:${index}})`,box));
   assert.equal(url.origin,expected);assert.equal(url.searchParams.get("play"),"1");assert.equal(url.searchParams.get("quiz"),type);
   assert.equal(url.searchParams.get("q"),String(index));assert.equal(url.searchParams.get("lang"),locale);
   assert.deepEqual([...url.searchParams.keys()].sort(),["lang","play","q","quiz"]);
   assert.equal(url.hash,expected==="https://playviralquiz.com"?"":"#old");count++;
  }
 }
}
console.log(`PASS: ${count} social-question share URLs preserve question, mode, locale and public native origin.`);
