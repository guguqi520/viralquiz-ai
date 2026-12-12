"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const [path,origin,expected]=process.argv.slice(2),source=fs.readFileSync(path,"utf8");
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
