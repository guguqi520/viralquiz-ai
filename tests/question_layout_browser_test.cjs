// node tests/question_layout_browser_test.cjs [--screenshots=/tmp/vq-rounds]
// Exercise public quiz renderers offline with an in-memory player and a controllable clock.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

const root = path.resolve(process.env.VQ_SITE_DIR || path.join(__dirname, '..'));
const origin = 'https://round-test.invalid';
const shots = process.argv.find(arg => arg.startsWith('--screenshots='))?.slice('--screenshots='.length);
const mime = {
  '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json',
  '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png', '.webmanifest':'application/manifest+json'
};
async function localOnly(route) {
  const req = route.request(), url = new URL(req.url());
  if (url.origin !== origin || !['GET','HEAD'].includes(req.method())) return route.abort();
  const file = path.resolve(root, decodeURIComponent(url.pathname.slice(1)) || 'index.html');
  const type = mime[path.extname(file)];
  if (!file.startsWith(root + path.sep) || !type || !fs.statSync(file, {throwIfNoEntry:false})?.isFile() ||
      !fs.realpathSync(file).startsWith(root + path.sep)) return route.fulfill({status:404, body:''});
  return route.fulfill({contentType:type, body:req.method() === 'HEAD' ? '' : fs.readFileSync(file)});
}

const locales = ['en','zh-CN','zh-TW','de','es','pt-BR','ja','ko','fr','id'];
const failures = [], evidence = [];

