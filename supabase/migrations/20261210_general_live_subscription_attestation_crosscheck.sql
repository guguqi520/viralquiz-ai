-- Harden existing signed LIVE subscription finalizer.
-- Every attestation must match the expected subscription ID in addition to
-- the original user, customer, Checkout, invoice and signed evidence hash.
-- Only safe before real Live launch; no data, prices or release flags are touched.
DO $guard$
BEGIN
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM false
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton=true) IS DISTINCT FROM false
 OR EXISTS(SELECT 1 FROM general_billing.live_membership_periods)
 OR EXISTS(SELECT 1 FROM general_billing.live_webhook_receipts)
 THEN RAISE EXCEPTION 'Subscription attestation hardening requires closed, empty LIVE ledgers'; END IF;
END $guard$;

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

REVOKE ALL ON FUNCTION public.vq_live_fulfill_subscription_v1(
 text,timestamptz,uuid,text,text,text,text,text,text,timestamptz,timestamptz)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_live_fulfill_subscription_v1(
 text,timestamptz,uuid,text,text,text,text,text,text,timestamptz,timestamptz)
 TO service_role;
