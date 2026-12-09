\set ON_ERROR_STOP on
-- Run only after the existing disposable atomic staging fixture.
do $$begin
 if current_database()<>'vq_live_staging_fixture' or current_user<>'postgres'
 then raise exception 'Disposable fixture only'; end if;
end$$;
\ir ../migrations/20261210_general_live_subscription_binding.sql
begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into general_billing.live_customer_bindings(user_id,stripe_customer_id)
 values ('00000000-0000-4000-8000-000000000001','cus_fixtureA'),
 ('00000000-0000-4000-8000-000000000002','cus_fixtureB');
insert into general_billing.live_checkout_reservations(user_id,plan_id,stripe_customer_id,stripe_price_id,stripe_checkout_id,created_at)
 values
 ('00000000-0000-4000-8000-000000000001','general_premium_monthly','cus_fixtureA','price_1Ukjbn6Y3OnFo1tHtILgD77t','cs_live_fixtureA',now()-interval '1 hour'),
 ('00000000-0000-4000-8000-000000000001','general_premium_annual','cus_fixtureA','price_1Ukjbp6Y3OnFo1tHLn93KS8w','cs_live_fixtureAnnual',now()-interval '1 hour'),
 ('00000000-0000-4000-8000-000000000002','general_premium_monthly','cus_fixtureB','price_1Ukjbn6Y3OnFo1tHtILgD77t','cs_live_fixtureB',now()-interval '1 hour');
do $test$
declare a uuid:='00000000-0000-4000-8000-000000000001';
 b uuid:='00000000-0000-4000-8000-000000000002';
 t timestamptz:=now()-interval '1 minute';
 v text; role_name text;
begin
 -- Invoice received before original Checkout must roll back its receipt.
 begin
  perform general_billing.stage_live_reconciled_event('evt_early','invoice.paid',t,a,'cus_fixtureA','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',null,'sub_fixtureA','in_fixture1',t,t+interval '1 month',null);
  raise exception 'Unbound invoice accepted';
 exception when foreign_key_violation then null; end;
 if exists(select 1 from general_billing.live_webhook_receipts) then raise exception 'Failed early invoice left receipt'; end if;
 begin
  perform general_billing.stage_live_subscription_binding('evt_bind',t,b,'cus_fixtureB','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t','cs_live_fixtureA','sub_fixtureA');
  raise exception 'Foreign binding accepted';
 exception when invalid_parameter_value then null; end;
 v:=general_billing.stage_live_subscription_binding('evt_bind',t,a,'cus_fixtureA','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t','cs_live_fixtureA','sub_fixtureA');
 if v<>'binding_staged_no_access' then raise exception 'Valid binding not staged'; end if;
 v:=general_billing.stage_live_subscription_binding('evt_bind',t,a,'cus_fixtureA','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t','cs_live_fixtureA','sub_fixtureA');
 if v<>'already_bound_no_access' then raise exception 'Replay not idempotent'; end if;
 begin
  perform general_billing.stage_live_subscription_binding('evt_bind2',t,b,'cus_fixtureB','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t','cs_live_fixtureB','sub_fixtureA');
  raise exception 'Subscription stolen by another owner';
 exception when unique_violation then null; end;
 begin
  update general_billing.live_checkout_reservations set stripe_subscription_id='sub_mutated' where stripe_checkout_id='cs_live_fixtureA';
  raise exception 'Bound row changed';
 exception when check_violation then null; end;
 begin
  delete from general_billing.live_checkout_reservations where stripe_checkout_id='cs_live_fixtureA';
  raise exception 'Bound row deleted';
 exception when check_violation then null; end;
 -- Same early invoice is retried once binding exists.
 v:=general_billing.stage_live_reconciled_event('evt_early','invoice.paid',t,a,'cus_fixtureA','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',null,'sub_fixtureA','in_fixture1',t,t+interval '1 month',null);
 if v<>'period_staged_no_access' then raise exception 'Bound invoice retry failed'; end if;
 begin
  perform general_billing.stage_live_reconciled_event('evt_wrongplan','invoice.paid',t,a,'cus_fixtureA','general_premium_annual','price_1Ukjbp6Y3OnFo1tHLn93KS8w',null,'sub_fixtureA','in_wrongplan',t,t+interval '1 year',null);
  raise exception 'Wrong plan accepted';
 exception when foreign_key_violation then null; end;
 begin
  perform general_billing.stage_live_reconciled_event('evt_unknownsub','customer.subscription.deleted',t,a,'cus_fixtureA',null,null,null,'sub_unknown',null,null,null,'cancellation');
  raise exception 'Unbound suppression accepted';
 exception when foreign_key_violation then null; end;
 v:=general_billing.stage_live_reconciled_event('evt_cancel','customer.subscription.deleted',t,a,'cus_fixtureA',null,null,null,'sub_fixtureA',null,null,null,'cancellation');
 if v<>'suppression_staged' then raise exception 'Bound suppression failed'; end if;
 v:=general_billing.stage_live_reconciled_event('evt_late','invoice.paid',t,a,'cus_fixtureA','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',null,'sub_fixtureA','in_late',t,t+interval '1 month',null);
 if v<>'period_staged_suppressed' then raise exception 'Late invoice resurrected cancellation'; end if;
 if exists(select 1 from general_billing.live_membership_periods where payment_verified or access_eligible or adult_access)
 or exists(select 1 from general_billing.live_checkout_reservations where customer_charge_authorized or adult_access)
 or exists(select 1 from general_billing.live_webhook_receipts where stripe_event_id in ('evt_wrongplan','evt_unknownsub'))
 then raise exception 'Unsafe or non-atomic write'; end if;
 foreach role_name in array array['anon','authenticated','service_role'] loop
  if has_function_privilege(role_name,'general_billing.stage_live_subscription_binding(text,timestamptz,uuid,text,text,text,text,text)','EXECUTE')
  or has_table_privilege(role_name,'general_billing.live_checkout_reservations','SELECT,INSERT,UPDATE,DELETE')
  then raise exception 'Unexpected privilege %',role_name; end if;
 end loop;
 update general_billing.release_control set enabled=true;
 begin
  perform general_billing.stage_live_subscription_binding('evt_annual',t,a,'cus_fixtureA','general_premium_annual','price_1Ukjbp6Y3OnFo1tHLn93KS8w','cs_live_fixtureAnnual','sub_annual');
  raise exception 'Open gate accepted';
 exception when raise_exception then
  if sqlerrm<>'Binding staging requires closed release' then raise; end if;
 end;
end
$test$;
rollback;
\ir ../design/general-live-subscription-binding-rollback.sql
do $$begin
 if to_regprocedure('general_billing.stage_live_subscription_binding(text,timestamptz,uuid,text,text,text,text,text)') is not null
 or exists(select 1 from information_schema.columns where table_schema='general_billing' and table_name='live_checkout_reservations' and column_name='stripe_subscription_id')
 then raise exception 'Binding rollback incomplete'; end if;
end$$;
\ir ../migrations/20261210_general_live_subscription_binding.sql
select 'PASS: immutable binding, early invoice retry, suppression, isolation and DDL rollback/reapply' as result;
