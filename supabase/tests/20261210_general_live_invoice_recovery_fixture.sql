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

-- Use the current production invoice-scoped negative-event validator.
-- The 2026-12-10 original fixture intentionally loads an earlier staging
-- contract; using that historical version here would test the wrong behavior.
CREATE OR REPLACE FUNCTION general_billing.stage_live_reconciled_event(p_event_id text, p_event_type text, p_created_at timestamp with time zone, p_user_id uuid, p_customer text, p_plan text, p_price text, p_checkout text, p_subscription text, p_invoice text, p_start timestamp with time zone, p_end timestamp with time zone, p_reason text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 v_hash text; v_existing_hash text; v_object text;
 v_scope_sub text; v_scope_inv text; v_scope_checkout text;
 v_existing general_billing.live_membership_periods%rowtype;
 v_inserted text; v_blocked boolean;
begin
 if current_user <> 'postgres' then raise exception 'Owner only' using errcode='42501'; end if;
 if false is distinct from false
 or (select enabled from general_billing.release_control where singleton=true)
    is distinct from (select enabled from general_content.release_control where singleton=true)
 then raise exception 'Ordinary release gates inconsistent or adult release open' using errcode='42501'; end if;
 if p_event_id is null or p_event_id !~ '^evt_[A-Za-z0-9]+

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

 or p_event_type is null or p_created_at is null or not pg_catalog.isfinite(p_created_at) or p_user_id is null
 or p_customer is null or p_customer !~ '^cus_[A-Za-z0-9]+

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

 or (p_checkout is not null and p_checkout !~ '^cs_live_[A-Za-z0-9]+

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
)
 or (p_subscription is not null and p_subscription !~ '^sub_[A-Za-z0-9]+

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
)
 or (p_invoice is not null and p_invoice !~ '^in_[A-Za-z0-9]+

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
)
 then raise exception 'Invalid normalized evidence' using errcode='22023'; end if;
 -- Serialize staging across customers too, so concurrent mismatched ownership
 -- claims on an as-yet-unseen invoice/subscription cannot both commit.
 perform pg_catalog.pg_advisory_xact_lock(867541,20261210);
 -- Serialize grants and suppressions for the same bound customer.
 perform 1 from general_billing.live_customer_bindings
 where user_id=p_user_id and stripe_customer_id=p_customer
 and stripe_account_id='acct_1Ujciy6Y3OnFo1tH' for update;
 if not found then raise exception 'Unbound owner/customer' using errcode='22023'; end if;
 if p_reason is null then
  if p_plan is null or p_price is null or p_start is null or p_end is null or not pg_catalog.isfinite(p_start) or not pg_catalog.isfinite(p_end) or p_end<=p_start
  or not (
   (p_plan='general_pass_3d' and p_price='price_1Ukjbl6Y3OnFo1tHua6zVpMY'
    and p_event_type in ('checkout.session.completed','checkout.session.async_payment_succeeded')
    and p_checkout is not null and p_subscription is null and p_invoice is null
    and p_end-p_start=interval '72 hours')
   or (p_plan='general_premium_monthly' and p_price='price_1Ukjbn6Y3OnFo1tHtILgD77t'
    and p_event_type='invoice.paid' and p_checkout is null and p_subscription is not null and p_invoice is not null)
   or (p_plan='general_premium_annual' and p_price='price_1Ukjbp6Y3OnFo1tHLn93KS8w'
    and p_event_type='invoice.paid' and p_checkout is null and p_subscription is not null and p_invoice is not null))
  then raise exception 'Paid period shape mismatch' using errcode='22023'; end if;
  perform 1 from general_billing.plan_catalog where plan_id=p_plan and enabled=(select enabled from general_billing.release_control where singleton=true) and grants_adult_access=false and currency='AUD';
  if not found then raise exception 'Disabled ordinary plan required'; end if;
  if p_checkout is not null then
   perform 1 from general_billing.live_checkout_reservations
   where user_id=p_user_id and stripe_customer_id=p_customer and plan_id=p_plan
    and stripe_price_id=p_price and stripe_checkout_id=p_checkout;
   if not found then raise exception 'Unbound checkout reservation'; end if;
  end if;
  v_object=coalesce(p_invoice,p_checkout);
 else
  if p_plan is not null or p_price is not null or p_start is not null or p_end is not null
  then raise exception 'Suppression must not contain paid period'; end if;
  if p_reason in ('refund','dispute') and
     ((p_reason='refund' and p_event_type in ('charge.refunded','refund.created','refund.updated'))
       or (p_reason='dispute' and p_event_type='charge.dispute.created'))
     and num_nonnulls(p_checkout,p_invoice)=1 and p_subscription is null then
    v_scope_inv=p_invoice; v_scope_checkout=p_checkout;
  elsif p_reason='cancellation' and p_event_type='customer.subscription.deleted'
    and p_subscription is not null and p_checkout is null and p_invoice is null then
    v_scope_sub=p_subscription;
  elsif p_reason='failed_renewal' and p_event_type='invoice.payment_failed'
    and p_invoice is not null and p_checkout is null and p_subscription is null then
    v_scope_inv=p_invoice;
  else raise exception 'Unsupported suppression scope/type' using errcode='22023';
  end if;
  v_object=coalesce(v_scope_inv,v_scope_checkout,v_scope_sub);
 end if;
 -- A paid object belongs to exactly one account/customer. Reject a mismatch
 -- even for negative-before-positive delivery; leave reconciliation to the
 -- independently verified provider worker instead of silently poisoning it.
 if exists(select 1 from general_billing.live_membership_periods p
  where ((p_subscription is not null and p.stripe_subscription_id=p_subscription)
      or (p_checkout is not null and p.stripe_checkout_id=p_checkout)
      or (p_invoice is not null and p.stripe_invoice_id=p_invoice))
    and (p.user_id<>p_user_id or p.stripe_customer_id<>p_customer))
 or exists(select 1 from general_billing.live_membership_suppressions s
  where ((p_subscription is not null and s.stripe_subscription_id=p_subscription)
      or (p_checkout is not null and s.stripe_checkout_id=p_checkout)
      or (p_invoice is not null and s.stripe_invoice_id=p_invoice))
    and (s.user_id<>p_user_id or s.stripe_customer_id<>p_customer))
 or (p_checkout is not null and exists(select 1 from general_billing.live_checkout_reservations r
     where r.stripe_checkout_id=p_checkout and (r.user_id<>p_user_id or r.stripe_customer_id<>p_customer)))
 then raise exception 'Provider object ownership conflict' using errcode='23505'; end if;
 v_hash=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
 pg_catalog.jsonb_build_array(p_event_id,p_event_type,extract(epoch from p_created_at),
 p_user_id,p_customer,p_plan,p_price,p_checkout,p_subscription,p_invoice,
 extract(epoch from p_start),extract(epoch from p_end),p_reason)::text,'UTF8')),'hex');
 insert into general_billing.live_webhook_receipts
 (stripe_event_id,event_type,provider_object_id,stripe_created_at,verified_livemode,
 processing_state,subject_user_id,evidence_sha256)
 values(p_event_id,p_event_type,v_object,p_created_at,true,'pending_verification',p_user_id,v_hash)
 on conflict(stripe_event_id) do nothing returning stripe_event_id into v_inserted;
 if v_inserted is null then
  select evidence_sha256 into v_existing_hash from general_billing.live_webhook_receipts
  where stripe_event_id=p_event_id;
  if v_existing_hash is distinct from v_hash then
   raise exception 'Conflicting duplicate event' using errcode='23505';
  end if;
  return 'already_staged';
 end if;
 if p_reason is not null then
  insert into general_billing.live_membership_suppressions
   (stripe_event_id,user_id,stripe_customer_id,stripe_subscription_id,stripe_checkout_id,stripe_invoice_id,suppression_reason)
   values(p_event_id,p_user_id,p_customer,v_scope_sub,v_scope_checkout,v_scope_inv,p_reason);
  return 'suppression_staged';
 end if;
 -- Distinct event IDs may describe the same invoice/session. Reject changed owner,
 -- plan or period. Do not extend the paid interval based on delivery time.
 select * into v_existing from general_billing.live_membership_periods
 where (p_invoice is not null and stripe_invoice_id=p_invoice)
 or (p_checkout is not null and stripe_checkout_id=p_checkout);
 if found then
  if v_existing.user_id is distinct from p_user_id
   or v_existing.stripe_customer_id is distinct from p_customer
   or v_existing.plan_id is distinct from p_plan
   or v_existing.stripe_subscription_id is distinct from p_subscription
   or v_existing.stripe_checkout_id is distinct from p_checkout
   or v_existing.stripe_invoice_id is distinct from p_invoice
   or v_existing.period_start is distinct from p_start
   or v_existing.period_end is distinct from p_end
  then raise exception 'Conflicting paid object' using errcode='23505'; end if;
 else
  insert into general_billing.live_membership_periods
   (user_id,plan_id,stripe_customer_id,stripe_subscription_id,stripe_invoice_id,stripe_checkout_id,period_start,period_end)
   values(p_user_id,p_plan,p_customer,p_subscription,p_invoice,p_checkout,p_start,p_end);
 end if;
 select exists(select 1 from general_billing.live_membership_suppressions s
  where (p_subscription is not null and s.stripe_subscription_id=p_subscription)
  or (p_checkout is not null and s.stripe_checkout_id=p_checkout)
  or (p_invoice is not null and s.stripe_invoice_id=p_invoice)) into v_blocked;
 if v_blocked then return 'period_staged_suppressed'; end if;
 return 'period_staged_no_access';
end
$function$;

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
