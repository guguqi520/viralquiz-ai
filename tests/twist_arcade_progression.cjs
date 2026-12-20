'use strict';
// node tests/twist_arcade_progression.cjs <prepared web+android directory> [zh-CN]
// Each build/game pair gets a clean browser context. Only the account client
// is stubbed. The UI, game logic, progress, checks, timers and pages are real.
const {chromium} = require('playwright');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const build=path.resolve(process.argv[2] || process.env.VQ_TWIST_BUILD), lang=process.argv[3] || 'zh-CN';
const games=['rotate','spot','route','mirror','dots','coffee','fish','cards','bell','film'];
const platforms={web:'#membership-plans',android:'#native-plan-comparison'};
const origin='https://twists-offline.invalid';
const pause=Number(process.env.TWIST_QA_WAIT || 4100);
const identity='offline-free-test';
const account=`window.VQPlayer={
  identityScope: ${JSON.stringify(identity)},require(){return true},begin(){},end(){},answer(){},
  async ensure(){return true},
  async twistRound(game){console.info('qa-access-check:'+game);return {ok:false,reason:'membership'}}
};`;
const tap=async (s,selector,n=0)=>s.locator(selector).nth(n).tap();
async function answer(stage, game, level) {
 const go=stage.locator('button.tw-go');
 const choose=async selector=>{
   const n=await stage.locator(selector).count();assert(n>0,selector);
   await tap(stage,selector,(level-1)%n);
 };
 switch(game){
 case 'rotate':
 case 'mirror': {
   if(game==='rotate')await tap(stage,'.tm-replay');
   const keys=game==='rotate'?'.tm-dir':'.tm-key';
   const count=await stage.locator('.tm-cell').count();
   assert(count>0);
   for(let n=0;n<count;n++)await tap(stage,keys,(level+n)%4);
   await go.tap();break;
 }
 case 'spot':
 case 'dots': {
   const rounds=await stage.locator('.tws-progress i').count();
   assert(rounds>0);
   for(let n=0;n<rounds;n++){
     if(game==='spot'){
       // Compare the two visible picture grids including glyph orientation.
       const grids=await stage.locator('.tws-grid').evaluateAll(gs=>gs.map(g=>[...g.children].map(x=>x.innerHTML)));
       assert.equal(grids.length,2);
       const differences=grids[0].flatMap((v,i)=>v===grids[1][i]?[]:[i]);
       assert.equal(differences.length,1);
       await tap(stage,'.tws-grid:first-child .tws-tile',differences[0]);
     }else{
       const count=await stage.locator('.tws-beads').evaluateAll(rows=>rows.reduce((sum,r)=>{
         const row=[...r.children].map(e=>e.getAttribute('aria-label'));
         return sum+row.filter((v,i)=>i && row[i-1]===v).length;
       },0));
       await stage.locator('.tws-answers').getByRole('button',{name:String(count),exact:true}).tap();
     }
     if(n+1<rounds)await go.tap();
   }
   break;
 }
 case 'route':
   for(let n=0;n<6 && await go.isDisabled();n++)await tap(stage,'.tp-arrow',n);
   await go.tap();break;
 case 'bell':
   await tap(stage,'.tw-minor:enabled',0);
   await go.tap();break;
 case 'coffee':
   for(let n=0;n<12 && !(await stage.locator('.tw-options button').count());n++)await go.tap();
   await choose('.tw-options button');break;
 case 'fish':
   for(const b of await stage.locator('.tc-envelope').all())await b.tap();
   await choose('.tc-answers button');break;
 case 'cards':
   for(let n=0;n<5 && await go.isDisabled();n++){
     await tap(stage,'.swx-card',0);await tap(stage,'.swx-card',1);
   }
   await go.tap();break;
 case 'film':
   await tap(stage,'.tc-track button',0);await tap(stage,'.tc-track button',1);
   await go.tap();break;
 default:throw Error(game);
 }
}
async function run(browser,platform,game){
 const root=path.resolve(build,platform),hash=platforms[platform],prefix=[platform,game,lang].join(' ');
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
   serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await context.newPage();page.setDefaultTimeout(15000);
 const errors=[],visits=[],checks=[];
 let level=0;
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.text().startsWith('qa-access-check:'))checks.push([level,m.text()])});
 page.on('framenavigated',frame=>{
   if(frame===page.mainFrame() && new URL(frame.url()).pathname==='/plans.html')visits.push(level);
 });
 await context.route('**/*',async route=>{
   const url=new URL(route.request().url()), file=path.resolve(root,url.pathname.slice(1));
   if(url.origin!==origin || !file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
     return route.abort();
   if(url.pathname==='/player-client.js')return route.fulfill({contentType:'text/javascript',body:account});
   return route.fulfill({path:file});
 });
 const progress=()=>page.evaluate(key=>localStorage.getItem(key),'vqTwistCountV1:'+identity+':'+game);
 try{
   await page.goto(origin+'/index.html?quiz=twists&tier=free&lang='+encodeURIComponent(lang),{waitUntil:'domcontentloaded'});
   const card=page.locator('[data-twist="'+game+'"]');
   await card.waitFor();assert.equal(await progress(),null);
   await card.tap();
   for(level=1;level<=10;level++){
     const stage=page.locator('.tw-stage[data-game="'+game+'"]');
     await stage.locator('button').first().waitFor({state:'attached'});
     assert((await page.locator('.tw-tag').innerText()).endsWith(' '+level+' / 10') ||
       (await page.locator('.tw-tag').innerText()).split('·').pop().trim()===level+' / 10');
     await answer(stage,game,level);
     const result=page.locator('.tw-result');
     assert.equal(await page.locator('.tw-meter .tw-filled').count(),Math.ceil(level/2));
     assert.equal(await page.locator('.tw-technique').count(),0);
     await result.waitFor({state:'visible'});
     assert.equal(await progress(),String(level));
     if(level<10){
       // Wait longer than the application's 3.8s completion timer before advancing.
       await page.waitForTimeout(pause);
       assert.equal(new URL(page.url()).pathname,'/index.html');
       assert.deepEqual(visits,[]);assert.deepEqual(checks,[]);
       const next=result.locator('.tw-go');
       assert((await next.innerText()).includes((level+1)+' / 10'));
       await next.tap();
     }else{
       // No tap, keyboard event or navigation is sent after the final answer.
       await page.waitForURL(u=>u.pathname==='/plans.html' && u.hash===hash,{waitUntil:'domcontentloaded'});
       await page.locator(hash).waitFor({state:'visible'});
       assert.equal(await progress(),'10');
       assert.deepEqual(checks,[[10,'qa-access-check:access']]);assert(visits.length && visits.every(n=>n===10));
     }
   }
   assert.deepEqual(errors,[]);
   console.log('PASS',prefix,'1–9 stayed, 10 auto → plans.html'+hash);
 }catch(e){
   console.error('FAIL',prefix,level,'url',page.url(),String(e).slice(0,950),errors);
   throw e;
 }finally{await context.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VQ_CHROMIUM,args:['--no-sandbox']});
 try{
   const tasks=games.flatMap(g=>Object.keys(platforms).map(p=>[p,g]));
   const results=await Promise.allSettled(tasks.map(([p,g])=>run(browser,p,g)));
   const passed=results.filter(r=>r.status==='fulfilled').length;
   console.log(build,lang,passed+'/'+results.length,'games/platforms,',passed*10,'verified answers,',pause,'ms non-final wait');
   assert.equal(passed,tasks.length);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
