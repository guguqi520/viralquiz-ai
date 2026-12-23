-- Dedicated EMPTY disposable database only. Synthetic numbers, no provider data.
\set ON_ERROR_STOP on
do $$begin
  if to_regnamespace('auth') is not null or to_regnamespace('admin_analytics') is not null then
    raise exception 'Requires an empty disposable google_play_reports_fixture database';
  end if;
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin;end if;
end$$;
create schema auth;
create schema admin_analytics;
create schema fixture;
grant usage on schema fixture to service_role;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,role text default 'authenticated',is_anonymous boolean default false,
  raw_app_meta_data jsonb default '{}',raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function fixture.assert(ok boolean,message text) returns void language plpgsql as $$begin if ok is not true then raise exception 'Play fixture: %',message;end if;end$$;
-- Exercise explicit revocation even in projects with broad service defaults.
alter default privileges grant all on tables to service_role;
alter default privileges grant all on functions to service_role;
\ir ../migrations/20261219063559_admin_google_play_reports_v1.sql
\ir ../migrations/20261219094323_admin_google_play_reports_launch_window_v1.sql
\ir ../migrations/20261223034209_admin_google_play_reports_events_v1.sql

select fixture.assert(admin_analytics.play_report_months('2026-12-19T10:00:00Z')='["202612"]'::jsonb,'December launch excludes November');
select fixture.assert(admin_analytics.play_report_months('2027-01-19T10:00:00Z')='["202612","202701"]'::jsonb,'January includes both available months in order');
select fixture.assert(admin_analytics.play_report_months('2026-12-01T07:59:00Z')='[]'::jsonb,'prelaunch Pacific month has no report requests');
select fixture.assert(admin_analytics.play_report_months('2027-01-01T07:59:00Z')='["202612"]'::jsonb,'month boundaries use Google Pacific timezone');
select fixture.assert(not has_function_privilege('service_role','admin_analytics.play_report_months(timestamptz)','execute'),'planner stays private');

insert into auth.users(id,email_confirmed_at,raw_app_meta_data) values
 ('11111111-1111-4111-8111-111111111111',now(),'{"analytics_admin":true}'),
 ('22222222-2222-4222-8222-222222222222',now(),'{}'),
 ('33333333-3333-4333-8333-333333333333',null,'{"analytics_admin":true}');
update auth.users set raw_user_meta_data='{"analytics_admin":true}' where id='22222222-2222-4222-8222-222222222222';

create function fixture.begin_sync() returns jsonb language plpgsql as $$begin
  update admin_analytics.play_report_state set last_attempt_at=clock_timestamp()-interval '61 seconds' where singleton;
  return public.vq_admin_google_play_reports_v1('11111111-1111-4111-8111-111111111111','begin_sync','{}');
end$$;
create function fixture.report(m text,d text,g text,r jsonb) returns jsonb language sql as $$
  select jsonb_build_object('report_month',m,'dimension',d,'generation',g,'checksum',repeat('a',64),'updated_at',clock_timestamp(),'rows',r)
$$;
create function fixture.payload(run uuid,objects jsonb,unchanged jsonb default '[]') returns jsonb language plpgsql as $$
declare months jsonb;missing jsonb;begin
  select admin_analytics.play_report_months(started_at) into months
    from admin_analytics.play_report_runs where id=run;
  select coalesce(jsonb_agg(jsonb_build_object('report_month',m,'dimension',d)),'[]'::jsonb) into missing
    from jsonb_array_elements_text(months) m cross join (values('total'),('country'),('language'),('app_version')) dimensions(d)
    where not exists(select 1 from jsonb_array_elements(objects||unchanged) o where o->>'report_month'=m and o->>'dimension'=d);
  return jsonb_build_object('run_id',run,'months',months,'objects',objects,'unchanged',unchanged,'missing',missing);
end$$;

select fixture.assert(not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='admin_analytics' and c.relkind='r' and (not c.relrowsecurity or not c.relforcerowsecurity)),'all tables force RLS');
select fixture.assert(not exists(select 1 from (values('anon'),('authenticated'),('service_role')) p(role_name)
  cross join (values('play_report_state'),('play_report_runs'),('play_report_objects'),('play_report_days')) t(table_name)
  where has_table_privilege(role_name,'admin_analytics.'||table_name,'select,insert,update,delete,truncate,references,trigger')),'no direct table access');
