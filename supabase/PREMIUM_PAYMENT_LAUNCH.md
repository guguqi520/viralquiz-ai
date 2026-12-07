# ViralQuiz AI — premium payment launch gate (NOT LIVE)

State at 2026-12-07: 12 private modules, 84 unpublished questions confirmed
by GitHub preflight; premium_private.release_control.enabled=false. Existing
public Stripe A$5 support link is an OPTIONAL TIP ONLY, not a membership
payment. Never reuse it for course subscriptions.

## Current integration (safe staging)
- `supabase/functions/stripe-premium-webhook/index.ts` verifies Stripe's
  signature over the unmodified POST body. It deliberately responds 503 after
  successful signature verification; it does not store an event, grant a
  membership, create a Checkout Session or enable paid products.
- This is only a starting point for a verified staging implementation.
  Do NOT register this function as a live webhook endpoint, and do not publish
  any premium purchase links yet.
- `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` belong in Supabase Edge
  Function secrets (not in GitHub Pages, JavaScript, screenshots or issues).
  A signed external webhook must have platform JWT verification disabled,
  and MUST independently validate `Stripe-Signature`.
- `premium_private.release_control.enabled` MUST remain false.

## Selected test plan (2026-12-07): AUD 9.99/month

- Product concept: ViralQuiz Premium, recurring AUD 9.99 monthly.
- Strictly TEST-MODE configuration: no live payments, no published buy button,
  no production member grants, and no premium content release.
- TEST checkout backend: `supabase/functions/stripe-premium-test-checkout/index.ts`
  (authenticated JWT via `@supabase/server`); verifies the retrieved Stripe
  Price is active, **not live**, AUD 999 cents, monthly interval of 1.
- Public but unlinked noindex developer page: `premium-test.html`. Its
  checkout action fails closed unless the test Edge Function is deployed and
  the explicit server-side enable flag is true.
- The owner-provided Price ID `price_1Ujr3R6Y3OnFo1tHArDBJBKA` was clarified as **LIVE**, not test. Do not use it in test Checkout or enable live charges yet. The test Checkout uses only a separate `STRIPE_PREMIUM_TEST_PRICE_ID` environment secret for an independently created test Price, and checks mode and amount before any session.
- Server-side inputs required (Supabase Edge Function secrets only):
  `STRIPE_SECRET_KEY=sk_test_...`,
  `STRIPE_PREMIUM_TEST_PRICE_ID=price_...` (separate test-mode product),
  `PREMIUM_TEST_CHECKOUT_ENABLED=true` ONLY when developer testing is desired.
- Set `STRIPE_WEBHOOK_SECRET=whsec_...` only from a *test-mode* webhook.
  The existing verification-only webhook intentionally responds HTTP 503
  on valid signed test events. Thus Stripe will retry those events.
  **Do not treat the current flow as a completed subscription integration**.
- The pre-existing `OPENAI_API_KEY` and `SUPABASE_DB_URL` GitHub Secrets are
  unrelated; never copy Stripe secret keys into client code.

### How to test safely

1. In Stripe TEST MODE, create the subscription Product "ViralQuiz Premium"
   and a recurring Price **A$9.99/month**; record its `price_...` ID privately.
2. Confirm that the processor supports this exact adult-health educational
   content before using any live Checkout. Test mode is not permission.
3. In Sydney Supabase project's Edge Functions secrets, add the **test**
   Stripe key, separate test Price ID, and after internal approval the explicit flag.
4. Deploy `stripe-premium-test-checkout` with its user-JWT requirement active;
   do not publish any production checkout call to action.
5. Sign in at `member-login.html` in the SAME browser tab, then visit
   `premium-test.html` and choose Stripe test Checkout using Stripe test
   payment credentials. Do not submit a real card.
6. Verify in the Stripe test dashboard that the Checkout Session was
   created under the correct test Price. Check that the success redirect
   **does not grant access**, the release flag is still false, and that
   anonymous/expired tokens cannot create sessions.
7. Webhook integration is not yet complete; do NOT enable a production
   payment destination or set live Stripe secrets.
8. Disable `PREMIUM_TEST_CHECKOUT_ENABLED` after developer checkout tests.
   Test subscriptions can recur in the test environment; cancel them there.

### Remaining work for a full paid subscription

An idempotent signed webhook processor must map verified Stripe customers
and subscriptions to authenticated Supabase users, reconcile subscription
status against Stripe, validate product/price, handle cancellations,
payment failures, refunds/disputes and apply revocations. No authorization
may come from frontend redirects or an editable user ID. Implement rate limits
and a customer portal only after end-to-end tests. Then independently verify
age assurance and clinical content. Leave `premium_private.release_control`
OFF until every launch prerequisite is satisfied.

## Stage 10 — Private billing reconciliation ledger (2026-12-07)

The selected **LIVE** Stripe Price ID is
`price_1Ujr3R6Y3OnFo1tHArDBJBKA` for the planned A$9.99/month subscription
(confirmed by the owner, not authenticated against Stripe by the repository).

1. Open Sydney Supabase `viralquiz-premium-au` SQL Editor and inspect then run
   `supabase/migrations/20261207_stripe_billing_ledger.sql`.
2. It refuses to install if `premium_private.release_control.enabled` is not
   explicitly false. It creates three private tables:
   `stripe_customers`, `stripe_subscriptions`, and `stripe_webhook_receipts`.
   Only a trusted backend may populate them. It does not modify existing
   `memberships`, `age_eligibility`, modules, questions or payment settings.
3. Execute `supabase/tests/20261207_stripe_billing_ledger_audit.sql`.
   Expect linked customers=0, shadow subscriptions=0, receipts=0,
   pending=0, course release=false; private question count was last 84.
4. **This is a data-model prerequisite only**. No Stripe live API keys,
   live Checkout endpoint, webhook destination, website buy button, or real
   card transactions should be enabled until the complete payment lifecycle
   (signature, idempotency, Price ID, verified Stripe state, ownership, refunds,
   cancellation, retries and revocation), age-assurance, clinical review,
   payment provider approval, subscription legal terms and release testing
   are complete.
5. Keep the existing signed webhook staging function disabled as a live Stripe
   destination. It returns HTTP 503 after a valid signature and does NOT
   reconcile or grant access. Do not register that stub for live event delivery.
6. Never paste `sk_live_`, Stripe webhook secrets, DB connection strings,
   customer emails, or private answers into public GitHub files or chat.

## Stage 11 — Signed webhook event review (code only)

- Added `stripe-premium-webhook/reconcile.ts`: pure classification of
  subscription updates/deletes, invoice payments/failures, refunds and
  disputes. Checks an independent customer mapping, AUD 9.99 monthly Price
  and active unexpired Stripe billing period for a **Stripe-only assessment**.
- It deliberately never grants premium access, updates membership, or
  changes database tables. The signed webhook still returns HTTP 503 after
  signature verification. This code is NOT a live payment endpoint.
- Current signature-checking webhook classifies only TEST events; live
  events are ignored by the preview classifier. Never configure this stub
  as a live webhook destination.
- Next required implementation: verified live Stripe API retrieval,
  trustworthy mapping of Supabase user to Stripe customer, transactional
  receipt deduplication, ordering/retry/reconciliation, and safe membership
  grant/revocation. Independent age assurance, clinical review, Stripe
  content approval and feature flag control remain additional blockers.
- Automatic offline tests now check event coverage, expected price, customer
  mapping, unexpired period, and that no membership grants occur.
- Billing database tables installed by the site owner were audited as
  0 customers, 0 subscriptions, 0 receipts, 84 private questions and
  release_control.enabled=false. No live billing integration was activated.

## Stage 12 — Private idempotent subscription snapshot (code only)

- `supabase/migrations/20261207_stripe_snapshot_writer.sql` introduces a
  **private, invoker-privileged** PostgreSQL function for storing a verified
  Stripe subscription snapshot and event receipt in one transaction.
- This must be called only by a trusted `postgres` database connection after
  the server has verified the Stripe signature, retrieved the CURRENT Stripe
  subscription from the Stripe API, and verified the pre-existing customer
  mapping. The SQL itself CANNOT authenticate Stripe signatures or prove that
  a passed snapshot is current.
- Requires `release_control.enabled=false`. Unknown customer mappings,
  mismatched owners or environments and invalid IDs fail without inserting
  receipts. Duplicate event IDs are recognized without reapplying updates.
- **DOES NOT grant membership, record payments as settled, handle refunds as
  revocations, change age eligibility, or publish any lessons.** Existing
  live webhook remains disabled and returns 503.
- Modern Stripe API versions (Basil 2025-03-31 and later) locate billing
  period end at `subscription.items.data[0].current_period_end`, not the
  subscription's top-level `current_period_end`. The pure eligibility
  validator now reads the item-level period and invoice classification also
  accepts `parent.subscription_details.subscription`.
- The SQL migration is NOT installed merely by committing it. In the Sydney
  Supabase project, review and run the file in SQL Editor only after verifying
  the Stage 10 ledger exists and release is still OFF.
- Next prerequisites before a live Stripe destination: durable verified
  customer mapping via trusted authenticated Checkout, Stripe API snapshot
  fetch, cross-event ordering controls, retries/receipt replay, database-level
  subscription entitlement reconciliation and actual payment refunds/disputes,
  user-visible cancellation/refund terms, age assurance, and security testing.
- Never create a live Webhook Destination targeting the existing 503 staging
  handler. No `sk_live_` or `whsec_` values belong in public GitHub.

## Stage 13 — Trusted customer identity integrity (2026-12-07)

