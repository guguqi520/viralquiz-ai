/* Run node tests/android_sound_browser_test.cjs mobile/www after prepare_app.py.
 * Exercises real Web Audio on offline files with only the platform ID stubbed. */
'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {chromium}=require('playwright');
const dir=path.resolve(process.argv[2] || 'mobile/www');
const js=name=>fs.readFileSync(path.join(dir,name),'utf8');
const languages=['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'];
for (const filename of ['index.html','free-library-player.js','premium-library.js','midnight.js'])
  assert.ok(js(filename).includes('VQGameAudio?.tick?.('),filename);
assert.equal(fs.readdirSync(dir).filter(f=>/^vq-film-.*\.mp4$/.test(f)).length,20);
assert.equal(fs.readdirSync(dir).filter(f=>/^vq-music-.*\.mp3$/.test(f)).length,4);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VQ_CHROMIUM,args:['--no-sandbox']});
 try {
  const errors=[];
  for(const lang of languages) {
   const page=await browser.newPage({viewport:{width:320,height:760},isMobile:true,hasTouch:true});
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:
    '<!doctype html><html lang="'+lang+'"><meta name="viewport" content="width=device-width,initial-scale=1"><main><header></header><div id="choices"><button>Option</button></div><button class="swx-card">Card</button><button class="mn-clue">Clue</button></main></html>'}));
   await page.goto('https://android-sound.invalid/');
   await page.evaluate(()=>{
    window.Capacitor={getPlatform:()=>'android'};
    window.counts={contexts:0,notes:0};
    window.AudioContext=class extends AudioContext{
     constructor(){super();counts.contexts++}
     createOscillator(){counts.notes++;return super.createOscillator()}
    };
    sessionStorage.setItem('vq.answerSounds.v1','1');
   });
   for (const name of ['game-audio.js','game-feedback.js']) await page.addScriptTag({content:js(name)});
   await page.addStyleTag({content:js('game-audio.css')});
   const counts=()=>page.evaluate(()=>({...window.counts}));
   assert.equal(await page.locator('.vq-cues').count(),0);
   await page.locator('.swx-card').tap();
   await page.evaluate(()=>{VQGameAudio.answer(true,false);VQGameAudio.tick(1)});
   assert.deepEqual(await counts(),{contexts:0,notes:0});
   await page.locator('.vq-audio-summary').tap();
   const fx=page.locator('.vq-audio-check input').last();
   await fx.check();
   await page.waitForFunction(()=>counts.notes===4,null,{timeout:5000});
   assert.equal(await page.evaluate(()=>VQGameAudio.status().music),false);
   await page.locator('.mn-clue').tap();
   assert.deepEqual(await counts(),{contexts:1,notes:7});
   await page.evaluate(()=>{for(const left of [5,4,3,3,3,2,2,1,1,0])VQGameAudio.tick(left)});
   assert.equal((await counts()).notes,13);
   await page.evaluate(()=>{for(let i=0;i<3;i++)VQGameAudio.answer(true,false)});
   assert.equal((await counts()).notes,33);
   await page.evaluate(()=>{
    const v=document.createElement('video');document.body.append(v);
    v.dispatchEvent(new Event('play'));VQGameAudio.answer(false,false);v.remove();
   });
   assert.equal((await counts()).notes,33);
   await page.waitForFunction(()=>!VQGameAudio.status().ducked);
   await page.evaluate(()=>VQGameAudio.roundEnd(true,5));
   assert.equal((await counts()).notes,44);
   await page.locator('.vq-audio-volume input').fill('0');
   await page.evaluate(()=>VQGameAudio.effect('correct'));
   await fx.uncheck();
   await page.evaluate(()=>VQGameAudio.effect('finish'));
   assert.deepEqual(await counts(),{contexts:1,notes:44});
   await page.close();
   console.log('PASS Android audio',lang);
  }
  assert.deepEqual(errors,[]);
 } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
