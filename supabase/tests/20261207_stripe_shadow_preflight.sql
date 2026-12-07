-- Stage 37: read-only TEST shadow ledger preflight.
-- Run in Sydney SQL Editor as postgres. Never insert or update rows.
-- Aggregate data only: no Stripe IDs, user identifiers, payment data or secrets.

SELECT
  (SELECT enabled FROM premium_private.release_control WHERE singleton=true)
    AS course_release_enabled,
  (SELECT count(*) FROM premium_private.stripe_customers WHERE livemode=false)
    AS test_customer_mappings,
  (SELECT count(*) FROM premium_private.stripe_test_customer_attempts
    WHERE state='bound') AS bound_test_reservations,
  (SELECT count(*) FROM premium_private.stripe_test_customer_attempts
    WHERE state='pending') AS pending_test_reservations,
  (SELECT count(*) FROM premium_private.stripe_subscriptions WHERE livemode=false)
    AS test_subscription_snapshots,
  (SELECT count(*) FROM premium_private.stripe_webhook_receipts WHERE livemode=false)
    AS test_webhook_receipts,
  (SELECT count(*) FROM premium_private.stripe_webhook_receipts
     WHERE reconciliation_state='pending') AS pending_webhook_receipts,
  pg_catalog.has_function_privilege(
    'vq_stripe_test_worker',
    'premium_private.test_record_snapshot(text,text,timestamptz,text,text,text,timestamptz,boolean)',
    'EXECUTE'
  ) AS test_writer_callable,
  pg_catalog.has_function_privilege(
    'vq_stripe_test_worker',
    'premium_private.record_verified_subscription_snapshot(text,text,timestamptz,boolean,text,text,text,text,timestamptz,boolean)',
    'EXECUTE'
  ) AS generic_writer_callable,
  pg_catalog.has_table_privilege(
    'vq_stripe_test_worker',
    'premium_private.stripe_webhook_receipts', 'INSERT,UPDATE,DELETE,SELECT'
  ) AS direct_receipt_table_access,
  pg_catalog.has_table_privilege(
    'vq_stripe_test_worker',
    'premium_private.stripe_subscriptions', 'INSERT,UPDATE,DELETE,SELECT'
  ) AS direct_subscription_table_access;

-- Before first subscription TEST, expected baseline:
-- course_release_enabled=false, test_customer_mappings=1,
-- bound_test_reservations=1, pending_test_reservations=0,
-- test_subscription_snapshots=0, test_webhook_receipts=0,
-- pending_webhook_receipts=0, test_writer_callable=true,
-- generic_writer_callable=false, direct_receipt_table_access=false,
-- direct_subscription_table_access=false.
-- Stop if any result differs. Do not grant broader privileges.