- Added `supabase/migrations/20261207_stripe_customer_identity_hardening.sql`.
  This adds a composite foreign key across **user ID, Stripe customer ID,
  and live/test mode** to the shadow subscription table. A subscription
  must therefore belong to exactly the established trusted mapping in all
  three dimensions; a matching user alone is insufficient.
- The migration refuses to install if any historical shadow subscription has
  no exact customer mapping. It does not clean up or invent owners.
- Apply manually in the Sydney SQL Editor only after inspecting the script,
  while `release_control.enabled=false`. A fresh install should return
  `Stripe customer ownership constraints installed; access remains locked`.
- This is a data integrity guarantee, NOT proof that Stripe customer links
  were initially created by an authorized Checkout flow. There is still no
  live webhook processing, recurring payment authorization, membership
  entitlement writer or real age assurance.
- Added offline checks to the normal website CI. No secret keys are needed.
- Production Stripe webhook delivery must tolerate duplicates and out-of-order
  events; reconcile each against a fresh Stripe API retrieval, never merely
  accept event order or email/metadata as proof of ownership.

## Stage 14 — Trusted customer binder + test-only authoritative Stripe lookup

- Added `supabase/migrations/20261207_stripe_trusted_customer_binding.sql`,
  an administrator-only, immutable mapping of existing Supabase user to
  Stripe customer and mode. It rejects changed customer IDs, mismatched
  modes, non-existent users, and refuses to run if private content release
  is enabled. It grants no membership rights.
- Do not call this private SQL function with a user ID submitted by the
  browser. Future Checkout must first verify the user JWT server-side and
  identify the Stripe customer through trusted server-side data.
- Added `current-state.ts` as an optional signed-webhook **TEST** preview
  that fetches current subscription from the Stripe API, checks customer,
  `price_` identifier, AUD 9.99/month, and item billing period.
  It is gated by `PREMIUM_WEBHOOK_DRY_RUN=true`, a `sk_test_` secret,
  test event mode, and a separate `STRIPE_PREMIUM_TEST_PRICE_ID`.
- The preview does not query Supabase customer mappings; it therefore only
  assesses Stripe price/state against the signed test event and must NEVER
  grant paid membership. The webhook still returns HTTP 503 and persists
  nothing. Do not attach it to a live Stripe event destination.
- This code is checked into GitHub but has NOT been deployed as a Supabase
  Edge Function or run against the Stripe account. Only GitHub Pages may
  deploy automatically; deploying Pages does NOT deploy Edge Functions.
- To install the database binder, open the Sydney SQL Editor and run the
  entire migration. Expected result:
  `Trusted Stripe customer binder installed; no membership granted`.
- Before payment launch: build a JWT-authenticated production Checkout,
  customer mapping backed by trusted Stripe API, event reconciliation and
  database entitlement grants/revocations, aging/clinical/content reviews,
  customer cancellation/refund terms, provider approval and end-to-end tests.

## Stage 15 — Signed-in billing status preview (2026-12-07)

- Added `supabase/migrations/20261207_member_billing_preview_status.sql`.
  It creates an authenticated, read-only `public.premium_billing_preview_status()`
  RPC taking **no user ID**. It scopes records to `auth.uid()` and returns
  only a subscription status summary; no Stripe customer ID, payment method,
  invoice, email, question or answer data are exposed.
- The RPC intentionally returns `billing_automated=false`,
  `paid_access_granted=false`, `course_release_enabled=false`.
  It refuses to operate if course release has been enabled.
- Updated `member-login.html` and `member-login.js` to show a bilingual,
  clearly labeled *development preview* of the server's shadow billing state.
  Absence of the migration shows "Not configured" rather than granting access.
- Apply the SQL manually in the Sydney Supabase SQL Editor after review:
  expected output `Read-only billing preview ready; no paid access granted`.
  Sign in and press Refresh status; with the empty ledger expect
  "Not connected". Do not use this preview for actual billing decisions.
- Automatic GitHub Pages deployment only publishes the static page;
  it does not apply SQL or deploy Edge Functions.
- This does NOT implement or enable a live Stripe Checkout, webhook-driven
  grants, cancellations or refunds. Separate authenticated Checkout,
  verified customer binding and full live lifecycle remain pending.
  Keep all live payment switches off.

## Stage 16 — Authenticated, non-charging LIVE checkout preflight

- Added `supabase/functions/stripe-premium-checkout-preflight/index.ts`.
  Unlike a real Checkout endpoint, this **cannot create Stripe sessions or
  charge a card**. It verifies a logged-in user's JWT via Supabase Auth and
  reports the selected subscription proposal and outstanding release blockers.
- Proposal: A$9.99/month, owner-reported LIVE Stripe Price ID
  `price_1Ujr3R6Y3OnFo1tHArDBJBKA`. The response explicitly says that this
  Price ID is **not yet independently verified using the Stripe API**.
- Both Supabase platform JWT protection (`verify_jwt=true`) and an upstream
  Supabase Auth `/auth/v1/user` check are required. Requests without a valid
  browser-tab login cannot access this authenticated readiness endpoint.
  The endpoint is origin restricted to `https://playviralquiz.com`.
- The outcome always has `checkout_enabled=false` and never creates
  customers, starts subscriptions, returns a checkout redirect URL, modifies
  paid membership, or flips the course release flag. There is no live secret.
- Deploying the repository to GitHub Pages DOES NOT deploy this Supabase
  Edge Function. To run it, deploy separately to the Sydney project's
  Edge Functions with JWT verification active. It uses Supabase-provided
  `SUPABASE_ANON_KEY` or `SUPABASE_PUBLISHABLE_KEY` to verify login.
- Added `tests/test_stripe_checkout_preflight.py` to GitHub Actions safety
  checks. Static CI tests alone do not constitute authenticated network or
  end-to-end Stripe tests.
- No customer action required until a secure server-side Checkout, trusted
  Stripe customer mapping, complete event reconciliation and revocation,
  clinical approval, independent age assurance, subscription terms and
  provider approval have been implemented and tested.
- **Never put a live Stripe key into the TEST function** and never register
  the existing HTTP-503 webhook stub as a production destination.

## Stage 17 — Executable Stripe lifecycle regression tests (2026-12-07)

- New `tests/stripe_reconcile_test.ts` executes the actual production-intended
  pure helper `stripe-premium-webhook/reconcile.ts` using Deno 2 in CI.
- Covers active/unexpired vs expired or inactive subscriptions, mismatched
  Stripe customer, live/test environment, currency, AUD 999 cents,
  monthly interval, multiple subscription items, invoice old/new
  subscription references, subscription cancellation/update events,
  refund/dispute routing, unrelated events and no implicit access grants.
- The test command is `deno test --no-remote tests/stripe_reconcile_test.ts`.
  GitHub Pages workflow runs it *before* building/deploying the site, with
  no Stripe secrets, no network permissions and no card charges.
- These are real executable **unit tests**, not live integration tests.
  They do not prove Webhook delivery, subscription payment state,
  verified customer identity, refunds or member-access synchronization.
- Checkout remains disabled; private course release stays OFF.
  Supabase Edge Functions have not been deployed by this GitHub action.
- Later production end-to-end testing must use a separate approved
  Stripe test environment before any LIVE destination or Checkout is enabled.

## Stage 18 — Signed TEST Stripe event → private Supabase shadow ledger

**Repository code is implemented, NOT deployed as a Supabase Edge Function.**
Stage 17 executable pure Stripe rule tests passed in GitHub Actions
(commit `031e8ae`); those tests do not exercise payments or database writes.

The staging webhook `supabase/functions/stripe-premium-webhook/index.ts`
now offers an explicit, **test-mode-only** opt-in reconciliation path in
`sync-test.ts`: verify Stripe's `Stripe-Signature` over the original body,
retrieve the CURRENT subscription from Stripe, validate the exact TEST
A$9.99/month Price ID, require a verified Stripe-customer mapping that was
already established by trusted backend code, then call the existing private
`record_verified_subscription_snapshot` function to atomically persist the
event receipt and latest shadow subscription state.

Prerequisites for a controlled internal test (NOT live billing):
1. Keep `premium_private.release_control.enabled=false`. The private
   Stage 10–14 migrations must already be installed (confirmed by owner).
2. Use a **separately created Stripe TEST product and Price**. The owner-provided
   `price_1Ujr3R6Y3OnFo1tHArDBJBKA` is a LIVE Price and MUST NOT be used as
   `STRIPE_PREMIUM_TEST_PRICE_ID`.
3. Only in Supabase Edge Function secrets, set `STRIPE_SECRET_KEY` to a
   `sk_test_` key, `STRIPE_WEBHOOK_SECRET` to the signing secret of a
   **test-only** Stripe webhook destination, `STRIPE_PREMIUM_TEST_PRICE_ID`
   to the distinct verified test Price, and `STRIPE_SHADOW_DB_URL` to the
   Sydney session-pooler PostgreSQL URI with a dedicated appropriately
   privileged identity. Never place these values in public GitHub or chat.
4. A trusted backend must first create a valid
   `premium_private.stripe_customers` mapping. Email or untrusted webhook
   metadata MUST NOT establish ownership; without this mapping the SQL
   intentionally rejects the event and Stripe retries.
5. Deploy the function with `verify_jwt=false` (external Stripe webhooks
   use `Stripe-Signature`, not Supabase user JWT).
   The code performs signature verification itself.
   Restrict the test Stripe destination to relevant
   `customer.subscription.*` event types. Unhandled events return 503.
