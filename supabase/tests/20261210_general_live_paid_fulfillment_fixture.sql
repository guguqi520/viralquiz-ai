\set ON_ERROR_STOP on
-- FOURTH disposable CI fixture ONLY: invoke the actual currently deployed
-- subscription and one-time-pass SQL fulfillers using synthetic account IDs.
-- No Stripe, no shared DB, no production grants.
DO $pre$
BEGIN
 IF current_database()<>'vq_live_staging_fixture' OR current_user<>'postgres'
 OR EXISTS(SELECT 1 FROM auth.users)
 OR EXISTS(SELECT 1 FROM general_billing.live_webhook_receipts)
 OR EXISTS(SELECT 1 FROM general_billing.live_membership_periods)
 OR EXISTS(SELECT 1 FROM general_billing.live_membership_suppressions)
 OR (SELECT enabled FROM general_content.release_control WHERE singleton) IS DISTINCT FROM false
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton) IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'Requires empty disposable database with both release gates OFF'; END IF;
END $pre$;

-- Earlier disposable recovery scenario prepared a lightweight attestation
-- table. Enforce the same (event,kind) uniqueness used by production writers.
ALTER TABLE general_billing.live_fulfillment_attestations
 ADD CONSTRAINT fixture_event_kind_unique UNIQUE(stripe_event_id,kind);

