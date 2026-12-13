# Offline ad-entitlement backend checks

These checks execute the actual Edge handler, receipt policy and prepared SQL
migrations. They do not deploy a function, read a live account, change a live
database, grant a real membership, enable a purchase or make a provider request.
The GitHub workflow is `.github/workflows/ad-entitlements.yml`.

## Reproduce

From the repository root, with Node.js 24 or later:

```sh
npm ci --prefix mobile/server/test-deps --ignore-scripts --no-audit --no-fund
node --test mobile/server/ad-entitlements-edge.test.cjs
node --test mobile/server/ad-entitlements-sql-runner.test.mjs mobile/server/ad-entitlements-postgres.test.mjs
```

PGlite is fixed at `0.6.3`, including its package integrity in the committed
lockfile. The test dependency directory is independent of the Android and
provider-reader dependencies. With the tarball already cached, `npm ci --offline`
can install it without a registry connection. Existing local installations may
be selected through `VQ_PGLITE_MODULE` and `VQ_PGLITE_PGCRYPTO_MODULE`.

The SQL database exists only in memory. Its Google foundation, reviewer and
closed-test fixtures execute their existing assertions before the two new
ad-entitlement migrations. The runner sends complete SQL statements separately,
as psql does, while preserving function bodies and quoted text. This avoids
holding one `statement_timestamp()` across the entire fixture during WASM
initialization; no business SQL or expiration rule is rewritten for the test.

For a deployment compatibility review, an operator may first export the two
existing public dispatchers through an authorized read-only connection. Place
`vq_google_play_billing_v1.sql` and `vq_google_play_worker_v1.sql` in a private
local directory, then run the same suite with `VQ_AD_BASELINE_SQL_DIR` pointing
to that directory. Only those SQL definitions are replayed into the disposable
fixture; no production database or credentials are used. The suite compares
the saved delegates against the exact starting definitions, permits only the
intended one-time-product quarantine expansion in the worker, and checks that
every existing release-policy field is unchanged. Do not commit live exports.

## What the checks establish

- Three-day access lasts exactly 259200 seconds from provider completion. A
  status read or restore cannot start a new interval; the exact endpoint is
  expired. The SQL fixture keeps its synthetic pass interval at 72 hours.
- Verified monthly and annual payments remain separate permanent ad-removal
  sources after Premium expiry or cancellation of renewal. A complimentary
  reviewer membership suppresses ads only while effective and adds no source.
- Two Google renewal orders sharing a token remain independent when one is
  refunded. Two Stripe invoices sharing a subscription also remain independent.
  Refunding one invoice leaves the other source and duplicate-purchase protection
  intact; refunding the last source removes that protection. Later independently
  paid invoices can qualify without erasing prior refund evidence.
- Google and Stripe test evidence stays in the approved test context and never
  becomes production entitlement. Pending, unacknowledged, unbound or refunded
  evidence cannot create the standalone benefit.
- With server test mode enabled, closing new purchases cannot label an already
  admitted, still-current test pass as a free production account. Historical
  independent approval must cover its original payment time, with exact paid
  order/owner/binding evidence, acknowledgement, an unchanged 72-hour duration
  and no refund, revocation or replacement fence. This case returns an unknown
  test decision; Edge returns HTTP 503 and the client suppresses ads and offers.
  It creates no permanent source, reopens no gate and extends no Premium access.
  An old provider observation remains uncertainty; it is not proof of expiry.
  Server test mode OFF and ordinary production users keep their existing path.
- The non-consumable product never calls consume, creates no Premium access,
  commits before acknowledgement and restores without creating a second source.
- An actual Edge-to-SQL fixture verifies the response contract for free,
  permanent and refunded states, with synthetic Auth identity and all external
  requests intercepted. The Edge-only suite forbids global network fetches.
- Unknown, stale or failed entitlement checks cannot become permission to show
  ads; the independent lifetime-product gate remains closed until configured.

The closed-test regression reproduces a synthetic original pass with 48 hours
remaining, while purchase and content-test admission are closed. Missing,
revoked, wrong-account or non-covering approvals; unacknowledged/pending history;
wrong orders; a non-72-hour or expired period; and exact refund/replacement
fences all fail this guard. A separate real production permanent benefit still
takes precedence and returns its confirmed status. These assertions also run
with the optional exact exported live dispatchers described above.

## Local verification checkpoint — 13 December 2026

The final local run passed all 31 checks: 12 Edge tests, 16 actual-SQL tests and
3 SQL-runner tests. Replaying the read-only exported v8 dispatchers as the
starting definitions passed all 16 SQL tests again, including the closed-test
pass guard and the actual Edge-to-SQL response test. The independent review
also reran the three affected closed-test/Edge integration cases successfully.
The lockfile installed successfully with `npm ci --offline`; workflow YAML and
whitespace validation passed. The new CI workflow is prepared, not claimed as
already run remotely.

The reviewed starting-definition SHA-256 values were:

- Billing: `7432b153936f01c8cae261b1765cb8dcf41ca91e899007fc8d0b4469a7d2995b`.
- Worker: `4c35a73ea71543f9a47d91272423d91106c62e1e31f512a29ffcacf98ee1ecea`.

Both definition headers matched the migration's private-delegate copy. The
worker's original three-day one-time quarantine expression occurred exactly
once. The assertions confirmed that only this expression expands to include
the new non-consumable product, with all existing release-policy fields intact.

## Evidence limits and next integration step

Stripe's read columns and relevant single-scope suppression constraint are
modeled here. Its provider verification, full writer constraints and deployed
schema remain separate integration evidence. PGlite is a PostgreSQL WASM runtime;
these results are not a Supabase production migration or real payment test.

The status RPC can insert idempotent historical permanent-source rows when it
refreshes evidence. The billing context can also backfill and bind an account.
Therefore calling the new production endpoints is not a database-read-only
probe, even though the user-facing action is a status read.

An installable test-ad APK still needs a reachable, explicitly isolated backend
or a separately reviewed deployment of the matching migrations and Edge bundle.
The current application endpoint is fixed to the existing Sydney project. These
tests do not replace it or add a client override. Until that integration exists,
an unavailable ad-status endpoint must keep advertising and promotions hidden.

The actual one-time Play product and reviewed purchase option also remain
separate prerequisites to store purchase acceptance. A synthetic receipt is not
proof that the product is available or that a real test payment succeeded.
