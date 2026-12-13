/* Real Chromium rendering of the current checkout's public redeem-code UI.
 * Run from the repository root. All remote requests are blocked; no purchase,
 * redemption, signed-in account or entitlement is created by this test.
 * Native checks render freshly prepared web assets, not a device/store build. */
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os"),http=require("node:http"),{spawnSync}=require("node:child_process");
const {chromium}=require("playwright");
const root=path.resolve(process.cwd()),locales=["en","zh-CN","es","pt-BR","ja","de","fr"];
const output=path.resolve(process.env.VQ_VOUCHER_TEST_OUTPUT||"/tmp/vq-voucher-browser");
const syntheticCode="SYNTHETIC-UI-20261213",servers=[],checks=[],externalRequests=[],writeRequests=[],codeRequests=[];
let browser=null,currentPage=null,checkpoint="prepare current source",temporary=null,rendered=false,prepared=null;
fs.mkdirSync(output,{recursive:true});
const save=(name,value)=>fs.writeFileSync(path.join(output,name),JSON.stringify(value,null,2)+"\n");

function prepareBundles(){
 for(const name of ["voucher-entry.js","voucher-copy.js","plans.html","mobile/prepare_app.py","mobile/prepare_ios.py"])assert(fs.existsSync(path.join(root,name)),"Run this test from the integrated repository root: missing "+name);
 temporary=fs.mkdtempSync(path.join(os.tmpdir(),"vq-voucher-browser-"));
 const script=[
  "from pathlib import Path",
  "import sys, json",
  "root, destination = Path(sys.argv[1]), Path(sys.argv[2])",
  "sys.path.insert(0, str(root / 'mobile'))",
  "import prepare_app, prepare_ios",
  "result = {'android': prepare_app.prepare(destination / 'android'), 'ios': prepare_ios.prepare(destination / 'ios')}",
  "print(json.dumps(result, sort_keys=True))"
 ].join("\n");
 const result=spawnSync(process.env.PYTHON||"python",["-c",script,root,temporary],{cwd:root,encoding:"utf8",timeout:180000,maxBuffer:4*1024*1024,env:{...process.env,PYTHONDONTWRITEBYTECODE:"1"}});
 fs.writeFileSync(path.join(output,"bundle-preparation.log"),(result.stdout||"")+(result.stderr||""));
 assert.equal(result.status,0,"Native web-asset preparation failed: "+(result.error?.message||result.stderr||result.stdout));
 prepared=JSON.parse(result.stdout.trim().split("\n").at(-1));save("prepared-bundles.json",prepared);
 assert.equal(prepared.android.server_activation_performed,false);assert.equal(prepared.ios.paid_access_enabled,false);
 return[{platform:"web",directory:root,descriptionKey:"webBody"},{platform:"android",directory:path.join(temporary,"android"),descriptionKey:"googleBody"},{platform:"ios",directory:path.join(temporary,"ios"),descriptionKey:"appleBody"}];
}
async function serve(directory){
 const mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".svg":"image/svg+xml",".webmanifest":"application/manifest+json"};
 const server=http.createServer((req,res)=>{
  let filename;try{filename=decodeURIComponent(new URL(req.url,"http://localhost").pathname);}catch{res.writeHead(400);res.end();return;}
  const target=path.resolve(directory,filename==="/"?"index.html":filename.slice(1));
  if(!["GET","HEAD"].includes(req.method)||!target.startsWith(directory+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{"Content-Type":mime[path.extname(target)]||"application/octet-stream","Cache-Control":"no-store"});
  if(req.method==="HEAD")res.end();else fs.createReadStream(target).pipe(res);
 });
 servers.push(server);await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));return"http://127.0.0.1:"+server.address().port;
}
async function geometry(page){return page.evaluate(()=>{
 const describe=node=>{const r=node.getBoundingClientRect(),c=getComputedStyle(node);return{tag:node.tagName,id:node.id,className:typeof node.className==="string"?node.className:"",left:r.left,right:r.right,width:r.width,height:r.height,scroll:node.scrollWidth,client:node.clientWidth,minWidth:c.minWidth,whiteSpace:c.whiteSpace,overflowWrap:c.overflowWrap};};
 const box=document.getElementById("redeem-code"),rect=box?describe(box):null;
 const overflow=[...document.body.querySelectorAll("*")].filter(node=>node.getClientRects().length).map(describe).filter(node=>node.right>innerWidth+1||node.left< -1||node.scroll>node.client+1).slice(0,40);
 return{locale:document.documentElement.lang,viewport:{width:innerWidth,height:innerHeight},document:{scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth,height:document.documentElement.scrollHeight},entry:rect,open:box?.open,controls:box?[...box.querySelectorAll("summary,input,label,button,a,p")].filter(node=>node.getClientRects().length).map(describe):[],overflow};
 });}
