"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"..");
const html=fs.readFileSync(path.join(root,"account-deletion.html"),"utf8");
const keys=[...html.matchAll(/data-i18n(?:-title)?="(account\.[^"]+)"/g)].map(m=>m[1]);
const languages=["en","zh-CN","es","pt-BR","ja","de","fr"];
assert(keys.length>20);
let catalogs;
vm.runInNewContext(fs.readFileSync(path.join(root,"i18n-account.js"),"utf8"),{
 VQLocale:{register:(namespace,entries)=>{assert.equal(namespace,"account");catalogs=entries;}}
});
const expectedKeys=Object.keys(catalogs.en).sort();
for(const lang of languages){
 assert.deepEqual(Object.keys(catalogs[lang]).sort(),expectedKeys,"Missing translation keys: "+lang);
 assert(Object.values(catalogs[lang]).every(s=>typeof s==="string"&&s.trim()),lang);
 const listeners={},attrs={},storage=new Map(),mail={setAttribute:(k,v)=>attrs[k]=v};
 const document={
  readyState:"loading",documentElement:{dataset:{}},
  addEventListener:(name,fn)=>(listeners[name]??=[]).push(fn),
  querySelectorAll:selector=>selector==="[data-account-deletion-mail]"?[mail]:[],
  querySelector:()=>null,getElementById:()=>null
 };
 const context=vm.createContext({document,URL,Intl,encodeURIComponent,navigator:{language:lang},
  location:{href:"https://playviralquiz.com/account-deletion.html?lang="+lang,origin:"https://playviralquiz.com"},
  localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
  fetch:()=>{throw Error("Deletion page must not transmit data automatically")}
 });
 for(const file of ["i18n.js","i18n-account.js"])vm.runInContext(fs.readFileSync(path.join(root,file),"utf8"),context);
 for(const fn of listeners.DOMContentLoaded||[])fn();
 for(const key of [...keys,"account.link","account.entryHeading","account.entryBody"]){
  const value=context.VQLocale.message(key);
  assert.equal(value,catalogs[lang][key.slice("account.".length)],key+" "+lang);
 }
 assert.equal(context.VQLocale.getMissing().length,0);
 const request=new URL(attrs.href);
 assert.equal(request.protocol,"mailto:");
 assert.equal(request.pathname,"viralquizai@gmail.com");
 assert.deepEqual([...request.searchParams.keys()].sort(),["body","subject"]);
 assert.equal(request.searchParams.get("subject"),catalogs[lang].mailSubject);
 assert.equal(request.searchParams.get("body"),catalogs[lang].mailBody);
 assert.equal(document.documentElement.lang,lang);
 if(lang!=="en")assert.notEqual(catalogs[lang].mailSubject,catalogs.en.mailSubject);
}
console.log("Account deletion: seven complete catalogs, localized mail drafts, no automatic network call.");
