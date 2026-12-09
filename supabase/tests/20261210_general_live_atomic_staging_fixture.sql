\set ON_ERROR_STOP on
-- DISPOSABLE CI database only. Never execute against Sydney or a shared DB.
do $$begin
 if current_database() <> 'vq_live_staging_fixture' or current_user <> 'postgres'
 or exists(select 1 from pg_namespace where nspname in ('auth','general_billing','general_content','premium_private'))
 then raise exception 'Requires new disposable fixture database'; end if;
end$$;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema general_billing;
create schema general_content;
create schema premium_private;
create table auth.users(id uuid primary key);
create table general_billing.plan_catalog(plan_id text primary key,billing_kind text not null,currency text not null,enabled boolean not null,grants_adult_access boolean not null);
insert into general_billing.plan_catalog values
 ('general_pass_3d','one_time','AUD',false,false),
 ('general_premium_monthly','recurring','AUD',false,false),
 ('general_premium_annual','recurring','AUD',false,false);
create table general_billing.release_control(singleton boolean primary key,enabled boolean not null);
create table general_content.release_control(singleton boolean primary key,enabled boolean not null);
create table premium_private.release_control(singleton boolean primary key,enabled boolean not null);
insert into general_billing.release_control values(true,false);
insert into general_content.release_control values(true,false);
insert into premium_private.release_control values(true,false);
\ir ../migrations/20261209_general_live_identity_reservations.sql
\ir ../migrations/20261209_general_live_reconciliation_inert.sql
\ir ../migrations/20261210_general_live_atomic_staging.sql

begin;
set local timezone='UTC';
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into general_billing.live_customer_bindings(user_id,stripe_customer_id)
 values ('00000000-0000-4000-8000-000000000001','cus_fixtureA'),
 ('00000000-0000-4000-8000-000000000002','cus_fixtureB');
insert into general_billing.live_checkout_reservations(user_id,plan_id,stripe_customer_id,stripe_price_id,stripe_checkout_id)
 values ('00000000-0000-4000-8000-000000000001','general_pass_3d','cus_fixtureA','price_1Ukjbl6Y3OnFo1tHua6zVpMY','cs_live_fixtureA');

do $test$
declare a uuid:='00000000-0000-4000-8000-000000000001';
 b uuid:='00000000-0000-4000-8000-000000000002';
 t timestamptz:='2026-12-10 00:00:00+00';
 n int; out text;