6. Only for a controlled test, opt in using the Edge Function secret
   `STRIPE_SHADOW_SYNC_ENABLED=true`. With that flag absent, all signed
   events still receive HTTP 503 and NO database write takes place.
7. Confirm that the test-only billing shadow tables record the intended
   user and subscription, repeated events are reported as duplicates,
   failures retry, and `premium_private.memberships` and the release flag
   remain unchanged. Run both unauthorized and mismatched-customer tests.
   Disable the feature flag when the internal test is complete.

Important limitations:
- This writes **shadow billing records only**: NO premium membership
  activation, access grant, refund revocation, production Checkout or
  payment collection. Do not point a LIVE Stripe destination at this handler.
- Webhook ordering, concurrent Stripe API snapshots, unknown event types,
  billing revocation and refund/dispute reconciliation need further work.
- GitHub Pages CI checks source guards but does NOT deploy or integration
  test Supabase Edge Functions or the database.
- Even a successful test-mode subscription does not authorize access to
  private content or prove independent age eligibility or clinical review.

## Test Price selected (2026-12-07)

- Owner supplied Stripe **test** Price ID: `price_1UjrzR6Y3OnFo1tHqECFKaAc`.
- Owner supplied Stripe **live** Price ID: `price_1Ujr3R6Y3OnFo1tHArDBJBKA`.
- The test checkout and shadow-sync Edge Functions now require
  `STRIPE_PREMIUM_TEST_PRICE_ID` to **exactly match** the approved test ID.
  They additionally query Stripe under an `sk_test_` key to verify the
  Price is test-mode, active, recurring monthly, AUD 999 cents.
- Saving this public Price ID in code is not a deployment, subscription
  activation, or proof of the Stripe object's mode. No Stripe secret has
  been stored in GitHub. Edge Functions still need separate deployment.
- The Stripe webhook cannot persist a subscription until a trusted backend
  has established the test customer-to-user mapping. No fake mappings,
  public SQL grants, or live payments should be created to bypass this check.
- Next configuration: confirm the Supabase Edge Function secrets screen
  and add `STRIPE_PREMIUM_TEST_PRICE_ID` with the exact value shown above.
  Do not enable `STRIPE_SHADOW_SYNC_ENABLED` or
  `PREMIUM_TEST_CHECKOUT_ENABLED` yet. Test Stripe key and signing secret
  must never be shared in chat or committed.

## Stage 19 — Safe signed-in Checkout connection probe (2026-12-07)

- New **Check Checkout Connection** button on `member-login.html`, bilingual
  and visible only while the account is signed in. It sends the existing
  in-tab access token directly to the Supabase Edge Function. It does not
  display the JWT, ask the user to paste it, store payment details, or redirect.
- The test checkout handler now recognizes `{"action":"connection_check"}`
  **after authentication and before the test payment enable flag**. It returns
  `connection_verified=true`, `authenticated=true`,
  `checkout_created=false`, `premium_access_granted=false` and
  `mode="read_only"`; no Stripe request or checkout creation is executed.
- The browser requires this exact response before it claims success. Old
  backend versions, 401/403/503, CORS errors, expired tokens, malformed
  responses or unexpected checkout URLs are shown as connection not confirmed.
- GitHub Pages deploys the *member web page* automatically, but Supabase Edge
  Functions are separately deployed. **Update the already deployed**
  `stripe-premium-test-checkout` code in Supabase to match the latest
  `supabase/functions/stripe-premium-test-checkout/index.ts` file;
  retain existing JWT protection and keep
  `PREMIUM_TEST_CHECKOUT_ENABLED` unset.
- After both deployments, sign in to the member page in the same tab and
  press **Check Checkout Connection**. Expected:
  "Connected: user authentication verified. No payment was created."
  This tests the auth/Edge Function request only, not Stripe payment or
  subscription lifecycle.
- Never deploy a live Checkout or enable the paid course release as a
  substitute for this test. No real card charges are involved.

## Stage 20 — Stripe TEST price verification from member account (2026-12-07)

- Added a second signed-in member control, **Verify Stripe Test Price**.
  Unlike the existing connection check, its authenticated Edge Function
  action calls `stripe.prices.retrieve` with the stored `sk_test_` key.
- Confirms the exact owner-selected **TEST** Price ID
  `price_1UjrzR6Y3OnFo1tHqECFKaAc`, an active TEST object,
  AUD 999 cents, monthly recurring interval of one.
- The `verify_test_price` action runs **before**
  `PREMIUM_TEST_CHECKOUT_ENABLED` and calls ONLY Stripe's read method;
  it never creates a Checkout Session, customer, charge or membership.
- No Stripe secrets or user access tokens are rendered on the page.
  Any 401/403, unsupported JWT, CORS, Stripe connection or pricing mismatch
  produces a visible failure rather than a false success.
- The logged-in member page and tests are committed to GitHub. The
  `stripe-premium-test-checkout` Edge Function must be updated independently
  via Supabase Dashboard Code > Deploy updates, using latest `index.ts`.
- Keep the Checkout toggle OFF. After successful deployments, sign in
  at `https://playviralquiz.com/member-login.html`, click the new
  **Verify Stripe Test Price** button and check for
  `Stripe TEST price verified: A$9.99/month. No payment created.`
- The result establishes only TEST Stripe API reachability and matching
  Price parameters. It does not establish trusted customer mapping,
  webhook processing, live billing approval or eligibility to view courses.

## Stage 21 — Authenticated TEST customer binding (code only; OFF)

- Added `supabase/functions/stripe-premium-test-checkout/test-customer.ts`
  and the authenticated JSON action `{"action":"prepare_test_customer"}`
  to the existing test Checkout handler.
- **Disabled by default**. The handler refuses to run unless the
  server-only setting `STRIPE_TEST_CUSTOMER_BINDING_ENABLED=true` is
  intentionally configured. Do NOT enable it yet.
- This action does NOT create a Checkout Session, subscription, charge,
  membership entitlement or premium-course release.
- The server derives the user ID and verified login email exclusively
  from the authenticated Supabase JWT (never from request JSON).
  It only accepts the separate test-mode price and a `sk_test_` key,
  checks the TEST Stripe Price directly, and requires an approved Sydney
  session-pooler connection via `STRIPE_SHADOW_DB_URL` (a server-only secret).
- A private database transaction locks the Auth user, checks for an
  existing exact mapping, retrieves and validates an existing Stripe
  TEST customer when already linked, or creates a TEST customer using
  a deterministic Stripe idempotency key. It then calls the existing
  private `bind_verified_stripe_customer` SQL function. No user/customer
  IDs or DB credentials are returned to the browser.
- Requires the previously installed Stage 10-15 SQL migrations, notably
  `stripe_customer_identity_hardening.sql` and
  `stripe_trusted_customer_binding.sql`. The database login must be
  appropriately privileged to execute that private invoker function.
- **Caution:** Stripe API customer creation and the PostgreSQL transaction
  cannot be made a single distributed transaction. If the Stripe Customer
  is created but the SQL bind fails, the Customer may remain orphaned in
  Stripe, especially after Stripe's idempotency retention expires.
  A trusted reconciliation/admin process is needed before any production
  use; do not silently recreate or reassign customer mappings.
- Static security checks were added to GitHub CI. They do NOT prove the
  runtime works. Supabase browser editor needs `test-customer.ts` added
  as a second file along with the updated `index.ts`; GitHub Pages does
  not deploy Edge Functions. Do not update the currently deployed function
  until its dependencies and controlled test procedure are reviewed.
- The preceding `connection_check` and `verify_test_price` actions remain
  read-only. With the new feature flag unset, the new binding action
  replies 503 and cannot create a TEST Stripe customer.
- Required next phase: dedicated credential/secret configuration, a
  pre-write smoke test, manual review of the function's multi-file
  deployment and an authenticated test invoking the binding action.
  Only then consider a Stripe TEST Checkout Session; live payments
  stay blocked pending full refund/cancellation lifecycle, independent
  age assurance, provider content approval and private content review.

## Stage 22 — Read-only private database preflight (2026-12-07)

- Added `database-preflight.ts`, a server-side read-only check of the exact
  Sydney Supabase session pooler hostname, database login, private release
  OFF status, and the existence of the already installed customer binder and
  subscription snapshot writer. It never reads customer details or writes.
- Added an authenticated `customer_database_preflight` action to the TEST
  Checkout Edge Function, returning `database_ready`, and explicit
  `checkout_created=false`, `customer_created=false`, and
  `premium_access_granted=false`. It works while both the TEST customer
  binding and Checkout feature flags remain unset.
- Added a bilingual `Check Customer Database (No Writes)` member button.
  It uses the current in-tab login JWT and displays only verified readiness.
- To test, add the server-only secret `STRIPE_SHADOW_DB_URL` in the **Sydney
  Supabase project's Edge Function Secrets**. Use the project session
  pooler (port 5432) URI containing the correct database password. Avoid
  using the GitHub repository secret or copying that password into chat.
- **Caution:** The current private invoker SQL functions require a privileged
  `postgres` database connection. This credential permits broad database
  writes and must be strictly kept in Supabase secrets; longer-term use should
  migrate to a narrower privileged database role and reliable reconciliation.
- Supabase browser-editor deployment must include three files in the same
  function: updated `index.ts`, `test-customer.ts`, and
  `database-preflight.ts`. Do NOT deploy just `index.ts`.
  Keep `Verify JWT` on, and keep
  `STRIPE_TEST_CUSTOMER_BINDING_ENABLED` and
  `PREMIUM_TEST_CHECKOUT_ENABLED` absent.
