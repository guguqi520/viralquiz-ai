-- Resolve a temporary failed subscription invoice only after its exact,
-- independently verified Live invoice.paid fulfillment. Preserve all original
-- failure and payment events for audit. No direct membership grant is possible.
-- The existing two production release switches MUST remain OFF.
DO $guard$
BEGIN
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM false
    OR (SELECT enabled FROM general_billing.release_control WHERE singleton=true) IS DISTINCT FROM false
    OR EXISTS (SELECT 1 FROM general_billing.live_membership_periods)
    OR EXISTS (SELECT 1 FROM general_billing.live_webhook_receipts)
    OR EXISTS (SELECT 1 FROM general_billing.live_membership_suppressions)
 THEN RAISE EXCEPTION 'Live recovery migration requires closed release and empty Live ledgers'; END IF;
END $guard$;

CREATE TABLE general_billing.live_failed_invoice_recoveries (
 stripe_failed_event_id text PRIMARY KEY REFERENCES general_billing.live_membership_suppressions(stripe_event_id),
 stripe_paid_event_id text NOT NULL REFERENCES general_billing.live_webhook_receipts(stripe_event_id),
 user_id uuid NOT NULL REFERENCES auth.users(id),
 stripe_customer_id text NOT NULL CHECK (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
 stripe_invoice_id text NOT NULL CHECK (stripe_invoice_id ~ '^in_[A-Za-z0-9]+$'),
 recorded_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX live_failed_invoice_recoveries_exact_scope
 ON general_billing.live_failed_invoice_recoveries
 (user_id,stripe_customer_id,stripe_invoice_id);
ALTER TABLE general_billing.live_failed_invoice_recoveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_billing.live_failed_invoice_recoveries FORCE ROW LEVEL SECURITY;
REVOKE ALL ON general_billing.live_failed_invoice_recoveries
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION general_billing.prevent_live_failed_invoice_recovery_mutation()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO ''
 AS $immutable$
 BEGIN RAISE EXCEPTION 'Live paid recovery evidence is immutable' USING ERRCODE='23514'; END
 $immutable$;
CREATE TRIGGER protect_live_failed_invoice_recovery
 BEFORE UPDATE OR DELETE ON general_billing.live_failed_invoice_recoveries
 FOR EACH ROW EXECUTE FUNCTION general_billing.prevent_live_failed_invoice_recovery_mutation();
REVOKE ALL ON FUNCTION general_billing.prevent_live_failed_invoice_recovery_mutation()
 FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION general_billing.finalize_attested_paid_period_v1(p_event_id text, p_period_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 v_p general_billing.live_membership_periods%rowtype;
 v_r general_billing.live_checkout_reservations%rowtype;
 v_e general_billing.live_webhook_receipts%rowtype;
 v_a general_billing.live_fulfillment_attestations%rowtype;
begin
 if current_user<>'postgres' then raise exception 'Database owner only' using errcode='42501';end if;
 if false is distinct from false
 then raise exception 'Adult content must remain separately disabled' using errcode='42501';end if;
 if (select enabled from general_content.release_control where singleton=true)
    is distinct from (select enabled from general_billing.release_control where singleton=true)
 then raise exception 'Billing/content release gates inconsistent' using errcode='42501';end if;
 if p_event_id is null or p_event_id !~ '^evt_[A-Za-z0-9]+$' or p_period_id is null
 then raise exception 'Invalid payment references' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(867541,20261210);
 select * into v_p from general_billing.live_membership_periods where id=p_period_id for update;
 if not found or v_p.adult_access or v_p.period_end<=pg_catalog.statement_timestamp()
 then raise exception 'Missing or expired ordinary paid period' using errcode='22023';end if;
 select * into v_e from general_billing.live_webhook_receipts
  where stripe_event_id=p_event_id for update;
 if not found or v_e.verified_livemode is distinct from true
 or v_e.subject_user_id is distinct from v_p.user_id
 or v_e.processing_state not in ('pending_verification','verified')
 or v_e.event_type not in ('invoice.paid','checkout.session.completed','checkout.session.async_payment_succeeded')
 then raise exception 'No matching live verified payment receipt' using errcode='22023';end if;

 if not (
  (v_p.plan_id='general_pass_3d' and v_p.stripe_checkout_id is not null and v_p.stripe_invoice_id is null
   and v_e.event_type in ('checkout.session.completed','checkout.session.async_payment_succeeded')
   and v_e.provider_object_id=v_p.stripe_checkout_id)
  or
  (v_p.plan_id in ('general_premium_monthly','general_premium_annual') and v_p.stripe_invoice_id is not null
   and v_p.stripe_checkout_id is null and v_e.event_type='invoice.paid'
   and v_e.provider_object_id=v_p.stripe_invoice_id)
 ) then raise exception 'Paid event is not for this plan/provider object' using errcode='22023';end if;
 select * into v_a from general_billing.live_fulfillment_attestations
 where stripe_event_id=p_event_id and kind='paid'
 and user_id=v_p.user_id and stripe_customer_id=v_p.stripe_customer_id
 and evidence_sha256=v_e.evidence_sha256
 and (v_p.stripe_invoice_id is not distinct from stripe_invoice_id)
 and (v_p.stripe_checkout_id is not distinct from stripe_checkout_id);
 if not found then raise exception 'Independent payment attestation missing or mismatched' using errcode='22023'; end if;
 perform 1 from general_billing.live_fulfillment_attestations a
  where a.kind='customer_verified' and a.user_id=v_p.user_id
  and a.stripe_customer_id=v_p.stripe_customer_id;
 if not found then raise exception 'Independent customer verification missing' using errcode='22023';end if;
 select * into v_r from general_billing.live_checkout_reservations r
  where r.user_id=v_p.user_id and r.stripe_customer_id=v_p.stripe_customer_id
   and r.plan_id=v_p.plan_id and r.adult_access=false
   and ( (v_p.stripe_checkout_id is not null and r.stripe_checkout_id=v_p.stripe_checkout_id)
     or (v_p.stripe_subscription_id is not null and r.stripe_subscription_id=v_p.stripe_subscription_id))
  for update;
 if not found then raise exception 'No bound reservation' using errcode='22023';end if;
 perform 1 from general_billing.live_fulfillment_attestations a
  where a.kind='order_authorized' and a.user_id=v_p.user_id
   and a.stripe_customer_id=v_p.stripe_customer_id
   and a.stripe_checkout_id=v_r.stripe_checkout_id;
 if not found then raise exception 'Independent order authorization missing' using errcode='22023';end if;
 -- Preserve a failed renewal as an immutable event. A separately verified,
 -- successfully paid invoice can resolve ONLY failures for that exact invoice.
 -- Both period and recovery commit together or neither does.
 if v_p.stripe_invoice_id is not null and v_e.event_type='invoice.paid' then
   insert into general_billing.live_failed_invoice_recoveries
     (stripe_failed_event_id,stripe_paid_event_id,user_id,
      stripe_customer_id,stripe_invoice_id)
   select s.stripe_event_id,p_event_id,v_p.user_id,
          v_p.stripe_customer_id,v_p.stripe_invoice_id
   from general_billing.live_membership_suppressions s
   where s.user_id=v_p.user_id
     and s.stripe_customer_id=v_p.stripe_customer_id
     and s.stripe_invoice_id=v_p.stripe_invoice_id
     and s.suppression_reason='failed_renewal'
   on conflict (stripe_failed_event_id) do nothing;

   if exists (
     select 1 from general_billing.live_membership_suppressions s
     left join general_billing.live_failed_invoice_recoveries r
       on r.stripe_failed_event_id=s.stripe_event_id
     where s.user_id=v_p.user_id
       and s.stripe_customer_id=v_p.stripe_customer_id
       and s.stripe_invoice_id=v_p.stripe_invoice_id
       and s.suppression_reason='failed_renewal'
       and (r.stripe_failed_event_id is null
         or r.user_id is distinct from v_p.user_id
         or r.stripe_customer_id is distinct from v_p.stripe_customer_id
         or r.stripe_invoice_id is distinct from v_p.stripe_invoice_id)
   ) then raise exception 'Paid recovery ownership conflict' using errcode='23505'; end if;
 end if;

 if exists (select 1 from general_billing.live_membership_suppressions s
 where s.user_id=v_p.user_id and s.stripe_customer_id=v_p.stripe_customer_id and
 ((s.stripe_checkout_id is not null and s.stripe_checkout_id=v_p.stripe_checkout_id)
 or (s.stripe_subscription_id is not null and s.stripe_subscription_id=v_p.stripe_subscription_id)
 or (s.stripe_invoice_id is not null and s.stripe_invoice_id=v_p.stripe_invoice_id))
 and not (
   s.suppression_reason='failed_renewal'
   and s.stripe_invoice_id=v_p.stripe_invoice_id
   and exists (
     select 1 from general_billing.live_failed_invoice_recoveries r
     where r.stripe_failed_event_id=s.stripe_event_id
       and r.user_id=v_p.user_id
       and r.stripe_customer_id=v_p.stripe_customer_id
       and r.stripe_invoice_id=v_p.stripe_invoice_id
   )
 ))
 then raise exception 'Membership has revocation evidence' using errcode='22023';end if;
 update general_billing.live_customer_bindings b set provider_verified=true
 where b.user_id=v_p.user_id and b.stripe_customer_id=v_p.stripe_customer_id
 and b.stripe_account_id='acct_1Ujciy6Y3OnFo1tH';
 if not found then raise exception 'Customer is not account bound' using errcode='22023';end if;
 update general_billing.live_checkout_reservations r set customer_charge_authorized=true
 where r.reservation_id=v_r.reservation_id;
 if not found then raise exception 'Missing purchase reservation' using errcode='22023';end if;
 update general_billing.live_membership_periods p
 set payment_verified=true,access_eligible=true where p.id=p_period_id;
 update general_billing.live_webhook_receipts e
 set processing_state='verified' where e.stripe_event_id=p_event_id;
 return 'paid_period_attested_and_activated_release_still_closed';
end $function$;

CREATE OR REPLACE FUNCTION general_billing.live_general_entitlement_check_v1(p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select p_user_id is not null
 and (select enabled from general_content.release_control where singleton=true) is true
 and (select enabled from general_billing.release_control where singleton=true) is true
 and false is false
 and exists (
   select 1
   from general_billing.live_membership_periods p
   join general_billing.plan_catalog pc on pc.plan_id=p.plan_id
   join general_billing.live_customer_bindings b
     on b.user_id=p.user_id
    and b.stripe_customer_id=p.stripe_customer_id
    and b.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
    and b.provider_verified is true
   join general_billing.live_checkout_reservations r
     on r.user_id=p.user_id
    and r.stripe_customer_id=p.stripe_customer_id
    and r.plan_id=p.plan_id
    and r.customer_charge_authorized is true
    and r.adult_access is false
    and (
      (p.plan_id='general_pass_3d' and p.stripe_checkout_id is not null
        and r.stripe_checkout_id=p.stripe_checkout_id
        and r.stripe_price_id='price_1Ukjbl6Y3OnFo1tHua6zVpMY')
      or (p.plan_id='general_premium_monthly' and p.stripe_subscription_id is not null
        and r.stripe_subscription_id=p.stripe_subscription_id
        and r.stripe_price_id='price_1Ukjbn6Y3OnFo1tHtILgD77t')
      or (p.plan_id='general_premium_annual' and p.stripe_subscription_id is not null
        and r.stripe_subscription_id=p.stripe_subscription_id
        and r.stripe_price_id='price_1Ukjbp6Y3OnFo1tHLn93KS8w')
    )
   where p.user_id=p_user_id
     and p.payment_verified is true and p.access_eligible is true
     and p.adult_access is false
     and pc.enabled is true and pc.grants_adult_access is false and pc.currency='AUD'
     and p.period_start<=statement_timestamp() and p.period_end>statement_timestamp()
     and not exists (
       select 1 from general_billing.live_membership_suppressions s
       where s.user_id=p.user_id and s.stripe_customer_id=p.stripe_customer_id
       and (
         (s.stripe_subscription_id is not null and s.stripe_subscription_id=p.stripe_subscription_id)
         or (s.stripe_checkout_id is not null and s.stripe_checkout_id=p.stripe_checkout_id)
         or (s.stripe_invoice_id is not null and s.stripe_invoice_id=p.stripe_invoice_id)
       )
       and not (
         s.suppression_reason='failed_renewal'
         and s.stripe_invoice_id=p.stripe_invoice_id
         and exists (
           select 1
           from general_billing.live_failed_invoice_recoveries r
           join general_billing.live_webhook_receipts e
             on e.stripe_event_id=r.stripe_paid_event_id
           join general_billing.live_fulfillment_attestations a
             on a.stripe_event_id=e.stripe_event_id and a.kind='paid'
            and a.evidence_sha256=e.evidence_sha256
            and a.user_id=p.user_id
            and a.stripe_customer_id=p.stripe_customer_id
            and a.stripe_invoice_id=p.stripe_invoice_id
           where r.stripe_failed_event_id=s.stripe_event_id
             and r.user_id=p.user_id
             and r.stripe_customer_id=p.stripe_customer_id
             and r.stripe_invoice_id=p.stripe_invoice_id
             and e.verified_livemode=true
             and e.event_type='invoice.paid'
             and e.processing_state='verified'
             and e.provider_object_id=p.stripe_invoice_id
             and e.subject_user_id=p.user_id
         )
       )
     )
 );
$function$;

CREATE OR REPLACE FUNCTION general_billing.guard_live_verification_transition()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if tg_table_name='live_customer_bindings' then
  if new.provider_verified then
   if current_user <> 'postgres' then raise exception 'Owner-only Stripe customer verification' using errcode='42501'; end if;
   if not exists (select 1 from general_billing.live_fulfillment_attestations a
      where a.user_id=new.user_id and a.stripe_customer_id=new.stripe_customer_id and a.kind='customer_verified')
   then raise exception 'Missing independently verified customer attestation' using errcode='23514'; end if;
  end if;
 elsif tg_table_name='live_checkout_reservations' then
  if new.customer_charge_authorized then
   if current_user <> 'postgres' then raise exception 'Owner-only Stripe checkout authorization' using errcode='42501'; end if;
   if not exists (select 1 from general_billing.live_fulfillment_attestations a
     where a.user_id=new.user_id and a.stripe_customer_id=new.stripe_customer_id
      and a.kind='order_authorized' and a.stripe_checkout_id=new.stripe_checkout_id)
   then raise exception 'Missing independently verified order attestation' using errcode='23514'; end if;
  end if;
 elsif tg_table_name='live_membership_periods' then
  if new.payment_verified or new.access_eligible then
   if current_user <> 'postgres' then raise exception 'Owner-only live payment transition' using errcode='42501'; end if;
   if not exists (select 1 from general_billing.live_fulfillment_attestations a
     where a.user_id=new.user_id and a.stripe_customer_id=new.stripe_customer_id
       and a.kind='paid'
       and ((new.stripe_invoice_id is not null and a.stripe_invoice_id=new.stripe_invoice_id)
         or (new.stripe_checkout_id is not null and a.stripe_checkout_id=new.stripe_checkout_id)))
   then raise exception 'Missing independent paid-event attestation' using errcode='23514'; end if;
  end if;
  if new.access_eligible then
   if new.payment_verified is not true then raise exception 'Unverified payment cannot grant access' using errcode='23514'; end if;
   if not exists (select 1 from general_billing.live_customer_bindings b
     where b.user_id=new.user_id and b.stripe_customer_id=new.stripe_customer_id
       and b.provider_verified=true)
   then raise exception 'Customer unverified' using errcode='23514'; end if;
   if not exists (select 1 from general_billing.live_checkout_reservations r
     where r.user_id=new.user_id and r.stripe_customer_id=new.stripe_customer_id
       and r.plan_id=new.plan_id and r.customer_charge_authorized=true
       and ((new.stripe_checkout_id is not null and r.stripe_checkout_id=new.stripe_checkout_id)
         or (new.stripe_subscription_id is not null and r.stripe_subscription_id=new.stripe_subscription_id)))
   then raise exception 'Order not authorized' using errcode='23514'; end if;
   if exists (select 1 from general_billing.live_membership_suppressions s
      where s.user_id=new.user_id and s.stripe_customer_id=new.stripe_customer_id
        and ((s.stripe_checkout_id is not null and s.stripe_checkout_id=new.stripe_checkout_id)
        or (s.stripe_subscription_id is not null and s.stripe_subscription_id=new.stripe_subscription_id)
        or (s.stripe_invoice_id is not null and s.stripe_invoice_id=new.stripe_invoice_id))
        and not (
          s.suppression_reason='failed_renewal'
          and s.stripe_invoice_id=new.stripe_invoice_id
          and exists (
            select 1
            from general_billing.live_failed_invoice_recoveries r
            join general_billing.live_webhook_receipts e
              on e.stripe_event_id=r.stripe_paid_event_id
            join general_billing.live_fulfillment_attestations a
              on a.stripe_event_id=e.stripe_event_id
             and a.kind='paid'
             and a.evidence_sha256=e.evidence_sha256
             and a.user_id=new.user_id
             and a.stripe_customer_id=new.stripe_customer_id
             and a.stripe_invoice_id=new.stripe_invoice_id
            where r.stripe_failed_event_id=s.stripe_event_id
              and r.user_id=new.user_id
              and r.stripe_customer_id=new.stripe_customer_id
              and r.stripe_invoice_id=new.stripe_invoice_id
              and e.event_type='invoice.paid'
              and e.verified_livemode=true
              and e.processing_state in ('pending_verification','verified')
              and e.provider_object_id=new.stripe_invoice_id
              and e.subject_user_id=new.user_id
          )
        ))
   then raise exception 'Suppressed membership cannot be enabled' using errcode='23514'; end if;
  end if;
 end if;
 return new;
end $function$;

REVOKE ALL ON FUNCTION general_billing.guard_live_verification_transition()
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION general_billing.finalize_attested_paid_period_v1(text,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION general_billing.live_general_entitlement_check_v1(uuid)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION general_billing.live_general_entitlement_check_v1(uuid)
 TO service_role;
COMMENT ON TABLE general_billing.live_failed_invoice_recoveries IS
 'Append-only exact invoice failed-renewal recovery. Signed paid event and independent paid attestation are required; never resolves refund, dispute or cancellation.';
