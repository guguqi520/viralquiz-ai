-- ViralQuiz Premium Stage 31: read-only pre-creation audit.
-- Run as the Sydney SQL Editor administrator; do not execute from a browser.
-- This does not create Stripe customers, reserve a slot, or grant paid access.
SELECT
  (SELECT enabled FROM premium_private.release_control
   WHERE singleton=true) AS course_release_enabled,
  (SELECT count(*) FROM premium_private.stripe_test_customer_attempts)
    AS total_test_creation_attempts,
  (SELECT count(*) FROM premium_private.stripe_test_customer_attempts
   WHERE state='pending') AS unresolved_test_attempts,
  (SELECT count(*) FROM premium_private.stripe_customers
   WHERE livemode=false) AS test_customer_mappings,
  (SELECT count(*) FROM premium_private.stripe_customers
   WHERE livemode=true) AS live_customer_mappings,
  pg_catalog.has_function_privilege(
    'vq_stripe_test_worker',
    'premium_private.test_reserve_customer_creation(uuid)','EXECUTE'
  ) AS worker_can_reserve,
  pg_catalog.has_function_privilege(
    'vq_stripe_test_worker',
    'premium_private.test_complete_customer_creation(uuid,text)','EXECUTE'
  ) AS worker_can_complete,
  pg_catalog.has_table_privilege(
    'vq_stripe_test_worker',
    'premium_private.stripe_test_customer_attempts','SELECT'
  ) AS worker_direct_attempt_read;
-- For an untouched TEST setup expect:
-- false, 0, 0, 0, 0, true, true, false.
-- If counts are nonzero, review existing test data before any creation.
-- This aggregate check does NOT prove the absence of a Stripe-side orphan.
