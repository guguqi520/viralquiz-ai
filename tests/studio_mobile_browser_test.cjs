// Render both packaged shells locally. No device credentials or live services.
'use strict';
const {chromium}=require('playwright');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const path=require('node:path'), fs=require('node:fs'), os=require('node:os');
const repo=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json',
  '.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json'};
const origin='https://localhost';
const appNames=require('../app-names.json');
const androidOnly=process.argv.includes('--android-only');
async function inspect(browser,directory,platform){
  const context=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url());
    const file=path.resolve(directory,url.pathname.slice(1));
    if(request.method()!=='GET'||url.origin!==origin||!file.startsWith(directory+path.sep)||
       !types[path.extname(file)]||!fs.existsSync(file))return route.abort();
    return route.fulfill({contentType:types[path.extname(file)],path:file});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(5000);
  const cases=platform==='android'?Object.keys(appNames).flatMap(lang=>[[lang,320],[lang,390]]):[['de',320],['zh-CN',390],['en',768]];
  for(const [lang,width] of cases){
    await page.setViewportSize({width,height:785});
    for(const name of ['index','plans','member-login','premium-billing-terms']){
      const label=[platform,lang,width,name].join(' ');
      await page.goto(origin+'/'+name+'.html?lang='+lang);
      await page.locator('#native-tabbar').waitFor();
      await page.waitForFunction(()=>document.querySelector('body > main')?.style.getPropertyValue('--native-tabbar-height'));
      await page.waitForFunction(expected=>window.VQLocale?.appName?.()===expected, appNames[lang]);
      assert.equal(await page.locator('html').getAttribute('lang'),lang,label);
      assert.ok(!(await page.title()).includes('ViralQuiz AI'),label+' stale title');
      assert.ok((await page.title()).split(appNames[lang]).length<=2,label+' duplicate title');
      const checks=await page.evaluate(()=>{
        const nav=document.querySelector('#native-tabbar'),main=document.querySelector('body > main');
        return {
          overflow:document.documentElement.scrollWidth>innerWidth+1,
          tabs:[...nav.querySelectorAll('a')].every(el=>{
            const r=el.getBoundingClientRect();
            return r.left>=-1&&r.right<=innerWidth+1&&r.height>=44&&r.width>=44;
          }),
          gap:parseFloat(getComputedStyle(main).paddingBottom)>=nav.offsetHeight+16,
          sheets:[...document.styleSheets].filter(sheet=>sheet.href?.endsWith('/visual-system.css')).length,
          brand:!!document.querySelector('.native-shell-header img')?.naturalWidth,
          motion:getComputedStyle(nav.querySelector('svg')).transitionDuration
        };
      });
      assert.deepEqual(checks,{overflow:false,tabs:true,gap:true,sheets:1,brand:true,motion:'0s'},label);
      if(name==='index'){
        const fox=page.locator('.lobby-hero .hero-art > img');
        await fox.waitFor();
        assert.ok(await fox.evaluate(img=>{
          const rect=img.getBoundingClientRect(),cta=document.querySelector('#hero-daily-play').getBoundingClientRect();
          const pose={christmas:'gift',newyear:'party'}[document.documentElement.dataset.vqSeason]||'star';
          return img.getAttribute('src')==='art-fox-'+pose+'.webp' && img.naturalWidth===640 &&
            getComputedStyle(img).objectFit==='contain' && rect.bottom<=cta.top && rect.right<=innerWidth;
        }),label+' mascot must be loaded, uncropped and clear of the play button');
      }
      if(name==='plans'){
        const ratios=await page.evaluate(()=>{
          function luminance(rgb){
            const parts=rgb.match(/[\d.]+/g)?.map(Number);
            if(!parts||parts.length<3||(parts.length>3&&parts[3]!==1))return null;
            const [r,g,b]=parts.slice(0,3).map(v=>v/255<=0.04045?v/255/12.92:Math.pow((v/255+0.055)/1.055,2.4));
            return .2126*r+.7152*g+.0722*b;
          }
          return ['#native-account-action','#native-member-access','.native-value-jump'].map(sel=>{
            const style=getComputedStyle(document.querySelector(sel));
            const fg=luminance(style.color),bg=luminance(style.backgroundColor);
            return fg===null||bg===null?0:(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
          });
        });
        assert.ok(ratios.every(value=>value>=4.5),label+' plan contrast '+JSON.stringify(ratios));
        assert.equal(await page.locator('#native-purchase').isDisabled(),true,label);
        assert.equal(await page.locator('#native-purchase').isVisible(),false,label);
        assert.equal(await page.locator('#native-tabbar [aria-current]').getAttribute('data-native-tab'),'premium',label);
      }
      if(name==='member-login'){
        await page.locator('#email').focus();
        await page.locator('#native-tabbar').waitFor({state:'hidden'});
        await page.locator('#email').blur();
        await page.locator('#native-tabbar').waitFor();
      }
      console.log('PASS',label);
    }
  }
  await context.close();
}
(async()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'vq-mobile-theme-'));
  let browser;
  try{
    execFileSync(process.env.PYTHON||'python',['-c',`
from pathlib import Path
import sys
sys.path.insert(0,'mobile')
import prepare_app
dest=Path(sys.argv[1])
prepare_app.prepare(dest/'android')
if sys.argv[2]!='android-only':
 import prepare_ios
 prepare_ios.prepare(dest/'ios')
`,temp,androidOnly?'android-only':'all'],{cwd:repo});
    browser=await chromium.launch({headless:true,executablePath:process.env.VQ_BROWSER_EXECUTABLE||undefined});
    for(const platform of androidOnly?['android']:['android','ios']) await inspect(browser,path.join(temp,platform),platform);
  }finally{
    await browser?.close();
    fs.rmSync(temp,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
