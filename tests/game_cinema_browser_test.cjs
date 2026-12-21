// With Playwright and an H.264/AAC-capable Chromium, run node tests/game_cinema_browser_test.cjs <directory containing web and android builds>.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const build = path.resolve(process.argv[2] || process.env.VQ_TWIST_BUILD || 'dist');
const origin = 'https://cinema-qa.invalid';
const languages = ['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'];
const games = ['rotate','spot','route','mirror','dots','coffee','fish','cards','bell','film'];
const files = ['detective','horror','ghost','escape','twist'];
const types = {'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css',
  '.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json',
  '.woff2':'font/woff2','.mp3':'audio/mpeg','.mp4':'video/mp4','.vtt':'text/vtt'};
const player = `window.VQPlayer={identityScope:'cinema-test',require(){return true},async ensure(){return true},
  begin(){},answer(){},end(){},async twistRound(){return {ok:false,reason:'membership'}},
  async midnightCase(){const e=Error('denied');e.status=403;throw e}};`;

async function check(browser, platform, lang) {
  const root = path.join(build,platform);
  const deep = (platform==='web' && lang==='zh-CN') || (platform==='android' && lang==='en');
  const ctx = await browser.newContext({viewport:{width:320,height:760},isMobile:true,hasTouch:true,
    reducedMotion:'reduce',serviceWorkers:'block'});
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000);
  page.setDefaultNavigationTimeout(15000);
  const errors = [], premature = [], played = new Set(), partial = new Set(), seen = new Set();
  let stage = 'twists';
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{
    const p = new URL(req.url()).pathname;
    if (/\.mp4$/i.test(p) && !played.has(p)) premature.push([stage,p]);
  });
  try {
    await ctx.route('**/*',route=>{
      const req=route.request(), u=new URL(req.url()), file=path.resolve(root,u.pathname.slice(1));
      const contentType=types[path.extname(file)];
      if(u.origin!==origin || req.method()!=='GET' || !file.startsWith(root+path.sep) ||
         !contentType || !fs.statSync(file,{throwIfNoEntry:false})?.isFile()) return route.abort();
      if(u.pathname==='/player-client.js')return route.fulfill({contentType,body:player});
      const body=fs.readFileSync(file);
      const range=req.headers().range;
      if (range && contentType==='video/mp4') {
        const m=/^bytes=(\d*)-(\d*)$/.exec(range);
        const start=m && m[1] ? Number(m[1]) : Math.max(0,body.length-Number(m?.[2]));
        const end=m?.[1] && m[2] ? Math.min(Number(m[2]),body.length-1) : body.length-1;
        if(!m || start>end) return route.fulfill({status:416,headers:{'content-range':'bytes */'+body.length}});
        partial.add(u.pathname);
        return route.fulfill({status:206,contentType,headers:{'accept-ranges':'bytes',
          'content-range':'bytes '+start+'-'+end+'/'+body.length},body:body.subarray(start,end+1)});
      }
      return route.fulfill({contentType,body});
    });

    async function film(id, midnight=false) {
      stage=id;
      assert.ok(!seen.has(id),'duplicate film '+id);
      seen.add(id);
      const movie='/vq-film-'+id+'.mp4';
      const duration=['echo','sleight'].includes(id) ? 16 : 12;
      const clip=page.locator('.vq-film');
      assert.equal(await clip.count(),1,'one film');
      const start=clip.locator('button.vq-film-start');
      assert.equal(await start.count(),1,'one play button');
      assert.ok(await start.isVisible() && await start.isEnabled(),'play button unavailable');
      const warning=start.locator('.vq-film-notice');
      assert.equal(await warning.count(),midnight?1:0,'jump scare warning '+id);
      if(midnight){
        assert.ok(await warning.isVisible());
        const message=await warning.innerText();
        assert.ok(message.trim() && !/undefined|null/.test(message));
        if(lang!=='en')assert.doesNotMatch(message,/Jump scares/);
      }
      const poster=start.locator('img.vq-film-poster');
      assert.equal(await poster.count(),1,'one poster');
      await poster.evaluate(async (img,id)=>{
        if(new URL(img.src).pathname!=='/vq-film-'+id+'.webp')throw Error('wrong poster '+img.src);
        img.scrollIntoView({block:'nearest',behavior:'instant'});
        let timer;
        try{
          await Promise.race([img.decode(),new Promise((_,reject)=>{
            timer=setTimeout(()=>reject(Error('poster decode timeout')),4000);
          })]);
        }finally{clearTimeout(timer)}
        if(!img.naturalWidth || !img.naturalHeight)throw Error('invalid poster');
      },id);
      const layout=async()=>{
        const issues=await clip.evaluate(box=>{
          const doc=document.documentElement, bad=[];
          if(doc.clientWidth!==320 || doc.scrollWidth>doc.clientWidth+2)bad.push(['document',doc.clientWidth,doc.scrollWidth]);
          const nodes=[box,box.closest('.tw-shell,.mn-frame'),...box.querySelectorAll(
            '.vq-film-start,.vq-film-poster,.vq-film-copy,.vq-film-hook,.vq-film-notice,.vq-film-video,.vq-film-caption'
          ),document.querySelector('select.tw-film-picker')];
          for(const node of nodes.filter(Boolean)){
            const r=node.getBoundingClientRect();
            if(!r.width || !r.height || r.left< -1 || r.right>doc.clientWidth+1 ||
              node.scrollWidth>node.clientWidth+2)bad.push([node.className,r.left,r.right,node.clientWidth,node.scrollWidth]);
          }
          return bad;
        });
        assert.deepEqual(issues,[],'320px layout '+JSON.stringify(issues));
      };
      await layout();
      assert.equal(await page.locator('video[src],video source[src],link[rel="preload"][as="video"]').count(),0);
      assert.deepEqual(premature,[],'MP4 requested before play '+JSON.stringify(premature));
      if(!deep)return;
      played.add(movie);
      await start.click();
      const video=clip.locator('video.vq-film-video');
      assert.equal(await video.count(),1);
      const data=await video.evaluate(async v=>{
        const t0=v.currentTime, deadline=performance.now()+5500;
        const stats=()=>({time:v.currentTime,ready:v.readyState,paused:v.paused,
          frames:v.getVideoPlaybackQuality().totalVideoFrames,audio:v.webkitAudioDecodedByteCount,
          error:v.error?.message});
        while(true){
          const s=stats();
          if(s.error)throw Error('decode error '+s.error);
          if(s.time>t0+.12 && s.frames>1 && s.audio>0 && !s.paused)break;
          if(performance.now()>deadline)throw Error('no audio/video progress '+JSON.stringify(s));
          await new Promise(r=>setTimeout(r,32));
        }
        const tr=v.textTracks[0];
        const result={...stats(),src:new URL(v.currentSrc).pathname,size:[v.videoWidth,v.videoHeight],
          duration:v.duration,lang:tr?.language,kind:tr?.kind,
          cues:Array.from(tr?.cues||[],c=>[c.startTime,c.endTime,c.text])};
        v.pause();
        return result;
      });
      assert.equal(data.src,movie);
      assert.ok(partial.has(movie),'missing 206 range response');
      assert.deepEqual(data.size,[1280,720]);
      assert.ok(Math.abs(data.duration-duration)<.08,'duration '+data.duration);
      assert.equal(data.kind,'captions');
      assert.equal(data.lang,lang);
      assert.ok(data.cues.length>=3,'missing timed captions');
      for(const [s,e,text] of data.cues){
        assert.ok(s>=0 && s<e && e<=data.duration+.01 && text.trim() && !/undefined|null/.test(text),
          'invalid cue '+JSON.stringify([s,e,text]));
      }
      assert.match(data.cues.map(c=>c[2]).join(' '),lang==='zh-CN'?/[\u3400-\u9fff]/:/[a-z]/i);
      await layout();
    }

    await page.goto(origin+'/index.html?quiz=twists&lang='+lang,{waitUntil:'load'});
    const picker=page.locator('select.tw-film-picker');
    await picker.waitFor({state:'visible'});
    assert.deepEqual(await picker.locator('option').evaluateAll(items=>items.map(x=>x.value).sort()),[...games].sort());
    if(deep)assert.ok(await page.evaluate(()=>document.createElement('video').canPlayType(
      'video/mp4; codecs="avc1.64001F, mp4a.40.2"')),'Chromium needs H.264 and AAC');
    for(const game of games){
      stage='picker '+game;
      await picker.selectOption({value:game});
      await film(game==='cards'?'sleight':game);
    }
    stage='midnight';
    await page.goto(origin+'/index.html?quiz=midnight&lang='+lang,{waitUntil:'load'});
    await page.locator('.mn-story-chapters').waitFor();
    for(const file of files)for(let chapter=1;chapter<=2;chapter++){
      stage=file+' '+chapter;
      const id=await page.evaluate(({file,chapter,lang})=>{
        const stories=lang==='zh-CN'?'zh':lang;
        VQMidnight.open(new URLSearchParams({file,tier:'free',edition:'story',pack:String(chapter),stories}));
        return VQMidnightAdventures.get(file,chapter-1,stories).id;
      },{file,chapter,lang});
      await film(id==='empty-corridor'?'echo':id,true);
    }
    assert.equal(seen.size,20);
    assert.deepEqual(errors,[]);
    assert.deepEqual(premature,[]);
    assert.equal(played.size,deep?20:0);
    console.log('PASS',platform,lang,'20 posters, 320px, no preload'+(deep?', 20 decoded with audio + captions + progress':''));
  }catch(e){
    throw Error([platform,lang,stage,e.message,...errors].join(' | '),{cause:e});
  }finally{await ctx.close()}
}

(async()=>{
  for(const platform of ['web','android'])assert.ok(fs.existsSync(path.join(build,platform,'index.html')),'missing '+platform+' under '+build);
  const executablePath=process.env.VQ_CHROMIUM || [chromium.executablePath(),'/usr/bin/chromium'].find(x=>fs.existsSync(x));
  const browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});
  try{
    const cases=['web','android'].flatMap(p=>languages.map(l=>[p,l]));
    // Keep the two playback runs independent, with only two additional light contexts.
    const jobs=cases.sort(([p,l],[q,m])=>Number((q==='web'&&m==='zh-CN')||(q==='android'&&m==='en'))-
      Number((p==='web'&&l==='zh-CN')||(p==='android'&&l==='en')));
    let next=0, failure;
    async function worker(){
      while(next<jobs.length && !failure){
        const job=jobs[next++];
        try{await check(browser,...job)}catch(e){failure??=e}
      }
    }
    await Promise.all(Array.from({length:4},worker));
    if(failure)throw failure;
    console.log('PASS 20 platform/language combinations, 400 poster checks, 40 real audio/video playbacks');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
