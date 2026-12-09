-- Only a closed, entirely empty staging ledger can be rolled back.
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
 then raise exception 'Binding rollback requires closed, empty ledgers'; end if;
end$$;
alter table general_billing.live_membership_suppressions drop constraint live_suppression_subscription_binding_fk;
alter table general_billing.live_membership_periods drop constraint live_period_subscription_binding_fk;
drop trigger protect_live_subscription_binding on general_billing.live_checkout_reservations;
drop function general_billing.protect_live_subscription_binding();
drop function general_billing.stage_live_subscription_binding(text,timestamptz,uuid,text,text,text,text,text);
alter table general_billing.live_checkout_reservations
 drop constraint live_subscription_binding_shape,
 drop constraint live_subscription_owner_plan_key,
 drop constraint live_subscription_owner_key,
 drop column stripe_subscription_id,
 drop column binding_event_id,
 drop column binding_event_created_at;
commit;
