// Isolated fixtures only. No real consent, page requests, browser IDs or GA calls.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../guest-metrics.js'), 'utf8');
const controller = path.join(__dirname, '../ga4-consent.js');
const domain = 'https://playviralquiz.com';
const property = 'G-ZJREHXG7MD';
const key = 'vq_ga4_consent_v1';

function fixture({url = domain + '/', choice = 'allow', referrer = '', controllerSource} = {}) {
  const listeners = {}, winListeners = {}, calls = [], timers = [];
  let redraw = () => {};
  function el() {
    return {
      style:{}, children:[], attributes:{}, addEventListener(){}, remove(){},
      appendChild(node){ this.children.push(node); return node; },
      append(...nodes){ this.children.push(...nodes); },
      setAttribute(name,v){ this.attributes[name] = v; },
      hasAttribute(name){ return Object.hasOwn(this.attributes, name); },
      after(note){ this.nextElementSibling = note; this.children.push(note); }
    };
  }
  let host = el();
  const document = {
    documentElement:{lang:'en'}, head:el(), body:el(), cookie:'', readyState:'complete',
    referrer, visibilityState:'visible', querySelector(){ return null; },
    querySelectorAll(selector){ assert.equal(selector, '[data-guest-practice]'); return [host]; },
    addEventListener(type,fn){ (listeners[type] ??= []).push(fn); }, createElement:el
  };
  const window = {
    document, location:new URL(url), navigator:{}, sessionStorage:{},
    localStorage:{ getItem(k){ assert.equal(k,key); return choice; } },
    MutationObserver:class { constructor(fn){ redraw = fn; } observe(){} },
    gtag(...args){ calls.push(args); },
    setTimeout(fn){ timers.push(fn); },
    addEventListener(type,fn){ (winListeners[type] ??= []).push(fn); }
  };
  const sandbox = {window,document,URL,URLSearchParams,Date};
  if (controllerSource) vm.runInNewContext(controllerSource, sandbox);
  else window['ga-disable-' + property] = false;
  vm.runInNewContext(source, sandbox);
  vm.runInNewContext(source, sandbox);
  assert.equal(listeners.click.length, 1);
  const send = (type, e) => listeners[type].forEach(cb => cb(e));
  const notify = (type, e) => winListeners[type].forEach(cb => cb(e));
  const stage = (name,round) => send('vq:practice', {
    detail:{stage:name, round, score:'private', answer:'private', email:'tester@example.invalid'}
  });
  function click(name, {trusted = true, inside = true, async = false, twice = false, round} = {}) {
    const e = {isTrusted:trusted,eventPhase:1,target:{closest:()=>inside ? host : null}};
    send('click', e);
    e.eventPhase = async ? 0 : 2;
    stage(name,round);
    if (twice) stage(name,round);
    e.eventPhase = 0;
    while (timers.length) timers.shift()();
  }
  return {
    window, document, calls, click, stage, notify, redraw,
    events:()=>calls.filter(e=>e[0] === 'event' && e[1].startsWith('guest_')),
    consent(value){ choice = value; notify('storage',{key}); },
    host:()=>host, remount(){ host = el(); redraw(); }
  };
}
const start = 'guest_practice_start', finish = 'guest_practice_complete';

test('first and final answers count on the first click, never twice per gesture', () => {
  const x = fixture({url:domain + '/?lang=zh-CN#games'});
  x.click('complete');
  x.click('start',{twice:true});
  assert.equal(x.events().length, 1);
  x.click('complete',{twice:true});
  x.click('complete');
  assert.deepEqual(x.events().map(e=>e[1]), [start,finish]);
  for (const event of x.events()) {
    assert.deepEqual({...event[2]}, {
      page_location:domain + '/index.html', page_referrer:'', page_title:'ViralQuiz', send_to:property
    });
  }
});

test('one-page language switches and host redraws never fabricate plays or duplicate notes', () => {
  const x = fixture({url:domain + '/free-library.html'});
  x.click('start');
  const translations = new Set();
  for (const language of ['en','zh-CN','zh-TW','es','fr','de','ja','ko','pt-BR','id']) {
    x.document.documentElement.lang = language;
    x.redraw(); x.redraw();
    assert.equal(x.host().children.length, 1);
    translations.add(x.host().nextElementSibling.textContent);
  }
  assert.equal(translations.size, 10);
  x.click('complete');
  x.remount(); x.redraw();
  assert.equal(x.host().children.length, 1);
  x.click('start'); x.click('complete');
  assert.deepEqual(x.events().map(e=>e[1]), [start,finish,start,finish]);
  assert.ok(x.events().every(e=>e[2].page_location === domain + '/free-library.html'));
});

