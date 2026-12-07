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
