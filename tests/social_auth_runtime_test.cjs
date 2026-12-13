'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto, createHash} = require('node:crypto');
const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'social-auth.js'), 'utf8');
const CALLBACK = 'https://playviralquiz.com/member-login.html';
const API = 'https://trfnodkchvztuomvvtkm.supabase.co/auth/v1';
const KEY = 'vq_social_pkce_pending_v1';
const OPEN = {google: true, facebook: true, apple: true};
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const plain = value => JSON.parse(JSON.stringify(value));
const challenge = value => createHash('sha256').update(value).digest('base64url');
const user = (id = A, providers = ['google']) => ({id, email: 'synthetic@example.invalid',
  email_confirmed_at: '2026-12-13T00:00:00Z', is_anonymous: false, identities: providers.map(provider => ({provider}))});
const session = name => ({token: 'synthetic.' + name + '.signature', refresh: 'synthetic-refresh-' + name + '-01234567890123456789'});
const reply = (data, status = 200) => new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});
function deferred() { let resolve; const promise = new Promise(done => {resolve = done;}); return {promise, resolve}; }
function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key), values};
}
function harness(config = {}) {
  let current = config.session ?? null, clock = 1800000000000, serial = 0;
  const calls = [], commits = [], users = new Map(), grants = new Map();
  const store = config.storage || storage();
  const state = {external: {...OPEN, ...config.external}, intercept: null, linkEnabled: true, linkUrl: null,
    postUser: null, serverUserCalls: 0, lastLinkChallenge: null};
  if (current) users.set(current.token, config.user || user(A, ['email']));
  const window = {location: {href: config.href || CALLBACK}, opener: config.opener || null,
    isSecureContext: true, sessionStorage: store, crypto: config.noCrypto ? undefined : webcrypto,
    btoa: value => Buffer.from(value, 'binary').toString('base64'), Capacitor: config.capacitor};
  window.history = {state: null, replaceState(value, title, href) {
    if (config.historyBlocked) throw Error('synthetic cleanup refusal');
    this.state = value; window.location.href = href;
  }};
  async function fetch(url, options) {
    const parsed = new URL(url); calls.push({url, options, page: window.location.href});
    assert.equal(parsed.origin, new URL(API).origin, 'No provider/backend other than fixed Auth API may be fetched');
    assert.equal(options.credentials, 'omit'); assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store'); assert.equal(options.referrerPolicy, 'no-referrer');
    if (state.intercept) { const response = await state.intercept(parsed, options); if (response) return response; }
    if (parsed.pathname.endsWith('/settings')) return reply({external: state.external});
    if (parsed.pathname.endsWith('/user')) {
      state.serverUserCalls++;
      if (state.postUser) { const response = state.postUser(state.serverUserCalls, options); if (response) return response; }
      const value = users.get(options.headers.Authorization?.replace('Bearer ', ''));
      return value ? reply(value) : reply({message: 'synthetic rejected user'}, 401);
    }
    if (parsed.pathname.endsWith('/user/identities/authorize')) {
      if (!state.linkEnabled) return reply({error: 'manual linking disabled'}, 400);
      assert.ok(users.has(options.headers.Authorization?.replace('Bearer ', '')));
      assert.equal(parsed.searchParams.get('skip_http_redirect'), 'true');
      assert.equal(parsed.searchParams.get('redirect_to'), CALLBACK);
      assert.equal(parsed.searchParams.get('code_challenge_method'), 's256');
      state.lastLinkChallenge = parsed.searchParams.get('code_challenge');
      const urls = {google: 'https://accounts.google.com/o/oauth2/v2/auth',
        facebook: 'https://www.facebook.com/v22.0/dialog/oauth', apple: 'https://appleid.apple.com/auth/authorize'};
      const providerUrl = new URL(urls[parsed.searchParams.get('provider')]);
      providerUrl.searchParams.set('redirect_uri', API + '/callback');
      providerUrl.searchParams.set('state', 'synthetic-provider-state');
      return reply({url: state.linkUrl || providerUrl.href});
    }
    if (parsed.pathname.endsWith('/token')) {
      assert.equal(parsed.searchParams.get('grant_type'), 'pkce'); assert.equal(options.method, 'POST');
      const body = JSON.parse(options.body); assert.deepEqual(Object.keys(body).sort(), ['auth_code', 'code_verifier']);
      const grant = grants.get(body.auth_code);
      if (!grant || grant.used || challenge(body.code_verifier) !== grant.challenge)
        return reply({error_description: 'synthetic invalid grant; never expose this body'}, 400);
      grant.used = true; return reply({access_token: grant.session.token, refresh_token: grant.session.refresh,
        user: grant.responseUser || grant.user, provider_token: 'synthetic-provider-secret-must-be-discarded'});
    }
    throw Error('Unexpected endpoint in synthetic Auth service');
  }
  window.fetch = fetch;
  const logs = [];
  const context = vm.createContext({window, URL, URLSearchParams, Uint8Array, TextEncoder, TextDecoder,
    AbortController, setTimeout, clearTimeout, Date: class extends Date {static now() {return clock;}},
    console: {log: (...args) => logs.push(args), warn: (...args) => logs.push(args), error: (...args) => logs.push(args)}});
  vm.runInContext(SOURCE, context, {filename: 'social-auth.js'});
  function create(overrides = {}) {
    return window.VQSocialAuth.create({readSession: () => current,
      async commitSession(value, guards) {
        commits.push({value, guards});
        if (config.commit) return config.commit(value, guards, next => {current = next;});
        if (!guards.isCurrent()) return false;
        current = {token: value.access_token, refresh: value.refresh_token};
        return guards.isCurrent();
      }, ...(!config.defaultsClosed ? {releaseProviders: OPEN} : {}),
      manualLinkingEnabled: config.manualLinkingEnabled !== false, ...overrides});
  }
  const core = create();
  return {core, create, window, store, calls, commits, logs, users, state,
    get session() {return current;}, set session(value) {current = value;},
    advance: ms => {clock += ms;},
    issue(authorization, nextUser = user(), extra = {}) {
      const code = 'aaaaaaaa-aaaa-4aaa-8aaa-' + String(++serial).padStart(12, '0');
      const value = session('issued' + serial), authUrl = new URL(authorization.url || authorization);
      users.set(value.token, extra.authoritativeUser || nextUser);
      grants.set(code, {challenge: authUrl.searchParams.get('code_challenge') || state.lastLinkChallenge,
        user: nextUser, session: value, ...extra, used: false});
      return code;
    },
    callback(code, extra = '') {window.location.href = CALLBACK + '?code=' + encodeURIComponent(code) + extra;},
    tokenCalls: () => calls.filter(call => new URL(call.url).pathname.endsWith('/token'))};
}
async function rejectsCode(promise, code) {
  await assert.rejects(promise, error => error.name === 'SocialAuthError' && error.code === code && error.message === code);
}
const begin = (h, provider = 'google') => h.core.beginSignIn(provider, {ageBand: '18_or_over'});

