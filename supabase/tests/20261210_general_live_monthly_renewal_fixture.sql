\set ON_ERROR_STOP on
-- FIFTH isolated CI scenario: actual production subscription fulfillment
-- across first and second monthly invoices. NEVER run on a shared database.
DO $guard$
BEGIN
 IF current_database()<>'vq_live_staging_fixture' OR current_user<>'postgres'
 OR EXISTS (SELECT 1 FROM auth.users)
 OR EXISTS (SELECT 1 FROM general_billing.live_membership_periods)
 OR EXISTS (SELECT 1 FROM general_billing.live_webhook_receipts)
 OR (SELECT enabled FROM general_content.release_control WHERE singleton) IS DISTINCT FROM false
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton) IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'Disposable monthly fixture only'; END IF;
END $guard$;

BEGIN;
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000005');
INSERT INTO general_billing.live_customer_bindings(user_id,stripe_customer_id)
 VALUES ('00000000-0000-4000-8000-000000000005','cus_MonthlyCycle');
INSERT INTO general_billing.live_checkout_reservations
 (user_id,plan_id,stripe_customer_id,stripe_price_id,stripe_checkout_id,created_at)
 VALUES ('00000000-0000-4000-8000-000000000005','general_premium_monthly',
 'cus_MonthlyCycle','price_1Ukjbn6Y3OnFo1tHtILgD77t',
 'cs_live_MonthlyCycle',statement_timestamp()-interval '26 days');

DO $monthly$
DECLARE
  u uuid:='00000000-0000-4000-8000-000000000005';
  first_start timestamptz:=statement_timestamp()-interval '25 days';
  first_end timestamptz;
  second_end timestamptz;
  paid_time timestamptz:=statement_timestamp()-interval '1 minute';
  r jsonb;
  periods integer;
BEGIN
 first_end:=first_start+interval '1 month';
 second_end:=first_end+interval '1 month';
 -- First invoice was independently verified by Stripe Webhook before call.
 r:=public.vq_live_fulfill_subscription_v1(
  'evt_MonthlyInitial',paid_time,u,'cus_MonthlyCycle',
  'cs_live_MonthlyCycle','sub_MonthlyCycle','in_MonthlyInitial',
  'general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',
  first_start,first_end);
 IF r->>'fulfilled' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Initial monthly fulfillment failed %',r; END IF;
 -- Renewal is a NEW paid invoice for the SAME immutable subscription,
 -- same customer and Checkout; never create another subscription binding.
 r:=public.vq_live_fulfill_subscription_v1(
  'evt_MonthlyRenewal',paid_time,u,'cus_MonthlyCycle',
  'cs_live_MonthlyCycle','sub_MonthlyCycle','in_MonthlyRenewal',
  'general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',
  first_end,second_end);
 IF r->>'fulfilled' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Renewal invoice fulfillment failed %',r; END IF;
 -- Duplicate signed renewal event is idempotent at every ledger layer.
 r:=public.vq_live_fulfill_subscription_v1(
  'evt_MonthlyRenewal',paid_time,u,'cus_MonthlyCycle',
  'cs_live_MonthlyCycle','sub_MonthlyCycle','in_MonthlyRenewal',
  'general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',
  first_end,second_end);
 IF r->>'fulfilled' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Monthly renewal replay not idempotent %',r; END IF;
 SELECT count(*) INTO periods
 FROM general_billing.live_membership_periods
 WHERE user_id=u AND stripe_subscription_id='sub_MonthlyCycle'
 AND payment_verified AND access_eligible;
 IF periods<>2 THEN RAISE EXCEPTION 'Initial and renewed period count invalid %',periods; END IF;
 IF (SELECT count(*) FROM general_billing.live_webhook_receipts
     WHERE processing_state='verified')<>2
 THEN RAISE EXCEPTION 'Renewal receipts not exactly two'; END IF;
 IF (SELECT count(*) FROM general_billing.live_fulfillment_attestations
     WHERE kind='paid')<>2
 THEN RAISE EXCEPTION 'Renewal paid attestations duplicated'; END IF;
 IF (SELECT count(*) FROM general_billing.live_checkout_reservations
     WHERE user_id=u AND stripe_subscription_id='sub_MonthlyCycle')<>1
 THEN RAISE EXCEPTION 'Monthly renewal changed original subscription binding'; END IF;
 IF NOT EXISTS(
   SELECT 1 FROM general_billing.live_membership_periods a
   JOIN general_billing.live_membership_periods b
     ON b.stripe_subscription_id=a.stripe_subscription_id
   WHERE a.stripe_invoice_id='in_MonthlyInitial'
    AND b.stripe_invoice_id='in_MonthlyRenewal'
    AND a.period_end=b.period_start
    AND b.period_start>statement_timestamp()
    AND b.period_end>b.period_start
 ) THEN RAISE EXCEPTION 'Renewal period is not contiguous or leaks early'; END IF;
 IF general_billing.live_general_entitlement_check_v1(u)
 THEN RAISE EXCEPTION 'Closed release granted monthly content'; END IF;
