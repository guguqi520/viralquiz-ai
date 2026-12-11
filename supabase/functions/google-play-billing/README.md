# Google Play billing backend

This directory contains the authenticated Android `context` and `verify` routes.
It is prepared code, not an enabled or deployed payment service. No developer
credentials, registered base-plan IDs, upload keys or genuine receipt evidence
are included in the repository.

## Configuration

Deploy the reviewed SQL design first, using a normal generated migration. It
creates private tables with forced RLS and no direct client/service table grants,
two server-only RPCs, and a Google-or-Stripe access predicate. The full existing
Stripe predicate is preserved unchanged before the shared entry point changes.
The empty native release policy starts disabled.

Required server secrets:

- `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`: an existing server-only Google service
  account authorized for this Play application. Only the official OAuth token
  endpoint is accepted; keys must never enter the APK, browser or Git.
- `GOOGLE_PLAY_ACCOUNT_BINDING_SECRET`: a separate 32-byte secret represented by
  64 lowercase hexadecimal characters. Account bindings are HMAC-SHA256 values,
  not email addresses. Keep this stable; rotation needs a receipt migration.
- `GOOGLE_PLAY_BILLING_ENABLED=true`: the server production switch. It is
  insufficient without the independent reviewed database release policy.
- Optional isolated testing: `GOOGLE_PLAY_TEST_MODE=true`, a reviewed test
  account entry and database `test_enabled=true`. Test receipts remain test
  records and never satisfy the production Premium access predicate.

The three exact product IDs are already fixed in the app. Base plans and the
three-day purchase option must be copied from the existing Play Console catalog,
independently reviewed and sealed in `google_play_billing.release_policy`.
There are deliberately no invented default base-plan IDs or prices. The client
displays prices from the current Play Billing product details.

## Receipt handling

Every request authenticates the session with Supabase Auth and requires a
confirmed non-anonymous account. Only the exact website/native origins are
accepted. The client cannot provide an owner UUID, API URL, mode or paid state.

A server-created HMAC binds Google's receipt to the authenticated account.
Receipt reads use only the fixed Google API host and application package. Token
hashes are permanently associated with the confirmed owner; raw tokens are not
written to the ledger, logs or responses. A short verification lease prevents
stale concurrent workers from replacing newer receipt state. Current provider
evidence is persisted before the backend acknowledges a new purchase. Lost
acknowledgment responses are recovered by reading the current provider state.
Pending transactions grant no access. Revoked/expired periods close access, and
exact-order refund fences cannot be cleared by replaying an old positive receipt.

The native membership predicate requires production evidence, server-confirmed
acknowledgment, a current period and a provider check within five minutes. The
Android runtime restores and verifies on foreground and while active. All
existing content approval, language and publication gates continue to apply.

## Release work still required

- Confirm the real Play products/base plans and Google API permissions.
- Configure and prove authenticated RTDN delivery and the voided-order worker.
  Existing provider readers in `mobile/server/` and the narrow refund-fence RPC
  prepare this work; this directory does not yet expose an RTDN HTTP listener or
  schedule a voided-order scan. `reconciliation_ready` must remain false until
  the complete worker is deployed and tested. A short receipt TTL bounds stale
  access but does not replace the asynchronous refund/lifecycle worker.
- Run license-tester success, decline, pending, restore, cancellation, expiry,
  refund and account-switch scenarios against the actual signed app and Play
  catalog. Mocked tests do not satisfy this release gate.
- Verify how the one-time three-day product can be repurchased. This version
  acknowledges it but never consumes it. Do not promise repeat purchases until
  a server-side expiry/consumption workflow has passed review.
- Confirm release signing, device testing, reviewer access and store materials.

The SQL design seeds no activation evidence. Do not mark the policy enabled or
the Android compile-time purchase gate true based only on a successful build.

## Verification

`node --test tests/google_play_billing_runtime_test.cjs` runs isolated provider,
handler and acknowledgment-order tests without network calls or charges.

`psql -v ON_ERROR_STOP=1 -f supabase/tests/google_play_native_billing_fixture.sql`
runs the ownership, replay, lease, ACL/RLS, revocation, test-isolation and Stripe
preservation fixture in a disposable PostgreSQL database only.
