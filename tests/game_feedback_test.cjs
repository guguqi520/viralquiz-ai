'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {grade, label, soundLabels} = require('../game-feedback.js');
const fs = require('node:fs');
const path = require('node:path');
const file = name => path.resolve(__dirname, '..', name);
test('only the selected and already graded button can give an answer cue', () => {
  const option = (cls, disabled=true) => ({disabled, matches: selector => selector.split(',').includes('.'+cls)});
  for (const cls of ['correct','vh-good','s-right']) assert.equal(grade(option(cls)), 'right');
  for (const cls of ['wrong','incorrect','vh-miss','s-wrong']) assert.equal(grade(option(cls)), 'miss');
  for (const el of [option('revealed'),option('option'),option('correct',false),null]) assert.equal(grade(el),null);
});
test('ten local labels, static reduced-motion view, no network or score writes', () => {
  assert.equal(new Set(Object.values(soundLabels)).size, 10);
  assert.equal(label('zh-TW'), '答題音效');
  assert.equal(label('es-ES'), label('es'));
  assert.equal(label('unknown'), label('en'));
  const css = fs.readFileSync(file('game-feedback.css'),'utf8');
  assert.match(css, /prefers-reduced-motion: no-preference/);
  assert.doesNotMatch(css.split('@media (prefers-reduced-motion')[0], /animation:/);
  assert.doesNotMatch(fs.readFileSync(file('game-feedback.js'),'utf8'), /fetch\(|innerHTML|XMLHttpRequest|sendBeacon|VQPlayer|localStorage/);
});
if (process.argv.includes('--browser')) test('real clicks, muted start, no duplicate replay, verified results and narrow layout', async () => {
  const {chromium} = require('playwright');
  const browser = await chromium.launch({headless:true,args:['--no-sandbox'],executablePath:process.env.VQ_BROWSER_EXECUTABLE || undefined});
  try {
    const page = await browser.newPage({viewport:{width:320,height:720}, reducedMotion:'reduce'});
    await page.route('**/*', route => route.abort());
    await page.setContent('<html lang="zh-CN"><body><main><section id="quiz"><div id="choices"><button>1</button><button>2</button></div></section></main></body></html>');
    await page.evaluate(() => {
      window.tones = [];
      window.AudioContext = class {
        state='running'; currentTime=0;
        createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}}}
        createOscillator(){return {frequency:{},connect(){},start(){window.tones.push(this.frequency.value)},stop(){}}}
        close(){return Promise.resolve()}
      };
    });
    await page.addStyleTag({path:file('game-feedback.css')});
    await page.addScriptTag({path:file('game-feedback.js')});
    const toggle = page.locator('.vq-cues');
    assert.equal(await toggle.getAttribute('aria-pressed'),'false');
    await toggle.evaluate(b => b.click());
    assert.equal(await toggle.getAttribute('aria-pressed'),'false');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-pressed'),'true');
    await page.evaluate(() => {
      const group = document.querySelector('#choices');
      group.firstChild.onclick = () => {
        group.innerHTML = '<button disabled class="incorrect">1</button><button disabled class="correct">2</button>';
      };
    });
    await page.locator('#choices button').first().click();
    assert.deepEqual(await page.evaluate(() => window.tones), [330,294]);
    await page.evaluate(() => document.querySelector('#choices').classList.add('updated'));
    assert.deepEqual(await page.evaluate(() => window.tones), [330,294]);
    assert.equal(await toggle.count(),1);
    assert.equal(await page.locator('.correct').evaluate(el => getComputedStyle(el).animationName),'none');
    assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth),true);
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-pressed'),'false');
    await page.evaluate(() => {
      document.querySelector('main').innerHTML='<section id="courses"><div id="feedback"></div></section>';
      dispatchEvent(new CustomEvent('vq:round-cue',{detail:'right'}));
      document.querySelector('#feedback').innerHTML='<p class="muted">Why</p><p>Correct</p>';
    });
    assert.equal(await page.locator('[data-vq-cue=right]').textContent(),'Correct');
    assert.deepEqual(await page.evaluate(() => window.tones), [330,294]);
  } finally { await browser.close(); }
});
test('cue lifecycle tolerates blocked storage and only reacts to trusted active selections', () => {
  const tones = [], events = {};
  let now = 0;
  const group = {
    querySelector(){return this.children[0]},
    matches(s){return s === '#choices'},
    after(button){this.nextElementSibling = button}
  };
  const choice = {closest(){return this}, parentElement:group};
  group.children = [choice];
  const toggle = {
    addEventListener(name, fn){this[name]=fn},
    setAttribute(name, val){this[name]=val},
    matches(s){return s === '.vq-cues'}
  };
  const document = {
    body:{}, documentElement:{lang:'ja'}, createElement:() => toggle,
    querySelectorAll:s => s === '.vq-cues' ? [toggle] : [group],
    querySelector:s => s === '#choices' ? group : null,
    addEventListener(name, fn){events[name] = fn}
  };
  const window = {
    document, performance:{now:() => now},
    addEventListener:document.addEventListener,
    get sessionStorage(){throw Error('blocked')},
    MutationObserver:class { constructor(fn){events.mutate = () => fn([])} observe(){} },
    AudioContext:class {
      state='running'; currentTime=0;
      createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}}}
      createOscillator(){return {frequency:{},connect(){},start(){tones.push(this.frequency.value)},stop(){}}}
      close(){return Promise.resolve()}
    }
  };
  require('node:vm').runInNewContext(fs.readFileSync(file('game-feedback.js'),'utf8'),{window});
  assert.equal(toggle.textContent,'解答音');
  toggle.click({isTrusted:false});
  assert.equal(toggle['aria-pressed'],'false');
  toggle.click({isTrusted:true});
  assert.equal(toggle['aria-pressed'],'true');
  events.click({target:choice,isTrusted:true});
  group.children=[{disabled:true,matches:s=>s.includes('.incorrect')}];
  events.mutate();
  now += 500; events.mutate();
  assert.deepEqual(tones,[330,294]);
  events['vq:achievement']();
  events['vq:achievement']();
  assert.deepEqual(tones,[330,294,523,659,784,1047]);
  now += 500;
  document.hidden = true;
  events['vq:achievement']();
  toggle.click({isTrusted:true});
  document.hidden = false;
  events['vq:achievement']();
  assert.equal(tones.length,6);
});
