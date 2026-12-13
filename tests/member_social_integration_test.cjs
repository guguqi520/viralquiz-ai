'use strict';
// Independent host/core integration regression. All network responses and users
// are synthetic; the production modules, WebCrypto and DOM handlers execute.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto, createHash} = require('node:crypto');

const ROOT = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(ROOT, name), 'utf8');
const MEMBER = read('member-login.js');
const CALLBACK = 'https://playviralquiz.com/member-login.html';
const ORIGIN = 'https://trfnodkchvztuomvvtkm.supabase.co';
const SESSION = 'viralquiz_auth_tab_session';
const PENDING = 'vq_social_pkce_pending_v1';
const USER_ID = '11111111-1111-4111-8111-111111111111';
const CODE = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001';
const OPEN = Object.freeze({google: true, facebook: true, apple: true});
const saved = name => ({token: 'synthetic.' + name + '.signature', refresh: 'synthetic-refresh-' + name + '-01234567890123456789'});
const user = providers => ({id: USER_ID, email: 'integration@example.invalid', email_confirmed_at: '2026-12-13T00:00:00Z',
  is_anonymous: false, identities: providers.map(provider => ({provider}))});
const deferred = () => {let resolve, reject; const promise = new Promise((yes, no) => {resolve = yes; reject = no;}); return {promise, resolve, reject};};
const response = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}});
const hash = value => createHash('sha256').update(value).digest('base64url');
const plain = value => JSON.parse(JSON.stringify(value));

class Element {
  constructor(tag, document) {
    this.tagName = tag.toUpperCase(); this.ownerDocument = document; this.children = []; this.parentNode = null;
    this.attributes = {}; this.handlers = new Map(); this.hidden = false; this.disabled = false; this.open = false;
    this.className = ''; this.dataset = {}; this.value = ''; this.checked = false; this._text = ''; this._html = '';
    const classes = new Set();
    this.classList = {toggle(name, state) {if (state) classes.add(name); else classes.delete(name);}, contains: name => classes.has(name)};
  }
  get textContent() {return this._text + this.children.map(child => child.textContent).join('');}
  set textContent(value) {this.replaceChildren(); this._text = String(value);}
  get innerHTML() {return this._html;}
  set innerHTML(value) {this._html = String(value);}
  append(...children) {for (const child of children) {if (child.parentNode) child.parentNode.children = child.parentNode.children.filter(item => item !== child); child.parentNode = this; this.children.push(child);}}
  replaceChildren(...children) {for (const child of this.children) child.parentNode = null; this.children = []; this._text = ''; this.append(...children);}
  setAttribute(name, value) {this.attributes[name] = String(value);}
  getAttribute(name) {return this.attributes[name] ?? null;}
  addEventListener(type, handler) {const list = this.handlers.get(type) || new Set(); list.add(handler); this.handlers.set(type, list);}
  removeEventListener(type, handler) {this.handlers.get(type)?.delete(handler);}
  focus() {}
  setCustomValidity() {}
}
const walk = node => node ? [node, ...node.children.flatMap(walk)] : [];
const actions = (node, action) => walk(node).filter(item => item.getAttribute('data-social-action') === action);
async function settle() {for (let index = 0; index < 20; index++) await new Promise(setImmediate);}
async function waitFor(check, label) {
  const end = Date.now() + 2000;
  while (!check()) {if (Date.now() > end) assert.fail('Timed out: ' + label); await new Promise(setImmediate);}
  await settle();
}

