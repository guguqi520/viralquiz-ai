-- Disposable PostgreSQL only. Run after admin_analytics_fixture.sql and
-- website_journey_fixture.sql in the same isolated database.
\ir ../migrations/20261230063600_admin_website_ga4_countries.sql

do $test$
declare
  app_role text;
  admin_id constant uuid := '33333333-3333-4333-8333-333333333333';
  prop constant text := '571844680';
  zone_id constant text := 'Pacific/Kiritimati';
  local_day date := (statement_timestamp() at time zone zone_id)::date;
  day_a date := local_day - 2;
  fetched timestamptz := (local_day::timestamp at time zone zone_id) - interval '10 minutes';
  rows_a jsonb := '[{"country_code":"unknown","sessions":0,"active_users":1},
                     {"country_code":"AU","sessions":4,"active_users":2}]';
  rows_b jsonb := '[{"country_code":"AU","sessions":3,"active_users":2}]';
  before_data jsonb;
  result jsonb;
  bad jsonb;
  filters jsonb;
begin
  perform fixture.assert((select relrowsecurity and relforcerowsecurity from pg_class
    where oid='admin_analytics.website_ga4_countries'::regclass),'GA4 table forces RLS');
  foreach app_role in array array['anon','authenticated','service_role'] loop
    perform fixture.assert(not has_table_privilege(app_role,'admin_analytics.website_ga4_countries',
        'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'),'no direct table access');
    perform fixture.assert(not has_function_privilege(app_role,
        'admin_analytics.import_website_ga4_day(text,date,text,jsonb,timestamptz,boolean)','execute'),
        'no application role can run imports');
    perform fixture.assert(not has_function_privilege(app_role,'admin_analytics.dashboard(uuid,jsonb)','execute')
      and not has_function_privilege(app_role,'admin_analytics.dashboard_before_ga4(uuid,jsonb)','execute'),
      'private dashboard access still requires the service gateway');
  end loop;

  before_data := public.vq_admin_analytics_gateway_v1(admin_id,'dashboard','{"days":7}');
  perform fixture.assert(before_data#>'{website_countries,rows}'='[]'::jsonb
    and before_data#>'{website_countries,timezone}'='null'::jsonb
    and before_data#>>'{coverage,website_countries_available}'='false','no inferred countries before import');
  perform fixture.assert(public.vq_admin_analytics_gateway_v1(admin_id,'dashboard','{"days":9}')->>'error'
    = 'invalid_request','preserve original filter validation');

  result := admin_analytics.import_website_ga4_day(prop,day_a,zone_id,rows_a,fetched,true);
  perform fixture.assert(result->>'written'='2','two reported country rows');
  result := admin_analytics.import_website_ga4_day(prop,day_a,zone_id,
    jsonb_build_array(rows_a->1,rows_a->0),fetched,true);
  perform fixture.assert(result='{"status":"unchanged","written":0}'::jsonb,'same snapshot may be replayed in any order');
  result := admin_analytics.import_website_ga4_day(prop,day_a,zone_id,'[]',fetched,true);
  perform fixture.assert(result='{"status":"no_data","written":0}'::jsonb,'empty fetch does not overwrite');
  result := admin_analytics.import_website_ga4_day(prop,local_day-6,zone_id,rows_b,fetched,true);
  result := admin_analytics.import_website_ga4_day(prop,local_day-7,zone_id,rows_b,fetched,true);

  result := public.vq_admin_analytics_gateway_v1(admin_id,'dashboard','{"days":7,"platform":"web"}');
  perform fixture.assert(result#>>'{coverage,website_countries_available}'='true'
    and result#>>'{website_countries,property_id}'=prop
    and result#>>'{website_countries,timezone}'=zone_id
    and result#>>'{website_countries,latest_report_date}'=day_a::text
    and result#>>'{website_countries,last_imported_at}' is not null,'verified provenance travels with the report');
  perform fixture.assert(result#>'{website_countries,rows}' = jsonb_build_array(
    (rows_a->1)||jsonb_build_object('date',day_a),(rows_a->0)||jsonb_build_object('date',day_a),
    (rows_b->0)||jsonb_build_object('date',local_day-6)),
    'property-local dates, reported zero, unknown country, no filled gaps or summed users');
  perform fixture.assert(result->>'timezone'='UTC','first-party dates still use UTC');
  result := public.vq_admin_analytics_gateway_v1(admin_id,'dashboard','{"days":7}');
  perform fixture.assert(result->'series'=before_data->'series','website login, traffic, orders and gameplay series unchanged');
  result := public.vq_admin_analytics_gateway_v1(admin_id,'dashboard','{"days":30,"environment":"all"}');
  perform fixture.assert(jsonb_array_length(result#>'{website_countries,rows}')=4,'longer range includes earlier dates');

  foreach filters in array array['{"platform":"android"}'::jsonb,'{"platform":"ios"}'::jsonb,'{"environment":"test"}'::jsonb] loop
    result := public.vq_admin_analytics_gateway_v1(admin_id,'dashboard',filters);
    perform fixture.assert(result#>'{website_countries,rows}'='[]'::jsonb
      and result#>>'{coverage,website_countries_available}'='false'
      and result#>'{website_countries,last_imported_at}'='null'::jsonb,'no GA4 data in test or native views');
  end loop;
  perform fixture.assert(public.vq_admin_analytics_gateway_v1('55555555-5555-4555-8555-555555555555',
    'dashboard','{}')->>'error'='admin_required','editable user claims cannot access reports');

  for bad in select value from jsonb_array_elements('[
    {"property":"571844681"},{"zone":"MadeUp/Invalid"},{"zone":"UTC"},{"complete":false},
    {"rows":[{"country_code":"AU","sessions":1,"active_users":1,"email":"forbidden"}]},
    {"rows":[{"country_code":"AU","sessions":1,"active_users":1},{"country_code":"AU","sessions":2,"active_users":1}]},
    {"rows":[{"country_code":"AU","sessions":-1,"active_users":1}]},
    {"rows":[{"country_code":"AU","sessions":null,"active_users":1}]},
    {"rows":[{"country_code":"AU","sessions":1,"active_users":0.5}]},
    {"rows":[{"country_code":"AU","sessions":1}]},
    {"rows":[{"country_code":"not a code","sessions":1,"active_users":1}]},
    {"rows":[3]},{"rows":null},{"day":"open"},{"time":"older"},{"time":"same"}
  ]'::jsonb) loop
    begin
      perform admin_analytics.import_website_ga4_day(coalesce(bad->>'property',prop),
        case when bad->>'day'='open' then local_day else day_a end, coalesce(bad->>'zone',zone_id),
        coalesce(bad->'rows',rows_b),
        fetched + case bad->>'time' when 'older' then interval '-1 second'
          when 'same' then interval '0 seconds' else interval '1 second' end,
        coalesce((bad->>'complete')::boolean,true));
      raise exception 'invalid report accepted: %',bad;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  perform fixture.assert((select count(*) from admin_analytics.website_ga4_countries where report_date=day_a)=2,
    'invalid, empty, partial, stale or conflicting reads cannot erase previously imported rows');
  result := admin_analytics.import_website_ga4_day(prop,day_a,zone_id,rows_b,fetched+interval '2 seconds',true);
  perform fixture.assert(result->>'written'='1' and (select count(*) from admin_analytics.website_ga4_countries)=3
    and (select sessions from admin_analytics.website_ga4_countries where report_date=day_a)=3,
    'a newer complete correction replaces just its own day, removing obsolete countries');
end;
$test$;
select jsonb_build_object('ok',true,'suite','website_ga4_countries_fixture') as result;
