\set ON_ERROR_STOP on
-- Disposable PostgreSQL only. These accounts are synthetic, never production.
do $$begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin;end if;
end$$;
create schema auth;
create table auth.users(id uuid primary key,email text,role text default 'authenticated',email_confirmed_at timestamptz,
 is_anonymous boolean default false,banned_until timestamptz,deleted_at timestamptz,raw_app_meta_data jsonb default '{}',raw_user_meta_data jsonb default '{}');
alter default privileges grant usage on schemas to service_role;
alter default privileges grant all on tables to service_role;
alter default privileges grant all on sequences to service_role;
alter default privileges grant all on functions to service_role;
\ir ../design/account-deletion-request-v1.sql
create schema fixture;
create function fixture.assert(ok boolean,label text) returns void language plpgsql as $$begin if ok is not true then raise exception 'Deletion fixture: %',label;end if;end$$;
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
 ('11111111-1111-4111-8111-111111111111','one@example.invalid',now(),'{}','{}'),
 ('22222222-2222-4222-8222-222222222222','two@example.invalid',now(),'{}','{"premium_editor":true}'),
 ('33333333-3333-4333-8333-333333333333','operator@example.invalid',now(),'{"premium_editor":true}','{}'),
 ('44444444-4444-4444-8444-444444444444','unverified@example.invalid',null,'{}','{}');
