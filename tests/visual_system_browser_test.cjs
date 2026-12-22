// node tests/visual_system_browser_test.cjs [--screenshots=/tmp/vq-shots]
// Chromium runs the public site against local assets only. No sign-ins, payments or remote traffic.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

const root = path.resolve(process.env.VQ_SITE_DIR || path.join(__dirname, '..'));
const origin = 'https://visual-test.invalid';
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

const core = {
  'index':'.lobby-hero', 'free-library':'#lobby', 'member-login':'#email',
  'plans':'.plan-choice', 'premium-curriculum':'.training-hero'
};
const secondary = {
  'community':'.community-card', 'contact':'.support-card', 'password-reset':'#reset-email',
  'daily-journey':'.journey-intro',
  'privacy':'h1', 'premium-billing-terms':'h1', 'account-deletion':'h1', 'about':'h1', 'offline':'h1', 'puzzle-guide':'h1'
};
// Run each locale on a phone and include a desktop pass. Sample secondary flows at each size.
const cases = [
  ...Object.keys(require('../app-names.json')).flatMap(locale => [[locale,320,true],[locale,390,false]]),
  ['en',1280,true]
];

const appNames = require('../app-names.json');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));
assert.deepEqual(manifest.name_localized, appNames);
assert.deepEqual(manifest.short_name_localized, appNames);
for (const [draft, field] of [['listings','title'], ['ios-app-store-draft','name']]) {
  const {localized_name_candidates:names,listings}=require('../mobile/store-listing/'+draft+'.json');
  assert.deepEqual(Object.values(names).sort(),Object.values(appNames).sort());
  for(const [locale,entry] of Object.entries(listings)) assert.equal(entry[field],names[locale]);
}
async function inspect({locale,required,expectedName}) {
  await document.fonts.ready;
  const issues = [], html = document.documentElement;
  if (html.lang !== locale) issues.push('rendered locale ' + html.lang);
  if (getComputedStyle(html).getPropertyValue('--vq-studio-lime').trim().toLowerCase() !== '#caff59') {
    issues.push('missing visual-system.css token');
  }
  if (html.scrollWidth > html.clientWidth + 1) issues.push('document width ' + html.scrollWidth);
  if (expectedName) {
    if (window.VQLocale?.appName?.() !== expectedName) issues.push('app name mismatch');
    if (/ViralQuiz AI/i.test(document.title) || (/ViralQuiz/.test(document.title) && !document.title.includes(expectedName)) || document.title.split(expectedName).length > 2) issues.push('stale or repeated title ' + document.title);
    for (const el of document.querySelectorAll('.brand,.support-brand')) {
      if (!el.textContent.includes(expectedName) || /\bAI\b/i.test(el.textContent) || el.textContent.split(expectedName).length > 2)
        issues.push('brand ' + el.textContent.trim());
      if (el.scrollWidth > el.clientWidth + 2) issues.push('brand content overflows');
    }
  }
  const selectors = [
    required, 'main', 'header', 'header a', '#locale-picker select', 'h1', 'main button',
    'main input:not([type=hidden])', 'main select', 'main textarea', '.plan', '.community-social'
  ];
  for (const el of document.querySelectorAll(selectors.join(','))) {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height || getComputedStyle(el).visibility === 'hidden') continue;
    const label = el.id || el.className || el.tagName;
    if (rect.left < -1 || rect.right > html.clientWidth + 1) {
      issues.push(label + ' outside viewport [' + Math.round(rect.left) + ',' + Math.round(rect.right) + ']');
    }
    // Intrinsic input scroll widths can include long placeholder text.
    if (el.matches('button,h1') && el.scrollWidth > el.clientWidth + 2) issues.push(label + ' content overflows');
  }
  return issues;
}

(async () => {
  if (shots) fs.mkdirSync(shots, {recursive:true});
  const browser = await chromium.launch({headless:true, executablePath:process.env.VQ_BROWSER_EXECUTABLE || undefined});
  const failures = [];
  let count = 0;
  try {
    for (const [locale,width,extended] of cases) {
      const height = width === 320 ? 740 : width === 390 ? 844 : 900;
      const context = await browser.newContext({viewport:{width,height}, serviceWorkers:'block', reducedMotion:'reduce'});
      await context.route('**/*',localOnly);
      await context.routeWebSocket(/.*/, socket => socket.close());
      const page = await context.newPage();
      page.setDefaultTimeout(6000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      for (const [name,required] of Object.entries(extended ? {...core,...secondary} : core)) {
        const label = [name,locale,width].join('-');
        await page.goto(origin + '/' + name + '.html?lang=' + locale);
        await page.locator(required).first().waitFor().catch(err => { throw new Error(label + ": " + err.message); });
        if (process.env.VQ_SITE_DIR && name === 'free-library') {
          await page.locator('#category-list button.category').first().waitFor();
        }
        const issues = await page.evaluate(inspect,{locale,required,expectedName:appNames[locale]});
        if (shots && extended) await page.screenshot({path:path.join(shots,label + '.png'), animations:'disabled'});
        issues.push(...errors.splice(0));
        if (issues.length) failures.push([label,...issues]);
        count++;
      }
      await context.close();
    }
    // The members-only library redirects visitors to sign-in. Check only its public
    // HTML/CSS shell, without loading membership scripts or private content.
    const shell = await browser.newContext({viewport:{width:320,height:740}, javaScriptEnabled:false, serviceWorkers:'block'});
    await shell.route('**/*',localOnly);
    const preview = await shell.newPage();
    await preview.goto(origin + '/premium-library.html');
    await preview.locator('.mode-panel').waitFor({timeout:4000});
    const issues = await preview.evaluate(inspect,{locale:'en', required:'.mode-panel'});
    if (issues.length) failures.push(['premium-library-static-en-320',...issues]);
    count++;
    await shell.close();
  } finally {
    await browser.close();
  }
  assert.equal(failures.length, 0, JSON.stringify(failures,null,2));
  console.log('PASS visual system, visible controls and viewport bounds:',count,'page layouts, 10 locales');
})().catch(err => {console.error(err); process.exitCode = 1;});
