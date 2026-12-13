'use strict';
// Offline only. Reserved example addresses and synthetic credentials never
// leave this VM; every fetch must match an explicitly queued fixture.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../password-reset.js'), 'utf8');
const translations = fs.readFileSync(require.resolve('../i18n-password.js'), 'utf8');
const API = 'https://trfnodkchvztuomvvtkm.supabase.co/auth/v1';
const EMAIL = 'owner@example.invalid', TOKEN = 'fixture-access-token-not-real';
const PASSWORD = 'fixture-only-new-password', PRIVATE = 'SYNTHETIC_ERROR_CONTENT_MUST_NOT_RENDER';
const USER = Object.freeze({id: '11111111-1111-4111-8111-111111111111', email: EMAIL,
  role: 'authenticated', is_anonymous: false, email_confirmed_at: '2026-01-01T00:00:00Z'});
const SESSION = {user: USER, access_token: TOKEN, refresh_token: 'fixture-unused-refresh', expires_in: 3600};
const locales = ['en', 'zh-CN', 'es', 'pt-BR', 'ja', 'de', 'fr'];
function deferred() {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return {promise, resolve, reject};
}
function response(data = {}, status = 200, retryAfter = null) {
  return {ok: status >= 200 && status < 300, status, json: async () => data,
    headers: {get: key => key === 'retry-after' ? retryAfter : null}};
}
function setup(initialLocale = 'en', storageFails = false, {contextLocale = initialLocale, localizerFails = false} = {}) {
  const ids = new Map(), listeners = new Map(), calls = [], queue = [], unexpected = [];
  const storage = {reads: 0, writes: 0, removes: []}, history = [], timers = new Map(), catalog = {};
  let clock = 0, wall = 1800000000000, timerId = 0, locale = initialLocale;
  class Element {
    constructor(id) { this.id = id; this.value = ''; this.textContent = ''; this.hidden = false; this.disabled = false; this.valid = true; this.listeners = new Map(); this.customValidity = ''; }
    addEventListener(type, callback) { const items = this.listeners.get(type) || []; items.push(callback); this.listeners.set(type, items); }
    setCustomValidity(value) { this.customValidity = value; }
    reportValidity() { return this.valid; }
    emit(type) { for (const callback of this.listeners.get(type) || []) callback({preventDefault() {}}); }
  }
  for (const id of ['request', 'email', 'send', 'verify', 'code', 'confirm-code', 'resend', 'change-email',
    'password-form', 'new-password', 'confirm-password', 'save', 'cancel', 'status', 'verified-email', 'complete', 'return']) ids.set('reset-' + id, new Element('reset-' + id));
  const $ = name => ids.get('reset-' + name);
  const setTimer = (fn, delay, interval = false) => { const id = ++timerId; timers.set(id, {fn, delay, at: clock + delay, interval}); return id; };
  const window = {
    VQLocale: {
      register(namespace, values) { catalog[namespace] = values; },
      get: () => locale,
      withLocale(page) {
        assert.equal(page, 'password-reset.html', 'Recovery cleanup localizes only a fresh page path');
        if (localizerFails) throw Error('Locale helper unavailable');
        return page + '?lang=' + encodeURIComponent(contextLocale);
      },
      message(key, vars = {}) {
        const [namespace, name] = key.split('.');
        const text = catalog[namespace]?.[locale]?.[name];
        assert.equal(typeof text, 'string', 'Missing actual translation: ' + locale + '/' + key);
        assert.ok(text.trim(), 'Empty actual translation: ' + locale + '/' + key);
        return text.replace(/\{([A-Za-z0-9_]+)\}/g, (whole, key) => Object.hasOwn(vars, key) ? String(vars[key]) : whole);
      }
    },
    sessionStorage: {
      getItem() { storage.reads++; throw Error('Existing sessions must not be read'); },
      setItem() { storage.writes++; throw Error('Recovery sessions must not be stored'); },
      removeItem(key) { storage.removes.push(key); if (storageFails) throw Error('Storage unavailable'); }
    },
    history: {replaceState(...args) { history.push(args); }},
    addEventListener(type, callback) { listeners.set(type, callback); }
  };
  Object.defineProperty(window, 'location', {get() { throw Error('URL credentials must never be read'); }});
  const context = vm.createContext({window, document: {readyState: 'complete', getElementById: id => ids.get(id)},
    performance: {now: () => clock}, Date: class extends Date { static now() { return wall; } }, AbortController,
    setTimeout: (fn, delay) => setTimer(fn, delay), clearTimeout: id => timers.delete(id),
    setInterval: (fn, delay) => setTimer(fn, delay, true), clearInterval: id => timers.delete(id),
    console: {log() { throw Error('No credential logging'); }, error() { throw Error('No raw error logging'); }},
    fetch(url, options) {
      const item = queue.shift(), record = {url, method: options.method, headers: {...options.headers},
        body: options.body === undefined ? null : JSON.parse(options.body), options};
      calls.push(record);
      if (!item || item.url !== url || item.method !== options.method) {
        unexpected.push({url, method: options.method});
        return Promise.reject(Error('Unplanned offline fixture request'));
      }
      return new Promise((resolve, reject) => {
        if (!item.ignoreAbort) options.signal.addEventListener('abort', () => reject(Error(PRIVATE)), {once: true});
        Promise.resolve(item.result).then(resolve, reject);
      });
    }
  });
  vm.runInContext(translations, context, {filename: 'i18n-password.js'});
  vm.runInContext(source, context, {filename: 'password-reset.js'});
  function plan(path, method, result = response(), ignoreAbort = false) { queue.push({url: API + path, method, result, ignoreAbort}); }
  async function flush() { for (let i = 0; i < 32; i++) await Promise.resolve(); assert.deepEqual(unexpected, []); }
  async function advance(ms) {
    clock += ms; wall += ms;
    for (const [id, timer] of [...timers]) if (timer.at <= clock) {
      if (timer.interval) timer.at = clock + timer.delay; else timers.delete(id);
      timer.fn();
    }
    await flush();
  }
  const status = key => assert.equal($('status').textContent, window.VQLocale.message('password.' + key));
  async function send() { plan('/otp', 'POST'); $('email').value = EMAIL; $('request').emit('submit'); await flush(); }
  async function verify(session = SESSION, user = USER) {
    plan('/verify', 'POST', response(session)); plan('/user', 'GET', response(user));
    $('code').value = '123456'; $('verify').emit('submit'); await flush();
  }
  async function authenticated() { await send(); await verify(); assert.equal($('password-form').hidden, false); }
  function enterPassword(value = PASSWORD, confirmation = value) { $('new-password').value = value; $('confirm-password').value = confirmation; }
  function event(type, detail = {}) { listeners.get(type)?.(detail); }
  function safe() {
    assert.equal(storage.reads, 0); assert.equal(storage.writes, 0);
    const rendered = [...ids.values()].map(node => node.textContent + node.value).join('\n');
    assert.equal(rendered.includes(PRIVATE), false); assert.equal(rendered.includes(TOKEN), false);
    assert.equal(rendered.includes(SESSION.refresh_token), false);
  }
  return {$, window, catalog, calls, storage, history, plan, flush, advance, status, send, verify,
    authenticated, enterPassword, event, safe, setLocale(value) { locale = value; }, wallJump(ms) { wall += ms; }};
}

