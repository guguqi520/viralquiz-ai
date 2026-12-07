# ViralQuiz Premium — Fast-track completion checklist

This replaces repeated tiny phase check-ins. Status: 2026-12-07,
based on verified screenshots, repo code, and Stripe Sandbox evidence.
**Not a production payment launch authorization.**

## Already proven — do not repeat
- Public GitHub Pages deployment and automatic build checks are operational.
- AUD 9.99/month approved TEST price; one Sandbox paid test invoice.
- Existing TEST Customer is bound to verified Supabase user via private SQL.
- TEST subscription creation and cancellation webhooks delivered HTTP 200.
- Receipt deduplication tested, private DB snapshot changed to `canceled`.
- Separate exception destination signed Stripe TEST `invoice.payment_failed`
  successfully in signature-only mode; no financial object ownership was
  asserted or persisted by that probe.
- After test: exception destination Disabled, both ingestion and probe flags
  false, test exception ledger empty, old subscription canceled, release off.

## One consolidated Sandbox financial incident test (optional before MVP)
1. Record current read-only counters from
   `supabase/tests/20261207_stripe_stage55_exception_readonly_baseline.sql`.
2. Use a **NEW Sandbox subscription** at the approved TEST price, linked to
   an independently VERIFIED pre-bound customer. An existing trusted TEST
   Customer may be reused **only if** the test does not alter the old
   subscription/invoice or customer-wide live settings. A second Supabase
   user/customer is not inherently required by SQL; separate mapping is
   preferable for full isolation.
3. Establish a genuine failed invoice linked to that same subscription
   using a supported Stripe test-card/test-clock flow. Never use unrelated
   CLI fixture events as ownership proof. The previous paid invoice remains
   unchanged.
4. Verify the new subscription's TEST customer, price, status and invoice
   parent.subscription_details.subscription from fresh Stripe API queries.
5. Temporarily enable ONLY the exception ingestion flag + Stripe Sandbox
   destination; keep signature-only probe false and live payments blocked.
   Deliver ONE signed event, inspect Stripe HTTP status and atomic
   `pending_review` receipt. Resend the SAME event once to confirm
   deduplication. On error STOP, disable the destination before troubleshooting.
6. Immediately disable destination and both exception flags. Cancel any
   temporary subscriptions, confirm no pending renewals. Retain accurate
   TEST incident receipts as audit data (do not blanket-delete).
   Verify private course release is still false and the original paid
   test subscription still canceled.

**Do not execute the six-step test automatically.** Sandbox actions still
require reviewing the invoice/customer/subscription relationship and
guarding against unexpected billing webhooks.

## Minimum viable paid product — separate from incident test
- Backend authenticated paid entitlements: NOT FINISHED. Current Stripe
  shadow ledger alone deliberately does not grant `memberships`.
- Reliable revocation, failed payment handling, dispute/refund handling:
  NOT FINISHED for production.
- Premium question inventory: 84 unpublished private questions in known DB.
  Older draft count 96 has not been reconciled; do not assume duplicates safe.
  OpenAI private generator exists in manual-only guarded mode, not daily auto.
- Adult/private course release remains OFF; independent age assurance,
  editorial review and payment-processor acceptance remain prerequisites
  before offering the sensitive content behind paid access.

## Prioritize to finish in fewer interactions
1. Stop repeating already passed signature, CLI installation, customer
   binding, cancellation, and roll-back demonstrations.
2. Finish one customer/server entitlement path and its paid/canceled
   regression suite in **TEST only**; never unlock based on redirect.
3. Build premium AI draft deduplication + preview workflow, with human
   approval and budget guard; keep content unpublished.
4. Run one combined test matrix covering payment/no-payment,
   canceled/failed, wrong account, underage/unverified, retries,
   rate limit and private answer leakage.
5. Obtain needed processor/content/age approvals and complete independent
   security review **before live launch**.

## Configuration to preserve right now
- Stripe Exception Destination: Disabled
- `STRIPE_EXCEPTION_INGEST_ENABLED=false`
- `STRIPE_EXCEPTION_SIGNATURE_PROBE_ENABLED=false`
- `PREMIUM_TEST_CHECKOUT_ENABLED`: off
- `premium_private.release_control.enabled=false`
- Do not reuse the old paid invoice as a payment-failed fixture.

## Accelerated implementation — membership + draft deduplication

