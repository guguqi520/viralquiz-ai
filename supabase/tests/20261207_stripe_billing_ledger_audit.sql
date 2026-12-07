-- ViralQuiz Premium billing schema audit (READ-ONLY).
-- Must be executed only after the billing ledger migration in Sydney.
-- Never returns personal user IDs, subscription identifiers or payment data.
SELECT
  (SELECT count(*) FROM premium_private.stripe_customers) AS linked_customers,
  (SELECT count(*) FROM premium_private.stripe_subscriptions) AS shadow_subscriptions,
  (SELECT count(*) FROM premium_private.stripe_webhook_receipts) AS webhook_receipts,
  (SELECT count(*) FROM premium_private.stripe_webhook_receipts
     WHERE reconciliation_state = 'pending') AS pending_reconciliation,
  (SELECT enabled FROM premium_private.release_control
     WHERE singleton = true) AS course_release_enabled,
  (SELECT count(*) FROM premium_private.questions) AS existing_private_questions;
-- Expected for new install: 0,0,0,0,false,84 (unless question inventory changed).
-- No billing operation or membership activation is performed by this audit.
