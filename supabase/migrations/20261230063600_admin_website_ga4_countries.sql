-- Website-only GA4 aggregates. No external API, browser import or new role grants.
begin;

create table admin_analytics.website_ga4_countries (
  property_id text not null check (property_id = '571844680'),
  report_date date not null check (isfinite(report_date)),
  report_timezone text not null,
  country_code text not null check (country_code ~ '^([A-Z]{2}|unknown)$'),
  sessions bigint not null check (sessions between 0 and 9007199254740991),
  active_users bigint not null check (active_users between 0 and 9007199254740991),
  fetched_at timestamptz not null,
  imported_at timestamptz not null,
  primary key (property_id, report_date, country_code)
);
alter table admin_analytics.website_ga4_countries enable row level security;
alter table admin_analytics.website_ga4_countries force row level security;
revoke all on admin_analytics.website_ga4_countries from public, anon, authenticated, service_role;

-- Trusted SQL importer only. Supply ONE closed property-local day after verifying
-- property timezone, full report coverage and all pages. Never submit thresholds,
-- partial exports or rounded estimates as complete. Normalize (not set) to unknown.
create function admin_analytics.import_website_ga4_day(
  p_property_id text, p_report_date date, p_timezone text, p_rows jsonb,
  p_fetched_at timestamptz, p_complete boolean
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  v_imported_at timestamptz;
  v_previous timestamptz;
  v_count integer;
  v_matches integer;
begin
  if p_property_id is distinct from '571844680' or p_complete is not true
    or p_timezone is null or (p_timezone <> 'UTC' and p_timezone !~ '^[A-Za-z]+(/[A-Za-z0-9_+-]+)+$')
    or not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone)
    or p_report_date is null or not isfinite(p_report_date)
    or p_fetched_at is null or not isfinite(p_fetched_at) or p_fetched_at > clock_timestamp()
    or jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'invalid_ga4_report' using errcode = '22023';
  end if;
  if p_report_date >= (p_fetched_at at time zone p_timezone)::date then
    raise exception 'unfinished_ga4_report_day' using errcode = '22023';
  end if;
  v_count := jsonb_array_length(p_rows);
  if v_count = 0 then
    return jsonb_build_object('status','no_data','written',0);
  end if;
  if v_count > 300 or exists (
    select 1 from jsonb_array_elements(p_rows) x(r)
    where jsonb_typeof(r) <> 'object'
  ) then
    raise exception 'invalid_ga4_rows' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_rows) x(r)
    where (r - array['country_code','sessions','active_users']) <> '{}'::jsonb
      or jsonb_typeof(r->'country_code') is distinct from 'string'
      or r->>'country_code' !~ '^([A-Z]{2}|unknown)$'
      or jsonb_typeof(r->'sessions') is distinct from 'number'
      or jsonb_typeof(r->'active_users') is distinct from 'number'
      or r->>'sessions' !~ '^[0-9]{1,16}$'
      or r->>'active_users' !~ '^[0-9]{1,16}$'
  ) or (select count(distinct r->>'country_code') from jsonb_array_elements(p_rows) x(r)) <> v_count then
    raise exception 'invalid_ga4_country_data' using errcode = '22023';
  end if;

  -- Serialize writers across days as the property's reporting timezone is shared.
  -- Readers continue to see the last complete snapshot until this transaction commits.
  lock table admin_analytics.website_ga4_countries in share row exclusive mode;
  if exists (select 1 from admin_analytics.website_ga4_countries where report_timezone <> p_timezone) then
    raise exception 'ga4_timezone_changed' using errcode = '22023';
  end if;
  select max(fetched_at) into v_previous from admin_analytics.website_ga4_countries
    where property_id = p_property_id and report_date = p_report_date;
  if v_previous is not null then
    if p_fetched_at < v_previous then
      raise exception 'stale_ga4_report' using errcode = '22023';
    end if;
    select count(*) into v_matches
      from admin_analytics.website_ga4_countries c
      join jsonb_to_recordset(p_rows) as d(country_code text, sessions bigint, active_users bigint)
        using (country_code, sessions, active_users)
      where c.property_id = p_property_id and c.report_date = p_report_date;
    if v_matches = v_count and v_count = (
      select count(*) from admin_analytics.website_ga4_countries
        where property_id = p_property_id and report_date = p_report_date
    ) then
      -- A newer read of identical values advances the stale-write guard only.
      if p_fetched_at > v_previous then
        update admin_analytics.website_ga4_countries set fetched_at = p_fetched_at
          where property_id = p_property_id and report_date = p_report_date;
      end if;
      return jsonb_build_object('status','unchanged','written',0);
    end if;
    if p_fetched_at = v_previous then
      raise exception 'conflicting_ga4_report' using errcode = '22023';
    end if;
    delete from admin_analytics.website_ga4_countries
      where property_id = p_property_id and report_date = p_report_date;
  end if;
  v_imported_at := clock_timestamp();
  insert into admin_analytics.website_ga4_countries
    (property_id,report_date,report_timezone,country_code,sessions,active_users,fetched_at,imported_at)
  select p_property_id,p_report_date,p_timezone,d.country_code,d.sessions,d.active_users,p_fetched_at,v_imported_at
    from jsonb_to_recordset(p_rows) as d(country_code text, sessions bigint, active_users bigint);
  return jsonb_build_object('status','imported','written',v_count);
end;
$$;
revoke all on function admin_analytics.import_website_ga4_day(text,date,text,jsonb,timestamptz,boolean)
  from public, anon, authenticated, service_role;

-- Keep the existing gateway, admin checks, first-party UTC metrics and filters.
-- Only attach GA4 data to a successful web/all dashboard outside the test view.
alter function admin_analytics.dashboard(uuid,jsonb) rename to dashboard_before_ga4;
revoke all on function admin_analytics.dashboard_before_ga4(uuid,jsonb) from public, anon, authenticated, service_role;
create function admin_analytics.dashboard(p_user_id uuid,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_result jsonb := admin_analytics.dashboard_before_ga4(p_user_id,p_payload);
  v_zone text;
  v_latest date;
  v_imported timestamptz;
  v_rows jsonb;
begin
  if v_result->>'ok' is distinct from 'true' then return v_result; end if;
  if v_result#>>'{filters,platform}' in ('all','web')
     and v_result#>>'{filters,environment}' in ('live','all') then
    select max(report_timezone),max(report_date),max(imported_at),
      jsonb_agg(jsonb_build_object('date',report_date,'country_code',country_code,
        'sessions',sessions,'active_users',active_users)
        order by report_date desc, sessions desc, country_code asc)
    into v_zone,v_latest,v_imported,v_rows
    from admin_analytics.website_ga4_countries
    where property_id = '571844680'
      and report_date between (statement_timestamp() at time zone report_timezone)::date - (v_result->>'days')::int + 1
                          and (statement_timestamp() at time zone report_timezone)::date;
  end if;
  return jsonb_set(v_result,'{coverage,website_countries_available}',to_jsonb(v_latest is not null))
    || jsonb_build_object('website_countries',jsonb_build_object(
      'property_id','571844680','timezone',v_zone,'latest_report_date',v_latest,
      'last_imported_at',v_imported,'rows',coalesce(v_rows,'[]'::jsonb)));
end;
$$;
revoke all on function admin_analytics.dashboard(uuid,jsonb) from public, anon, authenticated, service_role;
commit;