test('starts with no session or URL reuse; history keeps only the display locale', async () => {
  const s = setup('zh-CN');
  assert.deepEqual(s.history, [[null, '', 'password-reset.html?lang=zh-CN']]);
  assert.equal(s.$('request').hidden, false); assert.equal(s.$('password-form').hidden, true);
  s.enterPassword(); s.$('password-form').emit('submit'); await s.flush();
  assert.equal(s.calls.length, 0); s.safe();
});

test('recovery cleanup preserves system language context without reading URL credentials', async () => {
  const s = setup('de', false, {contextLocale: 'system'});
  assert.deepEqual(s.history, [[null, '', 'password-reset.html?lang=system']]);
  assert.equal(s.calls.length, 0); s.safe();
});

test('recovery cleanup removes the whole prior URL even when locale resolution fails', async () => {
  const s = setup('en', false, {localizerFails: true});
  assert.deepEqual(s.history, [[null, '', 'password-reset.html']]);
  assert.equal(s.$('request').hidden, false);
  assert.equal(s.calls.length, 0); s.safe();
});

test('requests a code for an existing account only, with no bearer and a resend cooldown', async () => {
  const s = setup(); s.plan('/otp', 'POST'); s.$('email').value = '  OWNER@example.invalid  ';
  s.$('request').emit('submit'); s.$('request').emit('submit'); await s.flush();
  assert.equal(s.calls.length, 1); assert.deepEqual(s.calls[0].body, {email: EMAIL, create_user: false});
  assert.equal(s.calls[0].headers.Authorization, undefined); assert.equal(s.calls[0].options.credentials, 'omit');
  assert.equal(s.calls[0].options.redirect, 'error'); s.status('requestAccepted');
  s.$('resend').emit('click'); await s.flush(); assert.equal(s.calls.length, 1);
  await s.advance(60000); s.plan('/otp', 'POST'); s.$('resend').emit('click'); await s.flush();
  assert.equal(s.calls.length, 2); s.safe();
});