function fixture(options = {}) {
  const nodes = new Map(), values = new Map(), calls = [], events = [], navigations = [], users = new Map(), grants = new Map();
  const state = {holdSettings: null, deliveries: [], initialized: false, historyBlocked: options.historyFailure === true};
  const profile = {age_policy_version: '2026-12-12', age_band: null, marketing_opt_in: false,
    preferred_categories: [], preferred_difficulty: 'any', preferred_session_minutes: null};
  const storage = {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key)};
  const document = {documentElement: {}, title: '', visibilityState: 'visible', querySelectorAll: () => [], addEventListener() {},
    createElement(tag) {
      if (options.mountFailure && tag === 'section') throw Error('synthetic optional UI mount failure');
      return new Element(tag, document);
    }, getElementById: id => element(id)};
  function element(id) {
    if (options.missingHost === id) return null;
    if (!nodes.has(id)) {const item = new Element('div', document); item.id = id; nodes.set(id, item);}
    return nodes.get(id);
  }
  for (const id of ['account', 'verify']) element(id).classList.toggle('hidden', true);
  for (const id of ['social-sign-in', 'social-account-methods']) if (element(id)) element(id).hidden = true;
  element('login-age-band').value = '18_or_over';
  if (options.restored) {const original = saved('original'); storage.setItem(SESSION, JSON.stringify(original)); users.set(original.token, user(['email']));}
  const location = {href: options.href || CALLBACK, protocol: 'https:', assign(url) {navigations.push(url); events.push('navigate'); this.href = url;}};
  const window = {location, isSecureContext: true, opener: null, sessionStorage: storage, crypto: webcrypto,
    btoa: text => Buffer.from(text, 'binary').toString('base64'), addEventListener() {},
    ...(options.native ? {Capacitor: {isNativePlatform: () => true, getPlatform: () => options.native}} : {})};
  if (options.capabilityThrows) window.Capacitor = {getPlatform() {throw Error('synthetic capability lookup failure');}};
  window.history = {state: null, replaceState(value, title, href) {
    events.push('cleanup'); if (state.historyBlocked) throw Error('synthetic history refusal');
    this.state = value; location.href = new URL(href, location.href).href;
  }};
  const request = async (url, config) => {
    const parsed = new URL(url);
    assert.equal(parsed.origin, ORIGIN, 'No live provider or other host may be contacted');
    const body = config.body ? JSON.parse(config.body) : null;
    calls.push({url, path: parsed.pathname, method: config.method, body, token: config.headers.Authorization, page: location.href});
    events.push(parsed.pathname + (parsed.search || ''));
    if (parsed.pathname === '/auth/v1/settings') {
      if (state.holdSettings) {const hold = state.holdSettings; state.holdSettings = null; hold.reached.resolve(); await hold.release.promise;}
      return response({external: OPEN});
    }
    if (parsed.pathname === '/auth/v1/token') {
      assert.equal(parsed.searchParams.get('grant_type'), 'pkce');
      const grant = grants.get(body.auth_code);
      if (!grant || grant.used || hash(body.code_verifier) !== grant.challenge) return response({error: 'synthetic invalid code'}, 400);
      grant.used = true; return response({access_token: grant.session.token, refresh_token: grant.session.refresh, user: grant.user});
    }
    if (parsed.pathname === '/auth/v1/user') {
      const found = users.get(config.headers.Authorization?.replace('Bearer ', ''));
      return found ? response(found) : response({message: 'synthetic missing account'}, 401);
    }
    if (parsed.pathname === '/auth/v1/otp') return response({});
    if (parsed.pathname === '/auth/v1/verify') {
      const next = saved('otp'); const found = user(['email']); users.set(next.token, found);
      return response({access_token: next.token, refresh_token: next.refresh, user: found});
    }
    if (parsed.pathname === '/auth/v1/logout') return response({});
    if (parsed.pathname === '/functions/v1/general-premium-game') return response({reason: 'entitlement_not_available'}, 403);
    if (parsed.pathname === '/functions/v1/player-analytics') {
      if (body.action === 'age_update') profile.age_band = body.age_band;
      assert.notEqual(body.action, 'profile_update', 'Login must not silently opt in or save preferences');
      return response({ok: true, profile});
    }
    assert.fail('Unexpected integration request: ' + parsed.pathname);
  };
  window.fetch = request;
  let timer = 0;
  const context = {document, fetch: request, sessionStorage: storage, localStorage: {getItem: () => null, setItem() {}},
    URL, URLSearchParams, Uint8Array, TextEncoder, TextDecoder, AbortController, Date,
    setTimeout: () => ++timer, clearTimeout() {}, console,
    VQPlayer: {continuation: () => null, forget() {}}};
  if (!options.noWindow) context.window = window;
  vm.createContext(context);
  if (!options.noWindow) {
    if (!options.missingCopy) vm.runInContext(read('social-auth-copy.js'), context);
    vm.runInContext(read('social-auth-ui.js'), context);
    vm.runInContext(read('social-auth.js'), context);
  }
  const realCore = window.VQSocialAuth;
  if (realCore && options.releaseOpen) {
    // Test-only dependency seam: execute the actual core with explicitly open
    // synthetic capabilities. No production source/constant is rewritten.
    window.VQSocialAuth = Object.freeze({...realCore, create(config) {
      const core = realCore.create({...config, releaseProviders: OPEN});
      if (!options.delayDelivery) return core;
      return Object.freeze({...core, async beginSignIn(...args) {
        const authorization = await core.beginSignIn(...args);
        const gate = deferred(); state.deliveries.push({authorization, gate});
        await gate.promise; return authorization;
      }});
    }});
  }
  const run = code => vm.runInContext(code, context);
  const instance = {context, window, document, state, calls, events, navigations, values, users, storage, get: element, run,
    async boot() {
      vm.runInContext(MEMBER, context, {filename: 'member-login.js'});
      const expectRestored = options.expectRestore !== false && options.restored;
      await waitFor(() => run('!isBusy') && (expectRestored ? !element('account').classList.contains('hidden') : true), 'member startup');
      state.initialized = true;
    },
    async prepareCallback() {
      const controller = realCore.create({releaseProviders: OPEN, readSession: () => null, commitSession: () => assert.fail('Preparation cannot commit')});
      const authorization = await controller.beginSignIn('google', {ageBand: '13_17'});
      const next = saved('callback'), found = user(['google']); users.set(next.token, found);
      grants.set(CODE, {challenge: new URL(authorization.url).searchParams.get('code_challenge'), session: next, user: found, used: false});
      location.href = CALLBACK + '?code=' + CODE + '&lang=fr'; calls.length = 0; events.length = 0;
    },
    async otp() {
      element('email').value = 'integration@example.invalid'; element('login-age-band').value = '18_or_over';
      await element('request').onsubmit({preventDefault() {}}); await settle();
    },
    holdNextSettings() {const hold = {reached: deferred(), release: deferred()}; state.holdSettings = hold; return hold;}
  };
  return instance;
}