select fixture.assert(not has_function_privilege('anon','public.vq_admin_google_play_reports_v1(uuid,text,jsonb)','execute')
  and not has_function_privilege('authenticated','public.vq_admin_google_play_reports_v1(uuid,text,jsonb)','execute')
  and has_function_privilege('service_role','public.vq_admin_google_play_reports_v1(uuid,text,jsonb)','execute'),'RPC service only');
select fixture.assert(public.vq_admin_google_play_reports_v1(null,'dashboard','{}')->>'error'='admin_required','anonymous denied');
select fixture.assert(public.vq_admin_google_play_reports_v1('22222222-2222-4222-8222-222222222222','dashboard','{}')->>'error'='admin_required','editable metadata not admin');
select fixture.assert(public.vq_admin_google_play_reports_v1('33333333-3333-4333-8333-333333333333','dashboard','{}')->>'error'='admin_required','unverified denied');
select fixture.assert(public.vq_admin_google_play_reports_v1(null,'begin_sync','{}')->>'error'='admin_required','worker claims required');
select fixture.assert(public.vq_admin_google_play_reports_v1('11111111-1111-4111-8111-111111111111','dashboard','{}')#>>'{source,status}'='not_connected','no reports is not zero downloads');

do $$
declare
  admin constant uuid:='11111111-1111-4111-8111-111111111111';
  today date:=(clock_timestamp() at time zone 'America/Los_Angeles')::date;
  day1 date:=today-2;day2 date:=today-1;
  m text; a jsonb;b jsonb;total jsonb;countries jsonb;languages jsonb;objects jsonb;start jsonb;run uuid;result jsonb;data jsonb;unchanged jsonb;
  saved_success timestamptz;
begin
  -- Keep fixture dates in one month, including execution on the second of a month.
  if to_char(day1,'YYYYMM')<>to_char(day2,'YYYYMM') then day2:=day1;day1:=day1-1;end if;
  m:=to_char(day1,'YYYYMM');
  a:=jsonb_build_object('date',day1,'key','all','values',jsonb_build_object('downloads',3,'device_downloads',4,'updates',1,'uninstalls',0,'install_events',4,'update_events',7,'uninstall_events',2,'current_user_installs',5,'active_device_installs',5));
  b:=jsonb_build_object('date',day2,'key','all','values',jsonb_build_object('downloads',0,'device_downloads',0,'updates',0,'uninstalls',1,'install_events',0,'update_events',3,'uninstall_events',1,'current_user_installs',6,'active_device_installs',null));
  total:=fixture.report(m,'total','100',jsonb_build_array(a,b));
  countries:=fixture.report(m,'country','100',jsonb_build_array(
    jsonb_build_object('date',day1,'key','AU','values',jsonb_build_object('downloads',2,'install_events',3,'update_events',5,'current_user_installs',3)),
    jsonb_build_object('date',day1,'key','US','values',jsonb_build_object('downloads',1,'install_events',1,'update_events',2,'current_user_installs',2))));
  languages:=fixture.report(m,'language','100',jsonb_build_array(jsonb_build_object('date',day1,'key','__not_reported__','values',jsonb_build_object('downloads',999,'install_events',999))));
  objects:=jsonb_build_array(total,countries,languages);
  start:=fixture.begin_sync();perform fixture.assert(start->>'ok'='true','begin sync authorized');run:=(start->>'run_id')::uuid;
  perform fixture.assert(public.vq_admin_google_play_reports_v1(admin,'begin_sync','{}')->>'error'='sync_in_progress','concurrent sync blocked');
  result:=fixture.payload(run,objects);
  result:=public.vq_admin_google_play_reports_v1(admin,'commit_sync',jsonb_set(result,'{missing}',(result->'missing')-0));
  perform fixture.assert(result->>'error'='invalid_request','incomplete dimension manifest still rejected');
  perform fixture.assert(not exists(select 1 from admin_analytics.play_report_objects),'incomplete batch publishes nothing');
  result:=public.vq_admin_google_play_reports_v1(admin,'commit_sync',fixture.payload(run,objects));
  perform fixture.assert(result->>'ok'='true' and result->>'objects_synced'='3'
    and (result->>'objects_missing')::integer=4*jsonb_array_length(start->'months')-3,'complete variable-month batch published');
  data:=public.vq_admin_google_play_reports_v1(admin,'dashboard','{"days":30}');
  perform fixture.assert(data->>'ok'='true' and data#>>'{source,status}'='connected','dashboard connected');
  perform fixture.assert((select x->>'value'='3' from jsonb_array_elements(data->'totals') x where x->>'metric'='downloads'),'overview beats country and language without double count');
  perform fixture.assert((select x->>'value'='4' from jsonb_array_elements(data->'totals') x where x->>'metric'='install_events'),'install events separate from user installs');
  perform fixture.assert((select x->>'value'='10' from jsonb_array_elements(data->'totals') x where x->>'metric'='update_events'),'update events separate from installs');
  perform fixture.assert((select x->>'value'='3' from jsonb_array_elements(data->'totals') x where x->>'metric'='uninstall_events'),'uninstall event total is independent');
  perform fixture.assert((select x->>'value'='999' and x->>'key'='__not_reported__' from jsonb_array_elements(data->'breakdowns') x where x->>'metric'='install_events' and x->>'dimension'='language'),'unknown language preserved separately');
  perform fixture.assert(data#>>'{coverage,known_install_event_days}'='2','modern coverage distinguishes event report days');
  perform fixture.assert((select x->>'value'='6' and x->>'date'=day2::text from jsonb_array_elements(data->'snapshots') x where x->>'metric'='current_user_installs'),'snapshots latest not sum');
  perform fixture.assert((select x->'value'='null'::jsonb from jsonb_array_elements(data->'snapshots') x where x->>'metric'='active_device_installs'),'newest suppression stays unknown');
  perform fixture.assert(not exists(select 1 from jsonb_array_elements(data->'totals') x where x->>'metric' in ('current_user_installs','current_device_installs','total_user_installs','active_device_installs')),'snapshot absent from summed flows');
  perform fixture.assert(data#>>'{coverage,dau_available}'='false' and data#>>'{coverage,official_test_split}'='false','DAU and internal-test split unavailable');
  perform fixture.assert(not exists(select 1 from jsonb_array_elements(data->'series') x group by x->>'date',x->>'metric' having count(*)>1),'series one value per metric and day');
  perform fixture.assert((select count(*)=2 from jsonb_array_elements(data->'series') x where x->>'metric'='downloads'),'missing dates not zero filled');
  perform fixture.assert(not(data::text like '%generation%') and not(data::text like '%checksum%'),'private provenance not exposed to admin browser');
  -- Identical generations do not replace objects or duplicate days.
  start:=fixture.begin_sync();run:=(start->>'run_id')::uuid;
  result:=public.vq_admin_google_play_reports_v1(admin,'commit_sync',fixture.payload(run,objects));
  perform fixture.assert(result->>'objects_synced'='0','identical batch idempotent');
  perform fixture.assert((select count(*)=5 from admin_analytics.play_report_days),'identical batch never doubles rows');
  -- Corrected full object removes vanished rows, including an old country.
  total:=fixture.report(m,'total','200',jsonb_build_array(jsonb_set(a,'{values,downloads}','5')));
  countries:=fixture.report(m,'country','200',jsonb_build_array(jsonb_build_object('date',day1,'key','AU','values',jsonb_build_object('downloads',4))));
  start:=fixture.begin_sync();run:=(start->>'run_id')::uuid;
  result:=public.vq_admin_google_play_reports_v1(admin,'commit_sync',fixture.payload(run,jsonb_build_array(total,countries)));
  perform fixture.assert(result->>'ok'='true','corrected generation accepted');
  perform fixture.assert(not exists(select 1 from admin_analytics.play_report_days where dimension='country' and dimension_key='US'),'vanished country removed');
  perform fixture.assert(not exists(select 1 from admin_analytics.play_report_days where dimension='total' and report_date=day2),'vanished date removed');
  perform fixture.assert(exists(select 1 from admin_analytics.play_report_days where dimension='language'),'missing provider object preserves last successful data');
  -- A bad second object prevents even the valid first correction from publishing.
  start:=fixture.begin_sync();run:=(start->>'run_id')::uuid;
  result:=public.vq_admin_google_play_reports_v1(admin,'commit_sync',fixture.payload(run,jsonb_build_array(
    fixture.report(m,'total','300',jsonb_build_array(jsonb_set(a,'{values,downloads}','100'))),
    fixture.report(m,'country','300',jsonb_build_array(jsonb_build_object('date',day1,'key','AU','values',jsonb_build_object('downloads',-1)))))));
  perform fixture.assert(result->>'error'='invalid_report','malformed batch refused');
  perform fixture.assert((select metrics->>'downloads'='5' from admin_analytics.play_report_days where dimension='total'),'batch atomic on failure');
  perform public.vq_admin_google_play_reports_v1(admin,'fail_sync',jsonb_build_object('run_id',run,'error','invalid_report'));
  start:=fixture.begin_sync();run:=(start->>'run_id')::uuid;
  result:=public.vq_admin_google_play_reports_v1(admin,'commit_sync',fixture.payload(run,objects));
  perform fixture.assert(result->>'error'='stale_report_generation','old generation cannot roll back corrections');
  perform public.vq_admin_google_play_reports_v1(admin,'fail_sync',jsonb_build_object('run_id',run,'error','stale_report_generation'));
  -- Metadata-only retries are atomic and require the actual stored generation.
  select jsonb_agg(jsonb_build_object('report_month',report_month,'dimension',dimension,'generation',generation::text)) into unchanged from admin_analytics.play_report_objects;
  start:=fixture.begin_sync();run:=(start->>'run_id')::uuid;
  result:=public.vq_admin_google_play_reports_v1(admin,'commit_sync',fixture.payload(run,'[]',unchanged));
  perform fixture.assert(result->>'ok'='true' and result->>'objects_synced'='0','unchanged manifest succeeds without media rows');
  select last_success_at into saved_success from admin_analytics.play_report_state where singleton;
  start:=fixture.begin_sync();run:=(start->>'run_id')::uuid;
  result:=public.vq_admin_google_play_reports_v1(admin,'fail_sync',jsonb_build_object('run_id',run,'error','reports_permission_denied'));
  perform fixture.assert(result->>'ok'='true','permission failure persisted');
  perform fixture.assert((select last_success_at=saved_success and last_error='reports_permission_denied' from admin_analytics.play_report_state where singleton),'error preserves successful timestamp');
  perform fixture.assert((select metrics->>'downloads'='5' from admin_analytics.play_report_days where dimension='total'),'error preserves prior data');
  -- Revoked role is checked again at publication, after the Google fetch.
  start:=fixture.begin_sync();run:=(start->>'run_id')::uuid;
  update auth.users set raw_app_meta_data='{}' where id=admin;
  perform fixture.assert(public.vq_admin_google_play_reports_v1(admin,'commit_sync',fixture.payload(run,'[]',unchanged))->>'error'='admin_required','role revocation before commit blocks publication');
  perform fixture.assert(public.vq_admin_google_play_reports_v1(admin,'dashboard','{}')->>'error'='admin_required','role revocation blocks read');
  perform public.vq_admin_google_play_reports_v1(admin,'fail_sync',jsonb_build_object('run_id',run,'error','admin_required'));
  update auth.users set raw_app_meta_data='{"analytics_admin":true}' where id=admin;
end$$;

set role service_role;
select fixture.assert(public.vq_admin_google_play_reports_v1('11111111-1111-4111-8111-111111111111','dashboard','{"days":7}')->>'ok'='true','service RPC with current admin works');
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select fixture.assert(public.vq_admin_google_play_reports_v1('11111111-1111-4111-8111-111111111111','dashboard','{}')->>'error'='admin_required','user claims cannot bypass service gateway');
select set_config('request.jwt.claim.sub','',false);
reset role;
select jsonb_build_object('ok',true,'suite','google_play_reports_fixture') result;