- After deployment, log in to the member page and click
  `Check Customer Database (No Writes)`. A green success verifies
  DB connectivity + required SQL objects, **not** Stripe Customer binding
  or any test payment. A failure should lead to server log/config review.
- The test customer creation branch remains completely disabled.
  Stripe Checkout, payments, membership grants and course release stay OFF.

## Stage 23 — Restricted Stripe TEST worker (prepared; NOT activated)

Previously the TEST customer binder and shadow sync expected the full
`postgres` database password. Do not follow those obsolete instructions.
The new code rejects the administrator pooler username and requires
`vq_stripe_test_worker.trfnodkchvztuomvvtkm` for the Sydney session pooler.
The role has not been created or authenticated merely by this commit.

- `supabase/migrations/20261207_stripe_restricted_worker.sql` creates
  `vq_stripe_test_worker` with **NOLOGIN**, no password, no inheritance,
  no superuser/role/database creation and no direct table grants.
- The migration changes the already installed private SQL functions into
  `SECURITY DEFINER` routines owned by the trusted database administrator;
  grants to `anon`, `authenticated` and `service_role` remain revoked.
- Only test wrappers are granted to the worker:
  `test_bind_customer` enforces `livemode=false`;
  `test_record_snapshot` enforces `livemode=false` and the exact
  test Price `price_1UjrzR6Y3OnFo1tHqECFKaAc`.
  Read-only `test_customer_lookup` and `test_worker_readiness`
  are also granted. None of these functions write paid entitlements or
  change `release_control`.
- Both the Checkout test Customer backend and TEST webhook shadow sync now
  call these restricted wrappers. A supplied `postgres.<project-ref>`
  session-pooler URI is rejected.
- **Do not enable LOGIN or assign a password yet.** After an independent
  code/database review, a dedicated password can be provisioned securely
  outside GitHub and outside recorded SQL query text, for example via
  psql's interactive `\\password vq_stripe_test_worker`, followed by a
  separately approved `ALTER ROLE vq_stripe_test_worker LOGIN`.
  Use the role-specific pooler username `vq_stripe_test_worker.<project-ref>`.
  Do not reuse the Supabase administrator database password.
- An SQL Editor migration can be inspected and run now; expected output:
  `worker_login_disabled=true`, `worker_preflight_granted=true`,
  `direct_customer_select_granted=false`,
  `course_release_enabled=false`.
  This establishes restrictions only: the role cannot connect until the
  separate reviewed credential/login process.
- Do **not** put the administrator connection URL in
  `STRIPE_SHADOW_DB_URL`. Do not deploy the updated multi-file Edge Function
  or enable `STRIPE_TEST_CUSTOMER_BINDING_ENABLED` or
  `STRIPE_SHADOW_SYNC_ENABLED` before credential setup and security tests.
- The Stripe product content-policy check, independent age assurance,
  actual Checkout-to-customer lifecycle, refunds and disputes,
  malicious JWT tests and clinical content reviews remain separate
  prerequisites for real subscription payments.

## Stage 24 — Read-only security audit before worker credentials

The site owner confirmed the Stage 23 installation in Sydney Supabase with
`worker_login_disabled=true`, `worker_preflight_granted=true`,
`direct_customer_select_granted=false` and
`course_release_enabled=false`.

- Run `supabase/tests/20261207_stripe_restricted_worker_security_audit.sql`
  in the **Sydney** SQL Editor. It is read-only and returns one aggregate
  security row; it exposes no customer ID, subscription ID, email or secret.
- It checks role flags, inheritance, direct table access across the private
  schema, unexpected executable private functions (including unintended
  PUBLIC default EXECUTE), the owner and SECURITY DEFINER status of the six
  private routines, direct generic binder/snapshot access, and course lock.
- Expected fields in order:
  `true, true, true, 0, 0, 0, true, true, false, false, false`.
  If any result differs, **stop**. Do not assign a role password or LOGIN.
  Investigate the specific unexpected permission rather than giving broad
  GRANT or REVOKE instructions blindly.
- This audit is stronger than the preceding four-field check, but it is
  not a substitute for a separate transactional runtime security test.
  No user ID, Customer ID, DB password or API secret is needed for this step.
- The role remains NOLOGIN and both Stripe Customer Binding and Checkout
  flags remain off. Edge Functions must NOT be redeployed or linked to
  an administrator database URI on the strength of this audit alone.

## Stage 25 — Runtime role-denial tests (rollback-only)

Stage 24's 11-field privilege audit was confirmed by the site owner. Stage 25
adds `supabase/tests/20261207_stripe_worker_runtime_denials.sql`, which
simulates `vq_stripe_test_worker` using `SET LOCAL ROLE` inside a transaction.
The script attempts **13 operations that MUST be denied**: reads of the
private Stripe, membership, course, progress, age and Auth tables; zero-row
updates to restricted membership, Stripe and release tables; and attempts
to execute both generic administrator-only Stripe functions. Every operation
must throw `insufficient_privilege (42501)`; any unexpected success aborts
the test. It issues `ROLLBACK`, never `COMMIT`, and does not return any
private account, quiz or payment records. The test query ends with:

`PASS: 13 prohibited operations rejected; transaction rolled back`

This checks the role's denial behavior after `SET ROLE` without a password.
It does **not** prove that a real remote DB connection will work, that
authenticated user identity is correctly propagated to the database, or that
allowed test-only definer functions work over the pooler. Those positive
tests are later tasks.

Only run the entire SQL in Sydney's SQL Editor as the authorized
`postgres` administrator after confirming `release_control.enabled=false`.
Do not run selected lines; the `BEGIN`, role simulation, `ROLLBACK`, and
result reporting are one integrated test. If any exception occurs, stop and
investigate the specific denial. Do not turn on the worker's LOGIN or
create passwords/Stripe Customers/Checkout Sessions as a workaround.

## Stage 25 SQL Editor SET ROLE limitation (2026-12-07)

The owner attempted the rollback-only role-denial suite and received
`42501 permission denied to set role "vq_stripe_test_worker"` at
`SET LOCAL ROLE`. **None of the 13 denial tests ran**. This is a limitation
of the SQL Editor's `postgres` session not holding the worker role's
`SET` membership; it is NOT proof that a private-table grant failed.
PostgreSQL requires a suitable role membership or actual superuser for
`SET ROLE`, and Supabase's `postgres` is not necessarily an unrestricted
superuser. No role grant or password is needed to resolve this diagnostic.

Run `supabase/tests/20261207_stripe_worker_set_role_diagnostic.sql`
if you want read-only confirmation. Do NOT grant the worker role to
`postgres` just to make the test pass, or turn on its LOGIN to bypass
the failed role simulation. The 13-operation script is **DEFERRED** until
we have a separately reviewed way to test as the actual restricted
worker account. The completed 11-field privilege audit remains the
best currently verified result.

## Stage 28 — Durable TEST Customer creation reservation (code only)

The owner successfully tested the restricted Sydney worker's database
connection and 13 denied operations; the read-only Edge Function preflight
also returned `database_ready=true`. **No Stripe Customer has been
created and the Customer Binding / Checkout flags remain OFF.**

- Added migration
  `supabase/migrations/20261207_stripe_test_customer_reservations.sql`.
  It introduces `premium_private.stripe_test_customer_attempts`, one
  durable row per Supabase user. No direct browser, worker or anonymous
  table access is granted.
- New private `test_reserve_customer_creation(uuid)` function commits
  a one-time `pending` reservation **before** Stripe is called.
  A second request for the same user returns
  `manual_reconciliation_required`; it cannot call Stripe again.
  This safeguard remains effective even if Stripe forgets the
  deterministic idempotency key after its retention period.
- The TEST Customer backend now checks for a pre-existing verified
  mapping, reserves a creation attempt, then calls
  `stripe.customers.create` under a `sk_test_` key. A successful
  `test_bind_customer` and `test_complete_customer_creation` execute
  in one PostgreSQL transaction.
- **If Stripe succeeds but the database binding fails**, the pending
  reservation remains. Automatic requests refuse to create another
  Customer. An operator must reconcile Stripe TEST records with the
  authenticated user's mapping using a separately reviewed procedure.
  Do not reset/delete reservations, silently create another customer,
  or mark an unknown Customer as verified.
- The migration extends the private readiness function to require
  reservation and completion functions. It never touches
  `premium_private.memberships`, age eligibility, clinical content,
  private questions, or the release flag.
- This is **not a distributed transaction** between Stripe and
  PostgreSQL and does not guarantee a zero-orphan outcome. It
  guarantees the application fails closed instead of blindly retrying
  creation under known ambiguous states.
- **Rollout order:** GitHub code checks → independent SQL review →
  manually install migration in Sydney SQL Editor →
  verify expected four-field output `true,true,false,false` →
  separately update the three Edge Function files.
  The new helper code is NOT automatically deployed by GitHub Pages.
- Keep `STRIPE_TEST_CUSTOMER_BINDING_ENABLED`,
  `PREMIUM_TEST_CHECKOUT_ENABLED`, and
  `STRIPE_SHADOW_SYNC_ENABLED` OFF. No customer creation, Checkout
  payment or membership granting is authorized by this code change.

## Stage 29 — Single Supabase test-user allowlist (2026-12-07)

- Added server-only environment gate `STRIPE_TEST_ALLOWED_USER_ID`
  to `stripe-premium-test-checkout/index.ts`. It must contain exactly
  one valid Supabase Auth user UUID. The endpoint compares it to the
  server-verified `ctx.userClaims.id`, never an email or user-supplied
  request field. With the secret absent or malformed, creation is denied.
