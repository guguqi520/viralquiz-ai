/* Web-only Supabase PKCE draft. Release gates default closed; no provider SDK,
 * automatic navigation, refresh loop, fragment-token import, or billing action.
 * The host owns the existing session and must cancel before changing it.
 */
(() => {
  'use strict';
  const API = 'https://trfnodkchvztuomvvtkm.supabase.co/auth/v1';
  const PUBLISHABLE = 'sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i';
  const CALLBACK = 'https://playviralquiz.com/member-login.html';
  const KEY = 'vq_social_pkce_pending_v1';
  const TTL = 5 * 60 * 1000;
  const PROVIDERS = Object.freeze(['google', 'facebook', 'apple']);
  const RELEASE_PROVIDERS = Object.freeze({google: false, facebook: false, apple: false});
  const CODES = Object.freeze(['provider_unavailable', 'native_unsupported', 'invalid_provider',
    'insecure_context', 'crypto_unavailable', 'storage_unavailable', 'busy', 'age_required',
    'already_signed_in', 'login_required', 'session_changed', 'cancelled', 'expired', 'no_pending',
    'invalid_callback', 'implicit_flow_rejected', 'request_failed', 'rate_limited',
    'authorization_failed', 'linking_unavailable', 'exchange_failed', 'unverified_account',
    'identity_mismatch', 'identity_conflict', 'already_linked', 'commit_failed']);
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const TOKEN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
  const AGE = new Set(['13_17', '18_or_over']);
  const OAUTH_PARAMS = ['code', 'error', 'error_code', 'error_description', 'error_uri',
    'access_token', 'refresh_token', 'provider_token', 'provider_refresh_token', 'id_token',
    'expires_in', 'expires_at', 'token_type'];
  const TOKEN_PARAMS = ['access_token', 'refresh_token', 'provider_token', 'provider_refresh_token', 'id_token'];
  const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  function fail(code) { const error = new Error(code); error.name = 'SocialAuthError'; error.code = code; throw error; }
  function check(condition, code) { if (!condition) fail(code); }
  function native() {
    try { return !!window.VQNativeSession || !!window.Capacitor &&
      (typeof window.Capacitor.isNativePlatform !== 'function' || window.Capacitor.isNativePlatform() ||
       typeof window.Capacitor.getPlatform === 'function' && window.Capacitor.getPlatform() !== 'web'); }
    catch { return true; }
  }
  function web() {
    check(!native(), 'native_unsupported');
    const url = new URL(window.location.href);
    check(url.origin === new URL(CALLBACK).origin && !url.username && !url.password &&
      window.isSecureContext !== false, 'insecure_context');
    check(window.crypto?.getRandomValues && window.crypto?.subtle?.digest, 'crypto_unavailable');
  }
  function base64url(bytes) {
    return window.btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function random(size) { const bytes = new Uint8Array(size); window.crypto.getRandomValues(bytes); return base64url(bytes); }
  async function hash(value) { return base64url(new Uint8Array(await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))); }
  const same = (a, b) => a === null ? b === null : !!b && a.token === b.token && a.refresh === b.refresh;
  function verifiedUser(value) {
    check(object(value) && UUID.test(value.id || '') && value.is_anonymous !== true &&
      typeof value.email === 'string' && value.email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email) &&
      typeof value.email_confirmed_at === 'string' && value.email_confirmed_at.length > 0 &&
      Array.isArray(value.identities), 'unverified_account');
    return Object.freeze({id: value.id, email: value.email, email_confirmed_at: value.email_confirmed_at,
      is_anonymous: false, identities: Object.freeze(value.identities.filter(item => object(item) &&
        typeof item.provider === 'string').map(item => Object.freeze({provider: item.provider})))});
  }
  const hasIdentity = (user, provider) => user.identities.some(identity => identity.provider === provider);

  function create(options = {}) {
    check(typeof options.readSession === 'function' && typeof options.commitSession === 'function', 'commit_failed');
    const release = Object.freeze(Object.fromEntries(PROVIDERS.map(name =>
      [name, own(options.releaseProviders || {}, name) && options.releaseProviders[name] === true])));
    const manualLinkingEnabled = options.manualLinkingEnabled === true;
    let generation = 0, busy = false, blocked = false;
    function readSession() {
      let session; try { session = options.readSession(); } catch { fail('session_changed'); }
      if (session == null) return null;
      check(object(session) && typeof session.token === 'string' && TOKEN.test(session.token) &&
        session.token.length <= 8192 && typeof session.refresh === 'string' &&
        session.refresh.length >= 10 && session.refresh.length <= 8192, 'session_changed');
      return Object.freeze({token: session.token, refresh: session.refresh});
    }
    function storage(method, value) {
      check(!blocked, 'storage_unavailable');
      try { return window.sessionStorage[method](KEY, value); }
      catch { blocked = true; fail('storage_unavailable'); }
    }
    function removeOwned(raw) { if (storage('getItem') === raw) storage('removeItem'); }
    function cancel() { generation++; storage('removeItem'); }
    async function request(path, {method = 'GET', token, body, errorCode = 'request_failed'} = {}) {
      const control = new AbortController(), timer = setTimeout(() => control.abort(), 10000);
      try {
        const response = await window.fetch(API + path, {method, cache: 'no-store', credentials: 'omit',
          redirect: 'error', referrerPolicy: 'no-referrer', signal: control.signal,
          headers: {apikey: PUBLISHABLE, 'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {})},
          ...(body ? {body: JSON.stringify(body)} : {})});
        if (response.status === 429) fail('rate_limited');
        if (!response.ok) fail(errorCode);
        const length = response.headers?.get?.('content-length');
        check(!length || Number(length) <= 65536, errorCode);
        let text = '';
        if (response.body?.getReader) {
          const reader = response.body.getReader(), decoder = new TextDecoder(); let size = 0;
          try {
            while (true) { const part = await reader.read(); if (part.done) break;
              size += part.value.byteLength; if (size > 65536) { control.abort(); fail(errorCode); }
              text += decoder.decode(part.value, {stream: true}); }
            text += decoder.decode();
          } finally { reader.releaseLock(); }
        } else { text = await response.text(); check(text.length <= 65536, errorCode); }
        let data; try { data = JSON.parse(text); } catch { fail(errorCode); }
        check(object(data), errorCode); return data;
      } catch (error) {
        if (error?.name === 'SocialAuthError' && CODES.includes(error.code)) throw error;
        fail('request_failed');
      } finally { clearTimeout(timer); }
    }
    async function availableProviders() {
      const closed = {...RELEASE_PROVIDERS};
      if (native() || !PROVIDERS.some(name => release[name])) return closed;
      web(); const settings = await request('/settings');
      return Object.fromEntries(PROVIDERS.map(name => [name, release[name] && settings.external?.[name] === true]));
    }
    async function assertProvider(provider) {
      check(PROVIDERS.includes(provider), 'invalid_provider'); web();
      check(release[provider], 'provider_unavailable');
      check((await availableProviders())[provider], 'provider_unavailable');
    }
    async function getAuthoritativeUser() {
      web(); const original = readSession(), epoch = generation;
      if (!original) return null;
      const user = verifiedUser(await request('/user', {token: original.token, errorCode: 'unverified_account'}));
      check(epoch === generation && same(original, readSession()), 'session_changed'); return user;
    }
    function pending() {
      const raw = storage('getItem'); if (raw === null) return null;
      let item; try { check(raw.length <= 4096, 'invalid_callback'); item = JSON.parse(raw); }
      catch { storage('removeItem'); fail('invalid_callback'); }
      check(object(item) && item.version === 1 && ['pending', 'consuming'].includes(item.phase) &&
        typeof item.id === 'string' && /^[A-Za-z0-9_-]{22}$/.test(item.id) &&
        Number.isSafeInteger(item.createdAt) && Number.isSafeInteger(item.expiresAt) &&
        item.expiresAt === item.createdAt + TTL && item.createdAt <= Date.now(), 'invalid_callback');
      if (Date.now() >= item.expiresAt) { storage('removeItem'); fail('expired'); }
      return {item, raw};
    }
    async function begin(action, provider, context = {}) {
      check(!busy, 'busy'); web(); check(PROVIDERS.includes(provider), 'invalid_provider');
      check(release[provider], 'provider_unavailable');
      if (action === 'link') check(manualLinkingEnabled, 'linking_unavailable');
      const original = readSession(), epoch = generation;
      if (action === 'signin') { check(!original, 'already_signed_in'); check(object(context) && AGE.has(context.ageBand), 'age_required'); }
      else check(original, 'login_required');
      let previous; try { previous = pending(); } catch (error) { if (error.code !== 'expired') throw error; }
      check(!previous, 'busy'); busy = true;
      let raw;
      const current = () => epoch === generation && same(original, readSession());
      try {
        await assertProvider(provider); check(current(), 'session_changed');
        const user = action === 'link' ? await getAuthoritativeUser() : null;
        check(current(), 'session_changed');
        if (user) check(!hasIdentity(user, provider), 'already_linked');
        const verifier = random(48), challenge = await hash(verifier), sessionHash = original ? await hash(original.token + '\0' + original.refresh) : null;
        check(current(), 'session_changed'); check(storage('getItem') === null, 'busy');
        const createdAt = Date.now();
        const item = {version: 1, phase: 'pending', id: random(16), action, provider, createdAt, expiresAt: createdAt + TTL,
          verifier, subject: user?.id || null, sessionHash, ageBand: action === 'signin' ? context.ageBand : null};
        raw = JSON.stringify(item); storage('setItem', raw); check(storage('getItem') === raw, 'storage_unavailable');
        const parameters = new URLSearchParams({provider, redirect_to: CALLBACK, code_challenge: challenge,
          code_challenge_method: 's256', scopes: provider === 'google' ? 'openid email' : 'email'});
        let url;
        if (action === 'signin') url = API + '/authorize?' + parameters;
        else {
          parameters.set('skip_http_redirect', 'true');
          const response = await request('/user/identities/authorize?' + parameters,
            {token: original.token, errorCode: 'linking_unavailable'});
          check(typeof response.url === 'string' && response.url.length <= 16384, 'authorization_failed');
          let target; try { target = new URL(response.url); } catch { fail('authorization_failed'); }
          const allowed = provider === 'google' ? target.hostname === 'accounts.google.com' && /^\/o\/oauth2\/(?:v2\/)?auth$/.test(target.pathname) :
            provider === 'facebook' ? target.hostname === 'www.facebook.com' && /^\/(?:v[0-9]+\.[0-9]+\/)?dialog\/oauth$/.test(target.pathname) :
            target.hostname === 'appleid.apple.com' && target.pathname === '/auth/authorize';
          check(allowed && target.protocol === 'https:' && !target.port && !target.username && !target.password && !target.hash &&
            target.searchParams.getAll('redirect_uri').length === 1 && target.searchParams.get('redirect_uri') === API + '/callback' &&
            TOKEN_PARAMS.every(key => !target.searchParams.has(key)), 'authorization_failed');
          url = target.href;
        }
        check(current() && storage('getItem') === raw && Date.now() < item.expiresAt, 'session_changed');
        return {url, provider, action};
      } catch (error) { if (raw) removeOwned(raw); throw error; }
      finally { busy = false; }
    }
    async function completeCallback() {
      const url = new URL(window.location.href), fragment = new URLSearchParams(url.hash.slice(1));
      const hasFragment = OAUTH_PARAMS.some(key => fragment.has(key));
      const queryKeys = OAUTH_PARAMS.filter(key => url.searchParams.has(key));
      if (!queryKeys.length && !hasFragment) return {handled: false, status: 'none'};
      const codes = url.searchParams.getAll('code'), errors = ['error', 'error_code', 'error_description'].some(key => url.searchParams.has(key));
      const callbackError = url.searchParams.get('error'), callbackErrorCode = url.searchParams.get('error_code');
      const tokenQuery = TOKEN_PARAMS.some(key => url.searchParams.has(key));
      for (const key of OAUTH_PARAMS) url.searchParams.delete(key);
      if (hasFragment) url.hash = '';
      // Remove codes even when disabled, expired, unsolicited or malformed. No
      // asynchronous work, analytics, restore or token exchange precedes this.
      try { window.history.replaceState(window.history.state, '', url.href); } catch { fail('invalid_callback'); }
      if (hasFragment || tokenQuery) { cancel(); fail('implicit_flow_rejected'); }
      web(); check(url.origin + url.pathname === CALLBACK && !window.opener, 'invalid_callback');
      check(!busy, 'busy');
      const transaction = pending(); check(transaction, 'no_pending');
      const {item, raw} = transaction;
      check(item.phase === 'pending', 'no_pending');
      if (errors) {
        removeOwned(raw);
        if ([callbackError, callbackErrorCode].includes('identity_already_exists')) fail('identity_conflict');
        if ([callbackError, callbackErrorCode].includes('manual_linking_disabled')) fail('linking_unavailable');
        if (callbackError === 'access_denied' && (!callbackErrorCode || callbackErrorCode === 'access_denied')) fail('cancelled');
        fail('authorization_failed');
      }
      check(codes.length === 1 && UUID.test(codes[0]), 'invalid_callback');
      check(['signin', 'link'].includes(item.action) && PROVIDERS.includes(item.provider) &&
        typeof item.verifier === 'string' && /^[A-Za-z0-9_-]{64}$/.test(item.verifier) &&
        (item.action === 'signin' ? item.subject === null && item.sessionHash === null && AGE.has(item.ageBand) :
          UUID.test(item.subject || '') && /^[A-Za-z0-9_-]{43}$/.test(item.sessionHash || '') && item.ageBand === null), 'invalid_callback');
      // Consume the verifier before the first await. A second controller or
      // reloaded page sees an unusable tombstone, not a second exchange chance.
      const marker = JSON.stringify({version: 1, phase: 'consuming', id: item.id, createdAt: item.createdAt, expiresAt: item.expiresAt});
      storage('setItem', marker); check(storage('getItem') === marker, 'storage_unavailable');
      busy = true;
      const epoch = generation; let original = null, proposed = null, committed = false;
      const isCurrent = () => {
        if (epoch !== generation || Date.now() >= item.expiresAt || storage('getItem') !== marker) return false;
        const current = readSession();
        return committed ? same(proposed, current) : same(original, current) || proposed !== null && same(proposed, current);
      };
      try {
        original = readSession();
        if (item.action === 'link') check(manualLinkingEnabled, 'linking_unavailable');
        if (item.action === 'signin') check(original === null, 'session_changed');
        else {
          check(original !== null && await hash(original.token + '\0' + original.refresh) === item.sessionHash, 'session_changed');
          const before = await getAuthoritativeUser(); check(before.id === item.subject, 'identity_mismatch');
        }
        check(isCurrent(), 'session_changed'); await assertProvider(item.provider); check(isCurrent(), 'session_changed');
        const result = await request('/token?grant_type=pkce', {method: 'POST',
          body: {auth_code: codes[0], code_verifier: item.verifier}, errorCode: 'exchange_failed'});
        check(isCurrent(), 'session_changed');
        check(typeof result.access_token === 'string' && TOKEN.test(result.access_token) && result.access_token.length <= 8192 &&
          typeof result.refresh_token === 'string' && result.refresh_token.length >= 10 && result.refresh_token.length <= 8192,
          'exchange_failed');
        const user = verifiedUser(await request('/user', {token: result.access_token, errorCode: 'unverified_account'}));
        check(isCurrent(), 'session_changed');
        check(object(result.user) && result.user.id === user.id && hasIdentity(user, item.provider) &&
          (item.action !== 'link' || user.id === item.subject), 'identity_mismatch');
        proposed = Object.freeze({token: result.access_token, refresh: result.refresh_token});
        const session = Object.freeze({access_token: proposed.token, refresh_token: proposed.refresh, user});
        let accepted; try { accepted = await options.commitSession(session, {isCurrent, expectedSession: original}); }
        catch { fail('commit_failed'); }
        check(accepted === true && isCurrent() && same(proposed, readSession()), 'commit_failed'); committed = true;
        let confirmed;
        try { confirmed = verifiedUser(await request('/user', {token: proposed.token, errorCode: 'unverified_account'})); }
        catch (error) {
          check(isCurrent(), 'session_changed');
          // The host already accepted a server-verified session. A failed
          // second check is not a successful login/link notice. The host must
          // run its normal authoritative restore before showing account data.
          return {handled: true, status: 'verification_pending', action: item.action, provider: item.provider,
            ageBand: item.ageBand, user: null, reason: CODES.includes(error?.code) ? error.code : 'request_failed'};
        }
        check(isCurrent(), 'session_changed');
        check(confirmed.id === user.id && hasIdentity(confirmed, item.provider), 'identity_mismatch');
        return {handled: true, status: item.action === 'signin' ? 'signed_in' : 'linked', action: item.action,
          provider: item.provider, ageBand: item.ageBand, user: confirmed};
      } finally { busy = false; removeOwned(marker); }
    }
    return Object.freeze({availableProviders, getAuthoritativeUser,
      beginSignIn: (provider, context) => begin('signin', provider, context),
      beginLink: provider => begin('link', provider), completeCallback, cancel});
  }
  window.VQSocialAuth = Object.freeze({create, RELEASE_PROVIDERS, CODES, CALLBACK, TRANSACTION_TTL_MS: TTL});
})();
