\set ON_ERROR_STOP on
-- Disposable PostgreSQL 16 only. Synthetic accounts; no network or production keys.
do $$begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
end$$;
create schema auth;
create table auth.users (
  id uuid primary key,email varchar(255),email_confirmed_at timestamptz,
  raw_app_meta_data jsonb not null default '{}',raw_user_meta_data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
-- Deliberately hostile broad defaults: the migration must remove inherited grants.
alter default privileges grant usage on schemas to service_role;
alter default privileges grant all on tables to service_role;
alter default privileges grant all on sequences to service_role;
alter default privileges grant all on functions to service_role;
\ir ../design/player-analytics-reviewed.sql
create schema fixture;
create function fixture.assert(p_ok boolean,p_message text) returns void language plpgsql as $$
begin if p_ok is not true then raise exception 'Player fixture failed: %',p_message; end if; end; $$;
create function fixture.event(p_user uuid,p_round uuid,p_kind text,p_sequence integer default 0,
  p_active integer default 0,p_answered integer default 0,p_correct integer default 0,p_timeouts integer default 0,
  p_category text default 'logic',p_questions integer default 5,p_complete boolean default true)
returns jsonb language sql as $$
  select public.vq_player_analytics_gateway_v1(p_user,'event_batch',jsonb_build_object('events',jsonb_build_array(
    jsonb_build_object('type',p_kind,'round_id',p_round,'sequence',p_sequence,'category',p_category,'surface','home',
      'active_seconds',p_active,'answered_count',p_answered,'correct_count',p_correct,'timeouts_count',p_timeouts,'question_count',p_questions)
      ||case when p_kind='finish' then jsonb_build_object('completed',p_complete) else '{}'::jsonb end)));
$$;
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111','alice@example.invalid',now(),'{}','{}'),
  ('22222222-2222-4222-8222-222222222222','bob@example.invalid',now(),'{}','{"premium_editor":true}'),
  ('33333333-3333-4333-8333-333333333333','admin@example.invalid',now(),'{"premium_editor":true}','{}'),
  ('44444444-4444-4444-8444-444444444444','unverified@example.invalid',null,'{}','{}');

select fixture.assert(not has_function_privilege('anon','public.vq_player_analytics_gateway_v1(uuid,text,jsonb)','EXECUTE'),'anon cannot invoke server gateway');
select fixture.assert(not has_function_privilege('authenticated','public.vq_player_analytics_gateway_v1(uuid,text,jsonb)','EXECUTE'),'authenticated cannot substitute another UUID');
select fixture.assert(has_function_privilege('service_role','public.vq_player_analytics_gateway_v1(uuid,text,jsonb)','EXECUTE'),'server role has gateway execute');
select fixture.assert(not has_schema_privilege('authenticated','player_insights','USAGE'),'private schema inaccessible to normal users');
select fixture.assert(not has_table_privilege('anon','player_insights.rounds','SELECT'),'no public round reads');
select fixture.assert(not has_schema_privilege('service_role','player_insights','USAGE'),'broad server schema default explicitly revoked');
select fixture.assert(not has_table_privilege('service_role','player_insights.rounds','SELECT,INSERT,UPDATE,DELETE'),'broad server table defaults explicitly revoked');
select fixture.assert(not has_sequence_privilege('service_role','player_insights.consent_history_id_seq','USAGE,SELECT,UPDATE'),'broad server sequence defaults explicitly revoked');
select fixture.assert(not has_function_privilege('service_role','player_insights.dashboard(jsonb)','EXECUTE'),'server cannot bypass fresh admin gateway via helper');
select fixture.assert(not has_table_privilege('authenticated','player_insights.profiles','SELECT,INSERT,UPDATE,DELETE'),'no direct cross-user data operations');
select fixture.assert((select bool_and(c.relrowsecurity and c.relforcerowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='player_insights' and c.relkind='r'),'every private table forces RLS');
set role authenticated;
do $$begin
  begin
    perform public.vq_player_analytics_gateway_v1('11111111-1111-4111-8111-111111111111','profile_get','{}');
    raise exception 'untrusted role reached server gateway';
  exception when insufficient_privilege then null;
  end;
end$$;
reset role;

select fixture.assert(public.vq_player_analytics_gateway_v1('44444444-4444-4444-8444-444444444444','profile_get','{}')->>'error'='verified_email_required','unverified mailbox denied');
select fixture.assert(not exists(select 1 from player_insights.profiles where user_id='44444444-4444-4444-8444-444444444444'),'unverified profile not created');
select fixture.assert(public.vq_player_analytics_gateway_v1('11111111-1111-4111-8111-111111111111','profile_get','{}')#>>'{profile,marketing_opt_in}'='false','registration defaults to no marketing');
select fixture.assert(public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','profile_get','{}')#>>'{profile,preferred_categories}'='[]','initial survey is empty');
select fixture.assert(not(public.vq_player_analytics_gateway_v1('11111111-1111-4111-8111-111111111111','profile_get','{}')->'profile' ? 'email'),'own preference response contains no email list');

select fixture.assert(public.vq_player_analytics_gateway_v1('11111111-1111-4111-8111-111111111111','profile_update','{"marketing_opt_in":true}')->>'error'='consent_version_required','marketing grant requires version');
select fixture.assert(public.vq_player_analytics_gateway_v1('11111111-1111-4111-8111-111111111111','profile_update','{"marketing_opt_in":true,"consent_version":"2026-12-10"}')#>>'{profile,marketing_opt_in}'='true','explicit grant saved');
select fixture.assert((select marketing_opt_in_at is not null and consent_version='2026-12-10' and consent_source='player-preferences' from player_insights.profiles where user_id='11111111-1111-4111-8111-111111111111'),'grant records who when how and wording version');
select fixture.assert((select count(*)=1 from player_insights.consent_history),'one consent audit record');
select public.vq_player_analytics_gateway_v1('11111111-1111-4111-8111-111111111111','profile_update','{"marketing_opt_in":true,"consent_version":"2026-12-10"}');
select fixture.assert((select count(*)=1 from player_insights.consent_history),'identical retry does not duplicate consent');
select fixture.assert(public.vq_player_analytics_gateway_v1('11111111-1111-4111-8111-111111111111','profile_update','{"preferred_categories":["logic","visual"],"preferred_difficulty":"hard","preferred_session_minutes":10}')#>>'{profile,marketing_opt_in}'='true','survey save preserves opt-in');
select fixture.assert(public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','profile_update','{"user_id":"11111111-1111-4111-8111-111111111111","marketing_opt_in":false,"consent_version":"2026-12-10"}')->>'error'='invalid_request','body cannot override identity');
select fixture.assert((select marketing_opt_in from player_insights.profiles where user_id='11111111-1111-4111-8111-111111111111'),'other user cannot withdraw consent');
select fixture.assert(public.vq_player_analytics_gateway_v1('11111111-1111-4111-8111-111111111111','profile_update','{"marketing_opt_in":false,"consent_version":"2026-12-10"}')#>>'{profile,marketing_opt_in}'='false','own withdrawal immediate');
select fixture.assert((select marketing_withdrawn_at is not null and marketing_opt_in_at is not null from player_insights.profiles where user_id='11111111-1111-4111-8111-111111111111'),'withdrawal timestamp and earlier grant recorded');
select fixture.assert(public.vq_player_analytics_gateway_v1('11111111-1111-4111-8111-111111111111','profile_update','{"marketing_opt_in":true,"consent_version":"2026-12-10","preferred_categories":["private-free-text"]}')->>'error'='invalid_request','bad preferences fail atomically');
select fixture.assert((select not marketing_opt_in from player_insights.profiles where user_id='11111111-1111-4111-8111-111111111111'),'invalid mixed update cannot partially opt in');

select fixture.assert(fixture.event('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','start')#>>'{results,0,accepted}'='true','first round starts');
select fixture.assert(fixture.event('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','start')#>>'{results,0,reason}'='duplicate','start retry idempotent');
update player_insights.rounds set started_at=clock_timestamp()-interval '30 seconds',last_received_at=clock_timestamp()-interval '30 seconds' where round_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
select fixture.assert(fixture.event('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','progress',1,30,1,1)#>>'{results,0,active_seconds}'='30','server wall clock bounds time');
select fixture.assert(fixture.event('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','progress',1,30,1,1)#>>'{results,0,reason}'='duplicate','heartbeat retry cannot add time');
select fixture.assert(fixture.event('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','progress',2,20,1,1)#>>'{results,0,reason}'='stale','decreasing counters rejected');
select fixture.assert(fixture.event('22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','progress',2,30,1,1)#>>'{results,0,reason}'='unknown_round','other user round invisible');
select fixture.assert(fixture.event('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','finish',2,30,5,4,1)#>>'{results,0,accepted}'='true','completion saved');
select fixture.assert(fixture.event('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','progress',3,45,5,4,1)#>>'{results,0,reason}'='closed','closed round cannot collect time');
select fixture.assert((select active_seconds=30 and answered_count=5 and correct_count=4 and timeouts_count=1 and completed from player_insights.rounds where round_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'),'replays leave exact aggregate unchanged');

select fixture.event('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','start');
select fixture.event('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3','start',0,0,0,0,0,'visual');
select fixture.assert((select count(*)=1 from player_insights.rounds where user_id='11111111-1111-4111-8111-111111111111' and ended_at is null),'multiple tabs cannot accumulate concurrent sessions');
select fixture.assert(fixture.event('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','progress',1,30,1,1)#>>'{results,0,reason}'='closed','new round abandons previous');
update player_insights.rounds set started_at=clock_timestamp()-interval '5 minutes',last_received_at=clock_timestamp()-interval '5 minutes' where round_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';
select fixture.assert(fixture.event('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3','progress',1,600,1,1,0,'visual')#>>'{results,0,active_seconds}'='90','long gaps accept at most 90 seconds');
update player_insights.rounds set last_received_at=clock_timestamp()-interval '15 seconds' where round_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';
select fixture.assert(fixture.event('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3','progress',2,615,2,1,0,'visual')#>>'{results,0,active_seconds}'='105','next heartbeat adds only new delta');
select fixture.event('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4','start');
update player_insights.rounds set started_at=clock_timestamp()-interval '3 seconds',last_received_at=clock_timestamp()-interval '3 seconds' where round_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4';
select fixture.assert((fixture.event('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4','progress',1,500,1,1)#>>'{results,0,active_seconds}')::integer<=3,'claimed time never exceeds server wall time');
update player_insights.rounds set started_at=clock_timestamp()-interval '121 minutes' where round_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4';
select fixture.assert(fixture.event('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4','progress',2,515,2,1)#>>'{results,0,reason}'='closed','round expires after two hours');

select fixture.assert(public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','admin_dashboard','{}')->>'error'='admin_required','editable user metadata cannot grant admin');
select fixture.assert(public.vq_player_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','admin_dashboard','{"search":"ALICE","category":"logic"}')#>>'{total_players}'='1','admin search/category filters');
select fixture.assert(public.vq_player_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','admin_dashboard','{"search":"alice"}')#>>'{players,0,email}'='alice@example.invalid','admin joins verified email');
select fixture.assert(public.vq_player_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','admin_dashboard','{"search":"alice"}')#>>'{players,0,preferred_difficulty}'='hard','admin sees optional survey');
select fixture.assert(public.vq_player_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','admin_dashboard','{"consent":"opted_in"}')#>>'{total_players}'='0','withdrawal removes marketing eligibility');
update auth.users set raw_app_meta_data='{}' where id='33333333-3333-4333-8333-333333333333';
select fixture.assert(public.vq_player_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','admin_dashboard','{}')->>'error'='admin_required','admin revocation takes effect immediately');
update auth.users set raw_app_meta_data='{"premium_editor":true}' where id='33333333-3333-4333-8333-333333333333';

insert into player_insights.rounds(round_id,user_id,category,surface,question_count,started_at,ended_at)
  select md5('expired-fixture-'||i)::uuid,'22222222-2222-4222-8222-222222222222','trivia','home',5,
    now()-interval '91 days',now()-interval '91 days' from generate_series(1,505) i;
select fixture.assert(public.vq_player_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','admin_dashboard','{"search":"bob","days":90}')#>>'{totals,started_rounds}'='0','expired rows excluded even before all purged');
select fixture.assert((select count(*)=5 from player_insights.rounds where started_at<now()-interval '90 days'),'one request prunes at most 500');
select public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','profile_get','{}');
select fixture.assert(not exists(select 1 from player_insights.rounds where started_at<now()-interval '90 days'),'later traffic completes cleanup');

update player_insights.profiles set rate_window_at=now(),rate_window_count=60 where user_id='11111111-1111-4111-8111-111111111111';
select fixture.assert(public.vq_player_analytics_gateway_v1('11111111-1111-4111-8111-111111111111','profile_get','{}')->>'error'='rate_limited','request rate bounded');
update player_insights.profiles set rate_window_at=now()-interval '6 minutes' where user_id='11111111-1111-4111-8111-111111111111';
select fixture.assert(public.vq_player_analytics_gateway_v1('11111111-1111-4111-8111-111111111111','profile_get','{}')->>'ok'='true','rate window recovers');
insert into player_insights.rounds(round_id,user_id,category,surface,question_count,started_at,ended_at)
  select md5('start-rate-fixture-'||i)::uuid,'22222222-2222-4222-8222-222222222222','trivia','home',5,now(),now()
  from generate_series(1,120) i;
select fixture.assert(fixture.event('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','start')#>>'{results,0,reason}'='rate_limited','120 starts per hour bound');
delete from auth.users where id='11111111-1111-4111-8111-111111111111';
select fixture.assert(not exists(select 1 from player_insights.profiles where user_id='11111111-1111-4111-8111-111111111111')
  and not exists(select 1 from player_insights.rounds where user_id='11111111-1111-4111-8111-111111111111')
  and not exists(select 1 from player_insights.consent_history where user_id='11111111-1111-4111-8111-111111111111'),'account deletion cascades to all private data');
select 'PASS: player authorization, consent, replay, bounds, filters, retention and deletion fixtures' as result;