async function screenshot(page,label){
 const entry=page.locator("#redeem-code");await entry.scrollIntoViewIfNeeded();
 await entry.screenshot({path:path.join(output,label+".png"),timeout:10000});
 const dimensions=await geometry(page);save(label+"-layout.json",dimensions);
 assert(dimensions.document.scroll<=dimensions.viewport.width+1,label+" page overflow "+JSON.stringify(dimensions));
 assert(dimensions.entry.left>=-1&&dimensions.entry.right<=dimensions.viewport.width+1&&dimensions.entry.scroll<=dimensions.entry.client+1,label+" redeem-code overflow "+JSON.stringify(dimensions));
}
async function noStoredCode(page){
 assert.equal(await page.evaluate(code=>Object.values({...localStorage,...sessionStorage}).some(value=>String(value).includes(code)),syntheticCode),false,"The entered code must not be persisted");
}
async function waitForEntry(page,locale){
 await page.locator("#redeem-code").waitFor();await page.waitForFunction(()=>window.VQVoucher&&document.getElementById("voucher-description")?.textContent.trim());
 assert.equal(await page.locator("html").getAttribute("lang"),locale);assert.deepEqual(await page.evaluate(()=>VQLocale.getMissing()),[],locale+" missing translated text");
 const copy=await page.evaluate(code=>({catalog:VQVoucherCopy[code],nodes:[...document.querySelectorAll('[data-i18n^="voucher."]')].map(node=>({key:node.dataset.i18n.split(".")[1],text:node.textContent.trim()}))}),locale);
 for(const node of copy.nodes){assert(copy.catalog[node.key],"Missing voucher catalog key "+node.key);assert.equal(node.text,copy.catalog[node.key],locale+" "+node.key);}
 assert.equal(await page.locator('label[for="voucher-code"]').textContent(),copy.catalog.code);
 const href=await page.locator('#redeem-code a[href*="contact.html"]').getAttribute("href");assert(new URL(href,page.url()).searchParams.get("lang")===locale,"Help link preserves "+locale);
 return copy.catalog;
}
async function exercise(platform){
 const base=await serve(platform.directory),context=await browser.newContext({viewport:{width:320,height:740},serviceWorkers:"block",reducedMotion:"reduce"});
 await context.route("**/*",route=>{
  const request=route.request(),url=new URL(request.url()),entry={platform:platform.platform,method:request.method(),url:url.origin+url.pathname};
  if(!["GET","HEAD"].includes(request.method()))writeRequests.push(entry);
  if(request.url().includes(syntheticCode)||(request.postData()||"").includes(syntheticCode))codeRequests.push(entry);
  if(url.origin!==base){externalRequests.push(entry);return route.abort();}
  if(!["GET","HEAD"].includes(request.method()))return route.abort();
  return route.continue();
 });
 if(platform.platform==="android")await context.grantPermissions(["clipboard-read","clipboard-write"],{origin:base});
 const page=await context.newPage(),errors=[];currentPage=page;page.on("pageerror",error=>errors.push(error.message));
 for(const locale of locales){
  const label=platform.platform+"-"+locale,link=base+"/plans.html?lang="+locale;checkpoint=label+" collapsed";
  await page.goto(link);const copy=await waitForEntry(page,locale);rendered=true;
  assert.equal(await page.locator("#redeem-code").evaluate(node=>node.open),false,"Entry is initially collapsed");
  await screenshot(page,label+"-collapsed-320");
  checkpoint=label+" same-document hash expansion";await page.goto(link+"#redeem-code");await waitForEntry(page,locale);await page.waitForFunction(()=>document.getElementById("redeem-code").open);
  assert.equal(await page.locator("#redeem-code").evaluate(node=>node.open),true,"A same-document hash link opens the entry");
  checkpoint=label+" initial deep link";await page.goto("about:blank");await page.goto(link+"#redeem-code");await waitForEntry(page,locale);
  assert.equal(await page.locator("#redeem-code").evaluate(node=>node.open),true,"An initial deep link opens the entry on a new document");
  assert.equal(await page.locator("#voucher-description").textContent(),copy[platform.descriptionKey]);
  await screenshot(page,label+"-expanded-320");
  const before={external:externalRequests.length,writes:writeRequests.length},originalURL=page.url();
  if(platform.platform==="ios"){
   checkpoint=label+" unavailable controls";
   assert.equal(await page.locator("#voucher-input-section").isVisible(),false);assert.equal(await page.locator("#voucher-native-actions").isVisible(),false);
   assert.equal(await page.locator("#voucher-code").isVisible(),false);assert.equal(await page.locator("#voucher-copy").isVisible(),false);
   assert.equal(await page.locator("#native-purchase").isVisible(),false);assert.equal(await page.locator("#native-purchase").isDisabled(),true);
   assert.equal(await page.locator("#native-restore").isVisible(),false);
   assert.equal(await page.locator("#native-billing-status").textContent(),await page.evaluate(()=>VQNative.message("unavailable")));
  }else{
   checkpoint=label+" input and clearing";const input=page.locator("#voucher-code");
   await input.waitFor();await page.waitForFunction(()=>!document.getElementById("voucher-code").disabled);
   assert.equal(await input.getAttribute("maxlength"),"80");assert.equal(await input.getAttribute("autocomplete"),"off");
   await input.fill(syntheticCode);assert.equal(await input.inputValue(),syntheticCode);await noStoredCode(page);
   assert.equal(await page.locator("#voucher-status").isVisible(),false,"Typing alone does not claim redemption");
   if(platform.platform==="android"){
    checkpoint=label+" copy only";assert.equal(await page.locator("#voucher-native-actions").isVisible(),true);
    await page.locator("#voucher-copy").click();await page.waitForFunction(text=>document.getElementById("voucher-status").textContent===text,copy.copied);
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),syntheticCode);
    assert.equal(await page.locator("#native-purchase").isVisible(),false,"No native store bridge is connected in this browser test");
    await screenshot(page,label+"-copied-320");
   }else assert.equal(await page.locator("#checkout-submit").isDisabled(),true,"Signed-out Checkout remains disabled");
   await input.fill("");assert.equal(await input.inputValue(),"");assert.equal(await page.locator("#voucher-status").isVisible(),false);await noStoredCode(page);
   await input.fill(syntheticCode);await page.evaluate(()=>dispatchEvent(new PageTransitionEvent("pagehide")));
   assert.equal(await input.inputValue(),"","Leaving the page clears the code");await noStoredCode(page);
  }
  // Inspect after real input/click/pagehide events and pending render work.
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(page.url(),originalURL,"The voucher controls do not navigate to a payment or redemption page");
  assert.equal(externalRequests.length,before.external,"The voucher controls do not start remote requests");assert.equal(writeRequests.length,before.writes,"The voucher controls do not submit requests");
  assert.deepEqual(errors,[],label+" page errors");checks.push({platform:platform.platform,locale,viewport:320,collapsed:true,same_document_hash_expands:true,initial_hash_expands:true,input:platform.platform==="ios"?"hidden":"entered and cleared",clipboard:platform.platform==="android"?"real Chromium clipboard":"not offered",automatic_redemption_requests:0});
 }
 await context.close();currentPage=null;
}
async function failure(error){
 const evidence={checkpoint,error:String(error),rendered};
 if(currentPage&&!currentPage.isClosed()){
  evidence.url=currentPage.url();try{evidence.layout=await geometry(currentPage);}catch(captureError){evidence.layoutError=String(captureError);}
  try{await currentPage.screenshot({path:path.join(output,"failure-page.png"),fullPage:true,timeout:10000});}catch(captureError){evidence.screenshotError=String(captureError);}
  try{await currentPage.locator("#redeem-code").screenshot({path:path.join(output,"failure-entry.png"),timeout:10000});}catch(captureError){evidence.entryScreenshotError=String(captureError);}
 }
 save("failure-context.json",evidence);return evidence;
}
(async()=>{
 const platforms=prepareBundles();checkpoint="launch Chromium";
 browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH||chromium.executablePath(),args:["--no-sandbox"]});
 for(const platform of platforms)await exercise(platform);
 assert.deepEqual(writeRequests,[],"No purchase, redemption or other write request may be attempted");assert.deepEqual(codeRequests,[],"No entered code may be sent in a URL or body");
 const result={status:"PASS",rendered_in:"Chromium",locales:7,viewport:320,checks,prepared_bundles:prepared,blocked_external_requests:externalRequests,write_requests:writeRequests,code_requests:codeRequests,production_requests:0,scope:"Web and freshly prepared Android/iOS web assets only; no native device, store purchase, redemption or membership acceptance."};
 save("result.json",result);console.log(JSON.stringify(result));
})().catch(async error=>{
 console.error(error);const evidence=await failure(error);save("result.json",{status:"FAIL",rendered,error:String(error),checkpoint,evidence,checks,blocked_external_requests:externalRequests,write_requests:writeRequests,code_requests:codeRequests,production_requests:0});process.exitCode=1;
}).finally(async()=>{
 if(browser)await browser.close();for(const server of servers)await new Promise(resolve=>server.close(resolve));
 if(temporary)fs.rmSync(temporary,{recursive:true,force:true});
});
