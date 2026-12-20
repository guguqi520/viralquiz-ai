'use strict';
// node tests/brand_studio_test.cjs [--native] [--browser]
// No sign-in, messages, checkout or live traffic. Browser routes serve local files.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const pages={
  'index.html':'.lobby-hero',
  'free-library.html':'#lobby',
  'member-login.html':'.account-card',
  'plans.html':'.intro'
};
const css=read('brand-studio.css');
assert.doesNotMatch(css,/@import|!important|display\s*:\s*none|visibility\s*:\s*hidden/i);
assert.match(css,/\.plan-choice\[aria-pressed="true"\]/);
assert.match(css,/\.round-size\[aria-pressed="true"\]/);
assert.match(css,/:focus-visible/);
assert.deepEqual([...new Set(Array.from(css.matchAll(/url\("([^"]+)"\)/g),m=>m[1]))].sort(),['art-fox-crown.webp','brand-mark-192.png']);
for(const asset of ['art-fox-crown.webp','brand-mark-192.png']) assert.ok(fs.statSync(path.join(root,asset)).size>0);
function linked(name){
  const html=read(name),head=html.slice(0,html.indexOf('</head>'));
  assert.equal((head.match(/<link\b[^>]*href="brand-studio\.css(?:\?[^"]*)?"/g)||[]).length,1,name);
  return html;
}
for(const name of Object.keys(pages)){
  const html=linked(name),header=html.match(/<header\b[^>]*>([\s\S]*?)<\/header>/)?.[1];
  assert.match(header,/src="brand-mark-192\.png"/,name);
  assert.match(header,/id="locale-picker"/,name);
  assert.equal((html.match(/id="locale-picker"/g)||[]).length,1,name);
}
assert.match(read('plans.html'),/img-src 'self'/);
if(process.argv.includes('--native')) linked('mobile/native/web/native-plans.html');
console.log('PASS branded headers, local art, selected controls, focus and stylesheet hooks');

async function run(){
  const {chromium}=require('playwright');
  const browser=await chromium.launch({headless:true,args:['--no-sandbox'],
    ...(process.env.VQ_BROWSER_EXECUTABLE?{executablePath:process.env.VQ_BROWSER_EXECUTABLE}:{})});
  const origin='https://brand.invalid';
  const mime={'.css':'text/css','.js':'text/javascript','.json':'application/json','.html':'text/html',
    '.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
  try{
    for(const [locale,width] of [['en',320],['zh-CN',390],['de',768],['en',1280]]){
      const context=await browser.newContext({viewport:{width,height:950},serviceWorkers:'block',reducedMotion:'reduce'});
      await context.route('**/*',route=>{
        const url=new URL(route.request().url());
        if(url.origin!==origin||route.request().method()!=='GET')return route.abort();
        const file=path.resolve(root,decodeURIComponent(url.pathname.slice(1))||'index.html');
        const type=mime[path.extname(file)];
        if(!file.startsWith(root+path.sep)||!type||!fs.existsSync(file)) return route.fulfill({status:404,body:''});
        return route.fulfill({contentType:type,body:fs.readFileSync(file)});
      });
      const page=await context.newPage();
      page.setDefaultTimeout(7500);
      for(const [name,selector] of Object.entries(pages)){
        await page.goto(origin+'/'+name+'?lang='+locale);
        await page.locator(selector).first().waitFor();
        const label=[locale,width,name].join(' ');
        const issues=await page.evaluate(selector=>{
          const bad=[];
          if(!getComputedStyle(document.body).getPropertyValue('--studio-accent'))bad.push('stylesheet not loaded');
          for(const el of document.querySelectorAll('main > header, header .brand, header select, '+selector+', .plan, .value-comparison, #email, #send, .round-size')){
            const rect=el.getBoundingClientRect();
            if(rect.width&&(rect.left< -1||rect.right>window.innerWidth+1))bad.push(el.id||el.className||el.tagName);
          }
          const mark=document.querySelector('header .brand img');
          if(!mark?.naturalWidth)bad.push('brand mark not loaded');
          return bad;
        },selector);
        assert.deepEqual(issues,[],label);
        if(name==='plans.html'){
          assert.match(await page.locator('.intro').evaluate(el=>getComputedStyle(el,'::before').backgroundImage),/art-fox-crown.webp/);
          const choices=page.locator('.plan-choice');
          await choices.nth(1).click();
          assert.equal(await page.locator('.plan-choice[aria-pressed="true"]').count(),1,label);
          assert.equal(await choices.nth(1).getAttribute('aria-pressed'),'true',label);
          assert.equal(await page.locator('#checkout-terms').isChecked(),false,label);
          assert.equal(await page.locator('#checkout-submit').isDisabled(),true,label);
        }else if(name==='member-login.html'){
          assert.equal(await page.locator('#account').isVisible(),false,label);
          assert.equal(await page.locator('#email').isVisible(),true,label);
          assert.equal(await page.locator('.deletion-request-entry').isVisible(),true,label);
        }else if(name==='free-library.html'){
          await page.locator('#round-10').click();
          assert.equal(await page.locator('#round-10').getAttribute('aria-pressed'),'true',label);
          assert.equal(await page.locator('.round-size[aria-pressed="true"]').count(),1,label);
        }
      }
      await context.close();
      console.log('PASS brand layouts and controls',locale,width);
    }
  }finally{await browser.close();}
}
if(process.argv.includes('--browser')) run().catch(error=>{console.error(error);process.exitCode=1;});
