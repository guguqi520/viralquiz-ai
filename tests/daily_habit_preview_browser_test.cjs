'use strict';
// Actual candidate UI with entirely synthetic state. Every request is fulfilled
// from these two local files; no live account, provider, notification or API call.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const output=process.env.VQ_HABIT_TEST_OUTPUT||'/tmp/vq-daily-habit-preview';
fs.mkdirSync(output,{recursive:true});
const sources=new Map([
 ['/design/daily-habit-preview.html',{contentType:'text/html',body:fs.readFileSync('design/daily-habit-preview.html','utf8')}],
 ['/daily-habit-rules.js',{contentType:'text/javascript',body:fs.readFileSync('daily-habit-rules.js','utf8')}]
]);
const report={scope:'synthetic_preview_only',live_requests:0,layouts:[],scenarios:[]};
async function main(){
 const browser=await chromium.launch({headless:true,...(process.env.VQ_BROWSER_EXECUTABLE?{executablePath:process.env.VQ_BROWSER_EXECUTABLE}:{}),args:['--no-sandbox']});
 try{
  for(const locale of ['zh-CN','en'])for(const width of [320,390,1024]){
   const context=await browser.newContext({viewport:{width,height:1100},deviceScaleFactor:1});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await context.route('**/*',async route=>{
    const url=new URL(route.request().url()),source=sources.get(url.pathname);
    if(url.origin!=='https://habit-preview.invalid'||!source){report.live_requests++;await route.abort();return;}
    await route.fulfill({status:200,...source});
   });
   await page.goto('https://habit-preview.invalid/design/daily-habit-preview.html');
   await page.locator('#locale').selectOption(locale);
   assert.equal(await page.locator('#current').innerText(),'6');
   const layout=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth,body:document.body.scrollWidth}));
   assert(layout.document<=width&&layout.body<=width,'No horizontal scrolling at '+locale+' '+width);
   const screenshot='habit-'+locale+'-'+width+'.png';
   await page.screenshot({path:path.join(output,screenshot),fullPage:true});
   report.layouts.push({locale,width,screenshot,...layout});
   if(width===390){
    await page.locator('#play').click();
    assert.equal(await page.locator('#current').innerText(),'7');
    assert.equal(await page.locator('#best').innerText(),'7');
    assert.equal(await page.locator('#lifetime').innerText(),'7');
    assert.equal(await page.locator('.milestone.earned').count(),2);
    assert.match(await page.locator('#result-title').innerText(),/7/);
    await page.screenshot({path:path.join(output,'milestone-'+locale+'.png'),fullPage:true});
    await page.locator('#result-done').click();
    await page.locator('#play').click();
    assert.equal(await page.locator('#current').innerText(),'7','Second round cannot earn a second day');
    assert.equal(await page.locator('#lifetime').innerText(),'7');
    await page.locator('#result-done').click();
    await page.locator('#next-day').click();
    assert.equal(await page.locator('#current').innerText(),'7');
    await page.locator('#next-day').click();
    assert.equal(await page.locator('#current').innerText(),'7','One complete missed day still preserves the run');
    assert.match(await page.locator('#hero-note').innerText(),locale==='zh-CN'?/昨天休息/:/day off/);
    await page.locator('#play').click();
    assert.equal(await page.locator('#current').innerText(),'8');
    await page.locator('#result-done').click();
    await page.locator('#skip-two').click();
    assert.equal(await page.locator('#current').innerText(),'0');
    assert.equal(await page.locator('#best').innerText(),'8');
    assert.equal(await page.locator('#lifetime').innerText(),'8');
    assert.equal(await page.locator('.milestone.earned').count(),2,'Earned rewards survive reset');
    await page.locator('#drain').click();
    assert.equal(await page.locator('#available-count').innerText(),'4');
    await page.locator('#play').click();
    assert.equal(await page.locator('#result').evaluate(e=>e.open),false,'Short pool cannot fake a complete round');
    assert.equal(await page.locator('#current').innerText(),'0');
    await page.locator('#refill').click();
    await page.locator('#play').click();
    assert.equal(await page.locator('#current').innerText(),'1');
    assert.equal(await page.locator('#best').innerText(),'8');
    await page.locator('#result-done').click();
    await page.locator('#settings-open').click();
    assert.equal(await page.locator('#reminder-enabled').isChecked(),false);
    await page.locator('#reminder-enabled').check();
    await page.locator('#reminder-time').fill('20:15');
    await page.locator('#reminder-time').dispatchEvent('change');
    assert.match(await page.locator('#reminder-notice').innerText(),/20:15/);
    await page.screenshot({path:path.join(output,'reminder-'+locale+'.png'),fullPage:true});
    await page.locator('#reminder-enabled').uncheck();
    assert.equal(await page.locator('#reminder-time').isDisabled(),true);
    await page.locator('#settings-done').click();
    report.scenarios.push({locale,milestone:true,same_day:true,one_day_grace:true,two_missed_days_reset:true,history_preserved:true,short_pool:true,reminder_preview_only:true});
   }
   assert.deepEqual(errors,[],'Preview must run without errors');
   await context.close();
  }
  assert.equal(report.live_requests,0);
  fs.writeFileSync(path.join(output,'summary.json'),JSON.stringify(report,null,2)+'\n');
  console.log('PASS: 6 responsive layouts and 2 full synthetic milestone/reset/fresh-pool/reminder scenarios; zero live requests.');
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
