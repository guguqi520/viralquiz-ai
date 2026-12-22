'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const catalog=require('../i18n-puzzle-guide.js'),names=require('../app-names.json');
const site=path.resolve(process.env.VQ_SITE_DIR||path.join(__dirname,'..'));
const origin='https://guide.qa.invalid',entry=origin+'/puzzle-guide.html';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.json':'application/json'};
const languages=Object.keys(names);
assert.deepEqual(Object.keys(catalog).sort(),languages.slice().sort());
for(const lang of languages){
 assert.deepEqual(Object.keys(catalog[lang]),Object.keys(catalog.en));
 assert(Object.values(catalog[lang]).every(v=>typeof v==='string'&&v.trim()));
 for(let i=1;i<=6;i++)assert.notEqual(catalog[lang]['q'+i+'Prompt'],catalog[lang]['q'+i+'Solution']);
}
assert.equal(new Set(languages.map(l=>catalog[l].heading)).size,10);
const keys=['title','description','heading','intro','home','about','nav','try','reveal','method','more','daily','feedback','privacy','contact',...Array.from({length:6},(_,i)=>['Title','Prompt','Solution','Method'].map(k=>'q'+(i+1)+k)).flat()];
assert.deepEqual(Object.keys(catalog.en).sort(),keys.sort());
async function mount(browser,viewport,locale='en'){
 const ctx=await browser.newContext({viewport:{width:viewport,height:800},locale,serviceWorkers:'block'});
 await ctx.route('**/*',route=>{
  const u=new URL(route.request().url()),f=path.resolve(site,decodeURIComponent(u.pathname.slice(1))||'index.html');
  if(u.origin!==origin||!f.startsWith(site+path.sep)||!types[path.extname(f)]||!fs.statSync(f,{throwIfNoEntry:false})?.isFile())return route.abort();
  return route.fulfill({contentType:types[path.extname(f)],body:fs.readFileSync(f)});
 });
 return ctx;
}
async function inspect(page,lang){
 await page.waitForFunction(()=>document.documentElement.dataset.localeReady==='true');
 const c=catalog[lang];
 const result=await page.evaluate(()=>{
  const text=el=>el.textContent.trim();
  return {lang:document.documentElement.lang,chosen:VQLocale.get(),title:document.title,description:document.querySelector('meta[name=description]').content,
   missing:VQLocale.getMissing(),rows:[...document.querySelectorAll('[data-i18n]')].map(e=>[e.dataset.i18n,text(e)]),
   labels:[...document.querySelectorAll('[data-i18n-aria-label]')].map(e=>[e.dataset.i18nAriaLabel,e.getAttribute('aria-label')]),
   count:document.querySelectorAll('.guide-puzzles article').length,details:document.querySelectorAll('.guide-puzzles details').length,
   open:document.querySelectorAll('.guide-puzzles details[open]').length,
   controls:document.querySelectorAll('[data-locale-selector]').length,options:[...document.querySelectorAll('[data-locale-selector] option')].map(e=>e.value),
   links:[...document.querySelectorAll('a[href]')].map(e=>e.href),foreignBlocks:[...document.querySelectorAll('main [lang]')].map(e=>e.lang),
   body:document.body.innerText,htmlWidth:document.documentElement.scrollWidth,innerWidth:innerWidth};
 });
 assert.equal(result.lang,lang);assert.equal(result.chosen,lang);assert.equal(result.count,6);assert.equal(result.details,6);assert.equal(result.open,0);
 assert.equal(result.title,c.title.replace('ViralQuiz',names[lang]));assert.equal(result.description,c.description);assert.deepEqual(result.missing,[]);
 for(const [key,value] of [...result.rows,...result.labels])assert.equal(value,c[key.split('.')[1]],lang+' '+key);
 assert.equal(result.rows.filter(([k])=>k.match(/\.q\dPrompt$/)).length,6);
 assert.equal(result.controls,1);assert.deepEqual(new Set(result.options),new Set(['system',...languages]));assert.deepEqual(result.foreignBlocks,[]);
 assert(result.htmlWidth<=result.innerWidth+1,lang+' '+result.htmlWidth+' > '+result.innerWidth);
 for(const link of result.links){const url=new URL(link);assert.equal(url.origin,origin);assert(['system',lang].includes(url.searchParams.get('lang')),link);}
 if(!lang.startsWith('zh')&&lang!=='ja')assert(!/\p{Script=Han}/u.test(result.body),lang+' unexpected Chinese');
 if(lang==='en')assert(!result.body.includes('简体中文')&&!result.body.includes('查看解析'));
 for(const detail of await page.locator('details').all())await detail.locator('summary').click();
 for(let i=1;i<=6;i++)assert(await page.getByText(c['q'+i+'Solution'],{exact:true}).isVisible());
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'solutions overflow '+lang);
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.VQ_BROWSER_EXECUTABLE||undefined});
 try{
  for(const lang of languages)for(const width of [320,390,1280]){
   const ctx=await mount(browser,width);
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   try{await page.goto(entry+'?lang='+lang);await inspect(page,lang);assert.deepEqual(errors,[]);}finally{await ctx.close();}
  }
  const ctx=await mount(browser,390,'ja-JP'),page=await ctx.newPage();
  try{
   await page.goto(entry);await inspect(page,'ja');
   for(const lang of ['zh-CN','en','zh-TW','de','ko','id']){
    await page.locator('[data-locale-selector]').selectOption(lang);
    await page.waitForURL(entry+'?lang='+lang);
    await inspect(page,lang);
    assert.equal(await page.evaluate(()=>localStorage.getItem('vq.locale')),lang);
   }
   await page.goto(entry);await inspect(page,'id');
   await page.locator('[data-locale-selector]').selectOption('system');
   await page.waitForURL(entry+'?lang=system');await inspect(page,'ja');
   await page.goto(entry+'?lang=en');await inspect(page,'en');
  }finally{await ctx.close();}
  const fallback=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:800},serviceWorkers:'block'});
  try{const p=await fallback.newPage();await fallback.route('**/*',r=>r.request().url()===entry?r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(site,'puzzle-guide.html'))}):r.abort());await p.goto(entry);assert.equal(await p.locator('article').count(),6);assert.equal(await p.locator('h1').innerText(),catalog.en.heading);assert(!/\p{Script=Han}/u.test(await p.locator('body').innerText()));}finally{await fallback.close();}
  console.log('PASS guide: 10 complete catalogs / 390 messages, 30 layouts, all 180 solution reveals, locale switching and persistence, link locale, single-language no-script fallback.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
