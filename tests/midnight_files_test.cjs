/* Public resources only. Does not require account, SDK, or third-party API. */
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const root=require("node:path").resolve(__dirname,"..");
const read=path=>fs.readFileSync(root+"/"+path,"utf8");
const window={};
vm.runInNewContext(read("midnight-free.js"),{window});
const all=window.VQMidnightFree,unique=new Set();
assert.deepEqual(Object.keys(all).sort(),["detective","escape","ghost","horror","twist"]);
for(const [file,items] of Object.entries(all)){
 assert.equal(items.length,20);
 const positions=new Set();
 for(const {q,a} of items){
  assert(Number.isInteger(a.k)&&a.k>=0&&a.k<4);positions.add(a.k);
  for(const lang of ["en","zh","zh-TW","es","pt-BR","de","fr","ja","ko","id"]){
   const [prompt,options,clues]=q[lang];
   assert(!unique.has(lang+"|"+prompt));unique.add(lang+"|"+prompt);
   assert.equal(options.length,4);
   assert.equal(new Set(options.map(s=>s.normalize("NFKC").trim().toLowerCase())).size,4);
   assert.equal(clues.length,file==="twist"?2:0);
   for(const line of clues)assert(/[?？].+/.test(line));
   for(const t of [prompt,...options,a[lang],...clues])assert(t.trim()&&!/[<>]script|https?:\/\//i.test(t));
  }
 }
 assert.equal(positions.size,4);
}
for(const entry of ["free-library.html","premium-library.html","index.html"]){
 const html=read(entry);
 assert(html.includes("midnight.js")&&html.includes("midnight.css")&&html.includes("midnight-entry"));
}
const api=read("player-client.js");
const base="https://playviralquiz.com";
const ctx={window:{addEventListener(){}},document:{addEventListener(){}},URL,URLSearchParams,location:{origin:base},setInterval(){}};
vm.runInNewContext(api,ctx);
const safe=ctx.window.VQPlayer.continuation;
assert.equal(safe("index.html?quiz=midnight&file=twist&tier=premium&pack=20&clock=1&stories=zh"),"index.html?quiz=midnight&file=twist&pack=20&tier=premium&clock=1&stories=zh");
assert.equal(safe("index.html?quiz=midnight&file=unknown&pack=21&stories=undefined&redirect=bad"),"index.html?quiz=midnight");
assert.equal(safe("https://elsewhere.invalid/?quiz=midnight"),null);
for(const code of ["en","zh","zh-CN","zh-TW","es","pt-BR","de","fr","ja","ko","id"]){
 const href="index.html?quiz=midnight&file=ghost&tier=premium&stories="+code;
 assert.equal(safe(href),href);
}
assert.equal(unique.size,1000);
assert(!read("service-worker.js").includes("/functions/v1/midnight-case"));
console.log("PASS: 100 unique public cases × 10 languages, clues, choices and sign-in continuation.");
