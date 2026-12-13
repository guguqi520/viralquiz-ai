/* Local synthetic browser coverage. All Supabase calls are intercepted.
 * Requires Playwright and Chromium; creates no production tickets or email. */
"use strict";
const assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const {chromium}=require("playwright");
const root=path.resolve(__dirname,".."),locales=["en","zh-CN","es","pt-BR","ja","de","fr"],requests=[];
const output=process.env.VQ_FEEDBACK_TEST_OUTPUT||"/tmp/vq-feedback-browser";
fs.mkdirSync(output,{recursive:true});
let feedbackReply="success",counter=0;
const mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".svg":"image/svg+xml",".webmanifest":"application/manifest+json"};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,"http://localhost").pathname,relative=pathname==="/"?"index.html":decodeURIComponent(pathname.slice(1)),target=path.resolve(root,relative);
 if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{"Content-Type":mime[path.extname(target)]||"application/octet-stream","Cache-Control":"no-store"});fs.createReadStream(target).pipe(res);
});
function assertFits(page,label){return page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth})).then(size=>assert(size.scroll<=size.width+1,label+" horizontal overflow "+JSON.stringify(size)));}
async function mock(route){
 const request=route.request(),url=new URL(request.url());
 if(url.hostname!=="trfnodkchvztuomvvtkm.supabase.co")return route.abort();
 const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":"content-type,apikey,authorization","Content-Type":"application/json"};
 if(request.method()==="OPTIONS")return route.fulfill({status:204,headers,body:""});
 let body={};try{body=request.postDataJSON()||{};}catch{}
 let response={ok:true};
 if(url.pathname.endsWith("/player-feedback")){
  requests.push({body,headers:request.headers()});
  if(feedbackReply==="offline")return route.abort("failed");
  if(feedbackReply==="failure")return route.fulfill({status:503,headers,body:JSON.stringify({ok:false,error:"service_unavailable"})});
  if(feedbackReply==="bad-success")return route.fulfill({status:200,headers,body:JSON.stringify({ok:true})});
  response={ok:true,ticket_reference:"VQ-"+(++counter).toString(16).toUpperCase().padStart(20,"0"),received_at:"2026-12-13T08:00:00.000Z",duplicate:false};
 }else if(url.pathname==="/auth/v1/user")response={id:"00000000-0000-4000-8000-000000000007",email:"synthetic@example.test",email_confirmed_at:"2026-01-01T00:00:00Z"};
 else if(url.pathname.endsWith("/general-premium-game")){
  if(body.action==="list")response={ok:true,question_ids:Array.from({length:5},(_,i)=>"gq-synthetic-"+(i+1))};
  if(body.action==="get")response={ok:true,question:{question_id:body.question_id,question_en:"Synthetic question: choose the first option.",question_zh:"合成测试：选择第一项。",options_en:["First","Second","Third","Fourth"],options_zh:["第一","第二","第三","第四"],hints_en:["Synthetic hint 1","Synthetic hint 2","Synthetic hint 3"],hints_zh:["测试提示一","测试提示二","测试提示三"]}};
  if(body.action==="answer")response={ok:true,is_correct:body.selected_index===0,explanation_en:"Synthetic explanation.",explanation_zh:"合成解析。"};
 }
 return route.fulfill({status:200,headers,body:JSON.stringify(response)});
}
(async()=>{
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));const base="http://127.0.0.1:"+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH||chromium.executablePath(),args:["--no-sandbox"]});
 try{
  const context=await browser.newContext({viewport:{width:320,height:740},serviceWorkers:"block"});
  await context.route("https://**/*",mock);
  await context.addInitScript(()=>sessionStorage.setItem("viralquiz_auth_tab_session",JSON.stringify({token:"synthetic-browser-test-token",refresh:"synthetic-browser-test-refresh"})));
  const page=await context.newPage(),errors=[];page.on("pageerror",error=>errors.push(error.message));
  for(const locale of locales){
   await page.goto(base+"/contact.html?lang="+locale);await page.locator(".vq-feedback-form").waitFor();
   assert.equal(await page.locator("html").getAttribute("lang"),locale);
   assert.deepEqual(await page.evaluate(()=>VQLocale.getMissing()),[],locale+" missing copy");await assertFits(page,"contact "+locale);
   assert.equal(await page.locator('a[href*="github.com"]').count(),0);
   await page.screenshot({path:path.join(output,"contact-"+locale+"-320.png"),fullPage:true});
   await page.locator('[data-support-topic="technical_issue"]').click();
   assert.equal(await page.locator('select[name="topic"]').inputValue(),"technical_issue");
   await page.evaluate(code=>VQQuestionFeedback.open({questionRef:"gq-synthetic-ui",mode:"synthetic-test",locale:code}),locale);
   await page.locator("dialog[open]").waitFor();await assertFits(page,"dialog "+locale);
   const dialogSize=await page.locator("dialog").evaluate(node=>({width:node.getBoundingClientRect().width,scroll:node.scrollWidth,client:node.clientWidth}));
   assert(dialogSize.width<=320&&dialogSize.scroll<=dialogSize.client+1,locale+" dialog overflow");
   await page.keyboard.press("Shift+Tab");assert(await page.locator("dialog").evaluate(node=>node.contains(document.activeElement)),"focus stays inside dialog");
   await page.screenshot({path:path.join(output,"dialog-"+locale+"-320.png")});
   await page.keyboard.press("Escape");assert.equal(await page.locator("dialog").count(),0);
  }
  // No login is required for the actual help form. Use a separate clean tab.
  await page.goto(base+"/contact.html?lang=en");await page.locator(".vq-feedback-form").waitFor();await page.evaluate(()=>sessionStorage.clear());
  await page.locator('textarea[name="message"]').fill("Synthetic anonymous support message.");
  await page.locator('input[name="reply_email"]').fill("reply@example.test");
  feedbackReply="failure";await page.locator(".vq-feedback-send").click();await page.locator(".vq-feedback-status.is-error").waitFor();
  const failed=requests.at(-1);assert.equal(failed.headers.authorization,undefined);assert.equal(failed.body.message,"Synthetic anonymous support message.");
  assert.equal(await page.locator('textarea[name="message"]').inputValue(),failed.body.message);assert.equal(await page.locator("[data-ticket-reference]").count(),0);
  assert((await page.locator(".vq-feedback-email").getAttribute("href")).startsWith("mailto:viralquizai@gmail.com?"));
  feedbackReply="bad-success";await page.locator(".vq-feedback-send").click();await page.locator(".vq-feedback-status.is-error").waitFor();
  assert.equal(await page.locator("[data-ticket-reference]").count(),0);assert.equal(requests.at(-1).body.request_id,failed.body.request_id);
  feedbackReply="success";await page.locator(".vq-feedback-send").click();await page.locator("[data-ticket-reference]").waitFor();assert.equal(requests.at(-1).body.request_id,failed.body.request_id);
  assert.equal(await page.evaluate(()=>Object.values({...localStorage,...sessionStorage}).some(value=>String(value).includes("Synthetic anonymous support message"))),false);
  // Re-enter through the normal local account gate using synthetic API data.
  await page.goto(base+"/index.html?lang=en");await page.evaluate(()=>sessionStorage.setItem("viralquiz_auth_tab_session",JSON.stringify({token:"synthetic-browser-test-token",refresh:"synthetic-browser-test-refresh"})));
  await page.clock.install();await page.evaluate(()=>start("logic",12345));await page.locator(".answers button").first().waitFor();
  await page.locator(".vq-feedback-trigger:not(:disabled)").click();await page.locator("dialog[open]").waitFor();
  const oldRef=await page.locator('dialog input[name="question_id"]').inputValue();assert(oldRef.startsWith("legacy:v1:"));
  await page.locator("dialog textarea").fill("Synthetic timed-question draft.");await page.clock.fastForward(61000);
  assert.equal(await page.evaluate(()=>picked),-2);assert.equal(await page.locator("dialog textarea").inputValue(),"Synthetic timed-question draft.");
  assert.equal(await page.locator('dialog input[name="question_id"]').inputValue(),oldRef);
  await page.keyboard.press("Escape");assert.equal(await page.evaluate(()=>document.activeElement.classList.contains("vq-feedback-trigger")),true);
  await page.locator(".vq-feedback-trigger:not(:disabled)").click();assert.equal(await page.locator("dialog textarea").inputValue(),"Synthetic timed-question draft.");
  await page.evaluate(()=>next());assert.equal(await page.locator('dialog input[name="question_id"]').inputValue(),oldRef);
  await page.locator("dialog .vq-feedback-send").click();await page.locator("dialog [data-ticket-reference]").waitFor();assert.equal(requests.at(-1).body.question_id,oldRef);await page.keyboard.press("Escape");
  // Visual questions have authored IDs, not a shuffled position.
  await page.evaluate(()=>VQVisualArcade.start());await page.locator("#vq-visual-time").waitFor();await page.locator(".vq-feedback-trigger:not(:disabled)").click();
  assert.match(await page.locator('dialog input[name="question_id"]').inputValue(),/^visual-arcade:v1:(odd|pattern)-\d+$/);await page.keyboard.press("Escape");
  // Parameterized puzzles preserve the seed needed to reproduce options too.
  await page.evaluate(()=>home());await page.evaluate(()=>VQPuzzleLab.start("rules"));await page.locator(".puzzle-lab .vq-feedback-trigger:not(:disabled)").waitFor();
  const firstRef=await page.locator(".puzzle-lab .vq-question-tools").getAttribute("data-question-reference");assert.match(firstRef,/^puzzle-lab:v1:rules:\d+:0$/);
  await page.locator('[data-puzzle-action="answer"]').first().click();assert.equal(await page.locator(".puzzle-lab .vq-question-tools").getAttribute("data-question-reference"),firstRef);
  await page.locator(".puzzle-lab .vq-feedback-trigger:not(:disabled)").click();await page.keyboard.press("Escape");assert.equal(await page.evaluate(()=>document.activeElement.classList.contains("vq-feedback-trigger")),true);
  await page.close();
  // New page avoids the clock mock. Free library and Premium keep answer state.
  const other=await context.newPage();other.on("pageerror",error=>errors.push(error.message));
  await other.goto(base+"/free-library.html?category=logic&size=5&lang=ja");await other.locator("#quiz:not([hidden]) .vq-feedback-trigger:not(:disabled)").waitFor();
  const freeRef=await other.locator("#quiz .vq-question-tools").getAttribute("data-question-reference");assert(freeRef.includes("local-ja-"));
  await other.locator("#choices button").first().click();await other.locator("#quiz .vq-feedback-trigger:not(:disabled)").click();assert.equal(await other.locator('dialog input[name="question_id"]').inputValue(),freeRef);await other.keyboard.press("Escape");assert(await other.locator("#choices button").first().isDisabled());
  await other.goto(base+"/premium-library.html?mode=learn&lang=en");await other.locator("#question button.option").first().waitFor();
  assert.equal(await other.locator("#mode-learn").getAttribute("aria-pressed"),"true");await other.locator("#question button.option").first().click();await other.locator("#question .vq-feedback-trigger:not(:disabled)").waitFor();
  assert(await other.locator("#question button.option").first().isDisabled());await other.locator("#question .vq-feedback-trigger").click();assert.equal(await other.locator('dialog input[name="question_id"]').inputValue(),"gq-synthetic-1");await other.keyboard.press("Escape");
  assert.equal(await other.locator("#mode-learn").getAttribute("aria-pressed"),"true");assert(await other.locator("#question button.option").first().isDisabled());
  await other.goto(base+"/member-login.html?lang=de");await other.locator(".account-shortcuts").waitFor();await assertFits(other,"member navigation de");
  const redeem=await other.locator('.account-shortcuts a[href*="redeem-code"]').getAttribute("href");assert(redeem.includes("lang=de")&&redeem.endsWith("#redeem-code"));
  assert.deepEqual(errors,[]);
  for(const request of requests){assert.equal(request.headers.authorization,undefined);assert(!Object.hasOwn(request.body,"question_text"));assert(!Object.hasOwn(request.body,"answer"));assert(!Object.hasOwn(request.body,"options"));}
  const summary={status:"PASS",locales:7,viewport:320,synthetic_feedback_requests:requests.length,checks:["anonymous delivery","failure draft retained","malformed success rejected","idempotent retry","timed re-render keeps original reference","escape and focus return","visual authored references","seeded puzzle references","free answer state","premium learning mode and answer lock","redeem navigation locale"],production_requests:0};
  fs.writeFileSync(path.join(output,"result.json"),JSON.stringify(summary,null,2)+"\n");console.log(JSON.stringify(summary));await context.close();
 }finally{await browser.close();}
})().catch(error=>{console.error(error);fs.writeFileSync(path.join(output,"result.json"),JSON.stringify({status:"FAIL",error:String(error),production_requests:0},null,2)+"\n");process.exitCode=1;}).finally(()=>server.close());
