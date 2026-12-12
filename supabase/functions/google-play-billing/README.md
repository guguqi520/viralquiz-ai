# Google Play billing backend

## Current continuation state

The live catalog was subsequently sealed at `2026-12-11T13:55:12.424444Z`, with
hash `e598c4b71c3b2cfeacb0f50e30d3a69f23cdcc96d1521cba4ccf5dce51dc073e`.
The temporary content-review grant was revoked. Production, license-test and
worker switches are OFF, with no approved tester or native purchase records.
The earlier installation observations below remain historical.

The database scheduler prerequisite was attempted and fully rolled back: managed
Supabase owns pg_net's PUBLIC grants, so the project cannot establish the
private queue required by that candidate. Neither extension nor job is installed.
Use the optional [Cloud Scheduler OIDC connection](../../../docs/google-play-cloud-scheduler-20261211.md)
instead. It is disabled unless its exact flag and real dedicated identity are
configured, and it does not change any purchase or worker gate.

This source also preserves valid remaining paid access for user, system and
developer cancellations, while replacement, expired, paused, on-hold and malformed
evidence remains ineligible. It also restores the account binding for a verified
post-expiry Play Store resubscription before confirming membership. Consult the
[continuation record](../../../docs/android-continuation-20261211.md) for actual
deployed source and CI evidence; source tests do not establish Google payment
acceptance.

## Original inactive installation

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

The separate `supabase/design/google-play-test-entitlement-v1.sql` delta was
installed on 11 December 2026 as migration `20261211045824`
(`google_play_license_test_access_disabled_v1`). It adds an expiring license-test
reading path. Its policy remains **OFF**, with no approved run or account; both
`test_accounts` and `test_access_accounts` are empty. Installation alone does not
approve an account, configure Google, open production purchases or grant Premium
access.

`supabase/design/google-play-reviewer-access-v1.sql` was installed afterward as
migration `20261211050002` (`google_play_reviewer_access_disabled_v1`). It was
installed OFF with an empty reviewer-account table. Installation created no
review account, password, paid entitlement or payment evidence. The initial
disabled state was reconfirmed earlier on 11 December 2026. Later that day the
operator separately authorized one temporary reviewer-QA account for 24 hours;
the native production, license-test and worker gates remain OFF. Reviewer QA is
complimentary access, not Google payment evidence. Do not reapply the installed
deltas to manage that approval.

The original `google-play-billing` deployment was ACTIVE at version 1 with
gateway `verify_jwt=false`; `supabase/config.toml` records that existing setting.
Each route still performs its own mandatory identity verification as documented
below. This configuration does not enable purchases or relax the live handlers.

## Entry points and trust boundaries

| Public POST path | Required identity | Purpose |
| --- | --- | --- |
| `/functions/v1/google-play-billing` | Confirmed non-anonymous user, verified using Supabase Auth; exact website/native origin | `context` and `verify` |
| `/functions/v1/google-play-billing/rtdn` | Google-signed RS256 OIDC, exact issuer/audience/service-account email/subject | Durable encrypted Pub/Sub inbox |
| `/functions/v1/google-play-billing/reconcile` | Existing server credential in both `apikey` and Bearer headers, or the explicitly enabled dedicated Google Scheduler OIDC identity with no `apikey`; no browser origin | Bounded `{"action":"run"}` reconciliation tick |

Supabase strips `/functions/v1` before dispatch in the deployed runtime. Both
that documented runtime form and the full public form are accepted; arbitrary
paths and service-route query parameters are rejected. The OIDC audience remains
the **full fixed public URL of its own route**, regardless of runtime path normalization.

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
| `GOOGLE_PLAY_RECONCILIATION_OIDC_ENABLED` | Optional exact `true` permits the separately pinned Scheduler identity; defaults closed |
| `GOOGLE_PLAY_RECONCILIATION_SERVICE_ACCOUNT_EMAIL` | Actual dedicated Scheduler identity; must differ from RTDN email |
| `GOOGLE_PLAY_RECONCILIATION_SERVICE_ACCOUNT_SUBJECT` | Actual numeric Scheduler service-account `uniqueId`; must differ from RTDN subject |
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

`supabase/design/google-play-reviewed-catalog-v1.sql` is a separate one-time
candidate for the actual Console-reviewed IDs recorded on 11 December 2026. It
initializes only the null catalog/seal/review-time fields while all native gates
and release evidence remain closed. This catalog was sealed later that day at the
time recorded above; do not reapply the one-time initialization. The seal does not
establish Google API/payment acceptance or change reviewer access.

The database separates `enabled`, `test_enabled` and `worker_enabled`. Disabling
new purchases need not stop refund/lifecycle maintenance. Production activation
also requires catalog and release evidence hashes plus billing/device/reconciliation
approval. License test records never satisfy the production Premium predicate.
The separate test-access delta can admit an approved tester through the shared
content-reading predicate while keeping the production predicate unchanged.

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