async function run(browser, locale, width, scale, arcade) {
  const label = [locale,width,scale].join('-');
  const context = await browser.newContext({
    viewport:{width,height:width === 320 ? 740 : 844}, isMobile:true, hasTouch:true,
    reducedMotion:'reduce', serviceWorkers:'block'
  });
  await context.route('**/*',localOnly);
  await context.routeWebSocket(/.*/, socket => socket.close());
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', error => failures.push([label,error.message]));
  await page.clock.install({time:new Date('2026-12-21T12:00:00Z')});
  await page.clock.pauseAt(new Date('2026-12-21T12:01:00Z'));
  await page.goto(origin + '/index.html?lang=' + locale);
  await page.evaluate(scale => {
    window.VQPlayer = {...window.VQPlayer,identityScope:'offline-preview',require:()=>true,begin(){},answer(){},end(){}};
    document.documentElement.style.fontSize = scale + '%';
  }, scale);
  assert.equal(await page.locator('html').getAttribute('lang'),locale);
  const panel = page.locator('#app .panel').first();
  async function check(stage, required, count) {
    await panel.locator(required).first().waitFor();
    const stats = await panel.evaluate(async (el, selector) => {
      await document.fonts.ready;
      const issues = new Set(), html = document.documentElement;
      const focus = el.querySelectorAll(selector);
      const bounds = el.getBoundingClientRect();
      if (html.scrollWidth > html.clientWidth + 1) issues.add('document width ' + html.scrollWidth);
      if (el.scrollWidth > el.clientWidth + 2) issues.add('panel width ' + el.scrollWidth);
      const heading = el.querySelector('h1,h2');
      const font = heading ? parseFloat(getComputedStyle(heading).fontSize) : 0;
      const lineHeight = heading ? parseFloat(getComputedStyle(heading).lineHeight) : 0;
      const lines = lineHeight ? Math.round(heading.offsetHeight / lineHeight) : 0;
      if (!heading?.textContent.trim() || font < 16) issues.add('missing or small heading');
      for (const node of el.querySelectorAll('button,h1,h2,p,.sequence,.vq-visual-sequence, [role=status]')) {
        const rect = node.getBoundingClientRect(), style = getComputedStyle(node);
        if (!rect.width || !rect.height || style.visibility === 'hidden') continue;
        const name = node.id || node.className || node.tagName;
        if (rect.left < Math.max(0,bounds.left)-1 || rect.right > Math.min(html.clientWidth,bounds.right)+1)
          issues.add(name + ' outside panel');
        if (node.scrollWidth > node.clientWidth+2 || (style.overflowY !== 'visible' && node.scrollHeight > node.clientHeight+2))
          issues.add(name + ' text exceeds box ' + [node.scrollWidth,node.clientWidth,node.scrollHeight,node.clientHeight]);
      }
      for (const node of focus) {
        const rect = node.getBoundingClientRect();
        if (!rect.width || !rect.height || getComputedStyle(node).visibility === 'hidden') issues.add('hidden target');
        if (node.matches('button') && Math.min(rect.width,rect.height) < 24) issues.add('tiny target');
      }
      return {issues:[...issues],count:focus.length,font,lines,viewport:html.clientWidth,width:html.scrollWidth};
    },required);
    const id = label + '-' + stage;
    if (count && stats.count !== count) stats.issues.push('expected ' + count + ' targets');
    if (stats.issues.length) failures.push([id,...stats.issues]);
    evidence.push({id,...stats});
    if (shots) await panel.screenshot({path:path.join(shots,id + '.png'), animations:'disabled'});
  }
  // Use the game's own seed selection, not generated text, to stress wrapping.
  await page.evaluate(() => {
    const local = VQLocale.isExtended();
    const pool = local ? [] : featuredFreeLogicPool(data.find(g=>g.id==='logic').q);
    let longest = -1, selected = 0;
    for (let i=0; i<40; i++) {
      const row = local ? VQLocalQuestions.getRound(VQLocale.get(),'logic',5,i)[0] : shuffle(pool,rng(i))[0];
      if (row[l].length > longest) {longest = row[l].length; selected = i;}
    }
    start('logic',selected);
  });
  const answers = panel.locator('.answers button');
  const text = await panel.evaluate(el => ['h2','.answers button'].map(selector => parseFloat(getComputedStyle(el.querySelector(selector)).fontSize)));
  if (text[0] < 16*scale/100 || text[1] < 14*scale/100) failures.push([label,'small question or answer',...text]);
  await check('logic','.answers button');
  await answers.last().click({trial:true});
  await answers.first().click();
  await check('logic-answer','.answers button.correct',1);
  if (arcade) {
    await page.evaluate(() => start('visual',7));
    await check('symbols','.answers.visual button',16);
    await answers.first().click();
    await check('symbols-answer','.answers button.correct',1);
    await page.evaluate(() => VQVisualArcade.start());
    const kinds = new Set();
    for (let i=0; i<5; i++) {
      const grid = await panel.locator('.vq-visual-grid').count();
      const kind = grid ? 'odd' : 'pattern';
      const buttons = grid ? '.vq-visual-grid button' : '.vq-visual-options button';
      kinds.add(kind);
      await check(kind + '-' + i,buttons,grid ? 9 : 4);
      await panel.locator(buttons).first().click();
      await check(kind + '-answer-' + i,buttons + '.correct',1);
      await panel.locator('button[onclick*="advance"]').click();
    }
    assert.equal(kinds.size,2);
    for (const game of ['memory','speed','reflex']) {
      await page.evaluate(key => extraHome(key),game);
      await panel.locator('button[onclick="extraStart()"]').click();
      if (game === 'memory') {
        await check('sequence','.sequence',1);
        await page.clock.fastForward(2500);
        await check('memory','.memorygrid button',9);
        await panel.locator('.memorygrid button').first().click();
      } else if (game === 'speed') {
        await check('speed','.speedgrid button',36);
        await panel.locator('.speedgrid button[aria-label="○"]').click();
        await check('speed-result','.actions button');
      } else {
        await check('reflex-hold','.arena.red',1);
        await page.clock.fastForward(4200);
        await check('reflex-tap','.arena.green',1);
        await panel.locator('.arena.green').click();
        await check('reflex-result','.actions button');
      }
    }
  }
  await context.close();
}
(async () => {
  if (shots) fs.mkdirSync(shots,{recursive:true});
  const browser = await chromium.launch({headless:true,executablePath:process.env.VQ_BROWSER_EXECUTABLE || undefined});
  try {
    for (const locale of locales) await run(browser,locale,320,200,locale === 'en');
    await run(browser,'zh-CN',390,100,true);
    await run(browser,'en',320,100,true);
  } finally {
    await browser.close();
    if (shots) fs.writeFileSync(path.join(shots,'checks.json'),JSON.stringify({evidence,failures},null,2));
  }
  assert.equal(failures.length,0,JSON.stringify(failures,null,2));
  assert.ok(evidence.some(item=>item.id.endsWith('-logic') && item.lines>1),'multiline challenge');
  console.log('PASS public questions, answer states and mini-games:',evidence.length,'checks in',locales.length,'locales');
})().catch(err=>{console.error(err);process.exitCode=1;});
