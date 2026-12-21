'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const dir=path.resolve(process.env.VQ_TWIST_BUILD),origin='https://story-qa.invalid';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
const langs=['en','zh-CN','zh-TW','es','pt-BR','de','fr','ja','ko','id'],files=['detective','horror','ghost','escape','twist'];
async function exercise(browser,platform,lang){
 const base=path.join(dir,platform),ctx=await browser.newContext({viewport:{width:320,height:760},hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:'reduce'}),page=await ctx.newPage(),errs=[];
 page.on('pageerror',e=>errs.push(e.message));
 try{
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url()),file=path.resolve(base,u.pathname.slice(1));
  if(u.origin!==origin||r.request().method()!=='GET'||!file.startsWith(base+path.sep)||!mime[path.extname(file)]||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return r.abort();
  if(u.pathname==='/player-client.js')return r.fulfill({contentType:'text/javascript',body:`window.events=[];window.VQPlayer={identityScope:'offline-test',require(){return true},ensure:async()=>true,begin(...a){events.push(['begin',...a])},answer(...a){events.push(['answer',...a])},end(a){events.push(['end',a])},midnightCase:async()=>{const e=Error('denied');e.status=403;throw e;}};`});
  return r.fulfill({contentType:mime[path.extname(file)],body:fs.readFileSync(file)});
 });
 await page.goto(origin+'/index.html?quiz=midnight&lang='+lang,{waitUntil:'load'});
 await page.locator('.mn-story-chapters').waitFor();
 const result=await page.evaluate(async ({files,lang})=>{
  const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],tick=()=>new Promise(r=>setTimeout(r,0));
  function check(ok,m){if(!ok)throw Error(m+' '+lang);}
  const l=lang==='zh-CN'?'zh':lang,api=window.VQMidnightAdventures;
  for(const file of files)for(let chapter=1;chapter<=2;chapter++){
   VQMidnight.open(new URLSearchParams({file,tier:'free',edition:'story',pack:String(chapter),stories:l}));
   check(all('.mn-story-chapters button').length===2,'two episodes');
   q('.mn-start').click();
   const story=api.get(file,chapter-1,l);
   const artwork='art-mn-'+story.id+'.webp';let visualCount=0,replayCount=0;
   for(let i=0;i<10;i++){
    const p=api.puzzle(story,i);
    check(q('.mn-story-head').textContent.includes((i+1)+' / 10'),'step index');
    check(!q('.mn-ending')&&!q('.mn-upgrade'),'no premature conclusion or upgrade');
    check(q('.mn-frame').scrollWidth<=q('.mn-frame').clientWidth+2,'layout');
    const scene=q('.mn-story-context .mn-location-img');
    if(i%2===0){check(scene?.getAttribute('src')===artwork,'correct scene');await scene.decode();check(scene.naturalWidth>100&&!scene.closest('figure').hidden,'scene loaded');}
    else check(!scene,'alternate stages compact');
    if(q('.mn-evidence-media')){visualCount++;check(q('.mn-visual-evidence').getAttribute('aria-hidden')==='true','text evidence remains accessible');}
    const replay=q('.mn-media-replay');
    if(replay){replayCount++;replay.click();check(q('.mn-replaying'),'replay activated');check(!q('.mn-ending')&&!q('.mn-truth'),'replay does not submit');}
    check(q('.mn-frame').scrollWidth<=q('.mn-frame').clientWidth+2,'media layout');
    check(!q('.mn-story-context').textContent.includes(story.ending),'no early ending');
    if(i<9)check(q('.mn-story-board .mn-prompt').textContent===p.prompt,'story-specific localized prompt');
    if(i)check(all('.mn-notebook li').length===i,'notebook contains only previous stages');
    if(p.kind==='choice'){
     const n=p.options.findIndex(o=>(typeof o==='string'?o:o.value)===p.solution);all('.mn-option')[n].click();
    }else{
     const values=p.kind==='code'?[...p.solution]:p.solution.split(' ');
     for(const v of values)all('.mn-key').find(b=>b.textContent===v).click();
     q('.mn-input-actions .mn-btn').click();
    }
    await tick();
    check(!!q('.mn-truth'),'answer feedback');
    if(i<9){
     check(!q('.mn-upgrade')&&!q('.mn-ending'),'no recommendation before last');
     q('.mn-truth .mn-start').click();await tick();
    }else{
     check(q('.mn-ending').textContent.includes(story.ending),'complete story ending');
     check(q('.mn-ending').textContent.includes('10 / 10'),'score');
     check(q('.mn-upgrade').href.includes('plans.html'),'genuine plan path');
    }
   }
   check(visualCount===1,'one validated evidence visualization per story');
   check(replayCount===(['fourth-bell','empty-corridor','lantern-window','clockwork-garden','silent-applause'].includes(story.id)?1:0),'replay is stage specific');
  }
  check(events.filter(x=>x[0]==='answer').length===100,'100 real answers');
  check(events.filter(x=>x[0]==='end'&&x[1]===true).length===10,'10 completions');
  VQMidnight.open(new URLSearchParams('tier=premium'));check(all('.mn-chip').length===20,'existing premium catalogue preserved');q('.mn-start').click();await tick();await tick();check(q('.mn-frame a.mn-start')?.href.includes('plans.html'),'premium remains gated');
  VQMidnight.open(new URLSearchParams('tier=free&edition=classic&pack=1'));check(all('.mn-chip').length===4,'classic free preserved');q('.mn-start').click();await tick();check(!!q('.mn-option'),'classic question');
  return '10 illustrated stories, 100 stages, 10 visual evidence panels, 5 replays, 10 endings, premium gate and classic preservation';
 },{files,lang});
 assert.deepEqual(errs,[]);console.log('PASS',platform,lang,result);
 }finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.VQ_CHROMIUM,args:['--no-sandbox']});try{const cases=['web','android'].flatMap(p=>langs.map(l=>[p,l]));for(let i=0;i<cases.length;i+=4)await Promise.all(cases.slice(i,i+4).map(([p,l])=>exercise(browser,p,l)));}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
