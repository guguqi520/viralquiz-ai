-- Include independently verified three-day TEST receipts in the existing
-- authenticated, service-role-only Sandbox status query. This migration is
-- read-only with respect to payments, memberships, release gates, and content.
create or replace function public.vq_general_test_receipt_status_v1(p_user_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path to 'pg_catalog'
as $function$
declare v_receipts jsonb; v_eligibility jsonb;
begin
 if current_user <> 'postgres' then
   raise exception 'Server role required' using errcode='42501';
 end if;
 if p_user_id is null then
   return jsonb_build_object('ok',false,'reason','invalid_request');
 end if;
 select coalesce(jsonb_agg(candidate.receipt order by candidate.verified_at desc),'[]'::jsonb)
 into v_receipts
 from (
   select
     e.verified_at,
     jsonb_build_object(
       'plan',e.plan_id,
       'test_payment_verified',true,
       'period_current',(e.period_starts_at<=statement_timestamp()
                         and e.period_ends_at>statement_timestamp()),
       'has_negative_event',exists(
         select 1 from general_billing.test_pass_suppressions s
         where s.user_id=e.user_id
           and s.stripe_account_id=e.stripe_account_id
           and s.stripe_session_id=e.provider_purchase_id
           and s.livemode=false
       ),
       'production_access_granted',false
     ) as receipt
   from general_billing.test_purchase_events e
   join general_billing.test_checkout_reservations r
     on r.user_id=e.user_id
    and r.stripe_account_id=e.stripe_account_id
    and r.stripe_session_id=e.provider_purchase_id
    and r.plan_id=e.plan_id
    and r.state='recorded'
    and r.stripe_price_id='price_1UkMG96Y3OnFo1tH4LEWPqpE'
   join general_billing.test_customer_bindings b
     on b.user_id=e.user_id
    and b.stripe_account_id=e.stripe_account_id
    and b.stripe_customer_id=e.provider_customer_id
    and b.livemode=false
    and b.verified_source='stripe_test_api_independent_lookup'
   join general_billing.plan_catalog pc on pc.plan_id=e.plan_id
   where e.user_id=p_user_id
     and e.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
     and e.provider='stripe_test'
     and e.event_type='checkout.session.completed'
     and e.financial_status='paid'
     and e.plan_id='general_pass_3d'
     and e.livemode=false
     and e.period_ends_at=e.period_starts_at+interval '3 days'
     and pc.enabled=false
     and pc.grants_adult_access=false

   union all

   select
     t.recorded_at as verified_at,
     jsonb_build_object(
       'plan',t.plan_id,
       'test_payment_verified',true,
       'period_current',(t.period_starts_at<=statement_timestamp()
                        and t.period_ends_at>statement_timestamp()),
       'has_negative_event',exists(
         select 1 from general_billing.test_membership_suppressions s
         where s.user_id=t.user_id
           and s.stripe_customer_id=t.stripe_customer_id
           and s.stripe_account_id=t.stripe_account_id
           and s.livemode=false
           and s.stripe_subscription_id=t.stripe_subscription_id
       ),
       'production_access_granted',false
     ) as receipt
   from general_billing.test_subscription_invoice_receipts t
   join general_billing.test_customer_bindings b
     on b.user_id=t.user_id
    and b.stripe_customer_id=t.stripe_customer_id
    and b.stripe_account_id=t.stripe_account_id
    and b.livemode=false
   join general_billing.test_checkout_reservations r
     on r.user_id=t.user_id and r.stripe_account_id=t.stripe_account_id
    and r.plan_id=t.plan_id
   where t.user_id=p_user_id
     and t.livemode=false
     and t.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
     and t.currency='AUD'
     and (
       (t.plan_id='general_premium_monthly' and t.amount_minor=999
        and r.stripe_price_id='price_1UkMGB6Y3OnFo1tHOvAEd9sB')
       or
       (t.plan_id='general_premium_annual' and t.amount_minor=7999
        and r.stripe_price_id='price_1UkMGD6Y3OnFo1tHq0iZDVBn')
     )
     and t.period_ends_at>t.period_starts_at
 ) candidate;

 v_eligibility:=general_billing.test_member_preview(p_user_id);
 return jsonb_build_object(
   'ok',true,
   'environment','stripe_test',
   'verified_receipts',jsonb_array_length(v_receipts),
   'receipts',v_receipts,
   'test_candidate_eligible',(v_eligibility->>'billing_test_candidate')='true',
   'test_candidate_plan',v_eligibility->>'plan_id',
   'test_candidate_expires_at',v_eligibility->>'expires_at',
   'production_membership_granted',false,
   'production_checkout_enabled',false
 );
end
$function$;
-- Preserve least privilege even for an existing function that has an ACL.
revoke all on function public.vq_general_test_receipt_status_v1(uuid)
  from public, anon, authenticated;
grant execute on function public.vq_general_test_receipt_status_v1(uuid)
  to service_role;