test('invalid email and non-six-digit code produce no authentication request', async () => {
  const s = setup(); s.$('email').value = 'not-an-email'; s.$('request').emit('submit'); await s.flush();
  s.status('emailInvalid'); assert.equal(s.calls.length, 0);
  await s.send(); s.$('code').value = '12345678'; s.$('verify').emit('submit'); await s.flush();
  s.status('codeInvalid'); assert.equal(s.$('code').value, ''); assert.equal(s.calls.length, 1);
});

test('fresh OTP must be confirmed by an independent user read before password controls unlock', async () => {
  const s = setup(); await s.send(); const user = deferred();
  s.plan('/verify', 'POST', response(SESSION)); s.plan('/user', 'GET', user.promise);
  s.$('code').value = '123456'; s.$('verify').emit('submit'); s.$('verify').emit('submit'); await s.flush();
  assert.equal(s.$('code').value, ''); assert.equal(s.$('password-form').hidden, true);
  assert.deepEqual(s.calls[1].body, {email: EMAIL, token: '123456', type: 'email'});
  assert.equal(s.calls[2].headers.Authorization, 'Bearer ' + TOKEN);
  user.resolve(response(USER)); await s.flush(); s.status('verified');
  assert.equal(s.$('verified-email').textContent, EMAIL); s.safe();
});

test('mismatched, anonymous, unconfirmed or changed identities never reach a password update', async () => {
  for (const user of [{...USER, email: 'someone@example.invalid'}, {...USER, is_anonymous: true},
    {...USER, email_confirmed_at: null}, {...USER, role: 'anon'}, {...USER, id: '22222222-2222-4222-8222-222222222222'}]) {
    const s = setup(); await s.send(); await s.verify(SESSION, user); s.status('identityMismatch');
    assert.equal(s.$('password-form').hidden, true); s.enterPassword(); s.$('password-form').emit('submit'); await s.flush();
    assert.equal(s.calls.some(call => call.method === 'PUT'), false); s.safe();
  }
  const s = setup(); await s.send(); s.plan('/verify', 'POST', response({...SESSION, user: {...USER, email: 'someone@example.invalid'}}));
  s.$('code').value = '123456'; s.$('verify').emit('submit'); await s.flush();
  s.status('identityMismatch'); assert.equal(s.calls.length, 2);
});

test('expired OTP and expired in-memory authority need a new verification', async () => {
  const s = setup(); await s.send(); await s.advance(600000);
  s.$('code').value = '123456'; s.$('verify').emit('submit'); await s.flush(); s.status('expired');
  assert.equal(s.calls.length, 1);
  const second = setup(); await second.authenticated(); await second.advance(600000);
  second.enterPassword(); second.$('password-form').emit('submit'); await second.flush(); second.status('expired');
  assert.equal(second.calls.some(call => call.method === 'PUT'), false); assert.equal(second.$('verified-email').textContent, '');
  const short = setup(); await short.send(); await short.verify({...SESSION, expires_in: 1}); await short.advance(1000);
  short.status('expired'); assert.equal(short.$('password-form').hidden, true);
});

test('password length and matching are enforced and fields are cleared on attempts', async () => {
  const s = setup(); await s.authenticated();
  for (const [password, confirmation, message] of [['short', 'short', 'passwordRules'], ['x'.repeat(1025), 'x'.repeat(1025), 'passwordRules'], [PASSWORD, 'different-fixture-password', 'passwordMismatch']]) {
    s.enterPassword(password, confirmation); s.$('password-form').emit('submit'); await s.flush(); s.status(message);
    assert.equal(s.$('new-password').value, ''); assert.equal(s.$('confirm-password').value, '');
  }
  assert.equal(s.calls.some(call => call.method === 'PUT'), false);
});