test('published host gates remain false and normal page load never calls social settings', async () => {
  assert.match(MEMBER, /SOCIAL_RELEASE=Object\.freeze\(\{google:false,facebook:false,apple:false\}\)/);
  assert.match(MEMBER, /SOCIAL_MANUAL_LINKING=false/);
  const f = fixture(); await f.boot();
  assert.equal(f.calls.length, 0); assert.equal(f.get('social-sign-in').hidden, true);
  assert.equal(f.get('social-account-methods').hidden, true);
});

for (const [label, options] of [['no window', {noWindow: true}], ['missing copy', {missingCopy: true}],
  ['missing host', {missingHost: 'social-sign-in'}], ['mount exception', {mountFailure: true}]]) {
  test(label + ' preserves an existing email account and releases startup busy state', async () => {
    const f = fixture({...options, restored: true, releaseOpen: true}); await f.boot();
    assert.equal(f.get('account').classList.contains('hidden'), false);
    assert.equal(f.get('user-email').textContent, 'integration@example.invalid');
    assert.equal(f.run('isBusy'), false); assert.equal(f.get('logout').disabled, false);
    assert.equal(f.calls.some(call => call.path === '/auth/v1/settings'), false);
    assert.equal(f.calls.some(call => call.path === '/auth/v1/token'), false);
    assert.equal(f.get('membership-status').textContent, 'Not active');
  });
}

test('missing presentation assets scrub code, ID tokens and token fragments before email-session fallback', async () => {
  for (const suffix of ['?code=' + CODE + '&state=synthetic-state&lang=fr',
    '#access_token=synthetic-access&refresh_token=synthetic-refresh',
    '?id_token=synthetic-id-token', '#id_token=synthetic-id-token']) {
    const f = fixture({missingCopy: true, restored: true, href: CALLBACK + suffix}); await f.boot();
    assert.equal(f.events[0], 'cleanup');
    assert.equal(f.window.location.href, suffix.includes('lang=fr') ? CALLBACK + '?lang=fr' : CALLBACK);
    assert(f.calls.length > 0, 'The old account can still restore after successful cleanup');
    assert(f.calls.every(call => !call.page.includes('synthetic-') && !call.page.includes(CODE)));
    assert.equal(f.calls.some(call => call.path === '/auth/v1/token' || call.path === '/auth/v1/settings'), false);
    assert.equal(f.get('account').classList.contains('hidden'), false);
  }
});

