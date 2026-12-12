\set ON_ERROR_STOP on
-- Disposable database only; no production credentials or real personal data.
do $$begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
end$$;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,
  raw_app_meta_data jsonb not null default '{}',raw_user_meta_data jsonb not null default '{}',created_at timestamptz not null default now());
\ir ../design/player-analytics-reviewed.sql
create schema fixture;
create function fixture.assert(p_ok boolean,p_message text) returns void language plpgsql as $$
begin if p_ok is not true then raise exception 'Age fixture failed: %',p_message; end if; end; $$;
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
  ('11111111-1111-4111-8111-111111111111','legacy@example.invalid',now(),'{}'),
  ('22222222-2222-4222-8222-222222222222','new@example.invalid',now(),'{}'),
  ('33333333-3333-4333-8333-333333333333','admin@example.invalid',now(),'{"premium_editor":true}'),
  ('44444444-4444-4444-8444-444444444444','unverified@example.invalid',null,'{}');
select fixture.assert(public.vq_player_analytics_gateway_v1('11111111-1111-4111-8111-111111111111','profile_update',
  '{"marketing_opt_in":true,"consent_version":"2026-12-10"}')->>'ok'='true','synthetic legacy consent exists before migration');
\ir ../design/player-age-preferences-v1.sql

select fixture.assert(not has_function_privilege('authenticated','public.vq_player_analytics_gateway_v1(uuid,text,jsonb)','EXECUTE'),'client cannot supply a user UUID to gateway');
select fixture.assert(has_function_privilege('service_role','public.vq_player_analytics_gateway_v1(uuid,text,jsonb)','EXECUTE'),'old public RPC signature remains available to verified Edge');
select fixture.assert(not has_function_privilege('service_role','player_insights.analytics_base_v1(uuid,text,jsonb)','EXECUTE'),'old implementation is not a bypass');
select fixture.assert(not has_schema_privilege('authenticated','player_insights','USAGE'),'private age schema unavailable to client');
select fixture.assert(not has_table_privilege('service_role','player_insights.profiles','SELECT,UPDATE'),'age table has no direct API grants');
select fixture.assert((select bool_and(relrowsecurity and relforcerowsecurity) from pg_class where relnamespace='player_insights'::regnamespace and relkind='r'),'RLS remains forced');
select fixture.assert((select not marketing_opt_in and age_band is null and marketing_age_paused_at is not null
  and marketing_withdrawn_at is null and consent_source='age-policy' from player_insights.profiles where user_id='11111111-1111-4111-8111-111111111111'),
  'legacy unknown marketing is paused without fabricating a player withdrawal');
select fixture.assert((select count(*)=1 from player_insights.consent_history where user_id='11111111-1111-4111-8111-111111111111' and not opted_in and consent_source='age-policy'),'policy pause has one audit entry');
select fixture.assert(public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','profile_get','{}')#>>'{profile,age_policy_version}'='2026-12-12','client can detect deployed policy');
select fixture.assert(public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','profile_update',
  '{"marketing_opt_in":true,"consent_version":"2026-12-10"}')->>'error'='marketing_age_required','unknown age cannot opt in through old client');
select fixture.assert(public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','profile_update',
  '{"marketing_opt_in":false,"consent_version":"2026-12-10","preferred_difficulty":"hard"}')->>'ok'='true','unknown can withdraw and save survey');
select fixture.assert(public.vq_player_analytics_gateway_v1('44444444-4444-4444-8444-444444444444','age_update',
  '{"age_band":"18_or_over","age_policy_version":"2026-12-12"}')->>'error'='verified_email_required','unverified account cannot store declaration');
select fixture.assert(not exists(select 1 from player_insights.profiles where user_id='44444444-4444-4444-8444-444444444444'),'unverified profile not created');
do $$declare body jsonb;begin
  for body in select value from jsonb_array_elements('[
    {"age_band":"under_13","age_policy_version":"2026-12-12"},
    {"age_band":"18_or_over","age_policy_version":"old"},
    {"age_band":"18_or_over"},
    {"age_band":["18_or_over"],"age_policy_version":"2026-12-12"},
    {"age_band":null,"age_policy_version":"2026-12-12"},
    {"age_band":"18_or_over","age_policy_version":"2026-12-12","date_of_birth":"2000-01-01"},
    {"age_band":"18_or_over","age_policy_version":"2026-12-12","user_id":"11111111-1111-4111-8111-111111111111"},
    {"age_band":"18_or_over","age_policy_version":"2026-12-12","marketing_opt_in":true}
  ]') loop
    perform fixture.assert(public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','age_update',body)->>'error'='invalid_request','strict declaration payload');
  end loop;
end$$;
select fixture.assert(public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','age_update',
  '{"age_band":"13_17","age_policy_version":"2026-12-12"}')#>>'{profile,marketing_eligible}'='false','teen declaration is not marketing eligible');
select fixture.assert(public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','profile_update',
  '{"marketing_opt_in":true,"consent_version":"2026-12-10"}')->>'error'='marketing_age_required','teen cannot forge checkbox');