test('OS sleep or a wall-clock rollback cannot extend the ten-minute authority window', async () => {
  const sleeping = setup(); await sleeping.authenticated(); sleeping.wallJump(600000);
  sleeping.enterPassword(); sleeping.$('password-form').emit('submit'); await sleeping.flush(); sleeping.status('expired');
  assert.equal(sleeping.calls.some(call => call.method === 'PUT'), false);
  const rollback = setup(); await rollback.authenticated(); rollback.wallJump(-3600000); await rollback.advance(600000);
  rollback.enterPassword(); rollback.$('password-form').emit('submit'); await rollback.flush(); rollback.status('expired');
  assert.equal(rollback.calls.some(call => call.method === 'PUT'), false);
  const restoredClock = setup(); restoredClock.wallJump(3600000); await restoredClock.authenticated();
  restoredClock.wallJump(-3600000); await restoredClock.advance(600000);
  restoredClock.enterPassword(); restoredClock.$('password-form').emit('submit'); await restoredClock.flush(); restoredClock.status('expired');
  assert.equal(restoredClock.calls.some(call => call.method === 'PUT'), false);
});

test('one explicit password submit updates only password, clears the existing session, then logs out globally', async () => {
  const s = setup(); await s.authenticated(); const saving = deferred();
  s.plan('/user', 'PUT', saving.promise); s.plan('/logout?scope=global', 'POST', response(null, 204));
  s.enterPassword(); s.$('password-form').emit('submit'); s.$('password-form').emit('submit'); await s.flush();
  assert.equal(s.calls.filter(call => call.method === 'PUT').length, 1);
  assert.deepEqual(s.calls.at(-1).body, {password: PASSWORD}); assert.deepEqual(s.storage.removes, []);
  assert.equal(s.$('new-password').value, ''); assert.equal(s.$('confirm-password').value, '');
  saving.resolve(response(USER)); await s.flush(); s.status('complete');
  assert.deepEqual(s.storage.removes, ['viralquiz_auth_tab_session']);
  assert.equal(s.calls.at(-1).url, API + '/logout?scope=global'); assert.equal(s.calls.at(-1).body, null);
  assert.equal(s.$('complete').hidden, false); assert.equal(s.$('verified-email').textContent, ''); s.safe();
});

test('Android recovery clears the encrypted store only after fresh verification, without reading it', async () => {
  const s = setup(), gate = deferred(); let clears = 0;
  s.window.Capacitor = {getPlatform: () => 'android', isNativePlatform: () => true,
    registerPlugin(name) {
      assert.equal(name, 'ViralQuizSession');
      return {load() { throw Error('Recovery must not load native credentials'); },
        save() { throw Error('Recovery must not persist its fresh authority'); },
        async clear(...args) { assert.equal(args.length, 0); clears++; await gate.promise; }};
    }};
  await s.authenticated(); assert.equal(clears, 0);
  s.plan('/user', 'PUT', response(USER)); s.plan('/logout?scope=global', 'POST');
  s.enterPassword(); s.$('password-form').emit('submit'); await s.flush();
  assert.equal(clears, 1); assert.equal(s.calls.some(call => call.url.endsWith('/logout?scope=global')), false);
  gate.resolve(); await s.flush(); s.status('complete'); s.safe();
  assert.equal(s.calls.filter(call => call.url.endsWith('/logout?scope=global')).length, 1);
});

test('successful password change remains successful when global logout or local cleanup fails', async () => {
  for (const storageFails of [false, true]) {
    const s = setup('en', storageFails); await s.authenticated();
    s.plan('/user', 'PUT', response(USER)); s.plan('/logout?scope=global', 'POST', storageFails ? response(null, 204) : response({message: PRIVATE}, 503));
    s.enterPassword(); s.$('password-form').emit('submit'); await s.flush(); s.status('completeSignoutUncertain');
    assert.equal(s.$('complete').hidden, false); assert.equal(s.calls.filter(call => call.method === 'PUT').length, 1); s.safe();
  }
});