- A previously overlooked preview mismatch was found: the old
  `public.member_access_status()` computed `premium_access_allowed`
  from legacy membership + age fields without considering the global
  `release_control`. Added an **installation-only** hardening migration
  `supabase/migrations/20261207_member_access_fail_closed_v2.sql`.
  The revised read-only RPC includes `course_release_enabled` and
  `test_subscription_active` as informational fields, but deliberately
  keeps `premium_access_allowed=false` until a separately verified,
  production-ready entitlement system and release decision are in place.
  It grants no access, updates no membership or age records and publishes
  no content. Apply only after reviewing it in the Sydney SQL Editor.
- Added `tests/test_member_access_fail_closed_v2.py` to CI.
- The existing manual-only private AI generator now audits ALL 84
  existing English question stems across modules for malformed or
  near-duplicate questions **before** any paid OpenAI API call.
  It does not send prompts in preflight `check` mode, schedule automatic
  generation, or publish generated questions. Added history tests.
- Remaining blockers: verified server-side billing entitlements, production
  cancellation/refund/chargeback policy, age assurance, content review,
  and payment-provider acceptability. No activation of live payments.


## Combined implementation batch — TEST entitlement matrix + atomic drafts

- Added `supabase/functions/stripe-premium-webhook/test-entitlement-policy.ts`
  and `tests/stripe_test_entitlement_policy_test.ts`.
  These classify a trusted TEST subscription as Stripe-billing eligible
  only if mode, customer, price, active status, future expiration and
  absence of pending refund or dispute all match. They NEVER grant
  a membership or expose answers. The logic is a pure TEST-only model,
  not a deployed webhook entitlement authorizer.
- Hardened the existing `premium_generate.py` import transaction:
  after generating candidate drafts (which remains manual and costs API
  usage if explicitly invoked), the writer locks private questions and
  rereads the FULL original inventory. If stems or counts differ from
  the originally reviewed 84-question snapshot, the transaction aborts.
  Count-only checks would not detect an edited/replaced question.
- Added regression tests and wired the TEST entitlement cases into
  GitHub CI. No generation run, DB migration, Secrets modification,
  scheduled release, course unlock or real Stripe payment occurred.
- Still required before live billing: independently verified payment
  entitlement processing and revocation, refund/dispute reconciliation,
  provider approval, age assurance, editorial review and security review.

## Private AI staging release (current development batch)

- Added `supabase/migrations/20261207_private_ai_review_drafts.sql`:
  an admin-only `premium_private.question_drafts` table, with strict RLS,
  explicit denials to browser roles/service_role/test billing worker, and
  mandatory `pending_review` or timestamped review statuses.
  This migration is NOT automatically installed; run it only in the
  authorized Sydney Supabase SQL Editor while course release stays OFF.
- Changed the existing manual-only `premium_generate.py` to check for this
  table BEFORE any paid OpenAI request, and write the batch of 96 drafts
  ONLY to `premium_private.question_drafts` inside a locked DB transaction.
  It no longer inserts generated records into
  `premium_private.questions`. The pre-existing 84 questions stay untouched.
- If 96 draft records already exist, the workflow exits without calling
  OpenAI. Any other nonempty count fails closed rather than generating more.
  Question/answer text and unpublished draft details are never placed in
  GitHub logs or public static site files.
- Added static and Python regression checks to GitHub Pages CI.
- The generator is still **manual** (`check` or guarded paid `generate`);
  there is no daily private AI scheduling, publication approval UI,
  billing entitlement activation or age-verification bypass.
- Separate clinical/source/translation review and an independently approved
  publication process are still mandatory. Do not run the paid generation
  mode until the migration is installed and a deliberate content-cost decision
  is made.

## Private admin AI draft inspection + manual review gate

- Admin-only read-only preview:
  `supabase/tests/20261207_private_ai_draft_admin_preview.sql`.
  Displays module/status counts, then at most 12 private question stems and
  source links. Run ONLY in trusted Sydney SQL Editor. Do not capture or
  publish answer-bearing/private question content.
- Optional admin-only installation:
  `supabase/migrations/20261207_private_ai_admin_review_gate.sql`.
  Defines `premium_private.admin_review_question_draft(uuid,text)`,
  accessible only to trusted DB owner and with release OFF.
  A deliberate decision is `approved` or `rejected`, and applies only
  once from `pending_review`. The function DOES NOT publish, copy
  questions into premium_private.questions, grant access or release courses.
- No new browser RPC or customer-facing admin panel exists. Audit test
  `tests/test_private_ai_admin_review.py` is in CI.
- First, run the private generator **check** mode via existing manual GitHub
  workflow and confirm readiness; generating actual 96 AI drafts is an
  explicitly cost-bearing separate action requiring an exact confirmation.
- Do not run any approval SQL without expert source/translation review.
