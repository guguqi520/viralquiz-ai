"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../i18n.js"), "utf8");

function load({href="https://localhost/", language="en-US", languages,
               storage=new Map(), blockedStorage=false,nativeLocale}={}) {
  const url=new URL(href), assigned=[],events=new Map();
  const context={URL, Intl, navigator:{language,languages},
    VQNativeLocale:nativeLocale,
    location:{href:url.href,origin:url.origin,assign:value=>assigned.push(value)},
    document:{documentElement:{dataset:{}}},
    addEventListener(name,fn){if(!events.has(name))events.set(name,[]);events.get(name).push(fn);},
    localStorage:{
      getItem(key){if(blockedStorage)throw Error("storage unavailable");return storage.get(key)??null;},
      setItem(key,value){if(blockedStorage)throw Error("storage unavailable");storage.set(key,value);},
      removeItem(key){if(blockedStorage)throw Error("storage unavailable");storage.delete(key);}
    }
  };
  context.window=context;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../i18n-new-locales.js"),"utf8"),context);
  vm.runInNewContext(source,context,{filename:"i18n.js"});
  return {api:context.VQLocale,document:context.document,storage,assigned,context,dispatch:(name,event={})=>events.get(name)?.forEach(fn=>fn(event))};
}

test("first launch selects the first supported entry in the device language list",()=>{
  for(const [tag,expected] of [["en-AU","en"],["zh-Hans-CN","zh-CN"],["es-MX","es"],
    ["pt-BR","pt-BR"],["ja-JP","ja"],["de-DE","de"],["fr-CA","fr"],["zh-Hant-HK","zh-TW"],["id-ID","id"],["ko-KR","ko"]]){
    const f=load({language:"it-IT",languages:["it-IT",tag,"en-US"]});
    assert.equal(f.api.get(),expected,tag);
    assert.equal(f.document.documentElement.lang,expected);
    assert.deepEqual({...f.api.getPreference()},{mode:"system",locale:null});
    assert.equal(f.storage.size,0,"Device detection must not become a stored manual choice");
  }
  assert.equal(load({language:"it-IT",languages:["it-IT","fr-FR","de-DE"]}).api.get(),"fr");
  assert.equal(load({language:"en-US",languages:["ja-JP","en-US"]}).api.get(),"ja",
    "The ordered preference list takes precedence over a stale singular value");
});

test("an explicit URL overrides this page without changing the stored preference",()=>{
  const storage=new Map([["vq.locale","fr"],["vq2lang","1"]]);
  const selected=load({href:"https://localhost/?lang=ja",language:"de-DE",languages:["pt-BR"],storage});
  assert.equal(selected.api.get(),"ja");
  assert.equal(storage.get("vq.locale"),"fr","A shared or continuation URL must not replace the saved choice");
  assert.deepEqual({...selected.api.getPreference()},{mode:"manual",locale:"fr"});
  assert.equal(new URL(selected.api.withLocale("contact.html")).searchParams.get("lang"),"ja","This browsing context keeps its explicit page language");
  assert.equal(load({href:"https://localhost/?lang=unsupported",languages:["de-DE"],storage}).api.get(),"fr");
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
  assert.equal(f.storage.get("vq.locale.mode"),"manual");
  assert.equal(load({languages:["ja-JP"],storage:f.storage}).api.get(),"de");
});

test("legacy English and Chinese preferences still migrate ahead of device detection",()=>{
  for(const [value,expected] of [["0","en"],["1","zh-CN"]]){
    const storage=new Map([["vq2lang",value]]);
    assert.equal(load({language:"fr-FR",languages:["fr-FR"],storage}).api.get(),expected);
    assert.equal(storage.get("vq.locale"),expected);
    assert.equal(storage.get("vq.locale.mode"),"manual");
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
    "https://localhost/?quiz=logic&seed=73&round=1%2C2&next=%2Fplans.html%3Fx%3Da%20b&lang=system#games");
  assert.equal(f.api.withLocale("https://example.org/?lang=en"),"https://example.org/?lang=en");
  assert.equal(f.api.withLocale("questions.json"),"questions.json");
  assert.equal(f.api.withLocale("mailto:support@example.invalid"),"mailto:support@example.invalid");
});

test("system mode follows a changed device on the next page while an open page stays stable",()=>{
  const storage=new Map(),f=load({languages:["fr-FR"],storage});
  f.context.navigator.languages=["ko-KR"];
  f.dispatch("languagechange");f.dispatch("vq:native-locale-changed",{detail:{languages:["ko-KR"]}});
  assert.equal(f.api.get(),"fr");assert.equal(f.document.documentElement.lang,"fr");assert.equal(f.assigned.length,0);
  const href=f.api.withLocale("daily-journey.html?lang=fr&return=a%20b#daily");
  assert.equal(href,"https://localhost/daily-journey.html?lang=system&return=a%20b#daily");
  assert.equal(load({href,languages:["ko-KR"],storage}).api.get(),"ko");assert.equal(storage.size,0);
});