test('ambiguous password responses require fresh verification and never retry the mutation', async () => {
  for (const result of [Promise.reject(Error(PRIVATE)), response({message: PRIVATE}, 500), response(null), response({...USER, email: 'other@example.invalid'})]) {
    const s = setup(); await s.authenticated(); s.plan('/user', 'PUT', result);
    s.enterPassword(); s.$('password-form').emit('submit'); await s.flush(); s.status('saveUncertain');
    assert.equal(s.$('request').hidden, false); assert.deepEqual(s.storage.removes, []);
    s.enterPassword(); s.$('password-form').emit('submit'); await s.flush();
    assert.equal(s.calls.filter(call => call.method === 'PUT').length, 1);
    assert.equal(s.calls.some(call => call.url.includes('/logout')), false); s.safe();
  }
});

test('a timed-out password request is uncertain, clears authority and makes no retry', async () => {
  const s = setup(); await s.authenticated(); const pending = deferred(); s.plan('/user', 'PUT', pending.promise);
  s.enterPassword(); s.$('password-form').emit('submit'); await s.flush(); await s.advance(12000);
  s.status('saveUncertain'); assert.equal(s.$('password-form').hidden, true); assert.equal(s.calls.length, 4); s.safe();
});

test('server rejection, including an additional authentication requirement, never reports success', async () => {
  for (const status of [400, 401, 403, 422]) {
    const s = setup(); await s.authenticated(); s.plan('/user', 'PUT', response({message: PRIVATE, code: status === 401 ? 'insufficient_aal' : 'rejected'}, status));
    s.enterPassword(); s.$('password-form').emit('submit'); await s.flush(); s.status('saveRejected');
    assert.equal(s.$('complete').hidden, true); assert.deepEqual(s.storage.removes, []);
    assert.equal(s.calls.some(call => call.url.includes('/logout')), false); s.safe();
  }
});

test('429 honors Retry-After and blocks repeated verification without changing security gates', async () => {
  const s = setup(); await s.send(); s.plan('/verify', 'POST', response({message: PRIVATE}, 429, '90'));
  s.$('code').value = '123456'; s.$('verify').emit('submit'); await s.flush(); s.status('rateLimited');
  assert.equal(s.$('confirm-code').disabled, true); s.$('code').value = '123456'; s.$('verify').emit('submit');
  await s.flush(); assert.equal(s.calls.length, 2); await s.advance(60000); assert.equal(s.$('confirm-code').disabled, true);
  await s.advance(30000); assert.equal(s.$('confirm-code').disabled, false); s.safe();
});

test('failed OTP delivery can be uncertain without retrying or claiming verification', async () => {
  const s = setup(); s.plan('/otp', 'POST', response({message: PRIVATE}, 503)); s.$('email').value = EMAIL;
  s.$('request').emit('submit'); await s.flush(); s.status('requestUncertain');
  assert.equal(s.$('verify').hidden, false); assert.equal(s.$('password-form').hidden, true);
  s.$('resend').emit('click'); await s.flush(); assert.equal(s.calls.length, 1); s.safe();
});

test('a late send result after leaving cannot reopen verification', async () => {
  const s = setup(); const pending = deferred(); s.plan('/otp', 'POST', pending.promise, true);
  s.$('email').value = EMAIL; s.$('request').emit('submit'); await s.flush();
  s.event('pagehide'); s.event('pageshow', {persisted: true}); pending.resolve(response()); await s.flush();
  s.status('restarted'); assert.equal(s.$('request').hidden, false); assert.equal(s.$('verify').hidden, true); s.safe();
});

test('changing email invalidates a late verification before it can read a user or unlock password entry', async () => {
  const s = setup(); await s.send(); const pending = deferred(); s.plan('/verify', 'POST', pending.promise, true);
  s.$('code').value = '123456'; s.$('verify').emit('submit'); await s.flush();
  s.$('change-email').emit('click'); pending.resolve(response(SESSION)); await s.flush();
  s.status('restarted'); assert.equal(s.calls.length, 2); assert.equal(s.$('password-form').hidden, true); s.safe();
});