select fixture.assert(public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','age_update',
  '{"age_band":"18_or_over","age_policy_version":"2026-12-12"}')#>>'{profile,marketing_opt_in}'='false','adult declaration alone never opts in');
select fixture.assert(public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','profile_update',
  '{"marketing_opt_in":true,"consent_version":"2026-12-10"}')#>>'{profile,marketing_opt_in}'='true','eligible explicit opt-in succeeds');
do $$declare old_time timestamptz;old_count integer;begin
  select age_declared_at into old_time from player_insights.profiles where user_id='22222222-2222-4222-8222-222222222222';
  select count(*) into old_count from player_insights.consent_history;
  perform public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','age_update','{"age_band":"18_or_over","age_policy_version":"2026-12-12"}');
  perform fixture.assert((select age_declared_at=old_time from player_insights.profiles where user_id='22222222-2222-4222-8222-222222222222'),'same declaration retries do not rewrite evidence time');
  perform fixture.assert((select count(*)=old_count from player_insights.consent_history),'declaration retries do not manufacture consent');
end$$;
select fixture.assert(public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','age_update',
  '{"age_band":"13_17","age_policy_version":"2026-12-12"}')#>>'{profile,marketing_opt_in}'='false','teen correction atomically pauses marketing');
select fixture.assert((select marketing_withdrawn_at is null and consent_source='age-policy' and marketing_age_paused_at is not null
  from player_insights.profiles where user_id='22222222-2222-4222-8222-222222222222'),'correction pause is distinguished from withdrawal');
select fixture.assert(public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','age_update',
  '{"age_band":"18_or_over","age_policy_version":"2026-12-12"}')#>>'{profile,marketing_opt_in}'='false','returning to adult never resumes old opt-in');
do $$begin
  begin
    update player_insights.profiles set marketing_opt_in=true where user_id='11111111-1111-4111-8111-111111111111';
    raise exception 'NULL age passed marketing CHECK';
  exception when check_violation then null; end;
  begin
    update player_insights.profiles set age_band='18_or_over',age_declared_at=null where user_id='11111111-1111-4111-8111-111111111111';
    raise exception 'partial declaration passed CHECK';
  exception when check_violation then null; end;
end$$;
select fixture.assert(public.vq_player_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','admin_dashboard','{"consent":"opted_in"}')->>'total_players'='0','paused or unknown users are excluded from marketing dashboard');
select fixture.assert(public.vq_player_analytics_gateway_v1('11111111-1111-4111-8111-111111111111','event_batch',
  '{"events":[{"type":"start","round_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","sequence":0,"category":"logic","surface":"home","active_seconds":0,"answered_count":0,"correct_count":0,"timeouts_count":0,"question_count":5}]}')->>'ok'='true','existing account gameplay telemetry still works');
update player_insights.profiles set rate_window_count=60,rate_window_at=clock_timestamp() where user_id='22222222-2222-4222-8222-222222222222';
select fixture.assert(public.vq_player_analytics_gateway_v1('22222222-2222-4222-8222-222222222222','age_update',
  '{"age_band":"13_17","age_policy_version":"2026-12-12"}')->>'error'='rate_limited','age updates use original rate protection');
select fixture.assert((select age_band='18_or_over' from player_insights.profiles where user_id='22222222-2222-4222-8222-222222222222'),'limited declaration cannot mutate profile');
delete from auth.users where id='22222222-2222-4222-8222-222222222222';
select fixture.assert(not exists(select 1 from player_insights.profiles where user_id='22222222-2222-4222-8222-222222222222')
  and not exists(select 1 from player_insights.consent_history where user_id='22222222-2222-4222-8222-222222222222'),'account deletion removes age and consent evidence');
select 'PASS: coarse age, explicit marketing consent, old-client safety and private ownership';