select fixture.assert(not has_function_privilege('anon','public.vq_account_deletion_gateway_v1(uuid,text,jsonb)','EXECUTE'),'anonymous cannot invoke gateway');
select fixture.assert(not has_function_privilege('authenticated','public.vq_account_deletion_gateway_v1(uuid,text,jsonb)','EXECUTE'),'client cannot substitute actor UUID');
select fixture.assert(has_function_privilege('service_role','public.vq_account_deletion_gateway_v1(uuid,text,jsonb)','EXECUTE'),'server can invoke gateway');
select fixture.assert(not has_schema_privilege('service_role','account_deletion','USAGE'),'hostile broad server defaults removed');
select fixture.assert(not has_table_privilege('service_role','account_deletion.requests','SELECT,INSERT,UPDATE,DELETE'),'server cannot bypass gateway through tables');
select fixture.assert(not has_table_privilege('authenticated','account_deletion.requests','SELECT,INSERT,UPDATE,DELETE'),'no direct client table access');
select fixture.assert(not has_sequence_privilege('service_role','account_deletion.events_id_seq','USAGE,SELECT,UPDATE'),'no inherited sequence access');
select fixture.assert((select bool_and(c.relrowsecurity and c.relforcerowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='account_deletion' and c.relkind='r'),'all private tables force RLS');
set role authenticated;
do $$begin begin perform public.vq_account_deletion_gateway_v1('11111111-1111-4111-8111-111111111111','status','{}');raise exception 'public gateway bypass';exception when insufficient_privilege then null;end;end$$;
reset role;
do $$declare
 u uuid:='11111111-1111-4111-8111-111111111111';other_user uuid:='22222222-2222-4222-8222-222222222222';admin_id uuid:='33333333-3333-4333-8333-333333333333';
 response jsonb;first_receipt jsonb;rid uuid;request_count integer;
 payload jsonb:='{"confirmed":true,"confirmation_version":"2026-12-11","locale":"zh-CN"}';
begin
 perform fixture.assert(public.vq_account_deletion_gateway_v1('44444444-4444-4444-8444-444444444444','submit',payload)->>'error'='verified_email_required','unverified account denied');
 update auth.users set is_anonymous=true where id=u;
 perform fixture.assert(public.vq_account_deletion_gateway_v1(u,'submit',payload)->>'error'='verified_email_required','anonymous account denied');
 update auth.users set is_anonymous=false,banned_until=clock_timestamp()+interval '1 day' where id=u;
 perform fixture.assert(public.vq_account_deletion_gateway_v1(u,'submit',payload)->>'error'='verified_email_required','banned account denied');
 update auth.users set banned_until=null where id=u;
 perform fixture.assert(public.vq_account_deletion_gateway_v1(u,'submit',payload-'confirmed')->>'error'='confirmation_required','explicit confirmation required');
 perform fixture.assert(public.vq_account_deletion_gateway_v1(u,'submit',payload||jsonb_build_object('user_id',other_user))->>'error'='confirmation_required','payload cannot choose owner');
 response:=public.vq_account_deletion_gateway_v1(u,'submit',payload);first_receipt:=response->'request';rid:=(first_receipt->>'request_id')::uuid;
 perform fixture.assert(response->>'ok'='true' and first_receipt->>'status'='requested','request saved');
 perform fixture.assert((first_receipt->>'target_by')::timestamptz-(first_receipt->>'requested_at')::timestamptz=interval '30 days','bounded processing target');
 perform fixture.assert(public.vq_account_deletion_gateway_v1(u,'submit',payload)->'request'=first_receipt,'retry returns identical receipt and deadline');
 perform fixture.assert((select count(*)=1 from account_deletion.requests),'one open request');
 perform fixture.assert((select count(*)=1 from account_deletion.events),'no duplicate audit on retry');
 perform fixture.assert(public.vq_account_deletion_gateway_v1(other_user,'status','{}')->'request'='null'::jsonb,'other account cannot read receipt');
 perform fixture.assert(public.vq_account_deletion_gateway_v1(other_user,'cancel',jsonb_build_object('request_id',rid))->>'error'='request_not_found','other account cannot withdraw');
 perform fixture.assert(public.vq_account_deletion_gateway_v1(other_user,'admin_queue','{}')->>'error'='admin_required','editable user metadata grants nothing');
 response:=public.vq_account_deletion_gateway_v1(admin_id,'admin_queue','{}');
 perform fixture.assert(response#>>'{requests,0,user_id}'=u::text,'only authorized queue exposes fulfillment UUID');
 perform fixture.assert(position('@' in response::text)=0 and position('email' in response::text)=0,'queue contains no emails');
 update auth.users set raw_app_meta_data='{}' where id=admin_id;
 perform fixture.assert(public.vq_account_deletion_gateway_v1(admin_id,'admin_queue','{}')->>'error'='admin_required','admin authorization checked fresh');
 update auth.users set raw_app_meta_data='{"premium_editor":true}' where id=admin_id;
 response:=public.vq_account_deletion_gateway_v1(admin_id,'admin_start',jsonb_build_object('request_id',rid));
 perform fixture.assert(response#>>'{request,status}'='processing','manual processing starts without erasure');
 perform fixture.assert(exists(select 1 from auth.users where id=u),'start does not delete Auth');
 perform fixture.assert(public.vq_account_deletion_gateway_v1(u,'cancel',jsonb_build_object('request_id',rid))->>'error'='request_closed','processing cannot race a withdrawal');
 perform fixture.assert(public.vq_account_deletion_gateway_v1(admin_id,'admin_complete',jsonb_build_object('request_id',rid,'cleanup_confirmed',true,'notification_confirmed',true))->>'error'='account_still_exists','cannot falsely complete while Auth exists');
 -- Simulate a separately authorized operator action inside this disposable fixture only.
 delete from auth.users where id=u;
 perform fixture.assert((select user_id is null from account_deletion.requests where id=rid),'minimal receipt survives real Auth deletion without user identifier');
 perform fixture.assert(public.vq_account_deletion_gateway_v1(admin_id,'admin_complete',jsonb_build_object('request_id',rid,'cleanup_confirmed',true))->>'error'='completion_confirmation_required','manual completion notification attestation required');
 response:=public.vq_account_deletion_gateway_v1(admin_id,'admin_complete',jsonb_build_object('request_id',rid,'cleanup_confirmed',true,'notification_confirmed',true));
 perform fixture.assert(response#>>'{request,status}'='completed','completion follows actual absence and both acknowledgements');
 perform fixture.assert((select count(*)=3 from account_deletion.events where request_id=rid),'bounded audit contains requested processing completion');
 perform fixture.assert(public.vq_account_deletion_gateway_v1(u,'status','{}')->>'error'='verified_email_required','deleted identity cannot query status');
 update account_deletion.requests set closed_at=clock_timestamp()-interval '91 days' where id=rid;
 perform public.vq_account_deletion_gateway_v1(other_user,'status','{}');
 perform fixture.assert(not exists(select 1 from account_deletion.requests where id=rid),'terminal records pruned after retention');
 perform fixture.assert(not exists(select 1 from account_deletion.events where request_id=rid),'event records cascade with receipt cleanup');
 response:=public.vq_account_deletion_gateway_v1(other_user,'submit',payload);rid:=(response#>>'{request,request_id}')::uuid;
 perform fixture.assert(public.vq_account_deletion_gateway_v1(other_user,'cancel',jsonb_build_object('request_id',rid))#>>'{request,status}'='cancelled','owner may withdraw before processing');
 perform fixture.assert(exists(select 1 from auth.users where id=other_user),'withdrawal preserves account');
 for request_count in 1..2 loop
  response:=public.vq_account_deletion_gateway_v1(other_user,'submit',payload);rid:=(response#>>'{request,request_id}')::uuid;
  perform public.vq_account_deletion_gateway_v1(other_user,'cancel',jsonb_build_object('request_id',rid));
 end loop;
 perform fixture.assert(public.vq_account_deletion_gateway_v1(other_user,'submit',payload)->>'error'='rate_limited','new-request churn bounded to three per day');
 update account_deletion.rate_limits set calls=60 where user_id=other_user;
 perform fixture.assert(public.vq_account_deletion_gateway_v1(other_user,'status','{}')->>'error'='rate_limited','per-account request throttling');
end$$;