- Applies to BOTH `prepare_test_customer` and future TEST Checkout
  creation. The existing `STRIPE_TEST_CUSTOMER_BINDING_ENABLED`
  and `PREMIUM_TEST_CHECKOUT_ENABLED` switches must also separately
  be enabled; the allowlist does not activate either one.
- The existing read-only actions `connection_check`,
  `verify_test_price`, and `customer_database_preflight`
  remain available to authenticated users (and cannot create Stripe
  objects or grant premium access).
- New static regression tests ensure the allowlist is checked BEFORE
  remote Customer creation or Checkout creation and is never embedded
  in public browser scripts. These are code checks, NOT a live
  Stripe Customer creation test.
- The authorized testing user's Supabase Auth UUID can be found privately
  in Supabase Authentication > Users. Never paste the signed-in JWT,
  Stripe keys or user credentials into chat; put only the intended
  Supabase Auth UUID in the project's encrypted Edge Function Secret.
- The exact UUID has NOT been saved by this commit, and the existing
  deployed Supabase function is unchanged until manually updated.
  Even with an allowlist configured, keep all creation/payment feature
  flags OFF until the deployment is reviewed.
- Before enabling the Customer binding flag: separately test an
  unauthorized authenticated account (403, no Stripe object), missing
  or malformed allowlist, duplicate requests, failed Stripe API
  creation, DB write failure and manual recovery of pending reservation.
  Complete verified customer mapping before any TEST Checkout.
  Production Checkout, billing entitlements and private courses remain OFF.

## Stage 30 — Read-only Stripe TEST allowlist check

The owner verified three existing read-only checks from the logged-in member
page: Checkout identity, Stripe TEST A$9.99/month price and restricted
private-database connectivity. These do **not** yet test the allowlist.

- Added authenticated action `{"action":"check_test_user_access"}`
  to the TEST Checkout Edge Function. It compares the server-verified
  `ctx.userClaims.id` with the server-only `STRIPE_TEST_ALLOWED_USER_ID`.
  It returns `test_user_allowed` and explicit
  `customer_created=false`, `checkout_created=false`,
  `premium_access_granted=false`, `mode="read_only"`.
- This action NEVER calls Stripe or PostgreSQL and works even when the
  binding and Checkout feature flags are OFF.
- Added bilingual **Check Test Customer Access** control to the logged-in
  `member-login.html` page. It sends the current login JWT without
  exposing the token or the allowlisted UUID.
- To use it: wait for the GitHub Pages website deploy to finish, then
  manually deploy the latest `index.ts` to the existing Supabase
  `stripe-premium-test-checkout` function (retain the other two
  helper files and existing Verify JWT setting). Visit the member account
  and press the new button. The approved account should receive
  "Authorized TEST user verified. No customer or payment created."
- The button returning approved for the allowlisted user is **not**
  proof that other authenticated users are rejected. The server branch
  returns `test_user_allowed=false` for other or missing/malformed
  allowlists; separately test with another authorized test-session account
  before enabling any Customer creation.
- Keep `STRIPE_TEST_CUSTOMER_BINDING_ENABLED`,
  `PREMIUM_TEST_CHECKOUT_ENABLED`, and
  `STRIPE_SHADOW_SYNC_ENABLED` unset. No Stripe Customer, payment or
  course access is created by this stage.

## Stage 32 — Controlled TEST Customer preparation UI and Checkout binding guard

Owner confirms the Stage 31 aggregate pre-creation audit matched expected:
course release false; no prior TEST attempts or customer mappings; worker
functions allowed and no direct attempt-table SELECT. That is a database-side
status check, NOT a Stripe-side orphan check.

- `member-login.html` now has **Prepare Stripe TEST Customer** for
  authenticated users. It is a real TEST-only write and requires the user's
  explicit confirmation. It is NOT a Checkout or payment button.
- The handler still requires BOTH
  `STRIPE_TEST_CUSTOMER_BINDING_ENABLED=true` and a verified JWT matching
  encrypted server-side `STRIPE_TEST_ALLOWED_USER_ID`. With the flag
  absent the button receives 503, creates nothing, and stays disabled in
  the tab to prevent blind retry.
- Before enabling the flag, deploy the latest `index.ts`,
  `test-customer.ts`, `database-preflight.ts` together, and verify
  there is no unresolved customer-creation reservation.
- The TEST Checkout branch has also been fixed: it requires
  `getVerifiedBoundTestCustomer()` to retrieve a previously bound Customer
  via the restricted DB function and verify metadata and test mode against
  Stripe. Checkout uses `customer: boundCustomerId`, never
  `customer_email` to allow a new unbound Customer to be created.
- This safeguard is still NOT a successful end-to-end test. In particular
  the TEST Checkout endpoint is disabled, webhook lifecycle is not
  connected, and paid entitlements and private course content stay locked.
- Review failure recovery before actual Customer creation: a durable pending
  reservation can remain after a Stripe or DB failure, and it deliberately
  blocks automatic recreation. Reconcile manually using trusted data.
- Never enable Stripe TEST Checkout / Customer Binding merely because
  a read-only page test passes. This stage ships code with both switches
  unchanged and does not create Customer, subscription or charge.

## Stage 34 — Verified TEST Customer preflight, Checkout still OFF (2026-12-07)

The owner confirmed Stripe TEST Customer `cus_VIVFS5YGF1Eii7` exists,
its metadata matches the Supabase user, and the private database binding
is `bound`, `livemode=false`, and uses the matching customer ID. The
TEST Customer creation flag was saved as `false`.

Security review found that the existing Checkout code inadvertently
required `STRIPE_TEST_CUSTOMER_BINDING_ENABLED=true` just to LOOK UP an
already verified customer. Stage 34 separates READ from CREATE:

- `getVerifiedBoundTestCustomer` now works independently of the create
  flag, but continues to require exact trusted USER UUID, restricted
  Sydney DB connection, Stripe TEST mode, and verified Stripe metadata.
  It only reads the private mapping and retrieves the Stripe Customer.
- Authenticated `verify_bound_test_customer` action is allowed only for the
  one server-allowlisted test user and requires a `sk_test_` key and the
  approved test Price ID. It returns booleans, not identifiers or secrets:
  `bound_customer_verified=true`, `customer_created=false`,
  `checkout_created=false`, `premium_access_granted=false`,
  `mode="read_only"`. Failure returns 403/503; no object is created.
- Added bilingual **Verify Bound Stripe TEST Customer** button to
  `member-login.html` and a JWT-authenticated handler in `member-login.js`.
- The disabled Checkout branch now ALSO requires explicit JSON action
  `{"action":"start_test_checkout"}` in addition to the separate
  Checkout enable flag, test-user allowlist and verified Customer mapping.
  No generic POST can initiate a payment flow after future activation.
- The current staging webhook verifies signed event payloads and has
  private shadow-ledger logic, but **a real TEST webhook signing secret,
  destination deployment, customer-subscription lifecycle, failed-payment,
  refund, replay and duplicate verification are not yet end-to-end tested**.
  No production/payment action is authorized.
- Rollout: verify GitHub CI, deploy updated `index.ts` AND
  `test-customer.ts` to the existing Supabase Edge Function, preserving
  `database-preflight.ts` and JWT verification. Keep
  `STRIPE_TEST_CUSTOMER_BINDING_ENABLED=false`,
  `PREMIUM_TEST_CHECKOUT_ENABLED` unset, and
  `STRIPE_SHADOW_SYNC_ENABLED` unset. Then sign in with the one allowlisted
  user and press **Verify Bound Stripe TEST Customer**. Green success
  confirms TEST Stripe-to-database cross-check without a Checkout session.

## Stage 35 — Signed, no-write Stripe TEST webhook transport probe

The owner has deployed `stripe-premium-webhook` with four source files,
disabled legacy JWT verification only for that function, and created
the Stripe Sandbox event destination using Snapshot payloads and five
`customer.subscription.*` events. The destination signing secret
`STRIPE_WEBHOOK_SECRET` is saved in Supabase Edge Function Secrets.
No webhook event has been delivered yet.

**Important safety:** A 2xx response tells Stripe that the event was
handled and it may stop retrying. A generic verification-only 200 for
`customer.subscription.*` would silently lose real test subscription
events. Stage 35 deliberately DOES NOT do that.

- Optional server-only `STRIPE_WEBHOOK_VERIFICATION_ONLY=true` enables a
  **single safe test-only acknowledgment**, exclusively when:
  (a) Stripe signature verified against RAW body; (b) Stripe API key is
  `sk_test_`; (c) `event.livemode=false`; (d) event type is
  `customer.created`; (e) payload is a Customer object;
  (f) `STRIPE_SHADOW_SYNC_ENABLED` is NOT true.
- It responds HTTP 200 and logs only a fixed generic message, without
  writing SQL, issuing a Stripe API call, or granting subscription access.
  Invalid signatures still return 400; unprocessed subscription events
  still return 503 and remain eligible for Stripe retries.
- Because the current Stripe destination has only the five subscription
  events, **add exactly one more event: `customer.created`** in the
  Sandbox destination's Edit destination event selection. Do not select all.
  Use Stripe's "Send test events" to send that event only (not a
  `customer.subscription.*` event).
- Deploy the latest GitHub `supabase/functions/stripe-premium-webhook/index.ts`
  to the already deployed Supabase function (keep `reconcile.ts`,
  `current-state.ts`, `sync-test.ts` unchanged). Retain JWT OFF for this
  webhook ONLY; the Checkout function's JWT must stay enabled.
