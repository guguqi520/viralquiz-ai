/* Local synthetic browser coverage. All Supabase calls are intercepted.
 * Requires Playwright and Chromium; creates no production tickets or email. */
"use strict";
const assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const {chromium}=require("playwright");
const root=path.resolve(__dirname,".."),locales=["en","zh-CN","es","pt-BR","ja","de","fr","zh-TW","id","ko"],requests=[],premiumRequests=[];
// Non-secret fixture with the three-part shape required by the Premium client.
// Every authentication and Premium request is still intercepted below.
const syntheticSession={token:"synthetic.browser.fixture",refresh:"synthetic-browser-test-refresh"};
const output=process.env.VQ_FEEDBACK_TEST_OUTPUT||"/tmp/vq-feedback-browser";
fs.mkdirSync(output,{recursive:true});
let feedbackReply="success",counter=0,currentPage=null,checkpoint="browser startup",failureEvidence=null;
const mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".svg":"image/svg+xml",".webmanifest":"application/manifest+json"};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,"http://localhost").pathname,relative=pathname==="/"?"index.html":decodeURIComponent(pathname.slice(1)),target=path.resolve(root,relative);
 if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{"Content-Type":mime[path.extname(target)]||"application/octet-stream","Cache-Control":"no-store"});fs.createReadStream(target).pipe(res);
});
async function layout(page){return page.evaluate(()=>{
 const rounded=value=>Math.round(value*100)/100;
 const describe=node=>{if(!node)return null;const r=node.getBoundingClientRect(),c=getComputedStyle(node);return{tag:node.tagName,id:node.id,className:typeof node.className==="string"?node.className:"",name:node.getAttribute("name"),left:rounded(r.left),right:rounded(r.right),width:rounded(r.width),height:rounded(r.height),scroll:node.scrollWidth,client:node.clientWidth,minWidth:c.minWidth,maxWidth:c.maxWidth,display:c.display,flexBasis:c.flexBasis,flexShrink:c.flexShrink,overflowWrap:c.overflowWrap,whiteSpace:c.whiteSpace,wordBreak:c.wordBreak};};
 const dialog=document.querySelector("dialog[open]"),d=describe(dialog),scope=dialog||document.body,bounds=d?{left:d.left+dialog.clientLeft,right:d.left+dialog.clientLeft+dialog.clientWidth}:{left:0,right:innerWidth};
 const overflowing=[...scope.querySelectorAll("*")].filter(node=>node.getClientRects().length).map(node=>{const item=describe(node);return{...item,overflow:rounded(Math.max(0,item.right-bounds.right,bounds.left-item.left,item.scroll-item.client))};}).filter(item=>item.overflow>1).sort((a,b)=>b.overflow-a.overflow).slice(0,30);
 return{locale:document.documentElement.lang,viewport:{width:innerWidth,height:innerHeight},document:{width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight},dialog:d,controls:[".vq-feedback-dialog-top",".vq-feedback-dialog-top h2",".vq-feedback-close",".vq-feedback select",".vq-feedback-actions",".vq-feedback-email-alternative"].map(selector=>({selector,...describe(scope.querySelector(selector))})),overflowing};
 });}
