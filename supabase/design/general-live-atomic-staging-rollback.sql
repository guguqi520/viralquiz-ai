-- Explicit schema rollback of 20261210_general_live_atomic_staging.sql.
-- Execute only under reviewed owner control while ALL five Live tables are EMPTY,
-- and all three release controls are false. Never discard payment evidence.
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
 then raise exception 'Refuse schema rollback with open switches or any Live evidence'; end if;
end
$guard$;
drop function general_billing.stage_live_reconciled_event(text,text,timestamptz,uuid,text,text,text,text,text,text,timestamptz,timestamptz,text);
alter table general_billing.live_webhook_receipts drop column evidence_sha256;
alter table general_billing.live_membership_suppressions
 drop constraint live_suppression_one_scope,
 drop constraint live_suppression_binding_fk,
 drop column stripe_invoice_id,
 drop column stripe_customer_id,
 alter column user_id drop not null,
 add constraint live_membership_suppressions_check check(stripe_subscription_id is not null or stripe_checkout_id is not null);
drop index general_billing.live_period_invoice_once;
drop index general_billing.live_period_checkout_once;
alter table general_billing.live_membership_periods
 drop constraint live_period_exact_shape,
 drop constraint live_period_binding_fk;
alter table general_billing.live_checkout_reservations
 drop constraint live_reservation_exact_price,
 drop constraint live_reservation_binding_fk;
alter table general_billing.live_customer_bindings drop constraint live_binding_owner_customer_key;
-- RLS and revoked client/service permissions remain intact.
commit;
