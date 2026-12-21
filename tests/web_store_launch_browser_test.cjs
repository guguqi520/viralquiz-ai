/* Actual static website in Chromium. All requests are locally fulfilled or
 * blocked; no player account, app-store action or live ads are involved. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),ORIGIN='https://vq-store-launch.invalid';
const PLAY='https://play.google.com/store/apps/details?id=com.playviralquiz.mobile';
const locales=['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'];
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json'};
const profiles=['https://www.facebook.com/ViralQuizAI','https://www.instagram.com/playviralquiz/'].sort();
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
   await page.clock.setFixedTime(new Date(2026,11,20,12));
   await page.goto(ORIGIN+'/?lang='+locale);
   const card=page.locator('#vq-store-launch');await card.waitFor();
   assert.equal(await card.count(),1,locale);
   assert.equal(await page.locator('#app').evaluate(node=>node.firstElementChild?.classList.contains('lobby-hero')),true,'play is the first home module');
   assert.equal(await page.locator('#app > .lobby-hero + [data-holiday="christmas"] + #play-picks').count(),1);
   assert.equal(await page.locator('.vq-run-medal').count(),4);
   assert.ok(await page.locator('.vq-pick-card').count()>0,locale+' recommendations');
   await page.locator('.vq-pick-prefs').click();
   assert.equal(await page.locator('.vq-pick-select').isVisible(),true);
   await page.locator('.vq-pick-select').selectOption('trivia');
   assert.ok((await page.locator('.vq-pick-card').first().getAttribute('href')).includes('category=trivia'));
   await page.locator('.vq-pick-reset').click();
   await page.locator('.vq-pick-prefs').click();
   const reddit=page.locator('.lobby-hero a.web-reddit-game');
   assert.equal(await reddit.getAttribute('href'),'https://www.reddit.com/r/ViralQuiz/comments/1yq2l3x/');
   assert.ok(await reddit.isVisible(),locale+' Reddit game link');
   assert.equal(await page.locator('.lobby-hero .web-reddit-community').getAttribute('href'),'https://www.reddit.com/r/ViralQuiz/');
   assert.equal(await page.locator('.web-hero-support').getAttribute('href'),'#vq-store-launch');
   assert.ok(await page.locator('.hero-art > img').evaluate(el=>
     el.getAttribute('src')==='art-fox-gift.webp' && el.naturalWidth>=640 &&
     el.naturalWidth===el.naturalHeight && getComputedStyle(el).objectFit==='contain'));
   const art=await page.locator('.tile .cover image').evaluateAll(images=>images.map(el=>el.getAttribute('href')));
   assert.ok(art.length>=10&&new Set(art).size===art.length,'distinct illustrations');
   assert.equal(art.length,await page.locator('.tile').count());
   assert.equal(await card.evaluate(node=>node.previousElementSibling?.id),'puzzle-lab','support follows free gameplay catalogue');
   assert.equal(await page.locator('#app').innerText().then(s=>/ROLY-POLIES|ABN 63 619 779 378/.test(s)),false);
   const download=card.locator('.vq-store-launch-download');
   assert.equal(await download.getAttribute('href'),PLAY);
   assert.equal(await download.getAttribute('target'),'_blank');
   assert.equal(await download.getAttribute('rel'),'noopener noreferrer');
   assert.equal(await card.locator('a[href*="contact.html"]').getAttribute('href'),ORIGIN+'/contact.html?lang='+locale);
   async function fits(selector){const issue=await page.locator(selector).evaluate(node=>{const box=node.getBoundingClientRect();return{width:innerWidth,left:box.left,right:box.right,scroll:node.scrollWidth,client:node.clientWidth};});assert(issue.left>=-1&&issue.right<=issue.width+1&&issue.scroll<=issue.client+1,locale+' overflow '+JSON.stringify(issue));}
   await fits('#vq-store-launch');await fits('.vq-store-launch-download');await fits('.lobby-hero');await fits('.web-reddit-links');await fits('.web-reddit-game');await fits('.lobby-support');await fits('#games');await fits('.vq-holiday-banner');await fits('#play-picks');await fits('.daily-journey-link');
   await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
   await fits('#vq-store-launch');await fits('.vq-store-launch-download');await fits('.lobby-hero');await fits('.web-reddit-links');await fits('.web-reddit-game');await fits('.lobby-support');await fits('#games');await fits('.vq-holiday-banner');await fits('#play-picks');await fits('.daily-journey-link');
   await page.evaluate(()=>{document.documentElement.style.fontSize='';home();home();});
   await card.waitFor();assert.equal(await card.count(),1,'home rerender never duplicates the card');assert.equal(await page.locator('.web-hero-support').count(),1);
   assert.equal(await reddit.count(),1,'one Reddit game link on return');
   async function seasonalRound(){
    // Local, intercepted browser only. Give the synthetic player a ready session.
    await page.evaluate(()=>{
     window.VQPlayer={...window.VQPlayer,identityScope:'sample-player',require:()=>true,begin(){},answer(){},end(){}};
    });
    await page.locator('.vh-play').click();
    for(let i=0;i<5;i++){
     await fits('.vh-heading');await fits('.vh-board');
     assert.doesNotMatch(await page.locator('.vh-board').innerText(),/×|undefined|NaN/);
     await page.locator('.vh-answer').first().click();
     await fits('.vh-math');
     assert.equal(await page.locator('.vh-good').count(),1);
     await fits('.vq-holiday-round');
     await page.locator('.vh-next').click();
    }
    await fits('.vh-result');
    assert.equal(await page.locator('.vh-result .vq-pick-card').count(),1);
    await page.locator('.vh-home').click();await card.waitFor();
   }
   await seasonalRound();
   await page.clock.setFixedTime(new Date(2027,0,2,12));
   await page.evaluate(()=>home());await page.locator('[data-holiday="newyear"]').waitFor();
   assert.equal(await page.locator('.quizzy-profile img').getAttribute('src'),'art-fox-party.webp');
   assert.equal(await page.locator('.vq-holiday-banner').count(),1);
   await seasonalRound();
   await page.clock.setFixedTime(new Date(2027,0,8,12));
   await page.evaluate(()=>home());await card.waitFor();
   assert.equal(await page.locator('.vq-holiday-banner').count(),0);
   assert.equal(await page.locator('.quizzy-profile img').getAttribute('src'),'art-fox-star.webp');
   assert.equal(await page.locator('.lobby-support').count(),1);
   const community=card.locator('a[href*="community.html"]');
   await Promise.all([page.waitForURL(ORIGIN+'/community.html?lang='+locale),community.click()]);
   assert.equal(await page.locator('html').getAttribute('lang'),locale);
   assert.equal(await page.title(),await page.evaluate(()=>VQCommunityCopy[VQLocale.get()].title));
   assert.deepEqual(await page.locator('.community-social').evaluateAll(nodes=>nodes.map(node=>node.href).sort()),profiles);
   assert.equal(await page.locator('.community-social[target="_blank"][rel="noopener noreferrer"]').count(),2);
   await fits('.community-card');
   await page.locator('a[data-community="back"]').click();
   await card.waitFor();assert.equal(await card.count(),1);
   const fox=page.locator('a.quizzy-profile');
   assert.match(await fox.innerText(),locale.startsWith('zh')?/奇奇/:/Quizzy/);
   await fox.click();
   await page.waitForURL(ORIGIN+'/about.html?lang='+locale+'#quizzy');
   assert.equal(await page.locator('html').getAttribute('lang'),locale);
   await fits('#quizzy');
   assert.match(await page.locator('#copyright').innerText(),/© 2026/);
   assert.match(await page.locator('#copyright a').getAttribute('href'),/^mailto:admin@playviralquiz\.com/);
   await page.locator('#quizzy .quizzy-case').click();
   await page.locator('.mn-intro[data-file=detective]').waitFor();
   assert.equal(await page.locator('html').getAttribute('lang'),locale);
   assert.deepEqual(errors,[],locale+' page errors');
   await context.close();console.log('PASS '+locale+' at 320px: store link, reflow, community navigation and home return');
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