- After setting the optional verification flag to `true` in Supabase
  Edge Function Secrets, send ONE Stripe Sandbox `customer.created`
  test event. Confirm HTTP 200 in Stripe Event deliveries, and
  `Stripe signed TEST transport probe verified (no billing)` in
  Supabase Logs. No actual customer should be created by this webhook,
  and the probe does not update the existing test customer mapping.
- When probe finishes, change `STRIPE_WEBHOOK_VERIFICATION_ONLY=false`
  (or delete it), and preferably remove `customer.created` from this
  subscription-only destination. Do NOT enable TEST shadow sync or
  TEST Checkout until fresh-state reconciliation, duplicate/retry,
  cancellation, refunds and failed payments have been separately validated.
- The probe's 200 proves only HMAC signature verification and delivery
  reachability for that event type; it is NOT proof of subscription
  fulfillment, payment authorization, age verification or live readiness.

## Stage 38 — Restricted worker DB-only duplicate/retry exercise (2026-12-07)

Owner confirmed Stage 37 preflight's 11 expected read-only values
`false,1,1,0,0,0,0,true,false,false,false`.
The Stage 36 signed `customer.created` transport probe returned
HTTP 200, and the optional `STRIPE_WEBHOOK_VERIFICATION_ONLY` flag was
subsequently reset to `false`.

New script: `supabase/tests/20261207_stripe_stage38_worker_rollback.sql`.

- Requires **real psql login as `vq_stripe_test_worker`**, not the
  Supabase SQL Editor administrator and not `SET ROLE`. Prompts for the
  existing authenticated test member UUID. Do not enter a password here.
- The script opens one transaction, checks worker identity/readiness,
  retrieves the bound TEST Customer through the existing definer lookup,
  and creates **temporary synthetic** `evt_` / `sub_` identifiers.
  These are NOT actual Stripe events/subscriptions.
- Calls `premium_private.test_record_snapshot` six times to exercise:
  initial receipt, same-event duplicate, injected application error
  inside a PL/pgSQL subtransaction, successful retry of the same event,
  `past_due` update, and `canceled` update. Five assertions must pass.
  Ends in `ROLLBACK`; no synthetic rows remain, and no Stripe API,
  payment, customer creation or membership entitlement is involved.
- If any error occurs, STOP: **do not rerun**; enter `ROLLBACK;`
  in the same psql session (then `\\q` if necessary), capture only
  nonsensitive error text, and review before retrying. The script
  sets `ON_ERROR_STOP` so an interrupted transaction cannot silently
  proceed to further writes.
- Expected final result:
  `PASS: 5 DB-only checks complete; all synthetic writes rolled back`.
  Follow this with the already-approved Stage 37 aggregate audit:
  subscription snapshots and Webhook receipts should remain zero.
- Limitations: this exercises database idempotency, savepoint rollback and
  update calls ONLY. It does NOT verify actual Stripe signed subscription
  event delivery, out-of-order current-state handling, expiration,
  cancellation, invoice failure/refund/dispute flows, or durable state after
  a committed event. Keep `STRIPE_SHADOW_SYNC_ENABLED` and
  `PREMIUM_TEST_CHECKOUT_ENABLED` OFF until those are reviewed and
  explicitly tested. This script MUST NOT be run on a live billing account.

## Stage 42 — Financial exception rules (code-only, NO rollout)

The owner verified that the real Stripe TEST Subscription was canceled,
`customer.subscription.deleted` returned HTTP 200, and the private shadow
ledger changed `stripe_status` from `active` to `canceled` with two
processed receipts. Release remains OFF.

- Added pure, side-effect-free `financial-exceptions.ts` with explicit
  classifications for `invoice.payment_failed`,
  `invoice.finalization_failed`, `invoice.marked_uncollectible`,
  `invoice.voided`, `charge.refunded`, `refund.created`,
  `refund.updated`, and dispute created/updated/closed.
- Every recognized exception requires fresh Stripe state, manual review,
  and a durable verified event receipt **before** it may receive a successful
  HTTP acknowledgment. The policy NEVER calls the Stripe API, writes to
  `premium_private`, changes subscriptions, grants/revokes memberships,
  or returns an HTTP status itself.
- Added executable offline Deno tests for all exception types, live-mode
  fail-closed behavior, and negative or expired subscription statuses.
- **Do not add these exception events to the existing five-event Stripe
  Sandbox destination yet.** The deployed Webhook still returns HTTP 503
  for unhandled events; the new pure policy is not a durable handler or a
  complete receipt/ordering/recovery workflow.
- **Keep `STRIPE_SHADOW_SYNC_ENABLED=true` only for the current restricted
  TEST subscription event types.** Checkout and Customer creation remain
  OFF, as does the premium course release. No further subscription should
  be created or canceled for this stage.
- Next: design a private incident/reconciliation ledger with verified
  event ownership, event-ID deduplication, idempotent state transitions,
  replay and failure recovery. Test that ledger before subscribing to
  more Stripe events or considering production billing.

## Stage 43 — TEST financial exception review ledger foundation

The canceled A$9.99 Stripe Sandbox subscription was successfully
reconciled as `canceled` with two processed subscription events.
No Premium course access was granted. The Stripe TEST sync remains ON
only for the existing five `customer.subscription.*` event types;
Checkout and Customer creation stay OFF.

- Added **installation-only** migration:
  `supabase/migrations/20261207_stripe_test_exception_review_ledger.sql`.
  It creates private `premium_private.stripe_test_exception_reviews`
  with a unique Stripe event ID, allowlisted exception event types,
  fixed TEST-only `livemode=false`, structured review state
  (`pending_review`, `needs_reconciliation`, `resolved`, `ignored`),
  bounded retry counter, next review time, and tightly restricted failure
  codes. It stores neither customer email, full payload, card details,
  API keys nor Stripe signing secrets.
- The table has FORCE RLS and explicitly revokes all access from
  `PUBLIC`, `anon`, `authenticated`, `service_role`, and
  `vq_stripe_test_worker`. No writer function or browser RPC exists,
  and installing the migration **does not** start handling new events.
- SQL installation guarded by `current_user=postgres`, an existing
  restricted worker, and `premium_private.release_control.enabled=false`.
  Expected post-install audit:
  `worker_can_read=false`,
  `worker_can_insert=false`,
  `user_can_read=false`,
  `service_role_can_insert=false`,
  `exception_reviews=0`,
  `course_release_enabled=false`.
- Offline Python checks were added to CI. This is a schema-level foundation,
  NOT verified real Stripe financial exception processing, durable retry
  handling, or a production-ready entitlement mechanism.
- **Next stage:** implement a separately reviewed TEST-only server writer
  that verifies Stripe signatures, customer ownership, current financial
  object state, and an atomic event receipt + review record. Only then
  consider a controlled exception-event subscription and replay test.
  Until then, do NOT add invoice/refund/dispute event types to the Stripe
  destination. Do not turn on Checkout or release Premium courses.

## Stage 44 — Restricted TEST financial exception receipt writer (not live)

The owner confirmed Stage 43 exception review ledger was installed
and returned the expected six fields `false,false,false,false,0,false`.

Added installation-only migration
`supabase/migrations/20261207_stripe_test_exception_review_writer.sql`.
It introduces `premium_private.test_record_exception_review` for the
dedicated TEST worker only. It REQUIRES pre-existing verified TEST Customer
mapping, validated TEST subscription ownership if a subscription ID is
provided, allowlisted exception event types, valid identifiers, and
`premium_private.release_control.enabled=false`.

Its one PostgreSQL function invocation atomically inserts a shared
Stripe receipt (`reconciliation_state='pending'`) and a matching
private pending-review row. Duplicate event IDs with identical identity
and mapping return `duplicate_pending_review`; conflicting or orphaned
receipt/review states FAIL CLOSED. Transactional errors roll back both
records. The worker still has NO direct table access; public and
service roles cannot execute this function. No automatic review status
transition, membership grant, refund action, or customer payment occurs.

**Critical limitation:** This is a database-only building block. It does
not and cannot authenticate Stripe signatures, fetch authoritative Stripe
invoice/refund/dispute data, or prove event ownership from a client. The
deployed Webhook does NOT invoke this new function, and the Stripe event
destination MUST remain restricted to the five supported subscription
events. Do not enable additional event types until an independently
verified and tested Webhook receiver is implemented. Merely inserting a
pending review is NOT a resolved payment incident.

Once installed, the audit expects
`worker_writer_allowed=true`,
`public_writer_allowed=false`,
`worker_table_insert=false`,
`exception_reviews=0`, and
`course_release_enabled=false`. No extra Supabase Secrets or
Checkout actions are needed. Do not enable Premium access or live charges.

## Stage 45 — Exception review writer real-worker rollback test

The owner confirmed Stage 44's five SQL installation checks passed:
`worker_writer_allowed=true`, public writer denied, worker direct table
INSERT denied, exception reviews empty, premium course release OFF.

- Added `supabase/tests/20261207_stripe_stage45_exception_worker_rollback.sql`,
  a **psql-only** TEST worker script. It accepts the already bound Supabase
  TEST user UUID and the existing canceled Stripe TEST subscription ID.
  NEVER supply a password, API key, or new subscription.
- The script checks real `vq_stripe_test_worker` session identity and
  readiness; resolves the existing trusted Customer through its private
  lookup; uses synthetic `evt_` IDs distinct from genuine Stripe events.
- It calls the installed restricted `test_record_exception_review` to
  check: first pending-review write, identical event duplicate, conflicting
  event identity rejection, unsupported event rejection, PL/pgSQL
  subtransaction failure injection followed by retry, and continued
  duplicate/pending-review behavior.
