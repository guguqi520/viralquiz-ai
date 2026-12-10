\set ON_ERROR_STOP on
-- THIRD test script after disposable staging and subscription-binding fixtures.
-- NEVER run against a production or shared project; synthetic user/Stripe IDs.
DO $guard$
BEGIN
 IF current_database()<>'vq_live_staging_fixture' OR current_user<>'postgres'
 OR (SELECT enabled FROM general_content.release_control WHERE singleton) IS DISTINCT FROM false
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton) IS DISTINCT FROM false
 OR EXISTS (SELECT 1 FROM auth.users)
 OR EXISTS (SELECT 1 FROM general_billing.live_membership_periods)
 THEN RAISE EXCEPTION 'Requires empty disposable local fixture'; END IF;
END $guard$;

-- In the isolated fixture the 2026-12-09 tables were deliberately created
-- with hard FALSE constraints. A separate later verified-fulfillment migration
-- removed them in Sydney; lift them ONLY inside this disposable CI database.
ALTER TABLE general_billing.live_customer_bindings
 DROP CONSTRAINT IF EXISTS live_customer_bindings_provider_verified_check;
ALTER TABLE general_billing.live_checkout_reservations
 DROP CONSTRAINT IF EXISTS live_checkout_reservations_customer_charge_authorized_check;
ALTER TABLE general_billing.live_membership_periods
 DROP CONSTRAINT IF EXISTS live_membership_periods_payment_verified_check,
 DROP CONSTRAINT IF EXISTS live_membership_periods_access_eligible_check;

CREATE TABLE general_billing.live_fulfillment_attestations (
 user_id uuid NOT NULL,
 stripe_customer_id text NOT NULL,
 stripe_event_id text NOT NULL,
 kind text NOT NULL,
 stripe_checkout_id text NULL,
 stripe_subscription_id text NULL,
 stripe_invoice_id text NULL,
 evidence_sha256 text NOT NULL
);
-- The current production binding-protection implementation permits only a
-- separately attested owner-only false -> true authorization transition.
CREATE OR REPLACE FUNCTION general_billing.protect_live_subscription_binding()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if old.stripe_subscription_id is not null then
  if tg_op='DELETE' then raise exception 'Bound subscription cannot be deleted' using errcode='23514';end if;
  if new is distinct from old then
   -- Only permitted state transition after independent order evidence;
   -- all ownership, checkout, price, and subscription fields stay immutable.
   if not (old.customer_charge_authorized=false
     and new.customer_charge_authorized=true
     and old.user_id is not distinct from new.user_id
     and old.stripe_customer_id is not distinct from new.stripe_customer_id
     and old.stripe_checkout_id is not distinct from new.stripe_checkout_id
     and old.stripe_subscription_id is not distinct from new.stripe_subscription_id
     and old.plan_id is not distinct from new.plan_id
     and old.stripe_price_id is not distinct from new.stripe_price_id
     and old.reservation_id is not distinct from new.reservation_id
     and old.created_at is not distinct from new.created_at
     and old.reservation_state is not distinct from new.reservation_state
     and old.adult_access is not distinct from new.adult_access
     and old.binding_event_id is not distinct from new.binding_event_id
     and old.binding_event_created_at is not distinct from new.binding_event_created_at
     and current_user='postgres'
     and exists (select 1 from general_billing.live_fulfillment_attestations a
       where a.kind='order_authorized' and a.user_id=old.user_id
       and a.stripe_customer_id=old.stripe_customer_id
       and a.stripe_checkout_id=old.stripe_checkout_id))
   then raise exception 'Bound subscription immutable except evidenced authorization' using errcode='23514';end if;
  end if;
 end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end $function$;

\ir ../migrations/20261210_general_live_failed_invoice_recovery_v1.sql

CREATE TRIGGER live_verified_customer_guard
 BEFORE UPDATE ON general_billing.live_customer_bindings
 FOR EACH ROW EXECUTE FUNCTION general_billing.guard_live_verification_transition();
CREATE TRIGGER live_authorized_checkout_guard
 BEFORE UPDATE ON general_billing.live_checkout_reservations
 FOR EACH ROW EXECUTE FUNCTION general_billing.guard_live_verification_transition();