A post-expiry resubscription made in the Play Store may initially expose the
account identifier only in Google's temporary `outOfAppPurchaseContext`. The
server checks that provider-supplied identifier against the expected HMAC and
private durable account mapping, including the prior token's owner, product and
environment when that token is already known. It commits the new unacknowledged
receipt before acknowledging with `externalAccountIds.obfuscatedAccountId`.
It then reads Google again and requires the retained account identity. The latest
provider period, order and negative state are committed before any access can be
reported. Lost acknowledgment responses can recover through this read; uncertain
results remain pending. The expired token is never queried against Google.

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
scaling. The current prepared transport is a dedicated Google Cloud Scheduler
OIDC identity; see the linked setup runbook. It sends no Supabase key or caller
chosen identity. The old `google-play-reconciliation-scheduler-v1.sql` and
extension prerequisite remain historical fixture material. Their live attempt
rolled back because managed pg_net grants cannot be made private by this project.
Do not install that candidate or store a credential for its queue.
The OIDC handler rejects incomplete configuration, shared RTDN identity, invalid
claims and signatures, browser origins and query strings. Valid Google ID tokens
may be retried within their lifetime; durable worker leases handle repeated work.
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

The test-access delta adds a global run/build approval record and account UUID
approvals. Account approvals cascade on account deletion; the global approval
record has no automatic TTL. Expiry closes authorization without deleting the
approval evidence.

## Isolated license-test access — installed and OFF

The delta requires the exact installed foundation function hashes before making
two narrow dispatcher changes and adding a third branch to the shared membership
predicate. It leaves the production native predicate and private Stripe predicate
byte for byte unchanged. No approval, tester, receipt or catalog is seeded. The two
new tables force RLS and expose no direct access to `anon`, `authenticated` or
`service_role`; the three new helper functions are private. There is no public
approval or access-grant endpoint.

`test_access_policy` approves one explicit run, catalog hash, installed-build hash
and review-evidence hash for at most 24 hours. `test_access_accounts` requires an
independent approval for the exact authenticated Supabase UUID and run, also for
at most 24 hours. Both windows must be current; a revoked account closes
immediately. The existing `test_accounts` UUID allowlist remains mandatory. An
email address, client-provided track, build flag or `active` value cannot approve
an account.

The existing context contract remains
`{ok, mode, purchasesEnabled, active, obfuscatedAccountId, catalog, passRepurchasePending}`.
For an eligible account, `mode: "test"` and `purchasesEnabled: true` can allow the
first test purchase while production remains disabled. Context readiness also
requires a confirmed, non-anonymous, non-deleted, non-banned Auth account, the
sealed catalog, healthy maintenance, test and worker switches, and shared content
and billing release gates. It does **not** grant content access before payment.
The native client must fetch fresh authenticated context before each purchase
and must not reuse approval across account changes.

After purchase, the independent test-access predicate requires an actual
Google-verified **test** receipt, the exact server-bound owner, a matching test
order, durable encrypted token storage, acknowledgment and a current provider
period. Provider evidence must be newer than the run/account/catalog approvals
and no more than five minutes old. Expiry, revocation, replacement tombstones,
exact-order refund fences, stale maintenance or any closed gate deny access.
`active: true` is returned only after that server decision. Existing protected
list/get/answer and localization RPCs apply their normal content-approval checks.
Test evidence stays `environment='test'` and never becomes production payment
evidence. Reapproval does not reset a receipt period or a three-day pass.

To activate one controlled test run, an operator must first:

1. Verify the installed delta and guarded foundation, keeping its policy disabled
   until the remaining configuration is ready.
2. Configure the real reviewed Play catalog, least-privilege API credentials,
   separate server keys, authenticated RTDN and reconciliation. Enable only the
   required test/worker switches and `GOOGLE_PLAY_TEST_MODE`; keep production
   `enabled` and `GOOGLE_PLAY_BILLING_ENABLED` false. Complete a fresh reconciliation
   cycle so the maintenance predicate is healthy.
3. Configure the Google license-tester account and controlled internal-testing
   installation. Review the signed test-build hash and catalog hash, then approve
   one bounded run and the verified Supabase UUID in both allowlists. Record the
   evidence and explicit expiries; do not infer approval from matching emails.
4. On the real signed app, confirm the Google payment sheet offers a **test**
   payment instrument. Complete a real Google license-test purchase, verify it on
   the server, then prove that protected question reads and answer submission
   succeed. Exercise denial, expiry and revocation without opening production.

Use a different dedicated UUID from the reviewer account and any existing paid
member for purchase acceptance. An independent complimentary or paid membership
would mask the loss of access being tested after a failed or revoked test payment.

Google receipt responses do not attest the app's distribution track or the device
account before purchase. The build hash is reviewed provenance, not cryptographic
track attestation. A native test build alone therefore cannot guarantee that a
purchase will be a license test. Production-environment receipts are rejected in
test mode and cannot grant test access.