- **All temporary writes are inside BEGIN ... ROLLBACK.** A successful
  script should print `PASS: 6 TEST exception checks; all synthetic rows
  rolled back`. Afterward verify the aggregate count of
  `premium_private.stripe_test_exception_reviews` is still zero and
  `premium_private.release_control.enabled=false`.
- Run only after GitHub checks pass, using a real `vq_stripe_test_worker`
  PostgreSQL connection (NOT Supabase SQL Editor, not `SET ROLE`).
  Download the raw SQL to Mac and execute `\\i /path/to/file.sql`.
  If any error interrupts the script, do NOT blindly retry; run
  `ROLLBACK;` in that same session and inspect the failure.
- This is a controlled database-only exercise; **it does not prove**
  Stripe signature validation, invoice/refund/dispute ownership, webhook
  retry delivery or secure end-to-end financial incident resolution.
  The current Stripe destination must continue listening to only its five
  subscription events. Do not deploy or enable a new exception-event
  webhook, open Checkout, or grant Premium access.

## Stage 46 — invoice exception ownership re-fetch (NOT DEPLOYED)

Owner confirmed Stage 45 rollback-only real worker test passed all six checks;
the private database remained unchanged after rollback
(`exception_reviews=0`, receipts=2, Stripe TEST subscription=`canceled`,
course release OFF).

Added pure `invoice-exception-attestation.ts` and offline negative-case tests.
A separate `ingest-test-invoice-exception.ts` adapter is prepared but NOT
imported/called by `stripe-premium-webhook/index.ts`. It is disabled by
`STRIPE_EXCEPTION_INGEST_ENABLED` (unset/false). Do not enable it yet.

The adapter is for the four invoice exceptions ONLY:
`invoice.payment_failed`, `invoice.finalization_failed`,
`invoice.marked_uncollectible`, and `invoice.voided`. It requires:
- Stripe-signature verification of raw request body by a separate caller,
  a TEST-only secret key/event, and a restricted existing worker DSN.
- An independently re-fetched Stripe Invoice whose ID and TEST environment
  match the signed webhook event; a nonambiguous modern/legacy subscription
  reference; and a fresh Stripe Subscription matching Invoice customer.
- One approved A$9.99/month TEST price item. The restricted SQL function
  checks Customer and subscription ownership again, and atomically queues
  an idempotent pending-review record + receipt without granting access.
- `STRIPE_EXCEPTION_INGEST_ENABLED=true` would only enable the internal
  adapter if a future reviewed caller invokes it; setting it now accomplishes
  nothing and is not authorized for production rollout.

**Not yet supported:** refund/dispute event financial-object chain, external
Webhook routing and 200/503 semantics, failed invoice timeline resolution,
event-order recovery, manual review UI, real signed invoice validation,
or paid entitlement activation. Do NOT add any invoice/refund/dispute
event to the Stripe Sandbox destination yet. Do not deploy a new Webhook,
turn on Checkout, or release premium materials. Further independent
security review and runtime tests are required.

## Stage 48 — OFFLINE mock signed invoice exception end-to-end harness

The owner confirmed Stage 45 post-ROLLBACK database checks:
zero exception review rows, two genuine processed TEST subscription receipts,
canceled TEST subscription, and premium release OFF. Stage 47 Pages
deployment repaired and verified successfully (commit `7f80355`).

Stage 48 adds:
- `offline-invoice-exception-flow.ts` (test-only, dependency injected)
  which models verification-first -> fresh invoice -> fresh subscription ->
  trusted price/customer relationship -> durable pending-review result.
- `stripe_stage48_offline_end_to_end_test.ts` simulates Stripe-like
  HMAC-signed fixtures using **only a fake test key**. It verifies
  forged/tampered signatures fail before any Stripe/DB calls, live and
  unsupported events are refused, fresh owner mismatch fails closed, DB/API
  outages produce retryable non-200 statuses, and repeated event IDs result
  in a single pending-review record. Deno CI executes these tests.

**Important distinction:** The fixture HMAC verifier is NOT the Stripe SDK.
This is a local simulation, not an actual Stripe-signed event, Stripe API
request, or PostgreSQL transaction. It cannot prove the deployed Webhook
would safely acknowledge any additional financial events. The real
Webhook still calls Stripe SDK `constructEventAsync` for signature
verification on its existing subscription event types ONLY.
The new offline flow is NOT imported by the deployed Webhook, and the
Stage46 adapter remains disabled and uncalled. No live billing, new
webhook subscriptions, refunds, or membership entitlement changes.

Further steps required before controlled real TEST invoice event integration:
full integration of the production signature-verifying entrypoint with
the restricted Stage46 adapter, Stripe API invoice revision verification,
robust error logging, durable event acknowledgment semantics, and a
sandbox-only controlled test with baseline/after database audit.
Do NOT add the extra event types to Stripe yet.

## Stage 49 — isolated TEST invoice exception receiver (NOT DEPLOYED)

- New *separate* function source:
  `supabase/functions/stripe-premium-test-exception-webhook/index.ts`
  with pure `handler.ts` and executable offline contract tests.
- Uses Stripe SDK `constructEventAsync` against the unchanged raw body
  and a **dedicated, separate** `STRIPE_EXCEPTION_WEBHOOK_SECRET`;
  it does NOT reuse the existing subscription destination's signing secret.
- All three flags must be explicitly true:
  `STRIPE_EXCEPTION_RECEIVER_ENABLED`,
  `STRIPE_EXCEPTION_INGEST_ENABLED`, and
  `STRIPE_SHADOW_SYNC_ENABLED`.
  All are OFF/UNSET for this new receiver unless deliberately provisioned.
  It also requires `sk_test_`, a restricted worker DB URL and the
  approved TEST price.
- Once verified, only four supported TEST invoice exception types can
  reach the Stage46 restricted database adapter. A genuinely atomic,
  durable pending review (or exact duplicate) is the ONLY success path;
  signature errors give HTTP 400, unsupported signed events / Stripe or
  database failures return HTTP 503, and oversize requests are rejected.
  Neither the receiver nor the adapter grants membership, changes a
  subscription, issues a refund or changes the course release gate.
- Deno tests inject mock verification and persistence to assert fail-closed
  behavior, duplicate handling and HTTP semantics. These are **offline
  tests**, not real Stripe signature or real Supabase integration tests.
- **NO deployment was performed.** Do NOT register this new endpoint in
  Stripe, enable its flags, or edit the five-event existing Webhook
  destination. A deployment would require a separate destination,
  dedicated signing secret, manual preflight, controlled Stripe Sandbox
  test event, and before/after private ledger audit. Do not paste
  secret values into screenshots or GitHub.
- Before any live rollout, further review is necessary for credit/refund/
  dispute ownership chains, event and business-state ordering, incident
  resolution, error monitoring, TEST paid-entitlement protection, and
  relevant payment provider approvals.

## Stage 50 — Independent TEST Webhook deployment preflight (NOT DEPLOYED)

- Added `[functions.stripe-premium-test-exception-webhook]`
  `verify_jwt = false` in `supabase/config.toml`: Stripe is an external
  signing-key-authenticated provider, not a Supabase user JWT client. The
  function MUST authenticate raw-body `Stripe-Signature` using its
  **separate TEST destination signing secret**. Do not change the existing
  subscription Webhook configuration or the authenticated test Checkout.
- Added `tests/test_stripe_stage50_deployment_preflight.py` to CI to
  require the three explicit TEST-only gates, approved `sk_test_` key
  mode, unique `STRIPE_EXCEPTION_WEBHOOK_SECRET`, Stripe SDK signed
  request verification, restricted review-only writer and no membership
  or course-release actions.
- The source code is multi-file: `index.ts`, `handler.ts` and imports
  `../stripe-premium-webhook/ingest-test-invoice-exception.ts`, which
  itself imports invoice attestation and financial-exception classification.
  **Do not paste only index.ts into the Supabase Dashboard editor**.
  An incorrect partial deployment can fail on unresolved imports.
  Prefer deploying the complete repository tree via a reviewed CLI workflow.
- Safe FIRST deployment: leave
  `STRIPE_EXCEPTION_RECEIVER_ENABLED` and
  `STRIPE_EXCEPTION_INGEST_ENABLED` unset or false. This independent
  endpoint should answer unsigned POST with 503 **before** reading or
  processing a Stripe body; GET should answer 405. Verify those results
  and private ledger count without changing the existing subscription
  destination or creating any Stripe financial events.
- Only after the disabled endpoint passes the runtime preflight should
  a separate Stripe Sandbox event destination, secret, and limited invoice
  event list be considered. No live billing, grants, or user-facing signup.
  Never share Stripe signing secrets, PostgreSQL credentials, or API keys
  via screenshots.

## Stage 54 — Controlled Stripe Sandbox signature-ONLY probe (code, NOT deployed)

Current Stripe Sandbox exception destination was deliberately DISABLED
before this stage. A failed A$9.99 invoice fixture was not generated;
the original invoice is paid and its TEST subscription canceled.
The restricted review ledger contains no incidents.

- Adds `signatureProbeOnly` to the isolated
  `stripe-premium-test-exception-webhook/handler.ts`.
  ONLY after the Stripe SDK has verified the UNMODIFIED raw request body,
  and ONLY for structurally valid TEST-mode invoice exception events,
  the temporary mode returns HTTP 200 with exactly:
  `TEST signed invoice probe verified; no event recorded`.
  This expressly means SIGNATURE TRANSPORT was checked, NOT that an
  invoice is authentic/current, paid, failed or durably reconciled.
  The probe deliberately never retrieves invoices or calls the DB,
  never grants membership, and never changes course release.