async function assertFits(page,label){const info=await layout(page);assert(info.document.scroll<=info.viewport.width+1,label+" horizontal overflow "+JSON.stringify(info));return info;}
async function saveLayout(page,label){const info=await layout(page);fs.writeFileSync(path.join(output,label+"-layout.json"),JSON.stringify(info,null,2)+"\n");return info;}
async function captureFailure(page,label,error){
 const evidence={checkpoint:label,error:String(error)};
 if(page&&!page.isClosed()){
  evidence.url=page.url();try{evidence.layout=await layout(page);}catch(captureError){evidence.layoutError=String(captureError);}
  try{await page.screenshot({path:path.join(output,"failure-page.png"),fullPage:true,timeout:10000});evidence.pageScreenshot="failure-page.png";}catch(captureError){evidence.screenshotError=String(captureError);}
  try{if(await page.locator("dialog[open]").count()){await page.locator("dialog[open]").evaluate(node=>node.scrollTop=0);await page.screenshot({path:path.join(output,"failure-dialog.png"),timeout:10000});evidence.dialogScreenshot="failure-dialog.png";}}catch(captureError){evidence.dialogScreenshotError=String(captureError);}
 }
 fs.writeFileSync(path.join(output,"failure-context.json"),JSON.stringify(evidence,null,2)+"\n");return evidence;
}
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
  premiumRequests.push({action:body.action,question_id:body.question_id||null});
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
  await context.addInitScript(session=>{if(new URL(location.href).searchParams.get("syntheticGuest")==="1")sessionStorage.removeItem("viralquiz_auth_tab_session");else sessionStorage.setItem("viralquiz_auth_tab_session",JSON.stringify(session));},syntheticSession);
  const page=await context.newPage(),errors=[];currentPage=page;page.on("pageerror",error=>errors.push(error.message));
  for(const locale of locales){
   checkpoint="contact "+locale;
   await page.goto(base+"/contact.html?lang="+locale);await page.locator(".vq-feedback-form").waitFor();
   assert.equal(await page.locator("html").getAttribute("lang"),locale);
   assert.deepEqual(await page.evaluate(()=>VQLocale.getMissing()),[],locale+" missing copy");await assertFits(page,"contact "+locale);
   assert.equal(await page.locator('a[href*="github.com"]').count(),0);
   const guide=page.locator("#feedback-guide"),guideToggle=guide.locator("summary"),guideBody=guide.locator("p");
   assert.equal(await guideBody.isVisible(),false,locale+" contact controls remain accessible");
   await guideToggle.focus();await page.keyboard.press("Enter");
   assert.equal(await guideBody.isVisible(),true);
   assert.equal(await guideToggle.textContent(),await page.evaluate(()=>VQLocale.message("questionFeedback.guideHeading")));
   assert.equal(await guideBody.textContent(),await page.evaluate(()=>VQLocale.message("questionFeedback.guideBody")));
   await assertFits(page,"expanded guidance "+locale);
   await guideToggle.click();assert.equal(await guideBody.isVisible(),false);
   assert.equal(await page.locator('select[name="topic"]').isVisible(),false);
   await page.waitForFunction(()=>document.querySelector('input[name="reply_email"]')?.value==="synthetic@example.test");
   const columns=await page.locator(".support-topics").evaluate(node=>getComputedStyle(node).gridTemplateColumns.split(" ").length);assert.equal(columns,2,locale+" contact topics stay in two columns");
   await page.screenshot({path:path.join(output,"contact-"+locale+"-320.png"),fullPage:true});
   await saveLayout(page,"contact-"+locale+"-320");
   for(const topic of ["unclear_question","technical_issue","contact","complaint","suggestion"]){
    await page.locator('[data-support-topic="'+topic+'"]').click();assert.equal(await page.locator('select[name="topic"]').inputValue(),topic);
    assert.equal(await page.locator('[data-support-topic][aria-pressed="true"]').count(),1);assert.equal(await page.locator('[data-support-topic="'+topic+'"]').getAttribute("aria-pressed"),"true");
    assert.equal(await page.evaluate(()=>document.activeElement?.name),"message");assert.equal(await page.locator('input[name="question_id"]').isVisible(),topic==="unclear_question");
   }
   checkpoint="dialog "+locale;
   await page.evaluate(code=>VQQuestionFeedback.open({questionRef:"gq-synthetic-ui",mode:"free-library",questionSnapshot:{prompt:"Synthetic question",options:["A","B"]},locale:code}),locale);
   await page.locator("dialog[open]").waitFor();await assertFits(page,"dialog "+locale);
   assert.equal(await page.locator('dialog input[name="question_id"]').isVisible(),false);
   const attach=page.locator('dialog input[name="include_evidence"]');
   assert(await attach.isChecked());await attach.uncheck();assert(!await attach.isChecked());
   assert(await page.locator("dialog .vq-feedback-evidence label").isVisible());
   assert(await page.locator("dialog .vq-feedback-diagnostics label").isVisible());assert(!await page.locator('dialog input[name="include_diagnostics"]').isChecked());
   await page.locator("dialog").evaluate(node=>node.scrollTop=0);
   await page.screenshot({path:path.join(output,"dialog-"+locale+"-320.png")});
   const dialogLayout=await saveLayout(page,"dialog-"+locale+"-320"),dialogSize=dialogLayout.dialog;
   assert(dialogSize.width<=320&&dialogSize.scroll<=dialogSize.client+1,locale+" dialog overflow "+JSON.stringify(dialogLayout));
   await page.keyboard.press("Shift+Tab");assert(await page.locator("dialog").evaluate(node=>node.contains(document.activeElement)),"focus stays inside dialog");
   await page.keyboard.press("Escape");assert.equal(await page.locator("dialog").count(),0);
  }
  // No login is required for the actual help form. Use a separate clean tab.
  checkpoint="anonymous delivery and retry";
  await page.goto(base+"/contact.html?lang=en&syntheticGuest=1");await page.locator(".vq-feedback-form").waitFor();assert.equal(await page.locator('input[name="reply_email"]').inputValue(),"");
  const beforeBlank=requests.length;
  await page.locator('[data-support-topic="technical_issue"]').click();
  await page.locator(".vq-feedback-send").click();await page.locator(".vq-feedback-status.is-error").waitFor();assert.equal(requests.length,beforeBlank);
  const sample=await page.evaluate(()=>{const c=document.createElement("canvas");c.width=240;c.height=160;const ctx=c.getContext("2d");ctx.fillStyle="#142037";ctx.fillRect(0,0,240,160);ctx.fillStyle="#c6ff6b";ctx.fillRect(20,20,200,120);return c.toDataURL("image/png").split(",")[1]});
  const selectScreenshot=()=>page.locator('input[name="screenshot"]').setInputFiles({name:"synthetic.png",mimeType:"image/png",buffer:Buffer.from(sample,"base64")});
  const preview=page.locator(".vq-feedback-screenshot");
  // Exercise disk selection, not just a correctly labeled in-memory upload.
  const picker=page.locator('input[name="screenshot"]');
  const jpegSample=await page.evaluate(()=>{const c=document.createElement("canvas");c.width=240;c.height=160;return c.toDataURL("image/jpeg").split(",")[1]});
  const temp=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"vq-picker-"));
  try{
   for(const [name,bytes] of [["noextension",sample],["photo.bin",jpegSample],["photo.jpg",jpegSample]]){
    const disk=path.join(temp,name);fs.writeFileSync(disk,Buffer.from(bytes,"base64"));
    await picker.setInputFiles(disk);
    await preview.waitFor();assert.equal(await preview.evaluate(node=>node.width),240);
    await page.locator(".vq-feedback-remove-screenshot").click();assert(await preview.isHidden());
   }
   for(const [mimeType,buffer] of [["application/octet-stream",Buffer.alloc(64)],["text/plain",Buffer.from(sample,"base64")],["application/octet-stream",Buffer.from(sample,"base64").subarray(0,36)]]){
    await picker.setInputFiles({name:"invalid.bin",mimeType,buffer});
    await page.locator(".vq-feedback-status.is-error").waitFor();
    assert(await preview.isHidden());assert.equal(requests.length,beforeBlank);
   }
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
  await selectScreenshot();await preview.waitFor();await assertFits(page,"selected screenshot");
  // A visible but CSP-blocked image has no usable pixels. Check both colors.
  assert.deepEqual(await preview.evaluate(node=>{
   const ctx=node.getContext("2d");
   return [[5,5],[120,80]].map(([x,y])=>Array.from(ctx.getImageData(x,y,1,1).data));
  }),[[20,32,55,255],[198,255,107,255]]);
  await page.locator(".vq-feedback-remove-screenshot").click();
  assert(await preview.isHidden());assert.equal(await preview.evaluate(node=>node.width),0);
  await page.locator(".vq-feedback-send").click();assert.equal(requests.length,beforeBlank);
  await selectScreenshot();await preview.waitFor();
  feedbackReply="success";await page.locator(".vq-feedback-send").click();await page.locator("[data-ticket-reference]").waitFor();
  assert.equal(requests.at(-1).body.message,undefined);assert(requests.at(-1).body.screenshot_jpeg.startsWith("/9j/"));
  await page.locator(".vq-feedback-secondary").click();
  await page.locator('[data-support-topic="contact"]').click();
  await page.locator('textarea[name="message"]').fill("Synthetic anonymous support message.");
  await page.locator('input[name="reply_email"]').fill("reply@example.test");
  feedbackReply="failure";await page.locator(".vq-feedback-send").click();await page.locator(".vq-feedback-status.is-error").waitFor();
  const failed=requests.at(-1);assert.equal(failed.headers.authorization,undefined);assert.equal(failed.body.message,"Synthetic anonymous support message.");assert.equal(failed.body.reply_email,"reply@example.test");
  assert.equal(await page.locator('textarea[name="message"]').inputValue(),failed.body.message);assert.equal(await page.locator("[data-ticket-reference]").count(),0);
  assert((await page.locator(".vq-feedback-email").getAttribute("href")).startsWith("mailto:admin@playviralquiz.com?"));
  feedbackReply="bad-success";await page.locator(".vq-feedback-send").click();await page.locator(".vq-feedback-status.is-error").waitFor();
  assert.equal(await page.locator("[data-ticket-reference]").count(),0);assert.equal(requests.at(-1).body.request_id,failed.body.request_id);
  feedbackReply="success";await page.locator(".vq-feedback-send").click();await page.locator("[data-ticket-reference]").waitFor();assert.equal(requests.at(-1).body.request_id,failed.body.request_id);
  assert.equal(await page.evaluate(()=>Object.values({...localStorage,...sessionStorage}).some(value=>String(value).includes("Synthetic anonymous support message"))),false);
  // Re-enter through the normal local account gate using synthetic API data.
  checkpoint="timed question reference and focus";
  await page.goto(base+"/index.html?lang=en");await page.evaluate(session=>sessionStorage.setItem("viralquiz_auth_tab_session",JSON.stringify(session)),syntheticSession);
  await page.clock.install();await page.evaluate(()=>start("logic",12345));await page.locator(".answers button").first().waitFor();
  await page.locator(".vq-feedback-trigger:not(:disabled)").click();await page.locator("dialog[open]").waitFor();
  const oldRef=await page.locator('dialog input[name="question_id"]').inputValue();assert(oldRef.startsWith("legacy:v1:"));
  await page.locator("dialog textarea").fill("Synthetic timed-question draft.");await page.clock.fastForward(61000);
  assert.equal(await page.evaluate(()=>picked),-2);assert.equal(await page.locator("dialog textarea").inputValue(),"Synthetic timed-question draft.");
  assert.equal(await page.locator("dialog .vq-feedback-clock-note").isVisible(),false);
  assert.equal(await page.locator('dialog input[name="question_id"]').inputValue(),oldRef);
  await page.keyboard.press("Escape");assert.equal(await page.evaluate(()=>document.activeElement.classList.contains("vq-feedback-trigger")),true);
  await page.locator(".vq-feedback-trigger:not(:disabled)").click();assert.equal(await page.locator("dialog textarea").inputValue(),"Synthetic timed-question draft.");
  await page.evaluate(()=>next());assert.equal(await page.locator('dialog input[name="question_id"]').inputValue(),oldRef);
  await page.waitForFunction(()=>document.querySelector('dialog input[name="reply_email"]')?.value==="synthetic@example.test");await page.locator('dialog input[name="reply_email"]').fill("");await page.locator("dialog .vq-feedback-send").click();await page.locator("dialog [data-ticket-reference]").waitFor();assert.equal(requests.at(-1).body.question_id,oldRef);assert.equal(requests.at(-1).body.reply_email,undefined);
  assert.equal(requests.at(-1).body.question_snapshot.revealed_index>=0,true);
  assert(!Object.hasOwn(requests.at(-1).body.question_snapshot,"selected_index"));
  await page.keyboard.press("Escape");
  // Visual questions have authored IDs, not a shuffled position.
  checkpoint="visual question reference";
  await page.evaluate(()=>VQVisualArcade.start());await page.locator("#vq-visual-time").waitFor();await page.locator(".vq-feedback-trigger:not(:disabled)").click();
  assert.match(await page.locator('dialog input[name="question_id"]').inputValue(),/^visual-arcade:v1:(odd|pattern)-\d+$/);await page.keyboard.press("Escape");
  // Parameterized puzzles preserve the seed needed to reproduce options too.
  checkpoint="seeded puzzle reference";
  await page.evaluate(()=>home());await page.evaluate(()=>VQPuzzleLab.start("rules"));await page.locator(".puzzle-lab .vq-feedback-trigger:not(:disabled)").waitFor();
  const firstRef=await page.locator(".puzzle-lab .vq-question-tools").getAttribute("data-question-reference");assert.match(firstRef,/^puzzle-lab:v1:rules:\d+:0$/);
  await page.locator('[data-puzzle-action="answer"]').first().click();assert.equal(await page.locator(".puzzle-lab .vq-question-tools").getAttribute("data-question-reference"),firstRef);
  await page.locator(".puzzle-lab .vq-feedback-trigger:not(:disabled)").click();await page.keyboard.press("Escape");assert.equal(await page.evaluate(()=>document.activeElement.classList.contains("vq-feedback-trigger")),true);
  await page.close();
  // New page avoids the clock mock. Free library and Premium keep answer state.
  const other=await context.newPage();currentPage=other;checkpoint="free library answer state";other.on("pageerror",error=>errors.push(error.message));
  await other.goto(base+"/free-library.html?category=logic&size=5&lang=ja");await other.locator("#quiz:not([hidden]) .vq-feedback-trigger:not(:disabled)").waitFor();
  const freeRef=await other.locator("#quiz .vq-question-tools").getAttribute("data-question-reference");assert(freeRef.includes("local-ja-"));
  await other.locator("#choices button").first().click();await other.locator("#quiz .vq-feedback-trigger:not(:disabled)").click();assert.equal(await other.locator('dialog input[name="question_id"]').inputValue(),freeRef);
  await other.waitForFunction(()=>document.querySelector('dialog input[name="reply_email"]')?.value==="synthetic@example.test");
  const displayedChoices=await other.locator("#choices button").allTextContents();
  await other.locator("dialog .vq-feedback-send").click();await other.locator("dialog [data-ticket-reference]").waitFor();
  const report=requests.at(-1).body;
  assert.equal(report.reply_email,"synthetic@example.test");
  assert.deepEqual(report.question_snapshot.options,displayedChoices);
  assert.equal(report.question_snapshot.selected_index,0);
  assert.equal(report.question_snapshot.prompt,await other.locator("#question").textContent());
  assert(!JSON.stringify(report.question_snapshot).includes(report.reply_email));
  await other.keyboard.press("Escape");assert(await other.locator("#choices button").first().isDisabled());
  checkpoint="premium answer state";await other.goto(base+"/premium-library.html?mode=learn&lang=en");await other.locator("#question button.option").first().waitFor();
  assert(premiumRequests.some(request=>request.action==="list"),"The actual Premium client reaches the mocked list endpoint");assert(premiumRequests.some(request=>request.action==="get"&&request.question_id==="gq-synthetic-1"),"The actual Premium client loads the synthetic question through get");
  assert.equal(await other.locator("#mode-learn").getAttribute("aria-pressed"),"true");await other.locator("#question button.option").first().click();await other.getByText("Synthetic explanation.",{exact:true}).waitFor();await other.locator("#question .vq-feedback-trigger:not(:disabled)").waitFor();
  assert.equal(premiumRequests.filter(request=>request.action==="answer"&&request.question_id==="gq-synthetic-1").length,1,"Exactly one actual answer action reaches the mock");
  assert(await other.locator("#question button.option").first().isDisabled());await other.locator("#question .vq-feedback-trigger").click();assert.equal(await other.locator('dialog input[name="question_id"]').inputValue(),"gq-synthetic-1");
  assert.equal(await other.locator('dialog input[name="include_evidence"]').count(),0);
  await other.locator("dialog .vq-feedback-send").click();await other.locator("dialog .vq-feedback-status.is-error").waitFor();
  await other.locator("dialog textarea").fill("Synthetic Premium issue.");
  await other.locator("dialog .vq-feedback-send").click();await other.locator("dialog [data-ticket-reference]").waitFor();
  assert.equal(requests.at(-1).body.question_snapshot,undefined);await other.keyboard.press("Escape");
  assert.equal(await other.locator("#mode-learn").getAttribute("aria-pressed"),"true");assert(await other.locator("#question button.option").first().isDisabled());
  checkpoint="account links de";await other.goto(base+"/member-login.html?lang=de");await other.locator(".account-shortcuts").waitFor();await assertFits(other,"member navigation de");
  const redeem=await other.locator('.account-shortcuts a[href*="redeem-code"]').getAttribute("href");assert(redeem.includes("lang=de")&&redeem.endsWith("#redeem-code"));
  assert.deepEqual(errors,[]);
  for(const request of requests){assert.equal(request.headers.authorization,undefined);assert(!Object.hasOwn(request.body,"question_text"));assert(!Object.hasOwn(request.body,"answer"));assert(!Object.hasOwn(request.body,"options"));}
  const summary={status:"PASS",locales:locales.length,viewport:320,synthetic_feedback_requests:requests.length,premium_actions:premiumRequests,checks:["anonymous delivery","failure draft retained","malformed success rejected","idempotent retry","timed re-render keeps original reference","escape and focus return","visual authored references","seeded puzzle references","free answer state","premium learning mode and answer lock","redeem navigation locale"],production_requests:0};
  fs.writeFileSync(path.join(output,"result.json"),JSON.stringify(summary,null,2)+"\n");console.log(JSON.stringify(summary));await context.close();
 }catch(error){failureEvidence=await captureFailure(currentPage,checkpoint,error);throw error;}finally{await browser.close();}
})().catch(error=>{console.error(error);fs.writeFileSync(path.join(output,"result.json"),JSON.stringify({status:"FAIL",error:String(error),checkpoint,evidence:failureEvidence,production_requests:0},null,2)+"\n");process.exitCode=1;}).finally(()=>server.close());