CREATE TRIGGER live_paid_period_guard
 BEFORE UPDATE ON general_billing.live_membership_periods
 FOR EACH ROW EXECUTE FUNCTION general_billing.guard_live_verification_transition();

BEGIN;
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000001');
INSERT INTO general_billing.live_customer_bindings(user_id,stripe_customer_id)
 VALUES ('00000000-0000-4000-8000-000000000001','cus_RecoveryFixture');
INSERT INTO general_billing.live_checkout_reservations
 (user_id,plan_id,stripe_customer_id,stripe_price_id,stripe_checkout_id,created_at)
 VALUES ('00000000-0000-4000-8000-000000000001',
 'general_premium_monthly','cus_RecoveryFixture',
 'price_1Ukjbn6Y3OnFo1tHtILgD77t','cs_live_RecoveryFixture',now()-interval '1 hour');

DO $scenario$
DECLARE
  v_user uuid:='00000000-0000-4000-8000-000000000001';
  v_at timestamptz:=now()-interval '1 minute';
  v_start timestamptz:=now()-interval '5 minutes';
  v_end timestamptz:=now()+interval '1 month';
  v_period uuid;
  v_hash text;
  v_result text;
BEGIN
  v_result:=general_billing.stage_live_subscription_binding(
   'evt_OriginalBind',v_at,v_user,'cus_RecoveryFixture',
   'general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',
   'cs_live_RecoveryFixture','sub_RecoveryFixture');
  IF v_result<>'binding_staged_no_access' THEN RAISE EXCEPTION 'Subscription binding failed'; END IF;

  v_result:=general_billing.stage_live_reconciled_event(
   'evt_FailedRenewal','invoice.payment_failed',v_at,v_user,
   'cus_RecoveryFixture',null,null,null,null,'in_RecoveryFixture',null,null,
   'failed_renewal');
  IF v_result<>'suppression_staged' THEN RAISE EXCEPTION 'Failure event missing'; END IF;

  v_result:=general_billing.stage_live_reconciled_event(
   'evt_RecoveredPaid','invoice.paid',v_at,v_user,'cus_RecoveryFixture',
   'general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',null,
   'sub_RecoveryFixture','in_RecoveryFixture',v_start,v_end,null);
  IF v_result<>'period_staged_suppressed' THEN RAISE EXCEPTION 'Early paid invoice must stage suppressed'; END IF;
  SELECT evidence_sha256 INTO v_hash
  FROM general_billing.live_webhook_receipts
  WHERE stripe_event_id='evt_RecoveredPaid';
  IF v_hash IS NULL THEN RAISE EXCEPTION 'Missing paid event evidence'; END IF;

  INSERT INTO general_billing.live_fulfillment_attestations
  (user_id,stripe_customer_id,stripe_event_id,kind,
   stripe_checkout_id,stripe_subscription_id,stripe_invoice_id,evidence_sha256)
  VALUES
  (v_user,'cus_RecoveryFixture','evt_RecoveredPaid','customer_verified',null,null,null,v_hash),
  (v_user,'cus_RecoveryFixture','evt_RecoveredPaid','order_authorized','cs_live_RecoveryFixture','sub_RecoveryFixture',null,v_hash),
  (v_user,'cus_RecoveryFixture','evt_RecoveredPaid','paid',null,'sub_RecoveryFixture','in_RecoveryFixture',v_hash);

  SELECT id INTO v_period FROM general_billing.live_membership_periods
  WHERE stripe_invoice_id='in_RecoveryFixture';
  IF v_period IS NULL THEN RAISE EXCEPTION 'Paid period not staged'; END IF;

  v_result:=general_billing.finalize_attested_paid_period_v1('evt_RecoveredPaid',v_period);
  IF v_result<>'paid_period_attested_and_activated_release_still_closed'
  THEN RAISE EXCEPTION 'Recovered payment was not fulfilled'; END IF;
  IF (SELECT count(*) FROM general_billing.live_failed_invoice_recoveries)<>1
     OR (SELECT count(*) FROM general_billing.live_membership_suppressions)<>1
     OR NOT EXISTS (
       SELECT 1 FROM general_billing.live_failed_invoice_recoveries r
       WHERE r.stripe_failed_event_id='evt_FailedRenewal'
         AND r.stripe_paid_event_id='evt_RecoveredPaid'
         AND r.stripe_invoice_id='in_RecoveryFixture'
         AND r.user_id=v_user
     ) THEN RAISE EXCEPTION 'Failure history/recovery link incomplete'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM general_billing.live_membership_periods
    WHERE id=v_period AND payment_verified=true AND access_eligible=true
  ) THEN RAISE EXCEPTION 'Recovered paid period not attested'; END IF;

  v_result:=general_billing.finalize_attested_paid_period_v1('evt_RecoveredPaid',v_period);
  IF v_result<>'paid_period_attested_and_activated_release_still_closed'
     OR (SELECT count(*) FROM general_billing.live_failed_invoice_recoveries)<>1
  THEN RAISE EXCEPTION 'Idempotent replay of recovery failed'; END IF;

  -- Never confuse a recovered failure with refund or cancelled subscription.
  IF general_billing.live_general_entitlement_check_v1(v_user)
  THEN RAISE EXCEPTION 'Closed production gates leaked member access'; END IF;