END $monthly$;

-- Toggle entitlement only in the rollback-protected disposable transaction.
UPDATE general_content.release_control SET enabled=true WHERE singleton;
UPDATE general_billing.release_control SET enabled=true WHERE singleton;
UPDATE general_billing.plan_catalog SET enabled=true
 WHERE plan_id='general_premium_monthly';
DO $active$
BEGIN
 IF general_billing.live_general_entitlement_check_v1('00000000-0000-4000-8000-000000000005') IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'Initial paid monthly entitlement missing'; END IF;
END $active$;

-- Refund JUST the initial invoice, not the entire subscription. The paid
-- upcoming renewal remains individually verified and un-suppressed.
UPDATE general_content.release_control SET enabled=false WHERE singleton;
UPDATE general_billing.release_control SET enabled=false WHERE singleton;
UPDATE general_billing.plan_catalog SET enabled=false
 WHERE plan_id='general_premium_monthly';
SELECT general_billing.stage_live_reconciled_event(
 'evt_MonthlyInitialRefund','charge.refunded',statement_timestamp()-interval '10 seconds',
 '00000000-0000-4000-8000-000000000005','cus_MonthlyCycle',
 NULL,NULL,NULL,NULL,'in_MonthlyInitial',NULL,NULL,'refund');
DO $scoped$
BEGIN
 IF (SELECT count(*) FROM general_billing.live_membership_suppressions
     WHERE stripe_invoice_id='in_MonthlyInitial')<>1
 OR (SELECT count(*) FROM general_billing.live_membership_suppressions
     WHERE stripe_invoice_id='in_MonthlyRenewal')<>0
 OR NOT EXISTS(
   SELECT 1 FROM general_billing.live_membership_periods
    WHERE stripe_invoice_id='in_MonthlyRenewal'
      AND payment_verified=true AND access_eligible=true)
 THEN RAISE EXCEPTION 'Initial refund poisoned upcoming paid renewal'; END IF;
END $scoped$;
UPDATE general_content.release_control SET enabled=true WHERE singleton;
UPDATE general_billing.release_control SET enabled=true WHERE singleton;
UPDATE general_billing.plan_catalog SET enabled=true
 WHERE plan_id='general_premium_monthly';
DO $refund$
BEGIN
 IF general_billing.live_general_entitlement_check_v1('00000000-0000-4000-8000-000000000005')
 THEN RAISE EXCEPTION 'Refunded current invoice still has Premium access'; END IF;
END $refund$;
ROLLBACK;
DO $post$
BEGIN
 IF EXISTS (SELECT 1 FROM auth.users)
 OR EXISTS (SELECT 1 FROM general_billing.live_membership_periods)
 OR EXISTS (SELECT 1 FROM general_billing.live_webhook_receipts)
 OR EXISTS (SELECT 1 FROM general_billing.live_membership_suppressions)
 OR (SELECT enabled FROM general_content.release_control WHERE singleton) IS DISTINCT FROM false
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton) IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'Monthly fixture rollback failed'; END IF;
END $post$;
SELECT 'PASS: real monthly first/renewal SQL, replay, contiguous periods, invoice-scoped refund, closed gates and rollback' AS result;