test('a late independent identity read cannot revive a page after BFCache return', async () => {
  const s = setup(); await s.send(); const pending = deferred();
  s.plan('/verify', 'POST', response(SESSION)); s.plan('/user', 'GET', pending.promise, true);
  s.$('code').value = '123456'; s.$('verify').emit('submit'); await s.flush();
  s.event('pagehide'); assert.equal(s.$('verified-email').textContent, ''); s.event('pageshow', {persisted: true});
  pending.resolve(response(USER)); await s.flush(); s.status('restarted'); assert.equal(s.$('password-form').hidden, true); s.safe();
});

test('leaving during PUT preserves uncertainty after BFCache; late success cannot clear a newer session', async () => {
  const s = setup(); await s.authenticated(); const pending = deferred(); s.plan('/user', 'PUT', pending.promise, true);
  s.enterPassword(); s.$('password-form').emit('submit'); await s.flush();
  s.event('pagehide'); s.event('pageshow', {persisted: true}); s.status('saveUncertain');
  pending.resolve(response(USER)); await s.flush(); s.status('saveUncertain');
  assert.equal(s.$('complete').hidden, true); assert.deepEqual(s.storage.removes, []);
  assert.equal(s.calls.some(call => call.url.includes('/logout')), false); s.safe();
});

test('leaving during global logout keeps the already-confirmed password result distinct', async () => {
  const s = setup(); await s.authenticated(); const pending = deferred();
  s.plan('/user', 'PUT', response(USER)); s.plan('/logout?scope=global', 'POST', pending.promise, true);
  s.enterPassword(); s.$('password-form').emit('submit'); await s.flush(); s.status('signingOut');
  s.event('pagehide'); s.event('pageshow', {persisted: true}); s.status('completeSignoutUncertain');
  pending.resolve(response(null, 204)); await s.flush(); s.status('completeSignoutUncertain');
  assert.deepEqual(s.storage.removes, ['viralquiz_auth_tab_session']); s.safe();
});

test('an expired pending PUT is uncertain and a late response stays ignored', async () => {
  const s = setup(); await s.authenticated(); await s.advance(599000); const pending = deferred();
  s.plan('/user', 'PUT', pending.promise, true); s.enterPassword(); s.$('password-form').emit('submit'); await s.flush();
  await s.advance(1000); s.status('saveUncertain'); pending.resolve(response(USER)); await s.flush();
  s.status('saveUncertain'); assert.deepEqual(s.storage.removes, []); s.safe();
});

test('cancel destroys verified authority without touching a pre-existing login', async () => {
  const s = setup(); await s.authenticated(); s.enterPassword(); s.$('cancel').emit('click'); s.status('restarted');
  assert.equal(s.$('new-password').value, ''); assert.equal(s.$('verified-email').textContent, '');
  s.enterPassword(); s.$('password-form').emit('submit'); await s.flush(); assert.equal(s.calls.length, 3);
  assert.deepEqual(s.storage.removes, []); s.safe();
});

test('all dynamic status/validation keys resolve through the actual seven-language catalog', async () => {
  const keys = new Set(['emailInvalid', 'codeInvalid', 'passwordRules', 'passwordMismatch', 'requesting',
    'requestAccepted', 'requestFailed', 'requestUncertain', 'rateLimited', 'resendIn', 'resendButton', 'verifying',
    'verifyFailed', 'verifyUncertain', 'identityMismatch', 'verified', 'expired', 'saving', 'saveRejected',
    'saveUncertain', 'signingOut', 'complete', 'completeSignoutUncertain', 'restarted']);
  for (const locale of locales) {
    const s = setup(locale);
    for (const key of keys) assert.ok(s.window.VQLocale.message('password.' + key, {seconds: 12}).trim());
    s.$('email').emit('invalid'); assert.equal(s.$('email').customValidity, s.catalog.password[locale].emailInvalid);
    s.$('email').emit('input'); assert.equal(s.$('email').customValidity, '');
    s.plan('/otp', 'POST', response({message: PRIVATE}, 400)); s.$('email').value = EMAIL;
    s.$('request').emit('submit'); await s.flush(); s.status('requestFailed'); s.safe();
  }
  const s = setup('en'); const pending = deferred(); s.plan('/otp', 'POST', pending.promise);
  s.$('email').value = EMAIL; s.$('request').emit('submit'); s.setLocale('ja'); pending.resolve(response({message: PRIVATE}, 400));
  await s.flush(); s.status('requestFailed'); s.safe();
});
