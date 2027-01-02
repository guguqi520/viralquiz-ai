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
 const checkBoard=async()=>{
   const defects=await page.locator('.gp-question .gp-art').evaluate(art=>{
     const rows=[...art.querySelectorAll('.gp-row')];
     const expected={tiles:[4,4],lights:[3,4],maze:[3,3],dial:[3,3],hunt:[4,6],frame:[6,6]}[art.dataset.gpVariant];
     if(art.dataset.gpVariant==='beacon'){
       const rows=[...art.querySelectorAll('.gp-timing')];
       return rows.length===2&&rows.every(row=>/^1 → [0-9]+$/.test(row.firstElementChild.textContent)&&
             /^(?:[0-9]+|[?]) s$/.test(row.lastElementChild.textContent))?[]:['invalid time range'];
     }
     if(!expected)return [];
     const errors=[];
     if(rows.length!==expected[0])errors.push('missing row');
     for(const row of rows){
       if(row.children.length!==expected[1])errors.push('wrong width');
       [...row.children].forEach((cell,i)=>{
         const x=cell.getBoundingClientRect().left;
         if(Math.abs(x-rows[0].children[i].getBoundingClientRect().left)>1)errors.push('column drift');
         if(!cell.textContent.trim())errors.push('missing symbol');
       });
     }
     return errors;
   });
   assert.deepEqual(defects,[]);
 };
 for(const [i,lang] of langs.entries()){
  if(i)await page.evaluate(()=>localStorage.removeItem('vqPracticeWeekV2'));
  const width=i===0?320:i===1?1120:i%2?375:340;
  await page.setViewportSize({width,height:810});
  await page.goto(origin+'/index.html?lang='+lang);
  await page.locator('[data-practice-jump]').click();
  assert.equal(await page.locator('html').getAttribute('lang'),lang);
  assert.equal(await page.locator('[data-gp-round] option').count(),7);
  assert.equal(await page.locator('[data-practice-notice]').count(),1);
  assert.equal(await page.locator('[data-guest-practice]').count(),1);
  assert.equal(await page.locator('[data-gp-set]').count(),3);
  assert.equal(await page.locator('.gp-week i').count(),7);
  // Save only an unanswered public round in the existing isolated QA bundle.
  if(process.env.GITHUB_ACTIONS&&process.env.RUNNER_TEMP){
    const out=path.join(process.env.RUNNER_TEMP,'vq-web-ads-evidence','guest-layout');
    fs.mkdirSync(out,{recursive:true});
    // Include the full panel even when it is taller than the test phone.
    await page.setViewportSize({width,height:1200});
    await page.locator('[data-guest-practice]').screenshot({
      path:path.join(out,lang+'-'+width+'.png'),animations:'disabled'
    });
    await page.setViewportSize({width,height:810});
  }
  const seen=new Set();
  for(let n=0;n<5;n++){
   seen.add(await page.locator('.gp-question .gp-art').innerText());
   assert.equal(await page.locator('[data-gp-answer]:enabled').count(),4);
   await page.locator('[data-gp-answer]').nth(n%4).press('Enter');
   assert.equal(await page.locator('.gp-feedback').count(),1);
   assert.equal(await page.locator('.gp-right').count(),1);
   await checkBoard();
   await checkWidth('#practice,#practice *,.hero-actions,.hero-actions a');
   if(n<4)await page.locator('[data-gp-next]').click();
  }
  assert.equal(await page.locator('.gp-finish').count(),1);
  assert.deepEqual(await page.evaluate(()=>window.stages),['start','complete']);
  assert.equal(await page.locator('.gp-earned').count(),1);
  assert.equal(await page.locator('[data-gp-open]').count(),1);
  assert.equal(await page.locator('[data-gp-share]').count(),1);
  assert.equal(seen.size,5);
  const record=await page.evaluate(()=>localStorage.getItem('vqPracticeWeekV2'));
  await page.locator('[data-gp-replay]').click();
  assert.equal(await page.locator('.gp-feedback').count(),0);
  await page.locator('[data-gp-answer]').first().click();
  assert.equal(await page.evaluate(()=>localStorage.getItem('vqPracticeWeekV2')),record);
  await page.locator('[data-gp-round]').selectOption({index:6});
  assert.equal(await page.locator('[data-gp-answer]:enabled').count(),4);
  assert.deepEqual(await page.evaluate(()=>window.stages),['start','complete']);
  await page.locator('[data-gp-answer]').first().click();
  assert.equal(await page.locator('.gp-earned').count(),1);
  assert.deepEqual(await page.evaluate(()=>window.stages),['start','complete']);
  assert.equal(await page.evaluate(()=>!!sessionStorage.getItem('viralquiz_auth_tab_session')),false);
  assert.equal(await page.locator('script[src*="google-analytics"],script[src*="googletagmanager"],script[src*="adsbygoogle"]').count(),0);
  await page.goto(origin+'/free-library.html?lang='+lang);
  assert.equal(await page.locator('[data-gp-set][aria-pressed=true]').getAttribute('data-gp-set'),'1');
  const firstIQ=await page.locator('.gp-question .gp-art').innerText();
  seen.add(firstIQ);
  await page.locator('[data-gp-answer]').first().click();
  assert.deepEqual(await page.evaluate(()=>window.stages),['start']);
  await checkBoard();
  await checkWidth('#practice,#practice *');
  await page.reload();
  assert.equal(await page.locator('.gp-body h2 small').innerText(),'2 / 5');
  assert.notEqual(await page.locator('.gp-question .gp-art').innerText(),firstIQ);
  for(let k=1;k<=2;k++) {
   if(k===2)await page.locator('[data-gp-open="2"]').click();
   for(let n=k===1?1:0;n<5;n++){
    const clue=await page.locator('.gp-question .gp-art').innerText();
    assert(!seen.has(clue));
    seen.add(clue);
    await page.locator('[data-gp-answer]').nth((i+n)%4).click();
    await checkBoard();
    await checkWidth('#practice,#practice *');
    if(n<4)await page.locator('[data-gp-next]').click();
   }
   assert.equal(await page.locator('.gp-earned').count(),1);
  }
  assert.equal(seen.size,15);
  assert.equal(await page.locator('[data-gp-open]').count(),0);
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
   await page.locator('[data-gp-replay]').waitFor();
   assert.equal(await page.locator('[data-gp-answer]:enabled').count(),0);
   await page.locator('[data-gp-replay]').click();
   await page.locator('[data-gp-answer]:enabled').first().waitFor();
   assert.equal(await page.evaluate(()=>location.hash),'#practice');
  }
  console.log('PASS',lang,width);
 }
 await page.goto(origin+'/index.html?lang=en');
 const before=await page.locator('[data-gp-round]').inputValue();
 await page.evaluate(()=>{
   const NativeDate=Date;
   window.Date=class extends NativeDate {
     constructor(...arg){super(...(arg.length?arg:[NativeDate.now()+86400000]));}
     static now(){return NativeDate.now()+86400000;}
   };
   window.dispatchEvent(new Event('pageshow'));
 });
 assert.equal(Number(await page.locator('[data-gp-round]').inputValue()),Number(before)+1);
 assert.equal(await page.locator('[data-gp-answer]:enabled').count(),4);
 assert.equal(await page.locator('.gp-earned').count(),1);
 assert.deepEqual(await page.evaluate(()=>window.stages),[]);
 await page.goto(origin+'/daily-journey.html?lang=zh-CN');
 await page.locator('#signin-panel [data-practice-copy]').waitFor();
 assert.match(await page.locator('#signin-panel [data-practice-copy]').innerText(),/免登录/);
 // Public timed puzzle, fixed seed. Exercise the actual renderer without a login or a play event.
 for(const lang of ['zh-CN','en']){
  await page.goto(origin+'/index.html?lang='+lang);
  const prompt=await page.evaluate(lang=>{
    const q=VQSpeedReasoning.codewheel(8,4,3,13,()=>0.33);
    kind='daily-adaptive';game={id:kind,title:['Daily challenge','每日挑战'],q:[q]};
    round=[{q,opts:q[2].map((a,i)=>({a,i}))}];n=0;picked=-1;
    quiz();quizClockStop();
    return q[lang==='zh-CN'?1:0];
  },lang);
  assert.equal(await page.locator('.game-panel h2').textContent(),prompt);
  assert.match(prompt,lang==='zh-CN'?/下一轮从上一轮的余数开始/:/remainder as the starting number of the next round/);
  assert.equal(await page.locator('.game-panel .answers button:enabled').count(),4);
  for(const width of [320,340,375]){
   await page.setViewportSize({width,height:760});
   await checkWidth('.game-panel h2,.game-panel .answers,.game-panel .answers button');
   if(width===320&&process.env.GITHUB_ACTIONS&&process.env.RUNNER_TEMP){
    const out=path.join(process.env.RUNNER_TEMP,'vq-web-ads-evidence','guest-layout');
    await page.locator('.game-panel').screenshot({path:path.join(out,'wheel-'+lang+'.png'),animations:'disabled'});
   }
  }
 }
 // Artwork only. A synthetic case exercises the fallback without contacting the round service.
 const variants=await page.evaluate(()=>{
   const el=(tag,cls='',text='')=>Object.assign(document.createElement(tag),{className:cls,textContent:text});
   const button=(text,action,cls)=>{const b=el('button',cls,text);b.onclick=action;return b;};
   return ['demo','pane','shade'].map(id=>{
    const root=el('div'),lines=Array.from({length:8},(_,n)=>['Demo '+n]);
    VQTwists.fish({root,pro:true,extra:{id,lines},el,button,tr:x=>x,rand:()=>0,active:()=>true});
    const art=root.querySelector('.tc-stage svg');
    return [art.getAttribute('viewBox'),art.querySelectorAll('.tc-swim').length,art.getAttribute('aria-hidden')];
   });
 });
 assert.deepEqual(variants,[['0 0 360 86',0,'true'],['0 0 360 140',0,'true'],['0 0 360 140',0,'true']]);
 // Render generated boards from local fixtures, including the longest instructions.
 await page.setViewportSize({width:320,height:800});
 const layoutProblems=await page.evaluate(()=>{
   const el=(tag,cls='',text='')=>Object.assign(document.createElement(tag),{className:cls,textContent:text});
   const button=(text,action,cls='tw-button')=>{const b=el('button',cls,text);b.onclick=action;return b;};
   const problems=[];
   for(const [i,lang] of ['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'].entries()){
    document.documentElement.lang=lang;
    const shell=el('section','tw-shell tw-premium');
    document.getElementById('app').replaceChildren(shell);
    for(const id of ['film','cards','coffee','spot','dots','route','bell']){
      const controller=new AbortController(),root=el('section','tw-stage');root.dataset.game=id;
      shell.replaceChildren(root);
      let state=1234;
      const rand=n=>{state^=state<<13;state^=state>>>17;state^=state<<5;return Math.floor((state>>>0)/4294967296*n)};
      VQTwists[id]({root,lang,pro:true,index:40,stage:4,el,button,rand,tr:(...words)=>words[i],active:()=>true,
        signal:controller.signal,finish(){},teach(){}});
      const visible=root.querySelectorAll('.tw-prompt,.tw-note,.swx-init,.swx-label,.swx-help,.swx-count,.tc-track');
      if(!visible.length)problems.push([lang,id,'empty']);
      for(const x of visible)if(x.clientWidth&&(x.scrollWidth>x.clientWidth+2||x.getBoundingClientRect().right>innerWidth+2||x.textContent.includes('undefined')))
        problems.push([lang,id,x.className,x.clientWidth,x.scrollWidth]);
      controller.abort();
    }
   }
   return problems;
 });
 assert.deepEqual(layoutProblems,[]);
 assert.deepEqual(errors,[]);assert.deepEqual([...missing],[]);
 console.log('PASS guest, library, guides, daily entry. No live requests.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