begin
 -- Reject cross-owner insert directly; NOT merely a function check.
 begin
  insert into general_billing.live_checkout_reservations(user_id,plan_id,stripe_customer_id,stripe_price_id)
  values (b,'general_pass_3d','cus_fixtureA','price_1Ukjbl6Y3OnFo1tHua6zVpMY');
  raise exception 'cross-owner reservation accepted';
 exception when foreign_key_violation then null; end;
 begin
  insert into general_billing.live_checkout_reservations(user_id,plan_id,stripe_customer_id,stripe_price_id)
  values (a,'general_pass_3d','cus_fixtureA','price_wrong');
  raise exception 'wrong price accepted';
 exception when check_violation then null; end;
 -- Refund BEFORE paid event, invoice scoped.
 out:=general_billing.stage_live_reconciled_event('evt_refund1','refund.created',t,a,'cus_fixtureA',null,null,null,null,'in_fixture1',null,null,'refund');
 if out <> 'suppression_staged' then raise exception 'refund was not staged'; end if;
 out:=general_billing.stage_live_reconciled_event('evt_invoice1','invoice.paid',t,a,'cus_fixtureA','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',null,'sub_fixtureA','in_fixture1',t,t+interval '1 month',null);
 if out <> 'period_staged_suppressed' then raise exception 'out-of-order refund did not suppress'; end if;
 out:=general_billing.stage_live_reconciled_event('evt_invoice1','invoice.paid',t,a,'cus_fixtureA','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',null,'sub_fixtureA','in_fixture1',t,t+interval '1 month',null);
 if out <> 'already_staged' then raise exception 'event replay not idempotent'; end if;
 out:=general_billing.stage_live_reconciled_event('evt_invoice1duplicate','invoice.paid',t,a,'cus_fixtureA','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',null,'sub_fixtureA','in_fixture1',t,t+interval '1 month',null);
 if out <> 'period_staged_suppressed' then raise exception 'second event for same invoice not suppressed'; end if;
 select count(*) into n from general_billing.live_membership_periods where stripe_invoice_id='in_fixture1';
 if n <> 1 then raise exception 'duplicate invoice periods'; end if;
 -- Same event or same invoice with changed interval must not create a receipt.
 begin
  perform general_billing.stage_live_reconciled_event('evt_invoice1','invoice.paid',t,a,'cus_fixtureA','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',null,'sub_fixtureA','in_fixture1',t,t+interval '2 months',null);
  raise exception 'conflicting event accepted';
 exception when unique_violation then null; end;
 begin
  perform general_billing.stage_live_reconciled_event('evt_conflict','invoice.paid',t,a,'cus_fixtureA','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',null,'sub_fixtureA','in_fixture1',t,t+interval '2 months',null);
  raise exception 'conflicting invoice accepted';
 exception when unique_violation then null; end;
 if exists(select 1 from general_billing.live_webhook_receipts where stripe_event_id='evt_conflict') then raise exception 'non-atomic receipt'; end if;
 -- A negative event must not claim another customer's known invoice.
 begin
  perform general_billing.stage_live_reconciled_event('evt_wrongrefund','refund.created',t,b,'cus_fixtureB',null,null,null,null,'in_fixture1',null,null,'refund');
  raise exception 'foreign invoice suppression accepted';
 exception when unique_violation then null; end;
 if exists(select 1 from general_billing.live_webhook_receipts where stripe_event_id='evt_wrongrefund') then raise exception 'foreign suppression left receipt'; end if;
 -- Negative-first event with wrong owner cannot silently poison a later paid event.
 out:=general_billing.stage_live_reconciled_event('evt_earlyconflict','refund.created',t,b,'cus_fixtureB',null,null,null,null,'in_fixtureEarly',null,null,'refund');
 if out <> 'suppression_staged' then raise exception 'early staged event absent'; end if;
 begin
  perform general_billing.stage_live_reconciled_event('evt_earlypaid','invoice.paid',t,a,'cus_fixtureA','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',null,'sub_fixtureA','in_fixtureEarly',t,t+interval '1 month',null);
  raise exception 'ownership conflict ignored';
 exception when unique_violation then null; end;
 if exists(select 1 from general_billing.live_webhook_receipts where stripe_event_id='evt_earlypaid') then raise exception 'ownership conflict left receipt'; end if;
 -- Different invoice on same sub not poisoned by old invoice refund.
 out:=general_billing.stage_live_reconciled_event('evt_invoice2','invoice.paid',t,a,'cus_fixtureA','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',null,'sub_fixtureA','in_fixture2',t+interval '1 month',t+interval '2 months',null);
 if out <> 'period_staged_no_access' then raise exception 'old invoice refund blocked unrelated renewal'; end if;
 -- Failed renewal and cancellation are deliberately subscription scoped;
 -- later paid evidence remains suppressed until a reviewed recovery exists.
 out:=general_billing.stage_live_reconciled_event('evt_fail1','invoice.payment_failed',t,a,'cus_fixtureA',null,null,null,'sub_fixtureA',null,null,null,'failed_renewal');
 if out <> 'suppression_staged' then raise exception 'failed renewal not staged'; end if;
 out:=general_billing.stage_live_reconciled_event('evt_invoice3','invoice.paid',t,a,'cus_fixtureA','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',null,'sub_fixtureA','in_fixture3',t,t+interval '1 month',null);
 if out <> 'period_staged_suppressed' then raise exception 'failed renewal resurrected'; end if;
 out:=general_billing.stage_live_reconciled_event('evt_cancel1','customer.subscription.deleted',t,a,'cus_fixtureA',null,null,null,'sub_fixtureA',null,null,null,'cancellation');
 if out <> 'suppression_staged' then raise exception 'cancellation not staged'; end if;
 -- Bound 72-hour pass.
 out:=general_billing.stage_live_reconciled_event('evt_pass1','checkout.session.completed',t,a,'cus_fixtureA','general_pass_3d','price_1Ukjbl6Y3OnFo1tHua6zVpMY','cs_live_fixtureA',null,null,t,t+interval '72 hours',null);
 if out <> 'period_staged_no_access' then raise exception 'bound pass not staged'; end if;
 out:=general_billing.stage_live_reconciled_event('evt_dispute1','charge.dispute.created',t,a,'cus_fixtureA',null,null,'cs_live_fixtureA',null,null,null,null,'dispute');
 if out <> 'suppression_staged' then raise exception 'dispute not staged'; end if;
 out:=general_billing.stage_live_reconciled_event('evt_pass2','checkout.session.async_payment_succeeded',t,a,'cus_fixtureA','general_pass_3d','price_1Ukjbl6Y3OnFo1tHua6zVpMY','cs_live_fixtureA',null,null,t,t+interval '72 hours',null);
 if out <> 'period_staged_suppressed' then raise exception 'pass resurrected after dispute'; end if;
 begin
  perform general_billing.stage_live_reconciled_event('evt_wrongowner','invoice.paid',t,b,'cus_fixtureA','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',null,'sub_fixtureA','in_fixture4',t,t+interval '1 month',null);
  raise exception 'wrong owner accepted';
 exception when invalid_parameter_value then null; end;
 begin
  perform general_billing.stage_live_reconciled_event('evt_shortpass','checkout.session.completed',t,a,'cus_fixtureA','general_pass_3d','price_1Ukjbl6Y3OnFo1tHua6zVpMY','cs_live_fixtureA',null,null,t,t+interval '71 hours',null);
  raise exception 'short pass accepted';
 exception when invalid_parameter_value then null; end;
 if exists(select 1 from general_billing.live_membership_periods where payment_verified or access_eligible or adult_access)
 or exists(select 1 from general_billing.live_webhook_receipts where created_by_worker or adult_access or processing_state<>'pending_verification')
 or exists(select 1 from general_billing.live_checkout_reservations where customer_charge_authorized or adult_access)
 or exists(select 1 from general_billing.live_customer_bindings where provider_verified)
 then raise exception 'staging authorized something'; end if;
