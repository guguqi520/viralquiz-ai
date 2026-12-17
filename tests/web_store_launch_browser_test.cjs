/* Actual static website in Chromium. All requests are locally fulfilled or
 * blocked; no player account, app-store action or live ads are involved. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),ORIGIN='https://vq-store-launch.invalid';
const PLAY='https://play.google.com/store/apps/details?id=com.playviralquiz.mobile';
const locales=['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'];
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const profiles=['https://www.facebook.com/ViralQuizAI','https://www.instagram.com/viralquizai/'].sort();
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.VQ_BROWSER_EXECUTABLE?{executablePath:process.env.VQ_BROWSER_EXECUTABLE}:{}),args:['--no-sandbox']});
 try{
  for(const locale of locales){
   const context=await browser.newContext({viewport:{width:320,height:850},serviceWorkers:'block',reducedMotion:'reduce'});
   await context.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==ORIGIN||!['GET','HEAD'].includes(request.method()))return route.abort();
    const file=path.resolve(ROOT,url.pathname==='/'?'index.html':decodeURIComponent(url.pathname.slice(1)));
    if(!file.startsWith(ROOT+path.sep)||!mime[path.extname(file)]||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
    return route.fulfill({status:200,contentType:mime[path.extname(file)],body:request.method()==='HEAD'?Buffer.alloc(0):fs.readFileSync(file)});
   });
   const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
   await page.goto(ORIGIN+'/?lang='+locale);
   const card=page.locator('#vq-store-launch');await card.waitFor();
   assert.equal(await card.count(),1,locale);
   assert.equal(await page.locator('#app').evaluate(node=>node.firstElementChild?.classList.contains('lobby-hero')),true,'play is the first home module');
   assert.equal(await page.locator('#app').evaluate(node=>node.children[1]?.classList.contains('lobby-support')),true,'quick-play discovery directly follows hero');
   assert.equal(await page.locator('.web-hero-support').getAttribute('href'),'#vq-store-launch');
   assert.equal(await page.locator('.web-hero-preview .cover').count(),3,'distinct original illustrations');
   assert.equal(await card.evaluate(node=>node.previousElementSibling?.id),'puzzle-lab','support follows free gameplay catalogue');
   assert.equal(await page.locator('#app').innerText().then(s=>/ROLY-POLIES|ABN 63 619 779 378/.test(s)),false);
   const download=card.locator('.vq-store-launch-download');
   assert.equal(await download.getAttribute('href'),PLAY);
   assert.equal(await download.getAttribute('target'),'_blank');
   assert.equal(await download.getAttribute('rel'),'noopener noreferrer');
   assert.equal(await card.locator('a[href*="contact.html"]').getAttribute('href'),ORIGIN+'/contact.html?lang='+locale);
   async function fits(selector){const issue=await page.locator(selector).evaluate(node=>{const box=node.getBoundingClientRect();return{width:innerWidth,left:box.left,right:box.right,scroll:node.scrollWidth,client:node.clientWidth};});assert(issue.left>=-1&&issue.right<=issue.width+1&&issue.scroll<=issue.client+1,locale+' overflow '+JSON.stringify(issue));}
   await fits('#vq-store-launch');await fits('.vq-store-launch-download');await fits('.lobby-hero');await fits('.lobby-support');await fits('#games');
   await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
   await fits('#vq-store-launch');await fits('.vq-store-launch-download');await fits('.lobby-hero');await fits('.lobby-support');await fits('#games');
   await page.evaluate(()=>{document.documentElement.style.fontSize='';home();home();});
   await card.waitFor();assert.equal(await card.count(),1,'home rerender never duplicates the card');assert.equal(await page.locator('.web-hero-support').count(),1);
   const community=card.locator('a[href*="community.html"]');
   await Promise.all([page.waitForURL(ORIGIN+'/community.html?lang='+locale),community.click()]);
   assert.equal(await page.locator('html').getAttribute('lang'),locale);
   assert.deepEqual(await page.locator('.community-social').evaluateAll(nodes=>nodes.map(node=>node.href).sort()),profiles);
   assert.equal(await page.locator('.community-social[target="_blank"][rel="noopener noreferrer"]').count(),2);
   await fits('.community-card');
   await page.locator('a[data-community="back"]').click();
   await card.waitFor();assert.equal(await card.count(),1);
   assert.deepEqual(errors,[],locale+' page errors');
   await context.close();console.log('PASS '+locale+' at 320px: store link, reflow, community navigation and home return');
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