test('mount and native-capability exceptions also clean callback parameters before restoring', async () => {
  for (const options of [{mountFailure: true}, {capabilityThrows: true}]) {
    const f = fixture({...options, restored: true, href: CALLBACK + '?code=' + CODE}); await f.boot();
    assert.equal(f.events[0], 'cleanup'); assert.equal(f.window.location.href, CALLBACK);
    assert.equal(f.get('account').classList.contains('hidden'), false);
    assert.equal(f.calls.some(call => call.path === '/auth/v1/token'), false);
  }
});

test('history cleanup failure blocks restore and its retry until cleanup can actually succeed', async () => {
  const f = fixture({missingCopy: true, restored: true, expectRestore: false, historyFailure: true,
    href: CALLBACK + '?code=' + CODE + '#id_token=synthetic-id-token'}); await f.boot();
  assert.equal(f.calls.length, 0); assert.equal(f.get('account').classList.contains('hidden'), true);
  assert.equal(f.get('request').classList.contains('hidden'), false);
  await f.get('retry-session').onclick(); await settle();
  assert.equal(f.calls.length, 0, 'Retry must reattempt URL cleanup before an Auth request');
  f.state.historyBlocked = false;
  await f.get('retry-session').onclick(); await settle();
  assert.equal(f.window.location.href, CALLBACK); assert(f.calls.length > 0);
  assert(f.calls.every(call => !call.page.includes(CODE) && !call.page.includes('id_token')));
  assert.equal(f.get('account').classList.contains('hidden'), false);
});

test('a core callback cleanup failure cannot fall through into ordinary account restore', async () => {
  const f = fixture({restored: true, expectRestore: false, historyFailure: true, href: CALLBACK + '?code=' + CODE});
  await f.boot(); assert.equal(f.calls.length, 0);
  assert.equal(f.get('account').classList.contains('hidden'), true); assert.equal(f.run('isBusy'), false);
  await f.get('retry-session').onclick(); await settle(); assert.equal(f.calls.length, 0);
  f.state.historyBlocked = false;
  await f.get('retry-session').onclick(); await settle();
  assert.equal(f.window.location.href, CALLBACK); assert.equal(f.get('account').classList.contains('hidden'), false);
  assert.equal(f.calls.some(call => call.path === '/auth/v1/token'), false);
  assert.equal(JSON.parse(f.storage.getItem(SESSION)).token, saved('original').token);
});

test('an unparseable callback location fails closed without restoring or replacing the saved account', async () => {
  const f = fixture({missingCopy: true, restored: true, expectRestore: false, href: 'synthetic-invalid-location'});
  await f.boot(); assert.equal(f.calls.length, 0); assert.equal(f.get('account').classList.contains('hidden'), true);
  assert.equal(JSON.parse(f.storage.getItem(SESSION)).token, saved('original').token);
});

test('cancel then email OTP ignores the old real-core rejection and preserves the new prompt', async () => {
  const f = fixture({releaseOpen: true}); await f.boot();
  const held = f.holdNextSettings(), operation = f.run('beginSocial("google","signin")'); await held.reached.promise;
  f.run('cancelSocial(true)'); await f.otp();
  const status = f.get('status').textContent; assert.match(status, /accepted your code request/);
  held.release.resolve(); await operation; await settle();
  assert.equal(f.get('status').textContent, status);
  assert.equal(f.get('verify').classList.contains('hidden'), false);
  assert.equal(f.calls.filter(call => call.path === '/auth/v1/otp').length, 1);
  assert.equal(f.calls.some(call => call.path === '/auth/v1/token'), false);
  assert.equal(f.navigations.length, 0); assert.equal(f.storage.getItem(PENDING), null);
});