Setting `test_access_policy.enabled=false`, expiring the run or revoking its
account immediately closes this additional reading path; the production native
and Stripe branches remain unchanged. A structural rollback should restore the
two-branch shared predicate and the two original dispatcher expressions from the
guarded foundation before removing helper functions or tables. Preserve test
receipt and approval evidence for review; do not rewrite it as production data.

## Dedicated Play reviewer access — installed, independent approval

The reviewer delta must follow the license-test delta. Its guarded shared
membership body is the three-branch Stripe/production-Google/license-test version;
the delta adds only a fourth complimentary reading branch. Existing Stripe,
Google production, Google test and receipt-dispatcher definitions and ACLs are
left unchanged. No payment row, test receipt, purchase switch or Auth role is
created or modified.

`general_billing.play_review_access_policy` starts disabled with no approval
window. `general_billing.play_review_accounts` starts empty and approves only an
exact Supabase UUID for `google_play_app_review` and the fixed
`com.playviralquiz.mobile` package. Both the global approval and the account
approval need explicit finite start/end times, a review-evidence SHA-256 and a
window of at most **90 days**. Access ends at the earlier expiry. This is not a
24-hour license-test window; any renewal requires another explicit operator
approval and evidence. There is no automatic renewal. Any non-null account
revocation timestamp immediately closes the approval.

Both new tables force RLS and deny direct table access to `anon`, `authenticated`
and `service_role`. The new helper is private. Administration uses a reviewed
privileged database operation; no public grant endpoint is introduced. Neither
the tables nor the migration store passwords, OTPs, tokens or email-domain rules.
The account continues to sign in through normal confirmed, non-anonymous Auth
password authentication. Unconfirmed, anonymous, banned, deleted, unapproved and
expired accounts are denied on every protected content request.

The complimentary branch retains the shared content and billing release gates.
Existing protected list/get/answer functions still require a published, currently
approved general-audience question and the normal translation checks. It gives
no editor, administrator, adult-content or purchase privilege. It does not satisfy
the production or license-test payment predicates and is not purchase acceptance
evidence.

Because the existing read predicate is shared, the approved account can read the
same eligible content on the website during its approval window. Native plans
also see the account as `active`, so the existing active-member guard prevents a
new purchase offer; the existing website checkout guard likewise rejects a new
checkout for an already-active account. This is intentional complimentary reviewer
access, not a provider-paid membership. The fixed purpose/package and evidence hash document
the operator's decision; they do not attest the device, distribution track or
Google reviewer's identity.

Before claiming the Play Sign-in details are ready, configure a legitimate
dedicated confirmed account with a normal password and no editor/admin role,
approve the global and UUID windows, and verify repeat sign-in plus actual
protected gameplay on the submitted build. Provide its private credentials and
instructions only through the approved
Play Console review-access flow; do not add them to Git, store-listing artifacts,
screenshots, logs or this document. Reviewer account creation, approval and device
acceptance have **not** been performed by this code change.

The global switch, either expiry or the account revocation closes this branch
without altering Stripe or Google behavior. Account deletion cascades to its
approval. Approval records otherwise have no automatic TTL; retain the operator's
review evidence under the approved retention policy. For structural rollback,
first disable the reviewer policy, restore the exact three-branch shared
predicate from the license-test delta, then remove the private helper/tables only
after preserving any needed approval evidence. Keep the license-test and native
foundation installations intact.

## Remaining activation evidence

Confirm real catalog IDs, Google API grants, merchant association, authenticated
RTDN identity/subscription, scheduler configuration and secure key storage. The
installed foundation does not satisfy these activation requirements. Prove actual
signed-app license-tester success,
decline, pending, restore, account switching, cancellation, expiry, refund, renewal,
RTDN redelivery, consume recovery and repeat-pass purchase. Validate the separate
test reading route on the signed app before claiming complete Premium end-to-end
testing. Confirm
retention, reviewer access, release signing and store readiness. Mocked tests or a
successful build do not satisfy those external release gates.

## Verification

```sh
node --test tests/google_play_billing_*_test.cjs
deno check --no-config --no-remote supabase/functions/google-play-billing/index.ts
psql -v ON_ERROR_STOP=1 -f supabase/tests/google_play_reviewer_access_fixture.sql
```

Node tests use generated local RSA keys, fake Google responses and synthetic
receipts. The PostgreSQL fixture runs only in a disposable database and exercises
ownership, ACL/RLS, Stripe preservation, replacement tombstones, queue/scan leases,
page atomicity, refund-first events, expiry and consumption recovery. It also
applies the test-access delta, proves its short-lived authorization boundaries,
and exercises the actual versioned Premium list/get/answer and localization
functions with synthetic content approvals. The reviewer fixture includes that
native/license fixture once, then checks its independent 90-day approval limits,
exact UUID authorization, normal Auth restrictions, protected gameplay, default-OFF
state, unchanged payment functions/ACLs and absence of fabricated receipts. These
isolated tests do not prove actual Google purchase, reviewer sign-in or device
behavior. No command needs a genuine payment, production database or Google
credential.