test('abandoning a round then playing an archive round counts two starts and one finish', () => {
  const x = fixture();
  x.click('start'); x.click('start'); x.click('complete');
  assert.deepEqual(x.events().map(e=>e[1]), [start,start,finish]);
});

test('a script, expired gesture, unrelated click, or arbitrary detail cannot report activity', () => {
  const x = fixture();
  x.stage('start'); x.click('start',{trusted:false});
  x.click('start',{async:true}); x.click('start',{inside:false});
  x.click('score'); x.click('complete');
  assert.deepEqual(x.calls, []);
});

for (const [name, edit] of Object.entries({
  'no GA controller': w=>delete w['ga-disable-' + property],
  'no gtag': w=>delete w.gtag,
  'withdrawal': w=>w['ga-disable-' + property] = true,
  'web automation': w=>w.navigator.webdriver = true,
  'GPC': w=>w.navigator.globalPrivacyControl = true,
  'DNT': w=>w.navigator.doNotTrack = '1',
  'window DNT': w=>w.doNotTrack = '1',
  'native platform': w=>w.Capacitor = {getPlatform:()=> 'android'},
  'native session': w=>w.VQNativeSession = {},
  'signed in': w=>w.sessionStorage.viralquiz_auth_tab_session = 'unused',
  'background': w=>w.document.visibilityState = 'hidden',
  'unavailable consent storage': w=>w.localStorage.getItem = ()=>{throw Error('blocked');},
  'another host': w=>w.location = new URL('https://preview.invalid/'),
  'login page': w=>w.location.pathname = '/member-login.html',
  'unknown language': w=>w.location.search = '?lang=bad',
  'personal query': w=>w.location.search = '?email=not-sent',
  'sensitive fragment': w=>w.location.hash = '#access_token=not-sent',
  'sensitive referrer': w=>w.document.referrer = domain + '/admin.html',
  'unknown referrer query': w=>w.document.referrer = 'https://example.invalid/?test=1'
})) test('no reporting with ' + name, () => {
  const x = fixture(); edit(x.window);
  x.click('start'); x.click('complete'); assert.deepEqual(x.calls, []);
});

test('unanswered or denied consent never queues plays for later and withdrawal clears pending completion', () => {
  const x = fixture({choice:null});
  x.click('start'); x.click('complete'); x.consent('deny'); x.click('start');
  x.consent('allow'); x.click('complete'); assert.deepEqual(x.calls, []);
  x.click('start'); x.consent('deny'); x.consent('allow'); x.click('complete');
  x.click('start'); x.notify('pagehide',{}); x.click('complete');
  assert.deepEqual(x.events().map(e=>e[1]), [start,start]);
});

if (fs.existsSync(controller)) {
  test('existing GA4 consent controller explicitly gates practice and stops on storage withdrawal', () => {
    const controllerSource = fs.readFileSync(controller,'utf8');
    const x = fixture({controllerSource});
    x.click('start'); x.click('complete'); x.consent('deny'); x.click('start');
    assert.deepEqual(x.events().map(e=>e[1]), [start,finish]);
    assert.equal(x.window['ga-disable-' + property], true);
    const y = fixture({controllerSource,choice:'deny'});
    y.click('start'); y.click('complete'); assert.deepEqual(y.calls, []);
  });
}

test('a completion belongs to its own set, with no round identifier in the GA4 request',()=>{
  const x=fixture();
  x.click('start',{round:601});
  x.click('complete',{round:602});
  assert.equal(x.events().length,1);
  x.click('start',{round:602});
  x.click('complete',{round:601});
  x.click('complete',{round:601});
  x.click('complete',{round:602});
  assert.deepEqual(x.events().map(e=>e[1]),[start,start,finish,finish]);
  for(const event of x.events())assert.ok(!Object.hasOwn(event[2],'round'));
});