for (const outcome of ['success', 'failure']) test('a stale ' + outcome + ' cannot cancel a newer attempt for the same provider', async () => {
  // Delay delivery after each actual core has generated a valid, distinct PKCE
  // authorization. This exercises the host's operation ownership independently
  // of the core's own lock, including future adapter delivery delays.
  const f = fixture({releaseOpen: true, delayDelivery: true}); await f.boot();
  const first = f.run('beginSocial("google","signin")'); await waitFor(() => f.state.deliveries.length === 1, 'first authorization');
  f.run('cancelSocial(true)');
  const second = f.run('beginSocial("google","signin")'); await waitFor(() => f.state.deliveries.length === 2, 'second authorization');
  const stored = f.storage.getItem(PENDING), current = f.run('socialPending');
  assert.notEqual(f.state.deliveries[0].authorization.url, f.state.deliveries[1].authorization.url);
  if (outcome === 'success') f.state.deliveries[0].gate.resolve();
  else {const error = Error('session_changed'); error.code = 'session_changed'; f.state.deliveries[0].gate.reject(error);}
  await first; await settle();
  assert.equal(f.run('socialPending'), current); assert.equal(f.storage.getItem(PENDING), stored);
  assert.equal(f.navigations.length, 0);
  f.state.deliveries[1].gate.resolve(); await second;
  assert.deepEqual(f.navigations, [f.state.deliveries[1].authorization.url]);
  f.run('cancelSocial(false)');
});

test('actual PKCE callback cleanup and exchange precede ordinary restore and membership reads', async () => {
  const f = fixture({releaseOpen: true}); await f.prepareCallback(); await f.boot();
  assert.equal(f.events[0], 'cleanup'); assert.equal(f.window.location.href, CALLBACK + '?lang=fr');
  const tokenIndex = f.events.indexOf('/auth/v1/token?grant_type=pkce');
  const userIndexes = f.events.map((value, index) => value === '/auth/v1/user' ? index : -1).filter(index => index >= 0);
  assert.equal(userIndexes.length, 3, 'Core verifies before/after commit, then the existing restore verifies again');
  assert(userIndexes.every(index => index > tokenIndex));
  assert(f.events.indexOf('/functions/v1/general-premium-game') > userIndexes[2]);
  assert(f.calls.every(call => !call.page.includes(CODE)), 'No auth code remains in the page URL when requests start');
  assert.equal(JSON.parse(f.storage.getItem(SESSION)).token, saved('callback').token);
  assert.equal(f.run('accountUser.id'), USER_ID); assert.equal(f.get('account').classList.contains('hidden'), false);
  assert.equal(f.get('membership-status').textContent, 'Not active', 'OAuth never grants a membership');
  assert.equal(f.calls.filter(call => call.body?.action === 'age_update').length, 1);
  assert.equal(f.calls.find(call => call.body?.action === 'age_update').body.age_band, '13_17');
  assert.equal(f.storage.getItem(PENDING), null);
});

test('signed-in manual-link gate stays hidden even when login providers advertise availability', async () => {
  const f = fixture({restored: true, releaseOpen: true}); await f.boot();
  assert.deepEqual(plain(f.run('socialProviders')), OPEN);
  assert.equal(f.get('social-sign-in').hidden, true); assert.equal(f.get('social-account-methods').hidden, true);
  assert.equal(actions(f.get('social-account-methods'), 'link').length, 0);
  assert.equal(f.calls.some(call => call.path.includes('/identities/')), false);
});

for (const native of ['android', 'ios']) test(native + ' restores the existing account without social settings or entries', async () => {
  const f = fixture({native, restored: true, releaseOpen: true}); await f.boot();
  assert.equal(f.get('account').classList.contains('hidden'), false);
  assert.equal(f.get('social-sign-in').hidden, true); assert.equal(f.get('social-account-methods').hidden, true);
  assert.equal(f.calls.some(call => call.path === '/auth/v1/settings' || call.path === '/auth/v1/token' || call.path.includes('/identities/')), false);
  assert.equal(f.navigations.length, 0);
});

test('identity conflict uses a fixed account-conflict message instead of cancellation or server details', async () => {
  const f = fixture(); await f.boot();
  f.run('socialFailure({code:"identity_conflict",message:"synthetic-provider-secret"},"link")');
  assert.equal(f.get('status').textContent, f.window.VQSocialAuthCopy.en.linkedElsewhere);
  assert.equal(f.get('status').textContent.includes('synthetic-provider-secret'), false);
});
