-- Owner-only atomic staging writer. No live fulfilment, checkout or customer grants.
-- Apply only while ALL release controls are false and the five live tables are empty.
begin;
lock table general_billing.live_customer_bindings, general_billing.live_checkout_reservations,
 general_billing.live_webhook_receipts, general_billing.live_membership_periods,
 general_billing.live_membership_suppressions in access exclusive mode;
do $guard$
begin
 if (select enabled from general_billing.release_control where singleton) is distinct from false
 or (select enabled from general_content.release_control where singleton) is distinct from false
 or (select enabled from premium_private.release_control where singleton) is distinct from false
 or exists(select 1 from general_billing.live_customer_bindings)
 or exists(select 1 from general_billing.live_checkout_reservations)
 or exists(select 1 from general_billing.live_webhook_receipts)
 or exists(select 1 from general_billing.live_membership_periods)
 or exists(select 1 from general_billing.live_membership_suppressions)
 then raise exception 'Live staging migration requires closed, empty ledgers'; end if;
end
$guard$;
-- Owner and customer cannot disagree, even through a privileged accidental insert.
alter table general_billing.live_customer_bindings
 add constraint live_binding_owner_customer_key unique(user_id,stripe_customer_id);
alter table general_billing.live_checkout_reservations
 add constraint live_reservation_binding_fk foreign key(user_id,stripe_customer_id)
 references general_billing.live_customer_bindings(user_id,stripe_customer_id),
 add constraint live_reservation_exact_price check(
 (plan_id='general_pass_3d' and stripe_price_id='price_1Ukjbl6Y3OnFo1tHua6zVpMY')
 or (plan_id='general_premium_monthly' and stripe_price_id='price_1Ukjbn6Y3OnFo1tHtILgD77t')
 or (plan_id='general_premium_annual' and stripe_price_id='price_1Ukjbp6Y3OnFo1tHLn93KS8w'));
alter table general_billing.live_membership_periods
 add constraint live_period_binding_fk foreign key(user_id,stripe_customer_id)
 references general_billing.live_customer_bindings(user_id,stripe_customer_id),
 add constraint live_period_exact_shape check(
 (plan_id='general_pass_3d' and stripe_checkout_id is not null
  and stripe_subscription_id is null and stripe_invoice_id is null
  and period_end-period_start=interval '72 hours')
 or (plan_id in ('general_premium_monthly','general_premium_annual')
  and stripe_checkout_id is null and stripe_subscription_id is not null and stripe_invoice_id is not null));
create unique index live_period_invoice_once on general_billing.live_membership_periods(stripe_invoice_id) where stripe_invoice_id is not null;
create unique index live_period_checkout_once on general_billing.live_membership_periods(stripe_checkout_id) where stripe_checkout_id is not null;
-- A refund for one invoice must not silently disappear or match a NULL ID.
alter table general_billing.live_membership_suppressions
 add column stripe_customer_id text not null,
 add column stripe_invoice_id text,
 add constraint live_suppression_binding_fk foreign key(user_id,stripe_customer_id)
 references general_billing.live_customer_bindings(user_id,stripe_customer_id),
 alter column user_id set not null,
 drop constraint live_membership_suppressions_check,
 add constraint live_suppression_one_scope check(
 num_nonnulls(stripe_subscription_id,stripe_checkout_id,stripe_invoice_id)=1
 and (stripe_subscription_id is null or stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$')
 and (stripe_checkout_id is null or stripe_checkout_id ~ '^cs_live_[A-Za-z0-9]+$')
 and (stripe_invoice_id is null or stripe_invoice_id ~ '^in_[A-Za-z0-9]+$'));
alter table general_billing.live_webhook_receipts
 add column evidence_sha256 text not null
 check(evidence_sha256 ~ '^[0-9a-f]{64}$');

-- Explicitly NON-AUTHORIZING staging. Called only with independently reconciled
-- evidence by database owner; caller-provided evidence is not Stripe verification.
-- All old hard FALSE constraints remain. No Edge function calls this writer.
create function general_billing.stage_live_reconciled_event(
 p_event_id text,p_event_type text,p_created_at timestamptz,
 p_user_id uuid,p_customer text,p_plan text,p_price text,
 p_checkout text,p_subscription text,p_invoice text,
 p_start timestamptz,p_end timestamptz,p_reason text
) returns text
language plpgsql security invoker set search_path=''
as $body$
declare
 v_hash text; v_existing_hash text; v_object text;
 v_scope_sub text; v_scope_inv text; v_scope_checkout text;
 v_existing general_billing.live_membership_periods%rowtype;
 v_inserted text; v_blocked boolean;
begin
 if current_user <> 'postgres' then raise exception 'Owner only' using errcode='42501'; end if;
 if (select enabled from general_billing.release_control where singleton) is distinct from false
 or (select enabled from general_content.release_control where singleton) is distinct from false
 or (select enabled from premium_private.release_control where singleton) is distinct from false
 then raise exception 'Staging is disabled while release is open'; end if;
 if p_event_id is null or p_event_id !~ '^evt_[A-Za-z0-9]+$'
 or p_event_type is null or p_created_at is null or not pg_catalog.isfinite(p_created_at) or p_user_id is null
 or p_customer is null or p_customer !~ '^cus_[A-Za-z0-9]+$'
 or (p_checkout is not null and p_checkout !~ '^cs_live_[A-Za-z0-9]+$')
 or (p_subscription is not null and p_subscription !~ '^sub_[A-Za-z0-9]+$')
 or (p_invoice is not null and p_invoice !~ '^in_[A-Za-z0-9]+$')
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
  perform 1 from general_billing.plan_catalog where plan_id=p_plan and enabled=false and grants_adult_access=false and currency='AUD';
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
    and p_subscription is not null and p_checkout is null and p_invoice is null then
    v_scope_sub=p_subscription;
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
$body$;
revoke all on function general_billing.stage_live_reconciled_event(text,text,timestamptz,uuid,text,text,text,text,text,text,timestamptz,timestamptz,text)
 from public,anon,authenticated,service_role;
-- Never allow clients, service role or public to write to private tables.
revoke all on general_billing.live_customer_bindings,general_billing.live_checkout_reservations,
 general_billing.live_webhook_receipts,general_billing.live_membership_periods,
 general_billing.live_membership_suppressions from public,anon,authenticated,service_role;
commit;
