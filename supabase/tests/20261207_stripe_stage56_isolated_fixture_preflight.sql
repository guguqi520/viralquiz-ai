-- ViralQuiz Premium Stage 56: READ-ONLY isolated TEST fixture readiness.
-- Sydney project ONLY. No invoices/subscriptions/customers are created,
-- no secrets accessed, no grants/release toggles, no deletions.
-- Run with the Stripe Exception Destination DISABLED and both
-- STRIPE_EXCEPTION_INGEST_ENABLED=false,
-- STRIPE_EXCEPTION_SIGNATURE_PROBE_ENABLED=false.
--
-- IMPORTANT: existing paid A$9.99 invoice and canceled subscription
-- must NOT be reused as a failed-invoice test fixture.
WITH context AS (
 SELECT
  '59fe4bb4-f8d0-4bc5-9ad5-ef905c2a1354'::uuid AS original_user_id,
  'sub_1Ujzum6Y3OnFo1tHPkrZ7c82'::text AS original_subscription_id
), checks AS (
 SELECT
  (SELECT count(*) FROM premium_private.stripe_customers
   WHERE livemode=false) AS existing_test_customer_mappings,
  (SELECT count(*) FROM premium_private.stripe_subscriptions
   WHERE livemode=false) AS existing_test_subscriptions,
  (SELECT count(*) FROM premium_private.stripe_test_exception_reviews)
   AS exception_reviews,
  (SELECT count(*) FROM premium_private.stripe_webhook_receipts
   WHERE livemode=false) AS test_receipts,
  (SELECT count(*) FROM premium_private.stripe_webhook_receipts
   WHERE livemode=false AND reconciliation_state='pending')
   AS pending_test_receipts,
  (SELECT count(*) FROM premium_private.stripe_customers
   WHERE livemode=false AND user_id=(SELECT original_user_id FROM context))
   AS original_customer_mapping_count,
  (SELECT count(*) FROM premium_private.stripe_subscriptions
   WHERE livemode=false
     AND stripe_subscription_id=(SELECT original_subscription_id FROM context)
     AND user_id=(SELECT original_user_id FROM context)
     AND stripe_status='canceled')
   AS original_canceled_subscription_count,
  (SELECT enabled FROM premium_private.release_control
   WHERE singleton=true) AS premium_course_release
)
SELECT *,
 (exception_reviews=0
  AND test_receipts=2
  AND pending_test_receipts=0
  AND original_customer_mapping_count=1
  AND original_canceled_subscription_count=1
  AND premium_course_release IS FALSE)
  AS original_baseline_intact,
 -- A separate disposable fixture needs a different approved, trusted,
 -- server-side Customer-to-user mapping AND its own subscription snapshot.
 -- Merely seeing extra records is NOT evidence of sufficient ownership.
 FALSE AS separate_disposable_fixture_authorized
FROM checks;
-- Expected original_baseline_intact=true,
-- separate_disposable_fixture_authorized=false.
-- Do not change FALSE to TRUE by hand. Future approval requires independent
-- customer verification, new user consent, real TEST subscription, cleanup plan.
