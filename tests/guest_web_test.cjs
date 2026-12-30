/* Integration test on isolated sources only. All requests intercepted, even images. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const root=path.resolve(__dirname,'..');
const origin='https://guest.invalid';
const langs=['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','ko','id'];
const missing=new Set(), errors=[];
(async()=>{
 const browser=await chromium.launch({});
 try {
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:360,height:800}});
 const page=await context.newPage();
 page.setDefaultTimeout(7000);
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin) return route.abort();
  const name=url.pathname.slice(1)||'index.html';
  if(name==='free-catalog/manifest.json')return route.fulfill({json:{schema_version:1,status:'PUBLIC_ONLY_CATALOG_STAGE_NOT_DEPLOYED',audience:'free',contains_premium:false,contains_adult:false,publication_authorized:false,question_count:5,categories:{logic:{question_count:5,shards:[]}}}});
  const file=path.join(root,name);
  if(/^[\w.-]+\.(js|css|html|json)$/.test(name)&&fs.existsSync(file))return route.fulfill({path:file});
  if(/\.(js|css)$/.test(name))missing.add(name);
  return route.fulfill({status:404,body:''});
 });
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{window.stages=[];document.addEventListener('vq:practice',e=>window.stages.push(e.detail.stage))});
 const checkWidth=async sel=>{
  const overflow=await page.evaluate(sel=>{
   const rows=[...document.querySelectorAll(sel)];
   return rows.filter(x=>x.clientWidth && (x.scrollWidth>x.clientWidth+3 || x.getBoundingClientRect().right>innerWidth+3)).map(x=>[x.className||x.tagName,x.clientWidth,x.scrollWidth]).slice(0,6);
  },sel);
  assert.deepEqual(overflow,[],page.url()+' '+JSON.stringify(overflow));
 };
 for(const [i,lang] of langs.entries()){
  const width=i===0?320:i===1?1120:i%2?375:340;
  await page.setViewportSize({width,height:810});
  await page.goto(origin+'/index.html?lang='+lang);
  await page.locator('[data-practice-jump]').click();
  assert.equal(await page.locator('html').getAttribute('lang'),lang);
  assert.equal(await page.locator('[data-gp-round] option').count(),7);
  assert.equal(await page.locator('[data-practice-notice]').count(),1);
  assert.equal(await page.locator('[data-guest-practice]').count(),1);
  for(let n=0;n<5;n++){
   assert.equal(await page.locator('[data-gp-answer]:enabled').count(),4);
   await page.locator('[data-gp-answer]').nth(n%4).press('Enter');
   assert.equal(await page.locator('.gp-feedback').count(),1);
   assert.equal(await page.locator('.gp-right').count(),1);
   await checkWidth('#practice,#practice *,.hero-actions,.hero-actions a');
   if(n<4)await page.locator('[data-gp-next]').click();
  }
  assert.equal(await page.locator('.gp-finish').count(),1);
  assert.deepEqual(await page.evaluate(()=>window.stages),['start','complete']);
  await page.locator('[data-gp-replay]').click();
  assert.equal(await page.locator('.gp-feedback').count(),0);
  await page.locator('[data-gp-round]').selectOption({index:6});
  assert.equal(await page.locator('[data-gp-answer]:enabled').count(),4);
  assert.deepEqual(await page.evaluate(()=>window.stages),['start','complete']);
  assert.equal(await page.evaluate(()=>!!sessionStorage.getItem('viralquiz_auth_tab_session')),false);
  assert.equal(await page.locator('script[src*="google-analytics"],script[src*="googletagmanager"],script[src*="adsbygoogle"]').count(),0);
  await page.goto(origin+'/free-library.html?lang='+lang);
  await page.locator('[data-gp-answer]').first().click();
  assert.deepEqual(await page.evaluate(()=>window.stages),['start']);
  await checkWidth('#practice,#practice *');
  await page.goto(origin+'/puzzle-guide.html?lang='+lang);
  assert.equal(await page.locator('article details').count(),6);
  // The new document can commit before the parser reaches the lessons or
  // DOMContentLoaded applies the reading edition. Check the completed page.
  await Promise.all([
   page.waitForURL(url=>url.origin===origin && url.pathname==='/field-guide.html',
                   {waitUntil:'domcontentloaded',timeout:7000}),
   page.locator('[href*="field-guide.html"]').click()
  ]);
  assert.equal(await page.locator('html').getAttribute('data-screen'),'field-guide');
  assert.equal(await page.locator('html').getAttribute('lang'),lang.startsWith('zh')?'zh-CN':'en');
  assert.equal(await page.locator('article').count(),10);
  await page.locator('article details summary').first().press('Enter');
  assert(await page.locator('article details[open]').count()>0);
  await checkWidth('body,article,article details,nav,main');
  if(i<3) {
   await page.locator('header a[href*="practice"]').click();
   await page.locator('[data-gp-answer]').first().waitFor();
   assert.equal(await page.evaluate(()=>location.hash),'#practice');
  }
  console.log('PASS',lang,width);
 }
 await page.goto(origin+'/daily-journey.html?lang=zh-CN');
 await page.locator('#signin-panel [data-practice-copy]').waitFor();
 assert.match(await page.locator('#signin-panel [data-practice-copy]').innerText(),/免登录/);
 assert.deepEqual(errors,[]);assert.deepEqual([...missing],[]);
 console.log('PASS guest, library, guides, daily entry. No live requests.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
