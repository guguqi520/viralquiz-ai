-- Run after the disposable admin_analytics_fixture.sql in the same local CI database.
-- Never execute against an application's auth schema.
\set ON_ERROR_STOP on
do $$
begin
  if current_database() <> 'admin_analytics_fixture'
      or to_regprocedure('fixture.assert(boolean,text)') is null
      or to_regprocedure('auth.uid()') is not null then
    raise exception 'Expected the isolated admin fixture';
  end if;
end;
$$;
alter table auth.users add column role text default 'authenticated',
                       add column is_anonymous boolean default false;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
\ir ../migrations/20261217090000_admin_social_weekly_reports.sql

select fixture.assert((select relrowsecurity and relforcerowsecurity
  from pg_class where oid='admin_analytics.social_weekly_reports_v1'::regclass),
  'aggregate reports force RLS');
select fixture.assert(not exists (
  select 1 from (values('anon'),('authenticated'),('service_role')) principals(role_name)
  where has_table_privilege(role_name, 'admin_analytics.social_weekly_reports_v1',
                            'select, insert, update, delete, truncate, references, trigger')
), 'no direct client or service access');
select fixture.assert(not has_function_privilege('anon','public.vq_admin_social_reports_v1(uuid)','execute')
  and not has_function_privilege('authenticated','public.vq_admin_social_reports_v1(uuid)','execute')
  and has_function_privilege('service_role','public.vq_admin_social_reports_v1(uuid)','execute'),
  'only the server can call the read RPC');

-- The general fixture revokes admin 3, leaves admin 4, and gives 5 only editable metadata.
select fixture.assert(public.vq_admin_social_reports_v1('44444444-4444-4444-8444-444444444444') =
  '{"ok":true,"reports":[]}'::jsonb, 'verified admin can distinguish empty coverage from failure');
insert into auth.users(id,email_confirmed_at,raw_app_meta_data,role,is_anonymous) values
 ('77777777-7777-4777-8777-777777777777',null,'{"analytics_admin":true}','authenticated',false),
 ('88888888-8888-4888-8888-888888888888',now(),'{"analytics_admin":true}','authenticated',true),
 ('99999999-9999-4999-8999-999999999999',now(),'{"analytics_admin":true}','anon',false);
insert into admin_analytics.social_weekly_reports_v1 (period_start, period_end, summary, coverage)
 select date '2024-01-07'+7*i, date '2024-01-13'+7*i, 'summary '||i, 'aggregate only'
 from generate_series(0,27) i;
do $$
begin
  begin
    insert into admin_analytics.social_weekly_reports_v1(period_start,period_end,summary,coverage)
      values ('2024-01-07','2024-01-13','duplicate','sample');
    raise exception 'Duplicate period inserted';
  exception when unique_violation then null; end;
  begin
    insert into admin_analytics.social_weekly_reports_v1(period_start,period_end,summary,coverage)
      values ('2024-01-07','2024-01-15','bad length','sample');
    raise exception 'Invalid period inserted';
  exception when check_violation then null; end;
end;
$$;

set role service_role;
do $$
declare
  candidate uuid;
  result jsonb;
  admin_id constant uuid := '44444444-4444-4444-8444-444444444444';
begin
  foreach candidate in array array[null::uuid,
    '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333',
    '55555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666',
    '77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888',
    '99999999-9999-4999-8999-999999999999'] loop
    if public.vq_admin_social_reports_v1(candidate)
         is distinct from '{"ok":false,"error":"admin_required"}'::jsonb then
      raise exception 'Invalid caller received a report';
    end if;
  end loop;
  result := public.vq_admin_social_reports_v1(admin_id);
  if jsonb_array_length(result->'reports') is distinct from 26
     or result#>>'{reports,0,summary}' is distinct from 'summary 27'
     or result#>>'{reports,25,summary}' is distinct from 'summary 2'
     or (result#>'{reports,0}') - array['period_start','period_end','summary','coverage','generated_at']
          is distinct from '{}'::jsonb then
    raise exception 'Unexpected report fields, window or ordering';
  end if;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  if public.vq_admin_social_reports_v1(admin_id)
       is distinct from '{"ok":false,"error":"admin_required"}'::jsonb then
    raise exception 'Caller with end-user claims should not reach the server-only reader';
  end if;
end;
$$;
reset role;
update auth.users set raw_app_meta_data='{}' where id='44444444-4444-4444-8444-444444444444';
select fixture.assert(public.vq_admin_social_reports_v1('44444444-4444-4444-8444-444444444444')->>'error'
  ='admin_required','admin role revocation takes effect on the next read');
select jsonb_build_object('ok',true,'suite','admin_social_weekly_fixture') as result;