-- This is the real production PL/pgSQL source read from Sydney, not a mock.
CREATE OR REPLACE FUNCTION public.vq_live_fulfill_3day_v2(p_event_id text, p_event_created timestamp with time zone, p_user_id uuid, p_customer text, p_checkout text, p_period_start timestamp with time zone, p_event_type text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare
 v_result text; v_period uuid; v_hash text; v_kind text; v_a general_billing.live_fulfillment_attestations%rowtype;
 v_end timestamptz;
begin
 if current_user <> 'postgres' then raise exception 'Server role only' using errcode='42501';end if;
 if false is distinct from false
    or (select enabled from general_content.release_control where singleton=true)
       is distinct from (select enabled from general_billing.release_control where singleton=true)
 then raise exception 'Unsafe content release gates' using errcode='42501';end if;
 if p_event_type not in ('checkout.session.completed','checkout.session.async_payment_succeeded') or p_event_id is null or p_event_id !~ '^evt_[A-Za-z0-9]+$'
  or p_customer is null or p_customer !~ '^cus_[A-Za-z0-9]+$'
  or p_checkout is null or p_checkout !~ '^cs_live_[A-Za-z0-9]+$'
  or p_user_id is null or p_event_created is null or not isfinite(p_event_created)
  or p_period_start is null or not isfinite(p_period_start)
  or p_event_created>statement_timestamp()+interval '5 minutes'
  or p_period_start>p_event_created+interval '5 minutes'
 then raise exception 'Invalid Stripe event details' using errcode='22023';end if;
 v_end:=p_period_start+interval '72 hours';
 perform pg_advisory_xact_lock(867541,20261210);
 perform 1 from general_billing.live_checkout_reservations r
 join general_billing.live_customer_bindings b
 on b.user_id=r.user_id and b.stripe_customer_id=r.stripe_customer_id
 and b.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
 where r.user_id=p_user_id and r.stripe_customer_id=p_customer
  and r.stripe_checkout_id=p_checkout and r.plan_id='general_pass_3d'
  and r.stripe_price_id='price_1Ukjbl6Y3OnFo1tHua6zVpMY'
  and r.adult_access=false
 for update of r;
 if not found then raise exception 'Unbound 3-day Stripe checkout' using errcode='22023';end if;
 v_result:=general_billing.stage_live_reconciled_event(
  p_event_id,p_event_type,p_event_created,p_user_id,p_customer,
  'general_pass_3d','price_1Ukjbl6Y3OnFo1tHua6zVpMY',
  p_checkout,null,null,p_period_start,v_end,null
 );
 if v_result not in ('period_staged_no_access','period_staged_suppressed','already_staged')
 then raise exception 'Staging did not complete' using errcode='22023';end if;
 select evidence_sha256 into v_hash from general_billing.live_webhook_receipts
 where stripe_event_id=p_event_id and event_type=p_event_type
 and subject_user_id=p_user_id and provider_object_id=p_checkout
 and verified_livemode=true for update;
 if v_hash is null then raise exception 'Stripe event receipt missing' using errcode='22023';end if;
 foreach v_kind in array array['customer_verified','order_authorized','paid'] loop
  insert into general_billing.live_fulfillment_attestations
  (user_id,stripe_customer_id,stripe_event_id,kind,stripe_checkout_id,evidence_sha256)
  values(p_user_id,p_customer,p_event_id,v_kind,
     case when v_kind='customer_verified' then null else p_checkout end,v_hash)
  on conflict(stripe_event_id,kind) do nothing;
  select * into v_a from general_billing.live_fulfillment_attestations
   where stripe_event_id=p_event_id and kind=v_kind;
  if not found or v_a.user_id<>p_user_id or v_a.stripe_customer_id<>p_customer
    or v_a.evidence_sha256<>v_hash
    or v_a.stripe_checkout_id is distinct from
      (case when v_kind='customer_verified' then null else p_checkout end)
  then raise exception 'Conflicting verification evidence' using errcode='23505';end if;
 end loop;
 select id into v_period from general_billing.live_membership_periods
  where user_id=p_user_id and stripe_customer_id=p_customer
  and stripe_checkout_id=p_checkout and plan_id='general_pass_3d'
  and period_start=p_period_start and period_end=v_end for update;
 if not found then raise exception 'Staged member period not found' using errcode='22023';end if;
 v_result:=general_billing.finalize_attested_paid_period_v1(p_event_id,v_period);
 if v_result<>'paid_period_attested_and_activated_release_still_closed'
 then raise exception 'Payment not fulfilled' using errcode='22023';end if;
 return jsonb_build_object('ok',true,'fulfilled',true,'adult_access',false,'period_id',v_period);
end $function$;

CREATE OR REPLACE FUNCTION public.vq_live_fulfill_subscription_v1(p_event_id text, p_event_created timestamp with time zone, p_user_id uuid, p_customer text, p_checkout text, p_subscription text, p_invoice text, p_plan text, p_price text, p_period_start timestamp with time zone, p_period_end timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare
 v_reservation general_billing.live_checkout_reservations%rowtype;
 v_expected text; v_stage text; v_period uuid; v_hash text;
 v_kind text; v_a general_billing.live_fulfillment_attestations%rowtype;
 v_result text;
begin
 if current_user <> 'postgres'
 then raise exception 'Server role required' using errcode='42501'; end if;
 if false is distinct from false
  or (select enabled from general_content.release_control where singleton=true)
     is distinct from (select enabled from general_billing.release_control where singleton=true)
 then raise exception 'Ordinary Premium release gates inconsistent' using errcode='42501';end if;
 if p_user_id is null or p_event_id !~ '^evt_[A-Za-z0-9]+$'
  or p_customer !~ '^cus_[A-Za-z0-9]+$'
  or p_checkout !~ '^cs_live_[A-Za-z0-9]+$'
  or p_subscription !~ '^sub_[A-Za-z0-9]+$'
  or p_invoice !~ '^in_[A-Za-z0-9]+$'
  or p_event_created is null or not isfinite(p_event_created)
  or p_event_created>statement_timestamp()+interval '5 minutes'
  or p_period_start is null or not isfinite(p_period_start)
  or p_period_end is null or not isfinite(p_period_end)
  or p_period_end<=p_period_start
 then raise exception 'Incomplete or invalid subscription evidence' using errcode='22023';end if;
 v_expected:=case p_plan
 when 'general_premium_monthly' then 'price_1Ukjbn6Y3OnFo1tHtILgD77t'
 when 'general_premium_annual' then 'price_1Ukjbp6Y3OnFo1tHLn93KS8w'
 else null end;
 if v_expected is null or p_price is distinct from v_expected
 then raise exception 'Unsupported subscription plan/price' using errcode='22023';end if;
 perform pg_advisory_xact_lock(867541,20261210);
 select r.* into v_reservation from general_billing.live_checkout_reservations r
 join general_billing.live_customer_bindings b
 on b.user_id=r.user_id and b.stripe_customer_id=r.stripe_customer_id
 and b.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
 where r.user_id=p_user_id and r.stripe_customer_id=p_customer
 and r.stripe_checkout_id=p_checkout and r.plan_id=p_plan
 and r.stripe_price_id=v_expected and r.adult_access=false
 for update of r;
 if not found then raise exception 'Missing exact bound checkout reservation' using errcode='22023';end if;
 if v_reservation.stripe_subscription_id is null then
  v_stage:=general_billing.stage_live_subscription_binding(
   p_event_id,p_event_created,p_user_id,p_customer,p_plan,p_price,p_checkout,p_subscription);
  if v_stage<>'binding_staged_no_access' then
    raise exception 'Subscription binding failed' using errcode='22023';end if;
 elsif v_reservation.stripe_subscription_id is distinct from p_subscription then
  raise exception 'Existing immutable subscription mismatch' using errcode='23505';
 end if;
 v_stage:=general_billing.stage_live_reconciled_event(
  p_event_id,'invoice.paid',p_event_created,p_user_id,p_customer,p_plan,p_price,
  null,p_subscription,p_invoice,p_period_start,p_period_end,null);
 if v_stage not in ('period_staged_no_access','period_staged_suppressed','already_staged')
 then raise exception 'Invoice staging did not finish' using errcode='22023';end if;
 select evidence_sha256 into v_hash
 from general_billing.live_webhook_receipts
 where stripe_event_id=p_event_id and event_type='invoice.paid'
  and provider_object_id=p_invoice and verified_livemode=true
  and subject_user_id=p_user_id for update;
 if v_hash is null then raise exception 'Verified invoice receipt missing' using errcode='22023';end if;
 foreach v_kind in array array['customer_verified','order_authorized','paid'] loop
  insert into general_billing.live_fulfillment_attestations(
   user_id,stripe_customer_id,stripe_event_id,kind,stripe_checkout_id,
   stripe_subscription_id,stripe_invoice_id,evidence_sha256)
  values(p_user_id,p_customer,p_event_id,v_kind,
   case when v_kind='customer_verified' or v_kind='paid' then null else p_checkout end,
   case when v_kind='customer_verified' then null else p_subscription end,
   case when v_kind='paid' then p_invoice else null end,v_hash)
  on conflict(stripe_event_id,kind) do nothing;
  select * into v_a from general_billing.live_fulfillment_attestations
  where stripe_event_id=p_event_id and kind=v_kind;
  if not found or v_a.user_id is distinct from p_user_id
   or v_a.stripe_customer_id is distinct from p_customer
   or v_a.evidence_sha256 is distinct from v_hash
   or v_a.stripe_checkout_id is distinct from
       (case when v_kind='customer_verified' or v_kind='paid' then null else p_checkout end)
   or v_a.stripe_subscription_id is distinct from
       (case when v_kind='customer_verified' then null else p_subscription end)
   or v_a.stripe_invoice_id is distinct from
       (case when v_kind='paid' then p_invoice else null end)
  then raise exception 'Conflicting independent payment attestation' using errcode='23505';end if;
 end loop;
 select p.id into v_period from general_billing.live_membership_periods p
 where p.user_id=p_user_id and p.stripe_customer_id=p_customer and p.plan_id=p_plan
  and p.stripe_subscription_id=p_subscription and p.stripe_invoice_id=p_invoice
  and p.period_start=p_period_start and p.period_end=p_period_end for update;
 if not found then raise exception 'Invoice membership period missing' using errcode='22023';end if;
 v_result:=general_billing.finalize_attested_paid_period_v1(p_event_id,v_period);
 if v_result<>'paid_period_attested_and_activated_release_still_closed'
 then raise exception 'Subscription invoice not fulfilled' using errcode='22023';end if;
 return jsonb_build_object('ok',true,'fulfilled',true,'adult_access',false,'period_id',v_period);
end $function$;

BEGIN;
INSERT INTO auth.users(id) VALUES
 ('00000000-0000-4000-8000-000000000003'),
 ('00000000-0000-4000-8000-000000000004');
INSERT INTO general_billing.live_customer_bindings(user_id,stripe_customer_id) VALUES
 ('00000000-0000-4000-8000-000000000003','cus_AnnualCase'),
 ('00000000-0000-4000-8000-000000000004','cus_TrialCase');
INSERT INTO general_billing.live_checkout_reservations
 (user_id,plan_id,stripe_customer_id,stripe_price_id,stripe_checkout_id,created_at)
VALUES
 ('00000000-0000-4000-8000-000000000003','general_premium_annual','cus_AnnualCase',
 'price_1Ukjbp6Y3OnFo1tHLn93KS8w','cs_live_AnnualCase',now()-interval '2 hours'),
 ('00000000-0000-4000-8000-000000000004','general_pass_3d','cus_TrialCase',
 'price_1Ukjbl6Y3OnFo1tHua6zVpMY','cs_live_TrialCase',now()-interval '2 hours');

DO $payment$
DECLARE
 annual_user uuid:='00000000-0000-4000-8000-000000000003';
 trial_user uuid:='00000000-0000-4000-8000-000000000004';
 at_time timestamptz:=statement_timestamp()-interval '2 minutes';
 from_time timestamptz:=statement_timestamp()-interval '5 minutes';
 resp jsonb;
begin
 -- Annual first invoice: original Checkout + subscription + amount were
 -- already separately provider verified by the caller in production.
 resp:=public.vq_live_fulfill_subscription_v1(
  'evt_AnnualPaid',at_time,annual_user,'cus_AnnualCase',
  'cs_live_AnnualCase','sub_AnnualCase','in_AnnualCase',
  'general_premium_annual','price_1Ukjbp6Y3OnFo1tHLn93KS8w',
  from_time,from_time+interval '1 year');
 IF resp->>'fulfilled' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Annual purchase did not fulfill %',resp;END IF;
 resp:=public.vq_live_fulfill_subscription_v1(
  'evt_AnnualPaid',at_time,annual_user,'cus_AnnualCase',
  'cs_live_AnnualCase','sub_AnnualCase','in_AnnualCase',
  'general_premium_annual','price_1Ukjbp6Y3OnFo1tHLn93KS8w',
  from_time,from_time+interval '1 year');
 IF resp->>'fulfilled' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Annual replay not idempotent %',resp;END IF;

 -- One-time pass starts from confirmed paid-event time, exactly 72 hours.
 resp:=public.vq_live_fulfill_3day_v2(
  'evt_TrialPaid',at_time,trial_user,'cus_TrialCase',
  'cs_live_TrialCase',at_time,'checkout.session.completed');
 IF resp->>'fulfilled' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Trial purchase did not fulfill %',resp;END IF;
 resp:=public.vq_live_fulfill_3day_v2(
  'evt_TrialPaid',at_time,trial_user,'cus_TrialCase',
  'cs_live_TrialCase',at_time,'checkout.session.completed');
 IF resp->>'fulfilled' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Trial replay not idempotent %',resp;END IF;

 IF (SELECT count(*) FROM general_billing.live_membership_periods
     WHERE payment_verified AND access_eligible)<>2
 THEN RAISE EXCEPTION 'Two verified paid periods not established'; END IF;
 IF (SELECT count(*) FROM general_billing.live_webhook_receipts
     WHERE processing_state='verified')<>2
 THEN RAISE EXCEPTION 'Verified live receipt count incorrect'; END IF;
 IF (SELECT count(*) FROM general_billing.live_fulfillment_attestations
     WHERE kind='paid')<>2
 THEN RAISE EXCEPTION 'Paid event attestations duplicated'; END IF;
 IF NOT EXISTS (
   SELECT 1 FROM general_billing.live_membership_periods
   WHERE stripe_checkout_id='cs_live_TrialCase'
   AND period_end-period_start=interval '72 hours'
 ) THEN RAISE EXCEPTION 'Trial did not receive exactly 72 hours'; END IF;
 IF general_billing.live_general_entitlement_check_v1(annual_user)
    OR general_billing.live_general_entitlement_check_v1(trial_user)
 THEN RAISE EXCEPTION 'Closed release gates leaked real member access';END IF;
END $payment$;

-- Only the disposable transaction can briefly open these TEST release gates
-- to exercise the *actual* entitlement SQL against the paid synthetic periods.
UPDATE general_content.release_control SET enabled=true WHERE singleton;
UPDATE general_billing.release_control SET enabled=true WHERE singleton;
UPDATE general_billing.plan_catalog SET enabled=true
 WHERE plan_id IN ('general_premium_annual','general_pass_3d');
DO $access$
BEGIN
 IF NOT general_billing.live_general_entitlement_check_v1('00000000-0000-4000-8000-000000000003')
 OR NOT general_billing.live_general_entitlement_check_v1('00000000-0000-4000-8000-000000000004')
 THEN RAISE EXCEPTION 'Attested trial/annual did not qualify for the paid period';END IF;
END $access$;

-- Revoke with a signed/provider-reconciled synthetic invoice/Checkout event.
UPDATE general_content.release_control SET enabled=false WHERE singleton;
UPDATE general_billing.release_control SET enabled=false WHERE singleton;
UPDATE general_billing.plan_catalog SET enabled=false
 WHERE plan_id IN ('general_premium_annual','general_pass_3d');
SELECT general_billing.stage_live_reconciled_event(
 'evt_AnnualRefund','charge.refunded',statement_timestamp()-interval '1 minute',
 '00000000-0000-4000-8000-000000000003','cus_AnnualCase',
 NULL,NULL,NULL,NULL,'in_AnnualCase',NULL,NULL,'refund');
SELECT general_billing.stage_live_reconciled_event(
 'evt_TrialRefund','charge.refunded',statement_timestamp()-interval '1 minute',
 '00000000-0000-4000-8000-000000000004','cus_TrialCase',
 NULL,NULL,'cs_live_TrialCase',NULL,NULL,NULL,NULL,'refund');

UPDATE general_content.release_control SET enabled=true WHERE singleton;
UPDATE general_billing.release_control SET enabled=true WHERE singleton;
UPDATE general_billing.plan_catalog SET enabled=true
 WHERE plan_id IN ('general_premium_annual','general_pass_3d');
DO $revoked$
BEGIN
 IF general_billing.live_general_entitlement_check_v1('00000000-0000-4000-8000-000000000003')
 OR general_billing.live_general_entitlement_check_v1('00000000-0000-4000-8000-000000000004')
 THEN RAISE EXCEPTION 'Revoked trial or annual remained entitled';END IF;
 IF (SELECT count(*) FROM general_billing.live_membership_suppressions)<>2
 THEN RAISE EXCEPTION 'Refund records missing';END IF;
END $revoked$;
ROLLBACK;
DO $post$
BEGIN
 IF EXISTS(SELECT 1 FROM auth.users)
 OR EXISTS(SELECT 1 FROM general_billing.live_membership_periods)
 OR EXISTS(SELECT 1 FROM general_billing.live_webhook_receipts)
 OR EXISTS(SELECT 1 FROM general_billing.live_membership_suppressions)
 OR (SELECT enabled FROM general_content.release_control WHERE singleton) IS DISTINCT FROM false
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton) IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'Disposable annual/trial test did not roll back';END IF;
END $post$;
SELECT 'PASS: real production SQL fulfillers, annual and 72-hour trial, idempotency, refund revocation, closed gates, rollback' result;
