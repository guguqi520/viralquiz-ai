/* Offline exercises of real web and prepared Android assets.
 * No network routes, personal accounts or private story collection required. */
'use strict';
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const origin='https://twists.invalid',build=path.resolve(process.env.VQ_TWIST_BUILD);
const langs=require('../localized-questions.js').locales;
const games=['rotate','spot','route','mirror','dots','coffee','fish','cards','bell','film'];
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
async function run(browser,platform,lang){
 const base=path.join(build,platform);
 const context=await browser.newContext({viewport:{width:320,height:760},hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
 await context.route('**/*',async r=>{
  const url=new URL(r.request().url());
  if(url.origin!==origin||r.request().method()!=='GET')return r.abort();
  const file=path.resolve(base,url.pathname.slice(1));
  if(!file.startsWith(base+path.sep)||!mime[path.extname(file)]||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return r.fulfill({status:404,body:''});
  if(url.pathname==='/player-client.js')return r.fulfill({contentType:mime['.js'],body:`
   window.testReplies=[];window.allowedTwist=false;window.events=[];
   window.VQPlayer={identityScope:'offline',async ensure(){return true},require(){return true},begin(){},answer(ok){window.events.push(ok)},end(){},async twistRound(id,owner,previous){
    window.testReplies.push([id,previous]);
    if(window.simulateFailure)throw Error('offline');
    if(!window.allowedTwist)return {ok:false,reason:'membership'};
    return {ok:true,seed:345678,extra:id==='fish'?{id:previous===1?'pane':'shade',method:Array(10).fill('Demo technique'),lines:Array.from({length:8},(_,i)=>Array(10).fill('Demo evidence '+i))}:null};
   }};
  `});
  return r.fulfill({contentType:mime[path.extname(file)],body:fs.readFileSync(file)});
 });
 await page.goto(origin+'/index.html?quiz=twists&tier=free&lang='+lang,{waitUntil:'load'});
 const result=await page.evaluate(async ({lang,games})=>{
  const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],tick=()=>new Promise(r=>setTimeout(r,0));
  function check(ok,label){if(!ok)throw Error(label+' '+lang+' '+q('#app')?.textContent.slice(0,180));}
  check(VQLocale.get()===lang,'locale');
  check(all('.tw-card').length===10,'card count');
  check(all('.tw-group').length===2&&all('.tw-group').every(g=>g.querySelectorAll('.tw-card').length===5),'two game groups');
  check(all('.tw-card-description').every(n=>n.textContent.trim().length>5),'localized game descriptions');
  check(all('.tw-card-progress').length===10,'visible progress');
  check(q('.tw-lobby-art')&&getComputedStyle(q('.tw-lobby-art')).backgroundImage.includes('art-twist-studio.webp'),'new original cover');
  const cover=new Image();cover.src='art-twist-studio.webp';await cover.decode();check(cover.naturalWidth>=900,'cover loaded');
  check(all('.tw-card').every(n=>{const r=n.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=-1&&r.right<=innerWidth+1}), 'card touch and viewport bounds');
  const layout=label=>{
   const shell=q('.tw-shell');
   check(shell&&shell.scrollWidth<=shell.clientWidth+2,'layout '+label);
   check(!q('.tw-stage')||q('.tw-stage').scrollWidth<=q('.tw-stage').clientWidth+2,'stage '+label);
  };
  const back=()=>q('.tw-bar button').click();
  const start=async id=>{q('[data-twist="'+id+'"]').click();await tick();};
  layout('lobby');
  VQTwistArcade.open(new URLSearchParams('tier=premium'));await start('fish');
  check(q('.tw-stage a')&&!q('.tc-evidence'),'unavailable membership');
  back();window.allowedTwist=true;
  for(const pro of [false,true]){
   all('.tw-tab')[Number(pro)].click();await tick();check(!!q('.tw-premium')===pro,'tier');
   for(const id of games){
    await start(id);const stage=q('.tw-stage');
    check(stage?.dataset.game===id&&stage.querySelector('button')&&stage.children.length>=1&&!stage.querySelector('a')&&stage.querySelector('.tw-prompt'),'start '+id);
    check(!q('.tw-result')&&!q('.tw-technique'),'no spoilers '+id);
    check(all('.tw-filled').length===1,'difficulty '+id);
    layout(id);
    if(id==='fish'){
     check(q('.tc-answers').hidden,'hidden answers');
     for(const b of all('.tc-envelope'))b.click();
     check(!q('.tc-answers').hidden,'unlocked choices');
     q('.tc-answers button').click();
     check(q('.tw-result')&&q('.tw-stage').inert,'submit');
     check(['solved','review'].includes(q('.tw-result').dataset.outcome),'result outcome visual');
     layout('result '+id);
     check(pro?q('.tw-technique p')?.textContent==='Demo technique':!q('.tw-technique'),'member coaching');
     if(pro){
      q('.tw-result .tw-go').click();await tick();
      check(window.testReplies.at(-1)[1]===1,'next case');
     }
    }
    if(id==='film'){
     const before=all('.tc-cell').map(n=>n.textContent);
     all('.tc-cell')[0].click();all('.tc-cell')[1].click();
     check(q('.tc-cell').textContent===before[1],'film exchange');
     q('.tw-stage .tw-go').click();check(q('.tw-result'),'film scoring');
     check(!!q('.tw-technique')===pro,'film coaching');layout('result '+id);
    }
    back();
   }
  }
  check(window.events.length===4&&window.testReplies.length===13,'tracking or protected calls');
  all('.tw-tab')[0].click();
  const unique=new Set();
  for(let i=2;i<=10;i++){
   await start('fish');check(q('.tw-tag').textContent.includes(i+' / 10'),'progress');
   unique.add(q('.tw-stage .tw-prompt').textContent);
   for(const b of all('.tc-envelope'))b.click();
   q('.tc-answers button').click();
   if(i===10){
    q('.tw-result .tw-go').click();await tick();
    check(q('.tw-premium .tc-evidence'),'advance to premium');
   }
   back();
  }
  check(unique.size===9,'nine additional unique cases');
  await start('fish');window.VQPlayer.identityScope='other';
  q('.tc-envelope').click();check(!q('.tc-evidence')&&q('.tw-card'),'account switch');
  return '20 modes + denied + alternate story + account switch';
 },{lang,games});
 // Exercise actual browser clicks on the locked round, not just link presence.
 const denied=async()=>{
  await page.goto(origin+'/index.html?quiz=twists&tier=premium&lang='+lang);
  await page.locator('[data-twist=rotate]').click();
  await page.locator('.tw-stage a.tw-go').waitFor({timeout:5000});
 };
 const target=platform==='android'?'#native-plan-comparison':'#membership-plans';
 for(const selector of ['.tw-stage a.tw-go','.tw-bar a.tw-tag']){
  await denied();
  if(selector.includes('tw-bar'))await page.locator(selector).tap();
  else await page.locator(selector).click();
  await page.waitForURL(u=>u.pathname==='/plans.html'&&u.hash===target,{timeout:5000});
  await page.locator(target).waitFor({state:'visible',timeout:5000});
 }
 await denied();
 await page.locator('.tw-stage .tw-minor').tap();
 assert.equal(new URL(page.url()).searchParams.get('tier'),'free');
 assert(await page.locator('.tw-stage .tw-prompt').isVisible());
 assert.equal(await page.locator('.tw-stage a').count(),0);
 await page.evaluate(()=>{window.simulateFailure=true;VQTwistArcade.open(new URLSearchParams('tier=premium&level=rotate'));});
 await page.locator('.tw-stage button.tw-go').waitFor({timeout:5000});
 await page.evaluate(()=>{window.simulateFailure=false;window.allowedTwist=true;});
 await page.locator('.tw-stage button.tw-go').focus();
 await page.keyboard.press('Enter');
 await page.locator('.tw-stage .tw-prompt').waitFor({timeout:5000});
 assert.equal(await page.locator('.tw-stage a').count(),0);
 assert(await page.locator('.tw-premium').isVisible());
 assert.deepEqual(errors,[]);console.log('PASS',platform,lang,result);
 }finally{await context.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VQ_CHROMIUM,args:['--no-sandbox']});
 try{
 const jobs=['web','android'].flatMap(p=>langs.map(l=>[p,l]));
 for(let i=0;i<jobs.length;i+=3)await Promise.all(jobs.slice(i,i+3).map(([p,l])=>run(browser,p,l)));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
