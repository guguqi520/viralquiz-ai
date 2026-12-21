/* Real Chromium audio decoder + local web/Android assets: no personal accounts. */
'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base=path.resolve(process.env.VQ_TWIST_BUILD),origin='https://music-qa.invalid';
const locales=['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'];
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.mp3':'audio/mpeg','.mp4':'video/mp4'};
async function check(browser,platform,language,deep){
 const root=path.join(base,platform),ctx=await browser.newContext({viewport:{width:320,height:760},hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:'reduce'}),page=await ctx.newPage(),errors=[],music=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
 await ctx.route('**/*',async route=>{
  const u=new URL(route.request().url()),file=path.resolve(root,u.pathname.slice(1));
  if(u.origin!==origin||!file.startsWith(root+path.sep)||!mime[path.extname(file)]||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return route.abort();
  if(u.pathname.includes('vq-music-'))music.push(u.pathname);
  if(u.pathname==='/player-client.js')return route.fulfill({contentType:'text/javascript',body:"window.VQPlayer={identityScope:'test',require(){return true},async ensure(){return true},begin(){},answer(){},end(){},async twistRound(){return {ok:false,reason:'membership'}}};"});
  return route.fulfill({contentType:mime[path.extname(file)],body:fs.readFileSync(file)});
 });
 const url=origin+'/index.html?quiz=twists&lang='+language;
 await page.goto(url,{waitUntil:'load'});
 const controls=page.locator('#vq-audio-controls'),summary=controls.locator('summary'),checks=controls.locator('input[type=checkbox]');
 const status=()=>page.evaluate(()=>VQGameAudio.status());
 assert.equal(await controls.count(),1);
 assert.match(await summary.textContent(),/♫/);
 assert.equal((await status()).music,false);assert.equal((await status()).fx,false);assert.equal(music.length,0);
 await summary.click();
 assert.equal(await checks.count(),2);
 assert.ok(await checks.first().isVisible());
 assert.equal(await page.evaluate(()=>document.querySelector('#vq-audio-controls').scrollWidth<=document.querySelector('#vq-audio-controls').clientWidth+2),true);
 assert.equal(await controls.locator('input').evaluateAll(items=>items.every(x=>{const r=x.getBoundingClientRect();return r.left>=-1&&r.right<=document.documentElement.clientWidth+1})),true);
 assert.equal(await page.locator('.tw-card-image').count(),10);
 assert.ok((await page.locator('.tw-lobby-art').getAttribute('aria-label')).includes(language==='zh-CN'?'折纸狐奇奇':language==='zh-TW'?'摺紙狐奇奇':'Quizzy'));
 await page.locator('[data-twist="rotate"]').click();
 await page.locator('.tw-scene-fox').waitFor();
 assert.equal(await page.locator('.tw-scene-picture>img').count(),2);
 await page.locator('.tw-scene-action').click();
 assert.equal(await page.locator('.tw-stage').count(),1);
 if(language==='zh-CN')assert.match(await page.locator('.tw-scene-caption').textContent(),/折纸狐奇奇/);
 if(deep){
  await checks.nth(1).check();assert.equal((await status()).fx,true);assert.equal(music.length,0);
  await checks.nth(0).check();
  await page.waitForFunction(()=>VQGameAudio.status().playing==='twist',{},{timeout:20000});
  assert.ok(music.includes('/vq-music-twist.mp3'));
  await page.evaluate(()=>VQGameAudio.setScene('midnight'));
  await page.waitForFunction(()=>VQGameAudio.status().playing==='midnight',{},{timeout:20000});
  await page.evaluate(()=>VQGameAudio.setScene('focus'));
  await page.waitForFunction(()=>VQGameAudio.status().playing==='focus',{},{timeout:20000});
  await page.evaluate(()=>VQGameAudio.setScene('theme'));
  await page.waitForFunction(()=>VQGameAudio.status().playing==='theme',{},{timeout:20000});
  await page.evaluate(()=>{const v=document.createElement('video');v.id='test-video';document.body.append(v);v.dispatchEvent(new Event('play'));});
  assert.equal((await status()).ducked,true);
  await page.evaluate(()=>document.querySelector('#test-video').remove());await page.waitForFunction(()=>!VQGameAudio.status().ducked);
  await page.locator('.vq-audio-volume input').fill('0');assert.equal((await status()).volume,0);
  await page.reload({waitUntil:'load'});assert.equal((await status()).music,true);assert.equal((await status()).fx,true);assert.equal((await status()).volume,0);
  assert.equal((await status()).playing,null);await summary.click();await page.waitForFunction(()=>VQGameAudio.status().playing==='twist',{},{timeout:20000});
  await checks.first().uncheck();await checks.nth(1).uncheck();assert.equal((await status()).playing,null);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS',platform,language,deep?'four decoded scores, consent, FX-only, persistence, volume, media ducking, mascot':'silent default, 320px audio controls, 10 cards, scene mascot');
 }finally{await ctx.close()}
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.VQ_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});try{for(const p of ['web','android'])for(const l of locales)await check(browser,p,l,l==='zh-CN'||l==='en')}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