test("Follow system clears old preferences and keeps later legacy writes from overriding system mode",()=>{
  const f=load({href:"https://localhost/?quiz=logic&seed=73#games",languages:["ja-JP"],storage:new Map([["vq.locale","de"],["vq2lang","0"]])});
  assert.equal(f.api.get(),"de");assert.equal(f.api.set("system"),true);assert.equal(f.api.get(),"ja");
  assert.equal(f.storage.get("vq.locale.mode"),"system");assert.equal(f.storage.has("vq.locale"),false);assert.equal(f.storage.has("vq2lang"),false);
  assert.deepEqual({...f.api.getPreference()},{mode:"system",locale:null});
  assert.equal(f.assigned[0],"https://localhost/?quiz=logic&seed=73&lang=system#games");
  f.storage.set("vq.locale","de");f.storage.set("vq2lang","1");
  assert.equal(load({languages:["zh-Hant-TW"],storage:f.storage}).api.get(),"zh-TW","A legacy page cannot turn an explicit system choice back into manual mode");
});

test("temporary system and concrete page overrides preserve the global preference",()=>{
  const storage=new Map([["vq.locale","fr"]]);
  const f=load({href:"https://localhost/?lang=system",languages:["id-ID"],storage});
  assert.equal(f.api.get(),"id");assert.deepEqual({...f.api.getPreference()},{mode:"manual",locale:"fr"});
  const before=Array.from(storage.entries());assert.equal(f.api.setPageLocale("ko"),true);
  assert.equal(f.api.get(),"ko");assert.deepEqual(Array.from(storage.entries()),before);
  assert.equal(new URL(f.assigned[0]).searchParams.get("lang"),"ko");
  assert.equal(load({languages:["ja-JP"],storage}).api.get(),"fr");
  const fresh=load({href:"https://localhost/?lang=zh-TW",languages:["de-DE"]});
  assert.equal(fresh.api.get(),"zh-TW");assert.equal(fresh.storage.size,0);assert.equal(fresh.api.getPreference().mode,"system");
  assert.equal(fresh.api.setPageLocale("invalid"),false);assert.equal(fresh.assigned.length,0);
});

test("fixed-language continuation links preserve a valid page override without changing system preference",()=>{
  const f=load({languages:["ko-KR"]});
  const link="daily-journey.html?lang=zh-Hant&resume=1&next=a%20b#question";
  assert.equal(new URL(f.api.withLocale(link)).searchParams.get("lang"),"system");
  const href=f.api.withLocale(link,{preserveLocale:true});
  assert.equal(href,"https://localhost/daily-journey.html?lang=zh-TW&resume=1&next=a%20b#question");
  assert.equal(load({href,languages:["ko-KR"],storage:f.storage}).api.get(),"zh-TW");assert.equal(f.storage.size,0);
  assert.equal(new URL(f.api.withLocale("daily-journey.html?lang=unsupported",{preserveLocale:true})).searchParams.get("lang"),"system");
});

test("native ordered language snapshots override stale WebView languages without changing an active document",()=>{
  let languages=["it-IT","zh-Hant-HK","en-AU"];
  const nativeLocale={getLanguages:()=>languages},f=load({nativeLocale,languages:["en-US"]});
  assert.equal(f.api.get(),"zh-TW");assert.equal(f.storage.size,0);
  languages=["ko-KR"];f.dispatch("vq:native-locale-changed",{detail:{languages}});
  assert.equal(f.api.get(),"zh-TW");assert.equal(f.assigned.length,0);
  assert.equal(load({href:f.api.withLocale("free-library.html"),nativeLocale,languages:["en-US"],storage:f.storage}).api.get(),"ko");
  assert.equal(load({nativeLocale:{getLanguages:()=>["ar-SA","it-IT"]},languages:["ja-JP"]}).api.get(),"en","An unsupported authoritative native list uses English, not a stale WebView preference");
  for(const nativeLocale of [{getLanguages:()=>[]},{getLanguages:()=>null},{getLanguages(){throw Error("host unavailable");}}])assert.equal(load({nativeLocale,languages:["id-ID"]}).api.get(),"id");
});

test("iOS propagation only rewrites pages on the exact local Capacitor origin",()=>{
  const f=load({href:"capacitor://localhost/index.html",languages:["fr-FR"]});
  assert.equal(f.api.withLocale("plans.html?x=a%20b#redeem-code"),"capacitor://localhost/plans.html?x=a%20b&lang=system#redeem-code");
  assert.equal(f.api.withLocale("daily-journey.html?lang=ko",{preserveLocale:true}),"capacitor://localhost/daily-journey.html?lang=ko");
  for(const href of ["capacitor://other/plans.html","capacitor://localhost:443/plans.html","capacitor://name@localhost/plans.html","file:///plans.html","https://localhost/plans.html","questions.js","/functions/v1/daily-habit"])assert.equal(f.api.withLocale(href),href);
  assert.equal(load({href:"capacitor://other/index.html"}).api.withLocale("plans.html"),"plans.html");
  assert.equal(load({href:"capacitor://localhost:443/index.html"}).api.withLocale("plans.html"),"plans.html");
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
