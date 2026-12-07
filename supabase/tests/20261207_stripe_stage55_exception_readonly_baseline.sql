-- ViralQuiz Premium Stage 55: READ-ONLY baseline for real TEST invoice exceptions.
-- Run in Sydney Supabase SQL Editor as administrator.
-- This does NOT change Stripe, customer, subscription, receipt, review or course.
-- Run before enabling any real incident-ingestion test and after it to compare.
-- While the Stripe Exception Destination is Disabled, expected:
-- exception_reviews=0, test_receipts=2, paid_course_release_enabled=false,
-- old_subscription_status='canceled'. Any unexpected result: stop.
WITH expected_owner AS (
  SELECT '59fe4bb4-f8d0-4bc5-9ad5-ef905c2a1354'::uuid AS user_id
),
counters AS (
  SELECT
    (SELECT COUNT(*) FROM premium_private.stripe_test_exception_reviews)
      AS exception_reviews,
    (SELECT COUNT(*) FROM premium_private.stripe_webhook_receipts
     WHERE livemode=false) AS test_receipts,
    (SELECT COUNT(*) FROM premium_private.stripe_webhook_receipts
     WHERE livemode=false AND reconciliation_state='pending')
      AS pending_test_receipts,
    (SELECT COUNT(*) FROM premium_private.stripe_webhook_receipts
     WHERE livemode=false AND reconciliation_state='processed')
      AS processed_test_receipts,
    (SELECT COUNT(*) FROM premium_private.stripe_test_exception_reviews
     WHERE review_state IN ('pending_review','needs_reconciliation'))
      AS unresolved_exception_reviews,
    (SELECT stripe_status
     FROM premium_private.stripe_subscriptions
     WHERE user_id=(SELECT user_id FROM expected_owner) AND livemode=false
     ORDER BY last_reconciled_at DESC LIMIT 1)
      AS old_subscription_status,
    (SELECT enabled FROM premium_private.release_control
     WHERE singleton=true)
      AS paid_course_release_enabled
)
SELECT *,
  (exception_reviews=0
   AND test_receipts=2
   AND pending_test_receipts=0
   AND processed_test_receipts=2
   AND unresolved_exception_reviews=0
   AND old_subscription_status='canceled'
   AND paid_course_release_enabled IS FALSE) AS stage55_baseline_matches
FROM counters;
