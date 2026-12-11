# Google Play billing backend

This implementation serves the fixed `com.playviralquiz.mobile` application.
The **disabled foundation was installed on 11 December 2026** in Supabase project
`trfnodkchvztuomvvtkm`: migration `20261211032547`
(`google_play_billing_disabled_foundation_v1`) and Edge function
`google-play-billing` version 1. Native production, test and worker switches remain
false; the catalog is null. No Google credentials were created or configured, and
the installation made no real charges or production membership grants.

The database policy and Android purchase build gate remain closed until the
actual Play integration passes the release checks below. See the
[installation and rollback record](../../../docs/android-billing-deployment-20261211.md)
for the verified deployment state, Stripe preservation hashes and live boundary
checks. Deployment is not payment activation.

## Entry points and trust boundaries

| Public POST path | Required identity | Purpose |
| --- | --- | --- |
| `/functions/v1/google-play-billing` | Confirmed non-anonymous user, verified using Supabase Auth; exact website/native origin | `context` and `verify` |
| `/functions/v1/google-play-billing/rtdn` | Google-signed RS256 OIDC, exact issuer/audience/service-account email/subject | Durable encrypted Pub/Sub inbox |
| `/functions/v1/google-play-billing/reconcile` | Existing Supabase server credential in both `apikey` and Bearer headers; no browser origin | Bounded `{"action":"run"}` reconciliation tick |

Supabase strips `/functions/v1` before dispatch in the deployed runtime. Both
that documented runtime form and the full public form are accepted; arbitrary
paths and service-route query parameters are rejected. The OIDC audience remains
the **full fixed public RTDN URL**, regardless of runtime path normalization.

Gateway JWT verification must be disabled for this single Edge function so that
Google OIDC can reach its route. Every route implements its own mandatory identity
check. This is not permission to disable JWT checks on any other function. A
scheduler key is never accepted as a substitute for the RTDN Google signature.

The reviewed SQL migration was installed before the Edge code. Post-installation
checks confirmed all 13 private tables force RLS, no direct table privileges for
`anon`, `authenticated` or `service_role`, three server-only RPCs, and 11 empty
data tables. The complete Stripe predicate is preserved byte for byte in its
private copy; the shared entry point adds a native branch that remains false.
Existing Stripe/content release controls were not changed. No sample catalog,
tester or payment evidence was seeded.

## Server configuration

| Variable | Required value or purpose |
| --- | --- |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | Existing Play-authorized service-account JSON; fixed Google OAuth endpoint only |
| `GOOGLE_PLAY_ACCOUNT_BINDING_SECRET` | Stable 32-byte HMAC key, represented as 64 lowercase hex characters |
| `GOOGLE_PLAY_TOKEN_KEYRING_JSON` | `{"active":"key-id","keys":{"key-id":"64-lowercase-hex"}}`; one to four AES-256 keys for rotation |
| `GOOGLE_PLAY_BILLING_ENABLED` | Exact `true` enables the server production switch, subject to database release approval |
| `GOOGLE_PLAY_RTDN_ENABLED` | Exact `true` enables the authenticated push listener |
| `GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL` | Exact configured Pub/Sub push service-account email |
| `GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_SUBJECT` | Exact immutable Google subject for that push identity |
| `GOOGLE_PLAY_RTDN_SUBSCRIPTION` | Exact `projects/.../subscriptions/...` resource |
| `GOOGLE_PLAY_RECONCILIATION_ENABLED` | Exact `true` permits scheduler work, independently of new purchases |
| `GOOGLE_PLAY_TEST_MODE` | Optional exact `true`; still requires database test policy and an unexpired approved tester |

The AES keyring is separate from the HMAC binding secret; reusing that key is
rejected. Keep the HMAC key stable: changing it requires a reviewed receipt-binding
migration. AES rotation retains old keys until their ciphertext has been migrated.
Secrets belong only in the Edge server environment, never an APK, browser bundle,
source repository or public response.

The three product IDs are fixed in `policy.ts`. Real base-plan IDs and the pass
purchase-option ID must be copied from Play Console, reviewed and sealed in
`google_play_billing.release_policy`. No placeholder IDs or guessed prices are
used. The client displays current Play product-detail prices.

The database separates `enabled`, `test_enabled` and `worker_enabled`. Disabling
new purchases need not stop refund/lifecycle maintenance. Production activation
also requires catalog and release evidence hashes plus billing/device/reconciliation
approval. License test records never satisfy the production Premium predicate.

## Receipt and refund lifecycle

User requests cannot choose an owner UUID, environment, remote URL or paid state.
The server computes a HMAC account binding and records its association with the
Supabase user. Each provider-verified token has one durable owner, product and
environment. Pending transactions grant no access. Payment acknowledgment happens
only after an account-bound receipt and encrypted token have been committed.

Foreground and background verification share the same leased pipeline. A lease
prevents a slow or retrying worker from overwriting a newer observation. Expired,
on-hold, paused and revoked periods close access. A replaced token receives a
permanent tombstone even if that predecessor has never reached the ledger.
Exact-order refund fences prevent old positive receipts from reopening refunded
periods; different renewals sharing a token remain separate orders.

