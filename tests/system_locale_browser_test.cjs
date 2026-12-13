/* Shipped pages with actual Chromium language preferences. Native cases use
 * freshly prepared web assets; device-host locale injection is checked by the
 * separate native tests. All remote traffic is blocked and no account is used. */
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os"),{spawnSync}=require("node:child_process");
const {chromium}=require("playwright");
const root=path.resolve(__dirname,".."),output=path.resolve(process.env.VQ_SYSTEM_LOCALE_OUTPUT||"/tmp/vq-system-locale-browser");
const pairs=[["en-AU","en"],["zh-Hans-CN","zh-CN"],["es-MX","es"],["pt-PT","pt-BR"],["ja-JP","ja"],["de-AT","de"],["fr-CA","fr"],["zh-HK","zh-TW"],["id-ID","id"],["ko-KR","ko"]];
const checks=[],blocked=[],writes=[];let temporary,browser,currentPage,checkpoint="prepare";
fs.mkdirSync(output,{recursive:true});
function save(name,data){fs.writeFileSync(path.join(output,name),JSON.stringify(data,null,2)+"\n");}
function prepare(){
 temporary=fs.mkdtempSync(path.join(os.tmpdir(),"vq-system-locale-"));
 const code="from pathlib import Path\nimport sys,json\nsys.path.insert(0,str(Path(sys.argv[1])/'mobile'))\nimport prepare_app,prepare_ios\np=Path(sys.argv[2])\nprint(json.dumps({'android':prepare_app.prepare(p/'android'),'ios':prepare_ios.prepare(p/'ios')}))";
 const result=spawnSync(process.env.PYTHON||"python",["-c",code,root,temporary],{cwd:root,encoding:"utf8",timeout:120000,env:{...process.env,PYTHONDONTWRITEBYTECODE:"1"}});
 assert.equal(result.status,0,result.stderr||"Native preparation failed");
 save("prepared-assets.json",JSON.parse(result.stdout.trim().split("\n").at(-1)));
 return [{platform:"web",directory:root,base:"https://vq-system.invalid"},{platform:"android",directory:path.join(temporary,"android"),base:"https://localhost"},{platform:"ios",directory:path.join(temporary,"ios"),base:"https://playviralquiz.com"}];
}
async function session({base,platform,directory},tag,storageState){
 const context=await browser.newContext({locale:tag,storageState,viewport:{width:320,height:900},serviceWorkers:"block",reducedMotion:"reduce"});
 const mime={".html":"text/html",".js":"text/javascript",".json":"application/json",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".webmanifest":"application/manifest+json"};
 // Every request is intercepted. Even the iOS website-routing fixture is
 // fulfilled exclusively from reviewed local bytes; no request may continue.
 await context.route("**/*",route=>{
  const req=route.request(),url=new URL(req.url()),record={platform,method:req.method(),destination:url.origin+url.pathname};
  if(!["GET","HEAD"].includes(req.method()))writes.push(record);
  if(url.origin!==base){blocked.push(record);return route.abort();}
  if(!["GET","HEAD"].includes(req.method()))return route.abort();
  let file;try{const requested=decodeURIComponent(url.pathname);file=path.resolve(directory,requested==="/"?"index.html":requested.slice(1));}catch{return route.abort();}
  const relative=path.relative(directory,file);
  if(!file.startsWith(directory+path.sep)||relative.split(path.sep).some(part=>part.startsWith("."))||!mime[path.extname(file)]||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:""});
  return route.fulfill({status:200,contentType:mime[path.extname(file)],headers:{"Cache-Control":"no-store"},body:req.method()==="HEAD"?Buffer.alloc(0):fs.readFileSync(file)});
 });
 const page=await context.newPage(),errors=[];currentPage=page;page.on("pageerror",e=>errors.push(e.message));return {context,page,errors};
}
async function ready(page,locale,selection){
 await page.waitForFunction(({locale,selection})=>window.VQLocale&&document.documentElement.dataset.localeReady==="true"&&document.documentElement.lang===locale&&document.querySelector("select[data-locale-selector]")?.value===selection,{locale,selection});
 assert.equal(await page.locator("select[data-locale-selector]").count(),1);
 const option=await page.locator("select[data-locale-selector]").evaluate(select=>({value:select.value,text:select.selectedOptions[0]?.textContent,values:[...select.options].map(o=>o.value),width:select.getBoundingClientRect().width,right:select.getBoundingClientRect().right}));
 assert.equal(option.values.length,11);assert.equal(option.values[0],"system");assert(option.text?.trim());
 assert(option.width>0&&option.right<=321,"Selector fits the 320px page: "+JSON.stringify(option));
 return page.evaluate(()=>({locale:VQLocale.get(),preference:VQLocale.getPreference(),navigatorLanguage:navigator.language}));
}
async function choose(page,code,expected){
 const target=new URL(page.url());target.searchParams.set("lang",code);
 await Promise.all([page.waitForURL(target.href,{waitUntil:"domcontentloaded"}),page.locator("select[data-locale-selector]").selectOption(code)]);
 await ready(page,expected,code);
}
async function exercise(platform){
 const base=platform.base;
 for(const [tag,locale] of pairs){
  checkpoint=platform.platform+" first launch "+tag;const {context,page,errors}=await session(platform,tag);
  await page.goto(base+"/index.html");const state=await ready(page,locale,"system");
  assert.equal(state.preference.mode,"system");assert.equal(state.preference.locale,null);
  assert.equal(await page.evaluate(()=>VQLocale.withLocale("member-login.html").includes("lang=system")),true);
  assert.deepEqual(errors,[],checkpoint+" runtime errors");checks.push({platform:platform.platform,scenario:"fresh_system_language",tag,locale,selector_width:320});await context.close();
 }
 checkpoint=platform.platform+" manual preference and new system language";
 let state=await session(platform,"fr-FR");await state.page.goto(base+"/index.html");await ready(state.page,"fr","system");
 await choose(state.page,"de","de");assert.deepEqual(await state.page.evaluate(()=>VQLocale.getPreference()),{mode:"manual",locale:"de"});
 let saved=await state.context.storageState();assert.deepEqual(state.errors,[]);await state.context.close();
 state=await session(platform,"ja-JP",saved);await state.page.goto(base+"/index.html");await ready(state.page,"de","de");
 await choose(state.page,"system","ja");assert.deepEqual(await state.page.evaluate(()=>VQLocale.getPreference()),{mode:"system",locale:null});
 saved=await state.context.storageState();assert.deepEqual(state.errors,[]);await state.context.close();
 state=await session(platform,"ko-KR",saved);await state.page.goto(base+"/index.html");await ready(state.page,"ko","system");
 checks.push({platform:platform.platform,scenario:"manual_override_then_return_to_system",manual_kept_after_device_change:true,system_tracks_next_launch:true});

 checkpoint=platform.platform+" ordinary navigation stays automatic";
 const daily=state.page.locator('a[href*="daily-journey.html"]').first();
 await Promise.all([state.page.waitForURL(url=>url.pathname==="/daily-journey.html"&&url.searchParams.get("lang")==="system",{waitUntil:"domcontentloaded"}),daily.click()]);await ready(state.page,"ko","system");
 assert.equal(new URL(state.page.url()).searchParams.get("lang"),"system");
 checks.push({platform:platform.platform,scenario:"real_daily_navigation",automatic_preference_retained:true});

 checkpoint=platform.platform+" fixed-language daily resume";
 // Make the existing server-driven resume control visible without creating a
 // synthetic production account. The click still uses the actual interceptors.
 await state.page.locator("#language-resume").evaluate(anchor=>{anchor.hidden=false;anchor.href="daily-journey.html?lang=ja";});
 assert.equal(await state.page.locator("#language-resume").getAttribute("data-locale-fixed"),"");
 await state.page.locator("#language-resume").click();await ready(state.page,"ja","ja");
 assert.equal(new URL(state.page.url()).searchParams.get("lang"),"ja");
 assert.deepEqual(await state.page.evaluate(()=>VQLocale.getPreference()),{mode:"system",locale:null});
 checks.push({platform:platform.platform,scenario:"fixed_session_language",page_locale:"ja",preference_unchanged:true});

 checkpoint=platform.platform+" password URL cleanup in automatic mode";
 await state.page.goto(base+"/password-reset.html?lang=system&token_hash=synthetic-fixture-only#access_token=synthetic-fixture-only");
 await ready(state.page,"ko","system");await state.page.waitForFunction(()=>location.hash===""&&[...new URL(location.href).searchParams.keys()].every(key=>key==="lang"));
 const cleaned=new URL(state.page.url());assert.deepEqual([...cleaned.searchParams],[['lang','system']]);assert.equal(cleaned.hash,"");
 assert.deepEqual(await state.page.evaluate(()=>VQLocale.getPreference()),{mode:"system",locale:null});
 checks.push({platform:platform.platform,scenario:"password_cleanup",only_system_language_retained:true});
 assert.deepEqual(state.errors,[],checkpoint+" runtime errors");await state.context.close();
}
(async()=>{
 const platforms=prepare();browser=await chromium.launch({headless:true,...(process.env.VQ_BROWSER_EXECUTABLE?{executablePath:process.env.VQ_BROWSER_EXECUTABLE}:{}),args:["--no-sandbox"]});
 for(const platform of platforms)await exercise(platform);
 assert.deepEqual(writes,[],"No account, purchase or feedback writes may be attempted");
 const report={status:"PASS",scope:"Actual Chromium preferences on shipped web and freshly prepared native web assets. All requests are local fixtures; iOS uses its HTTPS website-routing branch. Native host and custom-scheme checks are separate.",checks,blocked_external_requests:blocked,write_requests:writes,production_requests:0};save("result.json",report);console.log(JSON.stringify(report));
})().catch(async error=>{
 save("result.json",{status:"FAIL",checkpoint,error:String(error),checks,blocked_external_requests:blocked,write_requests:writes});
 if(currentPage&&!currentPage.isClosed()){try{await currentPage.screenshot({path:path.join(output,"failure.png"),fullPage:true,timeout:10000});}catch{}}
 console.error(error);process.exitCode=1;
}).finally(async()=>{
 if(browser)await browser.close();if(temporary)fs.rmSync(temporary,{recursive:true,force:true});
});
