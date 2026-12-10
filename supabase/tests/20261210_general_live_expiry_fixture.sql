\set ON_ERROR_STOP on
-- SIXTH isolated CI fixture: future/expired Premium must NEVER be enabled
-- by a Stripe-signed event delivered late. Does not call Stripe.
DO $guard$
BEGIN
 IF current_database()<>'vq_live_staging_fixture' OR current_user<>'postgres'
 OR EXISTS (SELECT 1 FROM auth.users)
 OR EXISTS (SELECT 1 FROM general_billing.live_membership_periods)
 OR EXISTS (SELECT 1 FROM general_billing.live_webhook_receipts)
 OR (SELECT enabled FROM general_content.release_control WHERE singleton) IS DISTINCT FROM false
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton) IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'Disposable expiry fixture only'; END IF;
END $guard$;
BEGIN;
INSERT INTO auth.users(id) VALUES
 ('00000000-0000-4000-8000-000000000006'),
 ('00000000-0000-4000-8000-000000000007');
INSERT INTO general_billing.live_customer_bindings(user_id,stripe_customer_id) VALUES
 ('00000000-0000-4000-8000-000000000006','cus_ExpiredMonthly'),
 ('00000000-0000-4000-8000-000000000007','cus_ExpiredPass');
INSERT INTO general_billing.live_checkout_reservations
 (user_id,plan_id,stripe_customer_id,stripe_price_id,stripe_checkout_id,created_at) VALUES
 ('00000000-0000-4000-8000-000000000006','general_premium_monthly',
 'cus_ExpiredMonthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',
 'cs_live_ExpiredMonthly',statement_timestamp()-interval '100 days'),
 ('00000000-0000-4000-8000-000000000007','general_pass_3d',
 'cus_ExpiredPass','price_1Ukjbl6Y3OnFo1tHua6zVpMY',
 'cs_live_ExpiredPass',statement_timestamp()-interval '6 days');
DO $test$
DECLARE
 u_month uuid:='00000000-0000-4000-8000-000000000006';
 u_pass uuid:='00000000-0000-4000-8000-000000000007';
 now_event timestamptz:=statement_timestamp()-interval '1 minute';
 start_month timestamptz:=statement_timestamp()-interval '90 days';
begin
 -- The *real* finalizer must reject an already expired monthly period.
 -- All receipt, binding, period and attestation writes roll back atomically.
 BEGIN
  PERFORM public.vq_live_fulfill_subscription_v1(
   'evt_ExpiredMonthly',now_event,u_month,'cus_ExpiredMonthly',
   'cs_live_ExpiredMonthly','sub_ExpiredMonthly','in_ExpiredMonthly',
   'general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',
   start_month,start_month+interval '1 month');
  RAISE EXCEPTION 'Expired monthly invoice incorrectly granted';
 EXCEPTION WHEN invalid_parameter_value THEN
  IF SQLERRM<>'Missing or expired ordinary paid period' THEN RAISE; END IF;
 END;
 IF EXISTS(SELECT 1 FROM general_billing.live_checkout_reservations
     WHERE stripe_subscription_id='sub_ExpiredMonthly')
 OR EXISTS(SELECT 1 FROM general_billing.live_webhook_receipts
     WHERE stripe_event_id='evt_ExpiredMonthly')
 OR EXISTS(SELECT 1 FROM general_billing.live_membership_periods
     WHERE stripe_invoice_id='in_ExpiredMonthly')
 THEN RAISE EXCEPTION 'Expired monthly left partial payment writes'; END IF;

 -- The 3-day pass is measured from paid confirmation and must fail
 -- when its confirmed paid event was already 6 days ago.
 BEGIN
  PERFORM public.vq_live_fulfill_3day_v2(
   'evt_ExpiredPass',now_event,u_pass,'cus_ExpiredPass',
   'cs_live_ExpiredPass',statement_timestamp()-interval '6 days',
   'checkout.session.completed');
  RAISE EXCEPTION 'Expired 3-day pass incorrectly granted';
 EXCEPTION WHEN invalid_parameter_value THEN
  IF SQLERRM<>'Missing or expired ordinary paid period' THEN RAISE; END IF;
 END;
 IF EXISTS(SELECT 1 FROM general_billing.live_webhook_receipts
     WHERE stripe_event_id='evt_ExpiredPass')
 OR EXISTS(SELECT 1 FROM general_billing.live_membership_periods
     WHERE stripe_checkout_id='cs_live_ExpiredPass')
 THEN RAISE EXCEPTION 'Expired pass left partial payment writes'; END IF;
END $test$;
ROLLBACK;
DO $post$
BEGIN
 IF EXISTS(SELECT 1 FROM auth.users)
 OR EXISTS(SELECT 1 FROM general_billing.live_membership_periods)
 OR EXISTS(SELECT 1 FROM general_billing.live_webhook_receipts)
 OR (SELECT enabled FROM general_content.release_control WHERE singleton) IS DISTINCT FROM false
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton) IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'Expiry test did not roll back'; END IF;
END $post$;
SELECT 'PASS: expired monthly and expired three-day period denied atomically; no release' AS result;
