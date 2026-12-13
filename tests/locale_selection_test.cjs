"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../i18n.js"), "utf8");

function load({href="https://localhost/", language="en-US", languages,
               storage=new Map(), blockedStorage=false}={}) {
  const url=new URL(href), assigned=[];
  const context={URL, Intl, navigator:{language,languages},
    location:{href:url.href,origin:url.origin,assign:value=>assigned.push(value)},
    document:{documentElement:{dataset:{}}},
    localStorage:{
      getItem(key){if(blockedStorage)throw Error("storage unavailable");return storage.get(key)??null;},
      setItem(key,value){if(blockedStorage)throw Error("storage unavailable");storage.set(key,value);}
    }
  };
  context.window=context;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../i18n-new-locales.js"),"utf8"),context);
  vm.runInNewContext(source,context,{filename:"i18n.js"});
  return {api:context.VQLocale,document:context.document,storage,assigned};
}

test("first launch selects the first supported entry in the device language list",()=>{
  for(const [tag,expected] of [["en-AU","en"],["zh-Hans-CN","zh-CN"],["es-MX","es"],
    ["pt-BR","pt-BR"],["ja-JP","ja"],["de-DE","de"],["fr-CA","fr"]]){
    const f=load({language:"it-IT",languages:["it-IT",tag,"en-US"]});
    assert.equal(f.api.get(),expected,tag);
    assert.equal(f.document.documentElement.lang,expected);
  }
  assert.equal(load({language:"it-IT",languages:["it-IT","fr-FR","de-DE"]}).api.get(),"fr");
  assert.equal(load({language:"en-US",languages:["ja-JP","en-US"]}).api.get(),"ja",
    "The ordered preference list takes precedence over a stale singular value");
});

test("explicit URL and stored selections keep their existing priority over device languages",()=>{
  const storage=new Map([["vq.locale","fr"],["vq2lang","1"]]);
  const selected=load({href:"https://localhost/?lang=ja",language:"de-DE",languages:["pt-BR"],storage});
  assert.equal(selected.api.get(),"ja");
  assert.equal(storage.get("vq.locale"),"ja","Explicit URL selection retains existing persistence");
  assert.equal(load({href:"https://localhost/?lang=unsupported",languages:["de-DE"],storage}).api.get(),"ja");
  assert.equal(load({languages:["es-MX"],storage:new Map([["vq.locale","fr-CA"]])}).api.get(),"fr");
});

test("manual selection persists across a new document and device-language change",()=>{
  const f=load({href:"https://localhost/?quiz=logic&seed=73&round=1%2C2%2C3%2C4%2C5#games",
    language:"fr-FR",languages:["fr-FR"]});
  assert.equal(f.api.get(),"fr");
  assert.equal(f.api.set("de"),true);
  assert.equal(f.assigned.length,1);
  const next=new URL(f.assigned[0]);
  assert.equal(next.searchParams.get("lang"),"de");
  assert.equal(next.searchParams.get("quiz"),"logic");
  assert.equal(next.searchParams.get("seed"),"73");
  assert.equal(next.searchParams.get("round"),"1,2,3,4,5");
  assert.equal(next.hash,"#games");
  assert.equal(f.storage.get("vq.locale"),"de");
  assert.equal(load({languages:["ja-JP"],storage:f.storage}).api.get(),"de");
});

test("legacy English and Chinese preferences still migrate ahead of device detection",()=>{
  for(const [value,expected] of [["0","en"],["1","zh-CN"]]){
    const storage=new Map([["vq2lang",value]]);
    assert.equal(load({language:"fr-FR",languages:["fr-FR"],storage}).api.get(),expected);
    assert.equal(storage.get("vq.locale"),expected);
  }
});

test("unsupported and malformed list entries fall through without inventing another locale",()=>{
  assert.equal(load({language:"it-IT",languages:[null,17," ","ar-SA","xx-XX","es-AR"]}).api.get(),"es");
  assert.equal(load({language:"fr-FR",languages:[]}).api.get(),"fr");
  assert.equal(load({language:"de-DE",languages:undefined}).api.get(),"de");
  assert.equal(load({language:"ja-JP",languages:"fr-FR"}).api.get(),"ja");
  assert.equal(load({language:"ar-SA",languages:["ar-SA","it-IT"]}).api.get(),"en");
  assert.equal(load({language:undefined,languages:[]}).api.get(),"en");
});

test("unavailable storage does not block device detection or an explicit selection",()=>{
  const f=load({language:"it-IT",languages:["it-IT","pt-BR"],blockedStorage:true});
  assert.equal(f.api.get(),"pt-BR");
  assert.equal(f.api.set("ja",{reload:false}),true);
  assert.equal(f.api.get(),"ja");
  assert.equal(f.document.documentElement.lang,"ja");
  assert.equal(load({href:"https://localhost/?lang=es",languages:["fr-FR"],blockedStorage:true}).api.get(),"es");
});

test("locale propagation preserves share parameters and external-link boundaries",()=>{
  const f=load({language:"it-IT",languages:["it-IT","fr-FR"]});
  assert.equal(f.api.withLocale("/?quiz=logic&seed=73&round=1%2C2&next=%2Fplans.html%3Fx%3Da%20b#games"),
    "https://localhost/?quiz=logic&seed=73&round=1%2C2&next=%2Fplans.html%3Fx%3Da%20b&lang=fr#games");
  assert.equal(f.api.withLocale("https://example.org/?lang=en"),"https://example.org/?lang=en");
  assert.equal(f.api.withLocale("questions.json"),"questions.json");
  assert.equal(f.api.withLocale("mailto:support@example.invalid"),"mailto:support@example.invalid");
});

test("supported locales include complete new catalogs and keep explicit regional aliases",()=>{
  const f=load();
  assert.deepEqual(Array.from(f.api.supported),["en","zh-CN","es","pt-BR","ja","de","fr",...require("../i18n-new-locales.js").ready]);
  for(const [tag,expected] of [[" ES_mx ","es"],["zh","zh-CN"],["zh-Hans","zh-CN"],["pt-PT","pt-BR"],["zh-TW","zh-TW"],["zh-Hant","zh-TW"],["zh-HK","zh-TW"],["zh-Hant-CN","zh-TW"],["zh-Hans-TW","zh-CN"]]){
    assert.equal(f.api.normalize(tag),expected);
  }
  assert.equal(f.api.set("ar-SA",{reload:false}),false);
  assert.equal(f.api.get(),"en");
});
