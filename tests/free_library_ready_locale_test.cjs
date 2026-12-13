"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {fixture}=require("./locale_surface_test.cjs");
const html=fs.readFileSync(path.join(__dirname,"../free-library.html"),"utf8");
const statusTag=html.match(/<p\b[^>]*id="message"[^>]*>/)?.[0];assert(statusTag);
const initialKey=statusTag.match(/data-i18n="([^"]+)"/)?.[1];
const dependencies=["free-exhaustion-copy","free-round-selection","free-question-history","daily-habit-api"];
for(const name of dependencies)assert(html.includes(name+".js"),name+" is a real page dependency");
const settle=async()=>{for(let i=0;i<6;i++)await new Promise(resolve=>setImmediate(resolve));};
(async()=>{
 for(const locale of ["es","pt-BR","ja","de","fr",...require("../i18n-new-locales.js").ready]){
  for(const available of [true,false]){
   const f=fixture(locale,{href:"https://playviralquiz.com/free-library.html?lang="+locale});
   f.load("i18n-core");f.load("i18n-pages");f.load("localized-questions");
   for(const name of dependencies)f.load(name);
   const doc=f.context.document,message=doc.getElementById("message");
   if(initialKey)message.setAttribute("data-i18n",initialKey);
   for(const id of ["quiz","result","exhausted","category-list","next"])doc.getElementById(id).hidden=true;
   const sizes=[5,10,20].map(n=>{const node=doc.getElementById("round-"+n);node.dataset.count=String(n);return node;});
   doc.querySelectorAll=selector=>selector===".round-size"?sizes:
    selector==="[data-i18n]"&&message.hasAttribute("data-i18n")?[message]:[];
   const networkCalls=[];
   f.context.fetch=url=>{networkCalls.push(url);throw Error("Extended public catalog must stay local in this regression");};
   if(!available)f.context.VQLocalQuestions={count:()=>0};
   f.load("free-library-player");
   const expected=available?f.context.VQLocale.t("Ready when you are.","就等你了！"):
    f.context.VQLocale.t("Could not start this round. Try again.","这局没开成，再试一次。");
   assert.equal(message.textContent,expected,locale+": actual synchronous catalog result before document ready");
   // Replay the real translation pass before the separate availability listener.
   f.context.VQLocale.apply();f.ready();
   assert.equal(message.textContent,expected,locale+": late locale initialization preserves the live catalog result");
   const buttons=doc.getElementById("category-list").children;
   assert.equal(buttons.length,available?6:0);
   if(available){
    assert.deepEqual(buttons.map(node=>node.getAttribute("data-category")),["logic","trivia","visual","featured","ai","mixed"]);
    // Seed real canonical history to exercise a fully played localized category.
    const rows=f.context.VQLocalQuestions.getRows(locale,"logic");assert(rows.length>=5);
    f.context.VQFreeQuestionHistory.reserve(rows,f.context.VQPlayer.identityScope||null);
    buttons.find(node=>node.getAttribute("data-category")==="logic").dispatch("click");await settle();
    assert.equal(doc.getElementById("quiz").hidden,true);assert.equal(doc.getElementById("result").hidden,true);
    assert.equal(doc.getElementById("exhausted").hidden,false,locale+": completed local questions are not silently replayed");
    const copy=f.context.VQFreeExhaustionCopy[locale];
    assert.equal(doc.getElementById("exhausted-title").textContent,copy.title);
    assert.equal(doc.getElementById("exhausted-note").textContent,copy.body);
    assert.equal(doc.getElementById("exhausted-other").textContent,copy.other);
    assert.equal(doc.getElementById("exhausted-premium").hidden,["zh-TW","id","ko"].includes(locale),"Unavailable member-language banks are not offered from exhaustion");
    doc.getElementById("exhausted-other").dispatch("click");assert.equal(doc.getElementById("exhausted").hidden,true);
   }
   assert.deepEqual(networkCalls,[],locale+": no catalog, Auth or daily API request was attempted");
  }
 }
 console.log("PASS: eight localized catalogs retain ready/error state across DOMContentLoaded, expose six categories, and show translated exhaustion without replay or network/Auth requests.");
})().catch(error=>{console.error(error);process.exitCode=1;});
