-- Owner-only, inert original Checkout -> subscription binding.
-- No service role RPC, no checkout, no grants, no release switch changes.
begin;
lock table general_billing.release_control, general_content.release_control,
 premium_private.release_control in share mode;
lock table general_billing.live_customer_bindings, general_billing.live_checkout_reservations,
 general_billing.live_webhook_receipts, general_billing.live_membership_periods,
 general_billing.live_membership_suppressions in access exclusive mode;
do $$begin
 if (select enabled from general_billing.release_control where singleton) is distinct from false
 or (select enabled from general_content.release_control where singleton) is distinct from false
 or (select enabled from premium_private.release_control where singleton) is distinct from false
 or exists(select 1 from general_billing.live_customer_bindings)
 or exists(select 1 from general_billing.live_checkout_reservations)
 or exists(select 1 from general_billing.live_webhook_receipts)
 or exists(select 1 from general_billing.live_membership_periods)
 or exists(select 1 from general_billing.live_membership_suppressions)
 then raise exception 'Subscription binding migration requires closed, empty ledgers'; end if;
end$$;
alter table general_billing.live_checkout_reservations
 add column stripe_subscription_id text unique,
 add column binding_event_id text unique,
 add column binding_event_created_at timestamptz,
 add constraint live_subscription_binding_shape check(
 (num_nonnulls(stripe_subscription_id,binding_event_id,binding_event_created_at)=0)
 or (num_nonnulls(stripe_subscription_id,binding_event_id,binding_event_created_at)=3
 and stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'
 and binding_event_id ~ '^evt_[A-Za-z0-9]+$'
 and pg_catalog.isfinite(binding_event_created_at)
 and binding_event_created_at>=created_at
 and stripe_checkout_id is not null
 and plan_id in ('general_premium_monthly','general_premium_annual'))),
 add constraint live_subscription_owner_plan_key unique(stripe_subscription_id,user_id,stripe_customer_id,plan_id),
 add constraint live_subscription_owner_key unique(stripe_subscription_id,user_id,stripe_customer_id);
-- MATCH SIMPLE deliberately permits null subscription for the one-time pass.
alter table general_billing.live_membership_periods
 add constraint live_period_subscription_binding_fk foreign key(stripe_subscription_id,user_id,stripe_customer_id,plan_id)
 references general_billing.live_checkout_reservations(stripe_subscription_id,user_id,stripe_customer_id,plan_id);
alter table general_billing.live_membership_suppressions
 add constraint live_suppression_subscription_binding_fk foreign key(stripe_subscription_id,user_id,stripe_customer_id)
 references general_billing.live_checkout_reservations(stripe_subscription_id,user_id,stripe_customer_id);

create function general_billing.protect_live_subscription_binding() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if old.stripe_subscription_id is not null then
  if tg_op='DELETE' then raise exception 'Bound subscription cannot be deleted' using errcode='23514'; end if;
  if new is distinct from old then raise exception 'Bound subscription is immutable' using errcode='23514'; end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end$$;
create trigger protect_live_subscription_binding before update or delete
 on general_billing.live_checkout_reservations for each row
 execute function general_billing.protect_live_subscription_binding();

-- Input is normalized independently verified evidence; SQL does NOT verify Stripe HMAC.
create function general_billing.stage_live_subscription_binding(
 p_event text,p_created timestamptz,p_user uuid,p_customer text,p_plan text,
 p_price text,p_checkout text,p_subscription text
) returns text language plpgsql security invoker set search_path='' as $$
declare r general_billing.live_checkout_reservations%rowtype;
begin
 if current_user<>'postgres' then raise exception 'Owner only' using errcode='42501'; end if;
 -- Same global lock as stage_live_reconciled_event.
 perform pg_catalog.pg_advisory_xact_lock(867541,20261210);
 perform 1 from general_billing.release_control where singleton for share;
 perform 1 from general_content.release_control where singleton for share;
 perform 1 from premium_private.release_control where singleton for share;
 if (select enabled from general_billing.release_control where singleton) is distinct from false
 or (select enabled from general_content.release_control where singleton) is distinct from false
 or (select enabled from premium_private.release_control where singleton) is distinct from false
 then raise exception 'Binding staging requires closed release'; end if;
 if p_event is null or p_event !~ '^evt_[A-Za-z0-9]+$'
 or p_created is null or not pg_catalog.isfinite(p_created) or p_created>pg_catalog.clock_timestamp()
 or p_user is null or p_customer is null or p_customer !~ '^cus_[A-Za-z0-9]+$'
 or p_checkout is null or p_checkout !~ '^cs_live_[A-Za-z0-9]+$'
 or p_subscription is null or p_subscription !~ '^sub_[A-Za-z0-9]+$'
 or p_plan is null or p_price is null or not (
 (p_plan='general_premium_monthly' and p_price='price_1Ukjbn6Y3OnFo1tHtILgD77t')
 or (p_plan='general_premium_annual' and p_price='price_1Ukjbp6Y3OnFo1tHLn93KS8w'))
 then raise exception 'Invalid binding evidence' using errcode='22023'; end if;
 perform 1 from general_billing.plan_catalog where plan_id=p_plan and enabled=false
 and currency='AUD' and grants_adult_access=false;
 if not found then raise exception 'Disabled ordinary plan required'; end if;
 select * into r from general_billing.live_checkout_reservations
 where stripe_checkout_id=p_checkout for update;
 if not found or r.user_id is distinct from p_user or r.stripe_customer_id is distinct from p_customer
 or r.plan_id is distinct from p_plan or r.stripe_price_id is distinct from p_price
 or p_created<r.created_at
 then raise exception 'Original reservation mismatch' using errcode='22023'; end if;
 if r.stripe_subscription_id is not null then
  if r.stripe_subscription_id=p_subscription and r.binding_event_id=p_event
  and r.binding_event_created_at=p_created then return 'already_bound_no_access'; end if;
  raise exception 'Immutable subscription binding conflict' using errcode='23505';
 end if;
 update general_billing.live_checkout_reservations set stripe_subscription_id=p_subscription,
 binding_event_id=p_event,binding_event_created_at=p_created
 where reservation_id=r.reservation_id;
 return 'binding_staged_no_access';
end$$;
revoke all on function general_billing.stage_live_subscription_binding(text,timestamptz,uuid,text,text,text,text,text)
 from public,anon,authenticated,service_role;
revoke all on function general_billing.protect_live_subscription_binding()
 from public,anon,authenticated,service_role;
revoke all on general_billing.live_checkout_reservations from public,anon,authenticated,service_role;
commit;