- Entrypoint mode flags are MUTUALLY EXCLUSIVE:
  `STRIPE_EXCEPTION_RECEIVER_ENABLED=true` and
  `STRIPE_SHADOW_SYNC_ENABLED=true` are required; exactly ONE of
  `STRIPE_EXCEPTION_INGEST_ENABLED=true` or
  `STRIPE_EXCEPTION_SIGNATURE_PROBE_ENABLED=true` can be active.
  Both true or both false => HTTP 503 (disabled). A real TEST secret,
  dedicated `STRIPE_EXCEPTION_WEBHOOK_SECRET` and Stripe SDK signature
  verification remain mandatory.
- Added `stripe_stage54_signature_probe_test.ts` to Deno CI, including
  signed-fixture success without DB writes, unsigned request rejection,
  disabled mode, bad live/unsupported events, and preservation of the
  normal ingest path.
- **This GitHub change DOES NOT deploy the Supabase function**.
  The owner MUST first set
  `STRIPE_EXCEPTION_INGEST_ENABLED=false` (not true) and confirm it
  in Supabase; the Stripe Sandbox destination MUST stay Disabled
  throughout code rollout. Set
  `STRIPE_EXCEPTION_SIGNATURE_PROBE_ENABLED=true` ONLY for a controlled
  signed delivery test and revert both to false immediately afterward.
- After CI success: locally run `git pull --ff-only` in the clean
  `~/Downloads/viralquiz-deploy` repository, deploy ONLY the isolated
  `stripe-premium-test-exception-webhook` function, and verify disabled/
  signature-error responses before making the destination Active.
  DO NOT use a CLI-generated signing secret in place of the destination's
  dedicated `whsec_`. Never share keys or access tokens.
- While in PROBE mode, a correctly signed, structurally valid TEST
  invoice event receives HTTP 200 but is NOT stored. This must never
  be left running as a normal handler for monetary incidents.
  DO NOT enable live payments, premium access, or any new subscription.
  Do not change the existing subscription destination.

## Stage 55 — Real TEST incident write preflight, no payment side effects

Owner verified the Stage54 signed Stripe Sandbox `invoice.payment_failed`
transport probe returned HTTP 200 with
`TEST signed invoice probe verified; no event recorded`, then
disabled the independent Stripe Exception Destination and switched both
`STRIPE_EXCEPTION_INGEST_ENABLED` and
`STRIPE_EXCEPTION_SIGNATURE_PROBE_ENABLED` to `false`.
Afterward the deployed receiver responded `HTTP 503 TEST exception receiver
disabled`, and private baseline was confirmed as no exception reviews,
two existing subscription receipts, the old subscription `canceled`,
and premium course release OFF.

Stage55 provides **no-write** preparation for a later true DB integration:
- Added `supabase/tests/20261207_stripe_stage55_exception_readonly_baseline.sql`.
  Run this ONLY in the correct Sydney project via Supabase SQL Editor. It
  reads review counts, receipt reconciliation states, the previous TEST
  subscription status and course-release flag. It returns one boolean
  `stage55_baseline_matches` and DOES NOT mutate data.
- Added `tests/stripe_stage55_exception_ownership_negative_test.ts` to CI,
  simulating a signed invoice with no subscription, an unrelated Customer,
  conflicting subscription references and a positive review-only case.
  It verifies ownership rejection before any DB write.
- The Stripe CLI `invoice.payment_failed` fixture from Stage54 is NOT
  an authenticated subscription incident. It created its own TEST invoice.
  A correctly verified signature and matching event type are INSUFFICIENT
  to prove the invoice belongs to an existing approved subscription.
- No new Stripe subscriptions, invoices, payments or refunds were created
  by these GitHub changes. No live Stripe events or Supabase production
  membership grants were activated.
- **NEXT REQUIRED** before a real persistent incident test: isolate a
  disposable Stripe Sandbox subscription/customer that is explicitly
  linked and pre-approved by the private SQL binding, with a genuine
  invoice-failure event and an owner-reviewed post-test rollback/cleanup
  plan. Do not repurpose the existing paid invoice or blindly use an
  unrelated CLI fixture. Do not enable a recurring subscription without
  a cancellation and verification plan. Only after this setup and explicit
  bounded testing may the Exception Destination and ingestion flag be
  briefly re-enabled.

## Stage 56 — Separate disposable Sandbox fixture gate (READ ONLY)

Stage55 SQL was confirmed by the owner with
`stage55_baseline_matches=true`, 0 exception reviews, 2 processed
subscription receipts, 0 pending receipts, original subscription canceled,
and private course release OFF.

**New safety observation:** The Stage44 restricted exception writer
requires an existing trusted TEST Customer mapping and, when an invoice
includes a Subscription ID, a previously reconciled matching subscription.
The Stripe CLI `invoice.payment_failed` demo uses a generated unrelated
invoice. Reusing the original canceled, already-paid A$9.99 subscription or
repointing the fixture to it is prohibited. A synthetic signed event alone
does not establish ownership or a genuine failure.

Added `supabase/tests/20261207_stripe_stage56_isolated_fixture_preflight.sql`.
This is READ ONLY. It reports the current number of TEST customer mappings,
TEST subscriptions, review and receipt counts, and verifies the original
owner's canceled subscription and release state. It deliberately returns
`separate_disposable_fixture_authorized=false`, even if the original
baseline is intact. It grants no approval to create new financial objects.
CI runs `tests/test_stripe_stage56_fixture_preflight.py` to prevent
accidental SQL writes or reuse of the previous subscription.

To prepare an actual separate incident end-to-end test, FIRST design:
1. A dedicated consenting TEST Supabase user and independently verified
   Stripe Customer; no emails or forged webhook metadata as authorization.
2. A separate approved A$9.99/month TEST Price subscription with a
   pre-planned cancellation and no live charges.
3. A verifiable real failed invoice tied to the SAME Customer and Subscription
   (not an unrelated Stripe CLI fixture). Confirm the test Price/currency and
   event provenance using Stripe API before authorizing the writer.
4. A baseline snapshot, single bounded delivery, DB event-ID idempotency,
   and a post-test record-retention/cleanup plan. Preserve real TEST receipts
   as audit evidence; do not run a blanket DELETE to reset counts.
5. Disable the exception destination and BOTH mode flags at completion,
   verify original baseline and premium release OFF.

**Current deployment and flags remain unchanged**. Exception Destination
Disabled; `STRIPE_EXCEPTION_INGEST_ENABLED=false`,
`STRIPE_EXCEPTION_SIGNATURE_PROBE_ENABLED=false`; original subscription
canceled and premium release OFF. NO Stripe event was emitted or subscribed
in this stage, and no Stripe or Supabase DB write occurred.

## Release blockers (all mandatory)
1. Confirm **in writing** with the payment processor that the precise
   adult sexual-health EDUCATIONAL quiz/course content is acceptable.
   A separate A$5 tip payment link is not proof that paid courses are approved.
2. Choose price, currency, subscription period, cancellation/refund terms
   and applicable Australian consumer disclosures. Record approved Stripe
   Product and Price IDs server-side, not browser-submitted prices.
3. Deploy an authenticated, server-side Checkout Session creator that
   independently validates the Supabase user JWT and only accepts an
   allowlisted product/price. Bind the Stripe customer to the authenticated
   user via trusted server-side metadata / a database mapping.
4. Implement and test signed webhooks with event-ID deduplication,
   replay-safety, out-of-order handling, subscription lifecycle,
   payment failures, refunds/disputes, cancellation, and explicit revocation.
   Never unlock content based on a checkout success redirect or client claim.
5. Only trusted server-side code may modify
   `premium_private.memberships` using verified Stripe state.
6. Integrate a real independent age-assurance service appropriate for
   applicable jurisdictions. Do not treat an 18+ checkbox, DOB, email OTP or
   payment card as verification. Keep proof minimized and access restricted.
7. Clinically review all 84 private educational questions, verify sources,
   bilingual translations and required disclaimers. Publish selected modules
   and questions only after approval; do not expose answer keys publicly.
8. Test anonymous, ordinary signed-in, expired, canceled, refunded, unverified,
   both-eligible, repeated webhook and malicious request cases in staging.
   Exercise current-user access and grading, answer leakage and rate limiting.
9. Complete a fresh independent production security review before changing
   `release_control.enabled` and before enabling any paid Checkout.

## Existing and future AI question generation
- Existing free daily AI publishing uses `.github/workflows/daily-ai.yml`;
  keep that running under its existing cost guard.
- Private `.github/workflows/premium-generate.yml` is manual-only and
  presently generates a one-off batch of 96 if the private database contains
  exactly 7 questions per chapter. Its `check` mode performs no API calls.
- DO NOT run its `generate` mode before reconciling the remembered prior
  96 questions against confidential private backups/sources. The latest
  verified preflight showed only 84 *database* records; it cannot prove that
  drafts were not previously saved elsewhere.
- Future recurring premium generator needs append-only batch IDs,
  uniqueness checks against **all** existing private questions, separate
  private unpublished draft state, budget/call limits, provenance, editorial
  approval and an explicit scheduling switch. It should never auto-publish
  or modify billing membership, and should remain off until the payment
  launch prerequisites and editorial process are in place.

References:
- https://stripe.com/au/legal/restricted-businesses
- https://supabase.com/docs/guides/functions/examples/stripe-webhooks
- https://supabase.com/docs/guides/functions/auth
