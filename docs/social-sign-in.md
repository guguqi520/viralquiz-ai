# Social sign-in core: draft integration contract

This is an independently reviewable **web-only draft** for the release after Android 10017. `social-auth.js` defaults all three release gates to false and the independent manual-linking gate to false. It does not create provider credentials, enable a Supabase provider, change a server setting, navigate automatically, or grant membership. Do not show a provider button in production until that provider's complete flow has been configured and accepted. Keep the frozen 10017 source/artifact unchanged.

## Primary contracts checked before implementation

The implementation uses the same public Auth REST contracts as the current official SDK, without adding a second SDK session store or refresh loop. Reviewed on 2026-12-13:

- [Current Supabase JS monorepo, GoTrueClient](https://github.com/supabase/supabase-js/blob/master/packages/core/auth-js/src/GoTrueClient.ts), retrieved blob `5d83891785f4e37190248ddd6bee843a4e536398`: `_getUrlForProvider`, `linkIdentityOAuth`, `_exchangeCodeForSession`. The former standalone `supabase/auth-js` repository was also inspected but is not the current source used for this contract.
- [Supabase Auth OpenAPI](https://github.com/supabase/auth/blob/master/openapi.yaml), retrieved blob `7bbf24f1e43e0c6eaaeec4d47e2aa8d234b1ce5c`: `/authorize`, `/token`, `/user`, `/user/identities/authorize`.
- [PKCE flow](https://supabase.com/docs/guides/auth/sessions/pkce-flow), [linkIdentity](https://supabase.com/docs/reference/javascript/auth-linkidentity), and [identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking).
- The current SDK's optional flow-ID query parameter is experimental because it changes redirect allowlist matching. This draft deliberately permits one pending flow per tab and retains an exact redirect URL instead.

| Operation | Fixed REST contract |
| --- | --- |
| Provider availability | `GET /auth/v1/settings`; intersect `external.google/facebook/apple === true` with the independent release flags |
| Start sign-in | Navigate to `/auth/v1/authorize?provider=…&redirect_to=…&code_challenge=…&code_challenge_method=s256&scopes=…` |
| Start identity linking | Authenticated `GET /auth/v1/user/identities/authorize` with the same query and `skip_http_redirect=true`; validate its returned provider URL |
| Exchange code | `POST /auth/v1/token?grant_type=pkce`, JSON containing only `auth_code` and `code_verifier` |
| Verify identity | Authenticated `GET /auth/v1/user`, before adopting a returned session and once again after adoption |

The only API base is `https://trfnodkchvztuomvvtkm.supabase.co/auth/v1`; the existing public publishable key is fixed in the module. The only application callback is **`https://playviralquiz.com/member-login.html`**. Provider consoles use the different upstream callback **`https://trfnodkchvztuomvvtkm.supabase.co/auth/v1/callback`**. These two URLs must not be interchanged. The app callback must be configured as an exact Supabase redirect allowlist entry; no wildcard or client-selected redirect is introduced.

The public settings endpoint does not expose a manual-linking-enabled flag. Provider availability therefore cannot be used as evidence that identity linking is configured. Both the separate `manualLinkingEnabled` release option and the real server endpoint must permit it.

## Host interface

```js
const controller = VQSocialAuth.create({
  readSession: () => savedSession(), // null or { token, refresh }; synchronous
  commitSession: async (session, { isCurrent, expectedSession }) => {
    // Integrate with the existing authGeneration/save lifecycle. Verify the
    // expected current session before writing, then recheck after writing.
    // Return true only if this exact session was accepted and remains current.
    // Session shape: { access_token, refresh_token, user }.
  },
  releaseProviders: { google: false, facebook: false, apple: false },
  manualLinkingEnabled: false,
});
```

There is no dependency on the UI component. Each operation is explicit:

| Method | Result / requirement |
| --- | --- |
| `availableProviders()` | Promise of `{google, facebook, apple}`. With all release gates closed, or in a native environment, returns all false without a settings request. Fetch failures reject with a fixed error code; the host must keep its UI closed. |
| `getAuthoritativeUser()` | Promise of a current verified user or null when signed out. Reads `/user` and rejects a session change during the request. It does not refresh or save sessions. |
| `beginSignIn(provider, {ageBand})` | Requires no current session and an explicit `13_17` or `18_or_over` declaration. Returns `{url, provider, action:'signin'}`. The host performs `location.assign(url)` only following the user's click. |
| `beginLink(provider)` | Requires the independent manual-linking gate, a current server-verified account, and a provider not already linked. Returns `{url, provider, action:'link'}`. |
| `completeCallback()` | Clears OAuth URL parameters synchronously before its first await. With no callback parameters, returns `{handled:false,status:'none'}`. Otherwise handles exactly one pending PKCE attempt. |
| `cancel()` | Invalidates in-flight work and removes the current pending transaction. Invoke on logout, before any OTP/password/account-switch save, and when the user explicitly cancels. Does not sign out the current account or call the provider. |

A successful completion is:

```js
{
  handled: true,
  status: 'signed_in', // or 'linked'
  action: 'signin',   // or 'link'
  provider: 'google',
  ageBand: '13_17',   // null for linking
  user: { id, email, email_confirmed_at, is_anonymous: false, identities }
}
```

The returned user is a minimized copy of an authoritative `/user` response. `identities` contains only provider names. The module never returns or persists provider access/refresh tokens and never uses user metadata to authorize access.

If the first `/user` check succeeded and the host accepted the session, but the second check failed, the result is `status:'verification_pending'`, `user:null`, and a fixed `reason` code. This is **not** a successful-login or successful-linking notice. The host must run its ordinary authoritative restore before presenting account details. The module does not silently delete the accepted session, grant access, or roll back a server identity link.

### Host lifecycle obligations

1. Start callback handling before the old session restore and before any page-view reporting. Calling the async `completeCallback()` function removes its sensitive query/hash fields synchronously, even if the flow is disabled, unsolicited, or expired. If history cleanup fails, no exchange occurs.
2. Share the existing sign-in busy state between OTP, password and social actions. A social request must not race an older OTP response. Call `cancel()` before a non-social session save and on sign-out, even when the currently saved session is already null.
3. `commitSession` must compare `expectedSession` with the existing saved session, capture/check the host's `authGeneration`, and call `isCurrent()` immediately before and after its write. The web write must have no await between the last guard and `sessionStorage.setItem`. The guard accepts the exact proposed session after that write; it never accepts another account's session. Return false if the operation was cancelled or stale.
4. For a successful new sign-in, hand `ageBand` back to the existing `loginAgeBand`/`loadPreferences` mechanism. It is only a coarse declaration, not an authorization claim. Continue saving it only after the server advertises the existing age-policy version. Linking an existing account does not manufacture or replace an age record.
5. Read membership through the existing authoritative membership mechanism after login. Google sign-in is an identity method; it does not reveal or change the selected Google Play billing account. Continue keying purchase ownership to the existing Supabase user UUID.
6. Show settings/account linking controls only after manual linking is configured and accepted. Preserve email sign-in. Do not add unlink/account-merge controls in this draft.

## Transaction and callback boundaries

- Transactions live only in `sessionStorage` under `vq_social_pkce_pending_v1`. They carry a random ID, provider, action, 5-minute lifetime, a 48-byte cryptographic verifier encoded as 64 URL-safe characters, and the coarse age declaration for new sign-in. Linking also carries the existing UUID and a SHA256 fingerprint of the current session; it never stores another copy of its tokens.
- A transaction is consumed before the first asynchronous callback step. Its persisted verifier is replaced with a non-reusable consuming marker. Replay, an unsolicited code, or a second controller cannot cause another exchange. Failed exchanges require a new explicit sign-in attempt; there is no automatic exchange replay.
- Only S256 is supported. Missing WebCrypto fails closed; there is no random-number fallback or plain challenge mode. The verifier is never sent in the navigation URL.
- Provider availability is checked again on callback. Both sign-in and linking require the server's confirmed email and a non-anonymous UUID; returned token-response UUID, authoritative UUID and requested provider identity must agree. A link additionally requires the original UUID and session fingerprint to remain unchanged.
- Codes, OAuth errors and fragment/query token fields are removed from the visible URL. Fragment tokens are always rejected and never imported. The only code accepted is a single Auth UUID code. OAuth redirect errors are mapped to fixed labels; response/error descriptions are not displayed or logged.
- Requests use the fixed API, omitted browser credentials, no-store caching, redirect rejection, no referrer, a 10-second timeout and bounded response parsing. The module does not log requests, errors, codes, verifiers, tokens or identities.
- Linking returns only an HTTPS URL for the exact Google/Facebook/Apple authorization hosts and paths, with the exact upstream Supabase redirect URI. Ports, userinfo, fragment tokens and substituted redirect targets are rejected.
- Normal independent tabs have separate verifier stores; a code forwarded into another tab cannot complete. Opener-created callback windows are rejected. Deliberately duplicating an entire browser tab/storage state can copy `sessionStorage`; this mechanism does not claim to defend copied verifiers or same-origin XSS. A single consumed server authorization code still cannot be reused.
- Expiration is enforced whenever a transaction is read and after asynchronous work. Storage is cleared on consumption/cancellation/expiry observation. A tab navigated away to a provider cannot reliably run a timer to physically erase its storage at the exact expiry instant; an expired transaction nevertheless cannot be used.
- Cancellation protects local adoption. It does not reverse an identity that the provider/Auth server may already have linked before the callback arrived. The next authoritative user read determines the real linked identities.

## Stable error codes

`SocialAuthError` exposes only a fixed `.code` and the same fixed `.message`. The exported `VQSocialAuth.CODES` is the mapping source:

```text
provider_unavailable native_unsupported invalid_provider insecure_context
crypto_unavailable storage_unavailable busy age_required already_signed_in
login_required session_changed cancelled expired no_pending invalid_callback
implicit_flow_rejected request_failed rate_limited authorization_failed
linking_unavailable exchange_failed unverified_account identity_mismatch
identity_conflict already_linked commit_failed
```

Only explicit `access_denied` callback cancellation maps to `cancelled`. An explicit `identity_already_exists` maps to `identity_conflict`; it must not be presented as a cancellation or as permission to merge two accounts. `manual_linking_disabled` maps to `linking_unavailable`; other provider callback failures map to `authorization_failed`.

## Native scope

The core rejects Capacitor-native and native-session environments before it calls Auth settings. It accepts only the production HTTPS website origin. Android and iOS local origins cannot be used as fallback web callbacks. The draft does not open OAuth inside the app WebView or widen the existing external navigation policy. A later native implementation requires a dedicated system-auth/browser callback bridge, exact callback configuration, cold-start handling, and secure per-platform pending/session storage before native buttons can be enabled.

## Verification performed and remaining acceptance

Run the targeted suite with:

```bash
node --test tests/social_auth_runtime_test.cjs
```

The current 31 runtime tests execute this actual module in browser-like isolated contexts, use real WebCrypto, and use a synthetic Auth service that independently computes the challenge and consumes authorization codes. They cover provider/release/manual-link gates, native/origin rejection, age declarations, exact redirect, all three providers, a second tab, opener clones, code replay/concurrent callback, incorrect verifier, TTL, duplicate code, fragment/query rejection, URL cleanup failure, provider shutdown between start/return, account replacement, logout during exchange, malformed current session, server-verified email/UUID/provider identity, manual-link endpoint/redirect checks, different-account linking denial, host commit refusal, post-commit verification failure, bounded responses and sanitized transport errors.

These tests do not prove an actual provider has been configured or that an actual provider login works. Remaining release acceptance includes provider-console setup, exact Supabase redirect configuration, Google/Facebook/Apple test-account sign-in, consent cancellation, confirmed/no-email cases, Apple private-relay identity behavior, same-email automatic linking, already-owned identity conflicts, real account-linking configuration, and successful return through the integrated account page. Native device callbacks and store acceptance are outside this web draft. No production provider configuration, account creation/linking, payment, backend write, or frozen 10017 artifact change was performed by this implementation.

The integrated account host has a further 18 synthetic lifecycle checks in
`tests/member_social_integration_test.cjs`. They execute the actual account page,
core and presentation modules. Missing optional assets fall back to ordinary
email/session restoration only after sensitive callback parameters are removed;
failed cleanup and its retry cannot fall through to account reads. Cancelling an
OAuth attempt, then starting email OTP or another attempt for the same provider,
prevents the old attempt from replacing the new status or cancelling new work.
The existing OTP, age-preference, session-refresh and native-package preparation
checks also remain passing. These checks add no real-provider acceptance claim.