end
$test$;

-- Check RLS and direct privileges including the service role.
do $$declare r record; role_name text;
begin
 for r in select c.oid,c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='general_billing' and c.relname like 'live_%' and c.relkind='r' loop
  if not r.relrowsecurity then raise exception 'RLS disabled for %',r.relname; end if;
  foreach role_name in array array['anon','authenticated','service_role'] loop
   if has_table_privilege(role_name,r.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
   then raise exception 'Unexpected privilege % %',role_name,r.relname; end if;
  end loop;
 end loop;
 foreach role_name in array array['anon','authenticated','service_role'] loop
  if has_function_privilege(role_name,'general_billing.stage_live_reconciled_event(text,text,timestamptz,uuid,text,text,text,text,text,text,timestamptz,timestamptz,text)','EXECUTE')
  then raise exception 'Unexpected execute for %',role_name; end if;
 end loop;
end$$;
-- In the isolated database only, confirm a raised release gate stops the writer.
update general_billing.release_control set enabled=true;
do $$begin
 begin
  perform general_billing.stage_live_reconciled_event('evt_blocked','invoice.paid',now(),'00000000-0000-4000-8000-000000000001','cus_fixtureA','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',null,'sub_fixtureA','in_fixture99',now(),now()+interval '1 month',null);
  raise exception 'Writer ignored closed staging gate' using errcode='22023';
 exception when raise_exception then
  if sqlerrm <> 'Staging is disabled while release is open' then raise; end if;
 end;
end$$;
rollback;
do $$begin
 if exists(select 1 from general_billing.live_webhook_receipts)
 or exists(select 1 from general_billing.live_membership_periods)
 or exists(select 1 from general_billing.live_membership_suppressions)
 or exists(select 1 from general_billing.live_customer_bindings)
 or exists(select 1 from general_billing.live_checkout_reservations)
 or (select enabled from general_billing.release_control where singleton) is distinct from false
 then raise exception 'Fixture rollback failed'; end if;
end$$;
select 'PASS: atomic staging / no production provider or entitlement access / fixture rollback' as result;

-- Exercise DDL rollback and re-application only after the fixture rows are gone.
\ir ../design/general-live-atomic-staging-rollback.sql
do $$begin
 if to_regprocedure('general_billing.stage_live_reconciled_event(text,text,timestamptz,uuid,text,text,text,text,text,text,timestamptz,timestamptz,text)') is not null
 or exists(select 1 from information_schema.columns where table_schema='general_billing' and table_name='live_membership_suppressions' and column_name='stripe_invoice_id')
 or exists(select 1 from pg_indexes where schemaname='general_billing' and indexname='live_period_invoice_once')
 or exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='general_billing' and c.relname like 'live_%' and c.relkind='r' and not c.relrowsecurity)
 then raise exception 'DDL rollback did not restore inert schema'; end if;
end$$;
\ir ../migrations/20261210_general_live_atomic_staging.sql
select 'PASS: guarded DDL rollback and reapplication' as result;