END $scenario$;

-- Flip both release flags only INSIDE the rollback-protected local fixture.
UPDATE general_content.release_control SET enabled=true WHERE singleton;
UPDATE general_billing.release_control SET enabled=true WHERE singleton;
UPDATE general_billing.plan_catalog SET enabled=true WHERE plan_id='general_premium_monthly';
DO $released$
BEGIN
 IF general_billing.live_general_entitlement_check_v1('00000000-0000-4000-8000-000000000001')
   IS DISTINCT FROM true THEN RAISE EXCEPTION 'Verified recovery did not restore exact invoice'; END IF;
END $released$;
UPDATE general_content.release_control SET enabled=false WHERE singleton;
UPDATE general_billing.release_control SET enabled=false WHERE singleton;
UPDATE general_billing.plan_catalog SET enabled=false WHERE plan_id='general_premium_monthly';

SELECT general_billing.stage_live_reconciled_event(
 'evt_RefundAfterRecovery','charge.refunded',now()-interval '1 minute',
 '00000000-0000-4000-8000-000000000001','cus_RecoveryFixture',
 null,null,null,null,'in_RecoveryFixture',null,null,'refund'
) AS refund_suppression;
UPDATE general_content.release_control SET enabled=true WHERE singleton;
UPDATE general_billing.release_control SET enabled=true WHERE singleton;
UPDATE general_billing.plan_catalog SET enabled=true WHERE plan_id='general_premium_monthly';
DO $refund$
BEGIN
 IF general_billing.live_general_entitlement_check_v1('00000000-0000-4000-8000-000000000001')
 THEN RAISE EXCEPTION 'Refund failed to revoke recovered invoice'; END IF;
 IF (SELECT count(*) FROM general_billing.live_membership_suppressions)<>2
 THEN RAISE EXCEPTION 'Refund or original failure history lost'; END IF;
END $refund$;

-- The newly recorded recovery must remain immutable even to DB owner.
DO $immutable$
BEGIN
 BEGIN
  UPDATE general_billing.live_failed_invoice_recoveries
  SET stripe_invoice_id='in_Changed' WHERE stripe_failed_event_id='evt_FailedRenewal';
  RAISE EXCEPTION 'Recovered evidence unexpectedly editable';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $immutable$;

ROLLBACK;
DO $empty$
BEGIN
 IF EXISTS(SELECT 1 FROM general_billing.live_membership_periods)
 OR EXISTS(SELECT 1 FROM general_billing.live_membership_suppressions)
 OR EXISTS(SELECT 1 FROM general_billing.live_failed_invoice_recoveries)
 OR (SELECT enabled FROM general_content.release_control WHERE singleton) IS DISTINCT FROM false
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton) IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'Disposable recovery test did not roll back'; END IF;
END $empty$;
SELECT 'PASS: same-invoice paid recovery, unchanged failure history, refund still revokes, idempotent, private, rollback' AS result;
