"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const names=require("../app-names.json");
const args=process.argv.slice(2);
assert(args.length===0||(args.length===3&&args.every(value=>value.length>0)),
 "Usage: native_public_sharing_test.cjs [source-path origin expected-origin]");
// The native_* CI glob runs this file directly; Python also supplies packaged sources.
const [path,origin,expected]=args.length?args:[require("node:path").join(__dirname,"..","index.html"),"https://preview.example","https://preview.example"];
const source=fs.readFileSync(path,"utf8"),start=source.indexOf("async function shareExtra(){"),end=source.indexOf("\nfooter();",start);
assert(start>=0&&end>start,"Expected the actual packaged extra-game share handler");
(async()=>{
 let count=0;
 for(const locale of Object.keys(names)){
  for(const active of ["memory","reflex","speed"]){
   for(const channel of ["share","clipboard","cancelled"]){
    let sharedTitle;
    const calls=[],status={textContent:""};
    const box={URL,location:{href:origin+"/index.html?private=drop-me#old"},active,VQLocale:{get:()=>locale,appName:()=>names[locale]},
     navigator:channel==="clipboard"?{clipboard:{writeText:async value=>calls.push(value)}}:{share:async value=>{sharedTitle=value.title;if(channel==="cancelled")throw Error("cancelled");calls.push(value.url)}},
     document:{getElementById:id=>{assert.equal(id,"status");return status}},t:en=>en};
    vm.createContext(box);vm.runInContext(source.slice(start,end),box);await vm.runInContext("shareExtra()",box);
    const value=channel==="cancelled"?status.textContent:calls[0],url=new URL(value);
    if(channel!=="clipboard")assert.equal(sharedTitle,names[locale]);
    assert.equal(url.origin,expected);assert.equal(url.searchParams.get("quiz"),active);assert.equal(url.searchParams.get("lang"),locale);
    assert.deepEqual([...url.searchParams.keys()].sort(),["lang","quiz"]);assert.equal(url.hash,"");
    if(expected==="https://playviralquiz.com")assert(!value.includes("localhost"));
    count++;
   }
  }
 }
 console.log(`PASS: ${count} extra-game shares preserve public target, locale and game across share/clipboard/cancelled paths.`);
})().catch(error=>{console.error(error);process.exitCode=1});
