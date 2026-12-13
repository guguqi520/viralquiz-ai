"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {fixture}=require("./locale_surface_test.cjs");
const html=fs.readFileSync(path.join(__dirname,"../free-library.html"),"utf8");
const statusTag=html.match(/<p\b[^>]*id="message"[^>]*>/)?.[0];assert(statusTag);
const initialKey=statusTag.match(/data-i18n="([^"]+)"/)?.[1];

for(const locale of ["es","pt-BR","ja","de","fr",...require("../i18n-new-locales.js").ready]){
 for(const available of [true,false]){
  const f=fixture(locale,{href:"https://playviralquiz.com/free-library.html?lang="+locale});
  f.load("i18n-core");f.load("i18n-pages");f.load("localized-questions");
  const doc=f.context.document,message=doc.getElementById("message");
  if(initialKey)message.setAttribute("data-i18n",initialKey);
  doc.getElementById("quiz").hidden=true;doc.getElementById("result").hidden=true;
  const sizes=[5,10,20].map(n=>{const node=doc.getElementById("round-"+n);node.dataset.count=String(n);return node});
  doc.querySelectorAll=selector=>selector===".round-size"?sizes:
   selector==="[data-i18n]"&&message.hasAttribute("data-i18n")?[message]:[];
  f.context.fetch=()=>{throw Error("Extended public catalog must stay local in this regression")};
  if(!available)f.context.VQLocalQuestions={count:()=>0};
  f.load("free-library-player");
  const expected=available?f.context.VQLocale.t("Ready when you are.","就等你了！"):
   f.context.VQLocale.t("Could not start this round. Try again.","这局没开成，再试一次。");
  assert.equal(message.textContent,expected,locale+": actual synchronous catalog result before document ready");
  // Replay the actual shared translation pass called by DOMContentLoaded.
  // This small fixture stores only one ready listener, so call apply explicitly
  // before the page catalog's separate availability listener.
  f.context.VQLocale.apply();f.ready();
  assert.equal(message.textContent,expected,locale+": late locale initialization must preserve live catalog status");
  assert.equal(doc.getElementById("category-list").children.length,available?5:0);
 }
}
console.log("PASS: all supported localized free catalogs preserve ready/error status across DOMContentLoaded; no network or Auth requests.");