RTDN is a signal to requery Google, not positive payment evidence. Verified pushes
are acknowledged only after encrypted durable inbox insertion. Redelivery is
idempotent by subscription and message ID; a conflicting body cannot replace the
original. Workers lease inbox messages, retry failures with backoff, and verify
current Google receipt/account state before completing them. Google test pushes
are transport evidence only. Pending refund review messages are retained for
manual review and do not automatically refund or grant membership.

The voided-purchases scan uses fixed Google/package endpoints, both purchase
types, partial-refund inclusion and bounded pages. Exact order fences and a page's
cursor update commit together. A failed record rolls back the whole page; a
replayed or repeated page cannot advance the watermark. A history gap beyond the
provider's 30-day available window closes the native gate and requires reviewed
recovery. The first scan starts with a five-minute margin inside that window to
avoid a request aging outside Google's bound. This bootstrap is for the currently
unlaunched app; any pre-existing payment history needs an explicit backfill and
approval before activation, not an assumption that older refunds were checked.

Schedule the authenticated reconcile tick every minute and alert on failures,
queue age, manual review and blocked/stale cursors. Each tick processes one scan
page, up to four notifications and up to four due receipts, with a 45-second
budget checked between jobs. Configure capacity and monitor backlog before
scaling. There is no scheduler or Cloud subscription creation in this code change.
A completed voided scan and no overdue queued RTDN event are required within five
minutes; individual active receipts also need a provider check within five minutes.
Foreground restore remains available through the authenticated verification flow.

## Three-day pass repurchase

The original pass lasts exactly 72 hours from Google's completion timestamp.
The server does not consume it while that period is active. After expiry it checks
the exact original order, completion time, account, option, quantity, refund state
and acknowledgment, persists a consumption intent, calls Google's empty-body
consume endpoint, and rereads the provider state before confirming completion.

If a consume response or its following read is lost, the next lease resumes that
persisted intent. Already-consumed state without an earlier intent cannot invent
one. Historical order, period, receipt evidence and consumption confirmation stay
traceable. Consumption does not reset the 72-hour interval or create membership.
The optional context `passRepurchasePending` lets the UI hold only the three-day
purchase button while cleanup finishes. The Android client never consumes tokens.

## Stored data and deletion

Raw purchase tokens are available transiently to the server for Google calls.
Their retained form is AES-256-GCM ciphertext in `purchases.token_envelope`, with
key ID, random 96-bit nonce and 128-bit authentication tag. Associated data binds
the package, token SHA-256, user UUID, product and environment. Raw RTDN JSON,
which can itself contain a token, is similarly encrypted in `notifications.envelope`
and bound to subscription/message ID. Plaintext tokens and credential material
are not written to application logs or user responses.

The private receipt ledger also stores token hashes, account bindings, orders,
periods, status, provider timestamps and lease/retry metadata. Account deletion
cascades to owned purchases, receipt history, orders, consumption records and
binding mappings. Notifications, replacement/refund tombstones and voided audit
records have no automatic TTL in this design and are not all removed by account
cascade. Do not describe them as transient or immediately deleted; a production
retention/deletion policy must be approved before activation.

## Isolated test access design — deliberately not activated

After isolated test configuration is approved, license purchases can exercise
billing, validation, pending/cancellation, restore, refunds and acknowledgments,
but `active` remains false for test receipts.
They therefore do not yet demonstrate a real tester reading paid questions after
purchase. A separate reviewed test-access predicate is needed for that final case.
The proposed predicate would require an explicitly approved test account, a short
approval expiry, test policy, a fresh Google test receipt, exact account binding,
current paid period and the shared content release gates. It must not modify
production payment evidence or provide a generic access bypass. Google receipt
responses do not attest the app's distribution track, so a client-provided track
flag cannot authorize this access; controlled test builds/installations and release
evidence are also necessary. This proposal is not implemented here.

Google reviewer access also needs a legitimate dedicated account and a documented,
reviewed full-feature access route. A reusable master password or universal paid
access override is not part of this design.

## Remaining activation evidence

Confirm real catalog IDs, Google API grants, merchant association, authenticated
RTDN identity/subscription, scheduler configuration and secure key storage. The
installed foundation does not satisfy these activation requirements. Prove actual
signed-app license-tester success,
decline, pending, restore, account switching, cancellation, expiry, refund, renewal,
RTDN redelivery, consume recovery and repeat-pass purchase. Validate the separate
test reading route before claiming complete Premium end-to-end testing. Confirm
retention, reviewer access, release signing and store readiness. Mocked tests or a
successful build do not satisfy those external release gates.

## Verification

```sh
node --test tests/google_play_billing_*_test.cjs
deno check --no-config --no-remote supabase/functions/google-play-billing/index.ts
psql -v ON_ERROR_STOP=1 -f supabase/tests/google_play_native_billing_fixture.sql
```

Node tests use generated local RSA keys, fake Google responses and synthetic
receipts. The PostgreSQL fixture runs only in a disposable database and exercises
ownership, ACL/RLS, Stripe preservation, replacement tombstones, queue/scan leases,
page atomicity, refund-first events, expiry and consumption recovery. No command
needs a genuine payment, production database or Google credential.