test('default release gates create no requests or fake authorization route', async () => {
  const h = harness({defaultsClosed: true});
  assert.deepEqual(plain(await h.core.availableProviders()), {google: false, facebook: false, apple: false});
  await rejectsCode(begin(h), 'provider_unavailable'); assert.equal(h.calls.length, 0);
});
test('unknown providers and real public-provider-off responses cannot authorize', async () => {
  const h = harness({external: {google: false}});
  await rejectsCode(begin(h, 'github'), 'invalid_provider');
  await rejectsCode(begin(h), 'provider_unavailable'); assert.equal(h.store.getItem(KEY), null);
});
test('native, hostile origin and unavailable WebCrypto fail before any settings call', async () => {
  for (const config of [{capacitor: {isNativePlatform: () => true, getPlatform: () => 'android'}},
    {href: 'https://attacker.invalid/member-login.html'}, {noCrypto: true}]) {
    const h = harness(config); if (config.capacitor) assert.deepEqual(plain(await h.core.availableProviders()), {google: false, facebook: false, apple: false});
    await rejectsCode(begin(h), config.capacitor ? 'native_unsupported' : config.href ? 'insecure_context' : 'crypto_unavailable');
    assert.equal(h.calls.length, 0);
  }
});
test('under-13, missing and invented age declarations never start OAuth', async () => {
  for (const ageBand of ['under_13', '', 'adult', undefined]) {
    const h = harness(); await rejectsCode(h.core.beginSignIn('google', {ageBand}), 'age_required');
    assert.equal(h.calls.length, 0); assert.equal(h.session, null);
  }
});
test('sign-in refuses an existing account and linking requires its own independent gate', async () => {
  const signed = harness({session: session('original')}); await rejectsCode(begin(signed), 'already_signed_in');
  const anonymous = harness(); await rejectsCode(anonymous.core.beginLink('google'), 'login_required');
  const closed = harness({session: session('original'), manualLinkingEnabled: false});
  await rejectsCode(closed.core.beginLink('google'), 'linking_unavailable'); assert.equal(closed.calls.length, 0);
});
test('S256 uses fresh cryptographic verifier, exact redirect and five-minute tab transaction', async () => {
  const h = harness(), first = await begin(h), url = new URL(first.url), saved = JSON.parse(h.store.getItem(KEY));
  assert.equal(url.origin + url.pathname, API + '/authorize'); assert.equal(url.searchParams.get('redirect_to'), CALLBACK);
  assert.equal(url.searchParams.get('code_challenge_method'), 's256'); assert.equal(url.searchParams.get('code_challenge'), challenge(saved.verifier));
  assert.match(saved.verifier, /^[A-Za-z0-9_-]{64}$/); assert.equal(saved.expiresAt - saved.createdAt, 300000);
  assert.equal(saved.ageBand, '18_or_over'); assert.ok(!first.url.includes(saved.verifier));
  h.core.cancel(); const second = await begin(h); assert.notEqual(second.url, first.url);
});
for (const provider of ['google', 'facebook', 'apple']) test(provider + ' callback verifies server identity before and after the host commits', async () => {
  const h = harness(), authorization = await h.core.beginSignIn(provider, {ageBand: '13_17'});
  const code = h.issue(authorization, user(A, [provider])); h.callback(code, '&lang=fr');
  const result = await h.create().completeCallback();
  assert.equal(result.status, 'signed_in'); assert.equal(result.action, 'signin'); assert.equal(result.ageBand, '13_17');
  assert.equal(result.user.id, A); assert.equal(h.commits.length, 1); assert.equal(h.state.serverUserCalls, 2);
  assert.equal(h.window.location.href, CALLBACK + '?lang=fr'); assert.equal(h.store.getItem(KEY), null);
  assert.ok(h.tokenCalls().every(call => !call.page.includes(code)));
  assert.deepEqual(Object.keys(h.commits[0].value).sort(), ['access_token', 'refresh_token', 'user']);
  assert.equal(JSON.stringify(result).includes('synthetic-provider-secret'), false); assert.equal(h.logs.length, 0);
});
test('normal second tab lacks verifier and cannot exchange a forwarded code', async () => {
  const first = harness(), authorization = await begin(first), code = first.issue(authorization);
  const second = harness(); second.callback(code); await rejectsCode(second.core.completeCallback(), 'no_pending');
  assert.equal(second.calls.length, 0); assert.equal(second.window.location.href, CALLBACK);
});
test('opener-created callback window is rejected even if its storage was cloned', async () => {
  const first = harness(); await begin(first);
  const second = harness({opener: {}, storage: storage(Object.fromEntries(first.store.values))});
  second.callback('aaaaaaaa-aaaa-4aaa-8aaa-000000000001');
  await rejectsCode(second.core.completeCallback(), 'invalid_callback'); assert.equal(second.calls.length, 0);
});
test('code replay and concurrent completion do not perform a second exchange', async () => {
  const h = harness(), code = h.issue(await begin(h)); h.callback(code);
  const first = h.core.completeCallback();
  h.callback(code); await rejectsCode(h.create().completeCallback(), 'no_pending'); await first;
  h.callback(code); await rejectsCode(h.core.completeCallback(), 'no_pending'); assert.equal(h.tokenCalls().length, 1);
});
test('a code bound to a different PKCE verifier is rejected by the Auth contract', async () => {
  const h = harness(), original = await begin(h), code = h.issue(original); h.core.cancel(); await begin(h);
  h.callback(code); await rejectsCode(h.core.completeCallback(), 'exchange_failed');
  assert.equal(h.commits.length, 0); assert.equal(h.store.getItem(KEY), null);
});
test('expiry, missing state and duplicate code parameters cannot be exchanged', async () => {
  const h = harness(), code = h.issue(await begin(h)); h.advance(300000); h.callback(code);
  await rejectsCode(h.core.completeCallback(), 'expired'); assert.equal(h.tokenCalls().length, 0);
  const other = harness(), next = other.issue(await begin(other)); other.callback(next, '&code=' + next);
  await rejectsCode(other.core.completeCallback(), 'invalid_callback'); assert.equal(other.tokenCalls().length, 0);
});
test('implicit fragment and query tokens are erased, rejected and never imported', async () => {
  for (const suffix of ['#access_token=synthetic-secret&refresh_token=synthetic-refresh', '?access_token=synthetic-secret']) {
    const h = harness(); await begin(h); h.window.location.href = CALLBACK + suffix;
    await rejectsCode(h.core.completeCallback(), 'implicit_flow_rejected');
    assert.equal(h.window.location.href, CALLBACK); assert.equal(h.store.getItem(KEY), null); assert.equal(h.commits.length, 0);
  }
});
test('provider cancellation is sanitized and consumes the pending transaction', async () => {
  const h = harness(); await begin(h); h.window.location.href = CALLBACK + '?error=access_denied&error_description=synthetic-secret';
  await rejectsCode(h.core.completeCallback(), 'cancelled');
  assert.equal(h.window.location.href, CALLBACK); assert.equal(h.store.getItem(KEY), null); assert.equal(h.logs.length, 0);
});
test('identity conflicts and service failures are not mislabeled as user cancellation', async () => {
  for (const [query, code] of [['error=server_error&error_code=identity_already_exists', 'identity_conflict'],
    ['error=server_error&error_code=manual_linking_disabled', 'linking_unavailable'],
    ['error=server_error&error_description=synthetic-private-details', 'authorization_failed']]) {
    const h = harness(); await begin(h); h.window.location.href = CALLBACK + '?' + query;
    await rejectsCode(h.core.completeCallback(), code);
    assert.equal(h.window.location.href, CALLBACK); assert.equal(h.store.getItem(KEY), null); assert.equal(h.tokenCalls().length, 0);
  }
});
test('failed URL cleanup prevents every exchange', async () => {
  const h = harness({historyBlocked: true}), code = h.issue(await begin(h)); h.callback(code);
  await rejectsCode(h.core.completeCallback(), 'invalid_callback'); assert.equal(h.tokenCalls().length, 0);
});
test('provider disabled between begin and return blocks callback exchange', async () => {
  const h = harness(), code = h.issue(await begin(h)); h.state.external.google = false; h.callback(code);
  await rejectsCode(h.core.completeCallback(), 'provider_unavailable'); assert.equal(h.tokenCalls().length, 0);
});
test('an OTP/password session arriving before the callback cannot be overwritten', async () => {
  const h = harness(), code = h.issue(await begin(h)); const other = session('otp'); h.session = other; h.callback(code);
  await rejectsCode(h.core.completeCallback(), 'session_changed'); assert.deepEqual(h.session, other); assert.equal(h.commits.length, 0);
});
test('malformed current session fails closed and removes a consumed verifier', async () => {
  const h = harness(), code = h.issue(await begin(h)); h.session = {token: 'malformed', refresh: 'synthetic'}; h.callback(code);
  await rejectsCode(h.core.completeCallback(), 'session_changed'); assert.equal(h.store.getItem(KEY), null);
  h.session = null; await begin(h); assert.ok(h.store.getItem(KEY));
});
test('logout during an in-flight exchange invalidates the late response', async () => {
  const h = harness(), code = h.issue(await begin(h)), reached = deferred(), release = deferred();
  h.state.intercept = async url => {if (url.pathname.endsWith('/token')) {reached.resolve(); await release.promise;} return null;};
  h.callback(code); const completion = h.core.completeCallback(); await reached.promise;
  h.core.cancel(); release.resolve(); await rejectsCode(completion, 'session_changed');
  assert.equal(h.commits.length, 0); assert.equal(h.session, null);
});
test('cancel during begin does not resurrect pending state after settings responds', async () => {
  const h = harness(), reached = deferred(), release = deferred();
  h.state.intercept = async url => {if (url.pathname.endsWith('/settings')) {reached.resolve(); await release.promise;} return null;};
  const operation = begin(h); await reached.promise; h.core.cancel(); release.resolve();
  await rejectsCode(operation, 'session_changed'); assert.equal(h.store.getItem(KEY), null);
});
test('unverified email, anonymous and mismatched token/user identity never reach commit', async () => {
  for (const extra of [{authoritativeUser: {...user(), email_confirmed_at: null}},
    {authoritativeUser: {...user(), is_anonymous: true}}, {responseUser: user(B)},
    {authoritativeUser: user(A, ['email'])}]) {
    const h = harness(), code = h.issue(await begin(h), user(), extra); h.callback(code);
    await assert.rejects(h.core.completeCallback(), error => ['unverified_account', 'identity_mismatch'].includes(error.code));
    assert.equal(h.commits.length, 0);
  }
});
test('manual linking sends authenticated endpoint and retains the existing user UUID', async () => {
  const old = session('owner'), h = harness({session: old}), authorization = await h.core.beginLink('google');
  const stored = h.store.getItem(KEY); assert.ok(!stored.includes(old.token)); assert.ok(!stored.includes(old.refresh));
  const pending = JSON.parse(stored); assert.equal(pending.subject, A); assert.equal(pending.ageBand, null);
  const code = h.issue(authorization, user(A, ['email', 'google'])); h.callback(code);
  const result = await h.create().completeCallback(); assert.equal(result.status, 'linked'); assert.equal(result.action, 'link');
  assert.equal(result.user.id, A); assert.equal(result.ageBand, null);
});
test('manual-link disabled response and unsafe provider redirect do not leave usable transactions', async () => {
  for (const url of [null, 'https://attacker.invalid/auth?redirect_uri=' + encodeURIComponent(API + '/callback'),
    'https://accounts.google.com/o/oauth2/auth?redirect_uri=https%3A%2F%2Fattacker.invalid']) {
    const h = harness({session: session('owner')}); if (url === null) h.state.linkEnabled = false; else h.state.linkUrl = url;
    await rejectsCode(h.core.beginLink('google'), url === null ? 'linking_unavailable' : 'authorization_failed');
    assert.equal(h.store.getItem(KEY), null); assert.equal(h.commits.length, 0);
  }
});
test('link callback cannot transfer account identity or reuse an old account session', async () => {
  const h = harness({session: session('owner')}), code = h.issue(await h.core.beginLink('google'), user(B, ['google'])); h.callback(code);
  await rejectsCode(h.core.completeCallback(), 'identity_mismatch'); assert.equal(h.commits.length, 0);
  const moved = harness({session: session('owner')}), next = moved.issue(await moved.core.beginLink('google'), user(A, ['email', 'google']));
  moved.session = session('different'); moved.callback(next); await rejectsCode(moved.core.completeCallback(), 'session_changed');
  assert.equal(moved.tokenCalls().length, 0);
});
test('callback respects a newly closed manual-link release gate', async () => {
  const h = harness({session: session('owner')}), code = h.issue(await h.core.beginLink('google'), user(A, ['email', 'google'])); h.callback(code);
  await rejectsCode(h.create({manualLinkingEnabled: false}).completeCallback(), 'linking_unavailable'); assert.equal(h.tokenCalls().length, 0);
});
test('host commit refusal does not claim a signed-in account', async () => {
  const h = harness({commit: async () => false}), code = h.issue(await begin(h)); h.callback(code);
  await rejectsCode(h.core.completeCallback(), 'commit_failed'); assert.equal(h.session, null);
});
test('failed post-commit recheck is verification_pending, not a false linking/login success', async () => {
  const h = harness(), code = h.issue(await begin(h)); h.state.postUser = count => count === 2 ? reply({message: 'synthetic outage'}, 503) : null;
  h.callback(code); const result = await h.core.completeCallback(); assert.equal(result.status, 'verification_pending');
  assert.equal(result.user, null); assert.equal(result.action, 'signin'); assert.equal(h.commits.length, 1); assert.ok(h.session);
});
test('network, rate-limit and oversized failures expose only stable error labels', async () => {
  for (const response of [() => {throw Error('synthetic-secret-transport');}, () => reply({error: 'synthetic-secret-body'}, 429),
    () => new Response('x'.repeat(65537), {status: 200})]) {
    const h = harness(); h.state.intercept = async () => response();
    await assert.rejects(begin(h), error => ['request_failed', 'rate_limited'].includes(error.code) && !error.message.includes('synthetic-secret'));
    assert.equal(h.commits.length, 0); assert.equal(h.logs.length, 0);
  }
});
