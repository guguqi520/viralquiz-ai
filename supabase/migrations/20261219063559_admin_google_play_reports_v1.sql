-- Official Google Play statistics, independent from billing and manual CSV imports.
-- A complete current/prior-month batch is published in one transaction.
begin;

create table admin_analytics.play_report_runs (
  id uuid primary key default gen_random_uuid(),
  actor_type text not null check (actor_type in ('admin','github')),
  actor_id uuid references auth.users(id) on delete set null,
  worker_run_id text,
  worker_run_attempt text,
  worker_sha text,
  started_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz,
  status text not null default 'running' check (status in ('running','completed','failed')),
  error_code text,
  objects_synced integer not null default 0,
  objects_missing integer not null default 0,
  rows_synced integer not null default 0
);
create table admin_analytics.play_report_state (
  singleton boolean primary key default true check (singleton),
  status text not null default 'not_connected' check (status in ('not_connected','connected','syncing','error','no_reports')),
  active_run uuid references admin_analytics.play_report_runs(id),
  lease_until timestamptz,
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  last_error text
);
insert into admin_analytics.play_report_state(singleton) values(true);
create table admin_analytics.play_report_objects (
  report_month text not null check (report_month ~ '^20[0-9]{2}(0[1-9]|1[0-2])$'),
  dimension text not null check (dimension in ('total','country','language','app_version')),
  generation numeric(30,0) not null check (generation>0),
  checksum text not null check (checksum ~ '^[a-f0-9]{64}$'),
  payload_hash text not null check (payload_hash ~ '^[a-f0-9]{32}$'),
  updated_at timestamptz not null,
  imported_at timestamptz not null default clock_timestamp(),
  row_count integer not null check (row_count between 0 and 50000),
  run_id uuid not null references admin_analytics.play_report_runs(id),
  primary key(report_month,dimension)
);
create table admin_analytics.play_report_days (
  report_month text not null,
  dimension text not null,
  report_date date not null,
  dimension_key text not null check (length(dimension_key) between 1 and 100),
  metrics jsonb not null check (jsonb_typeof(metrics)='object'),
  primary key(report_month,dimension,report_date,dimension_key),
  foreign key(report_month,dimension) references admin_analytics.play_report_objects(report_month,dimension) on delete cascade,
  check (to_char(report_date,'YYYYMM')=report_month),
  check (dimension<>'total' or dimension_key='all')
);
create index play_report_days_date on admin_analytics.play_report_days(report_date);
create index play_report_runs_started on admin_analytics.play_report_runs(started_at);
alter table admin_analytics.play_report_runs enable row level security;
alter table admin_analytics.play_report_runs force row level security;
alter table admin_analytics.play_report_state enable row level security;
alter table admin_analytics.play_report_state force row level security;
alter table admin_analytics.play_report_objects enable row level security;
alter table admin_analytics.play_report_objects force row level security;
alter table admin_analytics.play_report_days enable row level security;
alter table admin_analytics.play_report_days force row level security;
revoke all on table admin_analytics.play_report_runs,admin_analytics.play_report_state,
  admin_analytics.play_report_objects,admin_analytics.play_report_days from public,anon,authenticated,service_role;

-- Invoked only after the service gateway's independent current-admin check.
create function admin_analytics.play_reports_dashboard(p_days integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  v_now timestamptz:=clock_timestamp();
  v_today date:=(v_now at time zone 'America/Los_Angeles')::date;
  v_start date:=v_today-p_days+1;
  v_latest date;
  v_state admin_analytics.play_report_state%rowtype;
  v_result jsonb;
begin
  select * into strict v_state from admin_analytics.play_report_state where singleton;
  select max(report_date) into v_latest from admin_analytics.play_report_days;
  with cells as (
    select d.report_date,d.dimension,d.dimension_key,m.key metric,
      case when m.value='null'::jsonb then null else (m.value#>>'{}')::numeric end value
    from admin_analytics.play_report_days d cross join lateral jsonb_each(d.metrics) m
    where d.report_date between v_start and v_today
  ), candidates as (
    select report_date,dimension,metric,
      case when count(*)filter(where value is null)>0 then null else sum(value) end value,
      row_number()over(partition by report_date,metric order by case dimension when 'total' then 1 when 'country' then 2 when 'language' then 3 else 4 end) preference
    from cells group by report_date,dimension,metric
  ), chosen as (select * from candidates where preference=1),
  latest as (
    select distinct on(metric) metric,value,report_date from chosen
    where metric in ('current_user_installs','current_device_installs','total_user_installs','active_device_installs')
    order by metric,report_date desc
  ), dimension_latest as (
    select dimension,metric,max(report_date) report_date from cells
    where metric in ('current_user_installs','current_device_installs','total_user_installs','active_device_installs')
    group by dimension,metric
  ), breakdown as (
    select c.dimension,c.dimension_key key,c.metric,
      case when count(*)filter(where c.value is null)>0 then null else sum(c.value) end value,
      'sum'::text aggregation,null::date date,count(distinct c.report_date)::integer reported_days
    from cells c where c.dimension<>'total' and c.metric in ('downloads','device_downloads','updates','uninstalls')
    group by c.dimension,c.dimension_key,c.metric
    union all
    select c.dimension,c.dimension_key,c.metric,c.value,'latest',c.report_date,1
    from cells c join dimension_latest l using(dimension,metric,report_date) where c.dimension<>'total'
  )
  select jsonb_build_object(
    'ok',true,'schema_version',1,'generated_at',v_now,'days',p_days,
    'source',jsonb_build_object('id','google_play','package_name','com.playviralquiz.mobile','timezone','America/Los_Angeles',
      'status',case when v_state.status='syncing' and v_state.lease_until<=v_now then 'error' else v_state.status end,
      'last_attempt_at',v_state.last_attempt_at,'last_success_at',v_state.last_success_at,'latest_report_date',v_latest,
      'last_error',case when v_state.status='syncing' and v_state.lease_until<=v_now then 'sync_lease_expired' else v_state.last_error end,
      'report_lag_days',case when v_latest is null then null else greatest(0,v_today-v_latest) end),
    'coverage',jsonb_build_object('start_date',v_start,'end_date',v_today,'requested_days',p_days,
      'reported_days',(select count(*) from chosen where metric='downloads'),
      'known_download_days',(select count(*) from chosen where metric='downloads' and value is not null),
      'dau_available',false,'official_test_split',false),
    'totals',(select coalesce(jsonb_agg(to_jsonb(t)order by metric),'[]'::jsonb) from (
      select metric,case when count(*)filter(where value is null)>0 then null else sum(value) end value,
        count(*)::integer reported_days,count(*)filter(where value is not null)::integer known_days,'sum'::text aggregation
      from chosen where metric in ('downloads','device_downloads','updates','uninstalls') group by metric) t),
    'snapshots',(select coalesce(jsonb_agg(jsonb_build_object('metric',metric,'value',value,'date',report_date,'aggregation','latest')order by metric),'[]'::jsonb) from latest),
    'series',(select coalesce(jsonb_agg(jsonb_build_object('date',report_date,'metric',metric,'value',value,'dimension',dimension,'timezone','America/Los_Angeles')order by report_date,metric),'[]'::jsonb) from chosen),
    'breakdowns',(select coalesce(jsonb_agg(to_jsonb(b)order by dimension,metric,value desc nulls last,key),'[]'::jsonb) from breakdown b),
    'reports',(select coalesce(jsonb_agg(to_jsonb(r)order by report_month desc,dimension),'[]'::jsonb) from (
      select report_month,dimension,updated_at,row_count from admin_analytics.play_report_objects
      where report_month>=to_char(v_start,'YYYYMM')) r),
    'notes',jsonb_build_array('Official Google Play reports use America/Los_Angeles report dates and are delayed, not realtime.',
      'Daily User Installs is the Google user-install measure, not first-ever downloads or app opens.',
      'Installed-base metrics are latest snapshots, not daily active players. This export contains no gameplay DAU.',
      'Official reports do not separate the application internal test-account ledger. Missing or suppressed values stay unknown.',
      'Country and language are Google report dimensions; no city, age or player identity is inferred.',
      'Automatic refresh rechecks current and previous month. Older uncovered dates stay empty.')
  ) into v_result;
  return v_result;
end$$;
revoke all on function admin_analytics.play_reports_dashboard(integer) from public,anon,authenticated,service_role;

create function public.vq_admin_google_play_reports_v1(p_user_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_now timestamptz:=clock_timestamp();
  v_state admin_analytics.play_report_state%rowtype;
  v_run admin_analytics.play_report_runs%rowtype;
  v_object admin_analytics.play_report_objects%rowtype;
  v_id uuid;v_days integer;v_months jsonb;v_worker jsonb;v_obj jsonb;v_row jsonb;v_metric record;
  v_dim text;v_month text;v_key text;v_date date;v_value numeric;v_error text;v_hash text;
  v_rows integer:=0;v_changed integer:=0;v_missing integer:=0;v_latest date;v_status text;
begin
  -- Only service-role execution is granted, and end-user claims are independently denied.
  if auth.uid() is not null then return jsonb_build_object('ok',false,'error','admin_required');end if;
  if p_action is null or p_action not in ('dashboard','begin_sync','commit_sync','fail_sync')
    or p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>25165824 then
    return jsonb_build_object('ok',false,'error','invalid_request');end if;
  if p_action='dashboard' or (p_user_id is not null and p_action<>'fail_sync') then
    if p_user_id is null or not exists(select 1 from auth.users u where u.id=p_user_id and u.email_confirmed_at is not null
      and u.is_anonymous is false and u.role='authenticated' and u.raw_app_meta_data->'analytics_admin'='true'::jsonb) then
      return jsonb_build_object('ok',false,'error','admin_required');end if;
  end if;
  if p_action='dashboard' then
    if p_payload-array['days']<>'{}'::jsonb or (p_payload ? 'days' and jsonb_typeof(p_payload->'days')<>'number') then
      return jsonb_build_object('ok',false,'error','invalid_request');end if;
    v_days:=coalesce((p_payload->>'days')::integer,30);
    if v_days not in (7,30,90) then return jsonb_build_object('ok',false,'error','invalid_request');end if;
    return admin_analytics.play_reports_dashboard(v_days);
  end if;
  perform pg_advisory_xact_lock(hashtext('admin-google-play-report-sync-v1'));
  select * into strict v_state from admin_analytics.play_report_state where singleton for update;
  if p_action='begin_sync' then
    if p_payload-array['worker']<>'{}'::jsonb then return jsonb_build_object('ok',false,'error','invalid_request');end if;
    if p_user_id is null then
      v_worker:=p_payload->'worker';
      if v_worker is null or jsonb_typeof(v_worker)<>'object' or v_worker->>'repositoryId' is distinct from '1484589437'
        or coalesce(v_worker->>'runId','')!~'^[1-9][0-9]{0,19}$' or coalesce(v_worker->>'runAttempt','')!~'^[1-9][0-9]{0,5}$'
        or coalesce(v_worker->>'workflowSha','')!~'^[a-f0-9]{40}$'
        or jsonb_typeof(v_worker->'expiresAt') is distinct from 'number'
        or (v_worker->>'expiresAt')::numeric<=extract(epoch from v_now)
        or (v_worker->>'expiresAt')::numeric>extract(epoch from v_now)+930 then
        return jsonb_build_object('ok',false,'error','admin_required');end if;
    elsif p_payload ? 'worker' then return jsonb_build_object('ok',false,'error','invalid_request');end if;
    if v_state.active_run is not null and v_state.lease_until>v_now then return jsonb_build_object('ok',false,'error','sync_in_progress');end if;
    if v_state.last_attempt_at>v_now-interval '60 seconds' then return jsonb_build_object('ok',false,'error','rate_limited');end if;
    update admin_analytics.play_report_runs set status='failed',completed_at=v_now,error_code='sync_lease_expired'
      where id=v_state.active_run and status='running';
    insert into admin_analytics.play_report_runs(actor_type,actor_id,worker_run_id,worker_run_attempt,worker_sha)
      values(case when p_user_id is null then 'github' else 'admin' end,p_user_id,v_worker->>'runId',v_worker->>'runAttempt',v_worker->>'workflowSha') returning id into v_id;
    update admin_analytics.play_report_state set active_run=v_id,lease_until=v_now+interval '10 minutes',last_attempt_at=v_now,status='syncing',last_error=null where singleton;
    v_months:=jsonb_build_array(to_char((v_now at time zone 'America/Los_Angeles')-interval '1 month','YYYYMM'),to_char(v_now at time zone 'America/Los_Angeles','YYYYMM'));
    return jsonb_build_object('ok',true,'run_id',v_id,'months',v_months,'known',coalesce((select jsonb_agg(jsonb_build_object('report_month',report_month,'dimension',dimension,'generation',generation::text)) from admin_analytics.play_report_objects where v_months ? report_month),'[]'::jsonb));
  end if;
  if coalesce(p_payload->>'run_id','')!~'^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$' then return jsonb_build_object('ok',false,'error','invalid_request');end if;
  v_id:=(p_payload->>'run_id')::uuid;
  if v_state.active_run is distinct from v_id or v_state.lease_until<=v_now then return jsonb_build_object('ok',false,'error','sync_lease_expired');end if;
  select * into strict v_run from admin_analytics.play_report_runs where id=v_id;
  if v_run.actor_id is distinct from p_user_id then return jsonb_build_object('ok',false,'error','admin_required');end if;
  if p_action='fail_sync' then
    if p_payload-array['run_id','error']<>'{}'::jsonb then return jsonb_build_object('ok',false,'error','invalid_request');end if;
    v_error:=p_payload->>'error';
    if v_error is null or v_error not in ('provider_not_configured','provider_credentials_unavailable','reports_permission_denied','reports_unavailable',
      'report_too_large','invalid_report','invalid_provider_response','report_changed','stale_report_generation','service_unavailable','admin_required','invalid_request') then v_error:='service_unavailable';end if;
    update admin_analytics.play_report_runs set status='failed',completed_at=v_now,error_code=v_error where id=v_id;
    update admin_analytics.play_report_state set active_run=null,lease_until=null,status='error',last_error=v_error where singleton;
    return jsonb_build_object('ok',true,'status','error');
  end if;
  if p_payload-array['run_id','months','objects','unchanged','missing']<>'{}'::jsonb
    or jsonb_typeof(p_payload->'months') is distinct from 'array' or jsonb_typeof(p_payload->'objects') is distinct from 'array'
    or jsonb_typeof(p_payload->'unchanged') is distinct from 'array' or jsonb_typeof(p_payload->'missing') is distinct from 'array' then
    return jsonb_build_object('ok',false,'error','invalid_request');end if;
  v_months:=jsonb_build_array(to_char((v_run.started_at at time zone 'America/Los_Angeles')-interval '1 month','YYYYMM'),to_char(v_run.started_at at time zone 'America/Los_Angeles','YYYYMM'));
  if p_payload->'months'<>v_months or jsonb_array_length(p_payload->'objects')+jsonb_array_length(p_payload->'unchanged')+jsonb_array_length(p_payload->'missing')<>8 then
    return jsonb_build_object('ok',false,'error','invalid_request');end if;
  if exists(select 1 from jsonb_array_elements((p_payload->'objects')||(p_payload->'unchanged')||(p_payload->'missing')) x
    where jsonb_typeof(x)<>'object' or not coalesce(v_months ? (x->>'report_month'),false) or coalesce(x->>'dimension','') not in ('total','country','language','app_version'))
    or exists(select 1 from jsonb_array_elements((p_payload->'objects')||(p_payload->'unchanged')||(p_payload->'missing')) x
      group by x->>'report_month',x->>'dimension' having count(*)>1) then return jsonb_build_object('ok',false,'error','invalid_request');end if;
  for v_obj in select value from jsonb_array_elements(p_payload->'unchanged') loop
    if v_obj-array['report_month','dimension','generation']<>'{}'::jsonb or coalesce(v_obj->>'generation','')!~'^[1-9][0-9]{0,29}$'
      or not exists(select 1 from admin_analytics.play_report_objects where report_month=v_obj->>'report_month' and dimension=v_obj->>'dimension' and generation=(v_obj->>'generation')::numeric) then
      return jsonb_build_object('ok',false,'error','stale_report_generation');end if;
  end loop;
  for v_obj in select value from jsonb_array_elements(p_payload->'missing') loop
    if v_obj-array['report_month','dimension']<>'{}'::jsonb then return jsonb_build_object('ok',false,'error','invalid_request');end if;
  end loop;
  -- Validate every complete object before changing any published rows.
  for v_obj in select value from jsonb_array_elements(p_payload->'objects') loop
    v_month:=v_obj->>'report_month';v_dim:=v_obj->>'dimension';
    if v_obj-array['report_month','dimension','generation','updated_at','checksum','rows']<>'{}'::jsonb
      or coalesce(v_obj->>'generation','')!~'^[1-9][0-9]{0,29}$' or coalesce(v_obj->>'checksum','')!~'^[a-f0-9]{64}$'
      or jsonb_typeof(v_obj->'rows') is distinct from 'array' or jsonb_array_length(v_obj->'rows')>50000
      or coalesce(v_obj->>'updated_at','')!~'^20[0-9]{2}-[0-9]{2}-[0-9]{2}T'
      or (v_obj->>'updated_at')::timestamptz>v_now+interval '1 day' then return jsonb_build_object('ok',false,'error','invalid_report');end if;
    v_rows:=v_rows+jsonb_array_length(v_obj->'rows');
    if v_rows>100000 then return jsonb_build_object('ok',false,'error','report_too_large');end if;
    select * into v_object from admin_analytics.play_report_objects where report_month=v_month and dimension=v_dim;
    if found and ((v_obj->>'generation')::numeric<v_object.generation or ((v_obj->>'generation')::numeric=v_object.generation and
      (v_obj->>'checksum'<>v_object.checksum or md5((v_obj->'rows')::text)<>v_object.payload_hash))) then
      return jsonb_build_object('ok',false,'error','stale_report_generation');end if;
    if exists(select 1 from jsonb_array_elements(v_obj->'rows') r group by r->>'date',r->>'key' having count(*)>1) then
      return jsonb_build_object('ok',false,'error','invalid_report');end if;
    for v_row in select value from jsonb_array_elements(v_obj->'rows') loop
      if jsonb_typeof(v_row)<>'object' or v_row-array['date','key','values']<>'{}'::jsonb or coalesce(v_row->>'date','')!~'^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
        or jsonb_typeof(v_row->'key') is distinct from 'string' or coalesce(length(v_row->>'key'),0) not between 1 and 100 or v_row->>'key'~'[[:cntrl:]]'
        or jsonb_typeof(v_row->'values') is distinct from 'object' or not(v_row->'values' ? 'downloads')
        or (v_row->'values')-array['downloads','device_downloads','updates','uninstalls','current_user_installs','current_device_installs','total_user_installs','active_device_installs']<>'{}'::jsonb then
        return jsonb_build_object('ok',false,'error','invalid_report');end if;
      v_date:=(v_row->>'date')::date;v_key:=v_row->>'key';
      if to_char(v_date,'YYYY-MM-DD')<>v_row->>'date' or to_char(v_date,'YYYYMM')<>v_month
        or v_date>(v_now at time zone 'America/Los_Angeles')::date+1 or (v_dim='total' and v_key<>'all') then return jsonb_build_object('ok',false,'error','invalid_report');end if;
      for v_metric in select * from jsonb_each(v_row->'values') loop
        if v_metric.value<>'null'::jsonb then
          if jsonb_typeof(v_metric.value)<>'number' then return jsonb_build_object('ok',false,'error','invalid_report');end if;
          v_value:=(v_metric.value#>>'{}')::numeric;
          if v_value<0 or v_value>1000000000000 or v_value<>trunc(v_value) then return jsonb_build_object('ok',false,'error','invalid_report');end if;
        end if;
      end loop;
    end loop;
  end loop;
  for v_obj in select value from jsonb_array_elements(p_payload->'objects') loop
    v_month:=v_obj->>'report_month';v_dim:=v_obj->>'dimension';v_hash:=md5((v_obj->'rows')::text);
    if exists(select 1 from admin_analytics.play_report_objects where report_month=v_month and dimension=v_dim
      and generation=(v_obj->>'generation')::numeric and payload_hash=v_hash) then continue;end if;
    insert into admin_analytics.play_report_objects(report_month,dimension,generation,checksum,payload_hash,updated_at,imported_at,row_count,run_id)
      values(v_month,v_dim,(v_obj->>'generation')::numeric,v_obj->>'checksum',v_hash,(v_obj->>'updated_at')::timestamptz,v_now,jsonb_array_length(v_obj->'rows'),v_id)
      on conflict(report_month,dimension) do update set generation=excluded.generation,checksum=excluded.checksum,payload_hash=excluded.payload_hash,
        updated_at=excluded.updated_at,imported_at=excluded.imported_at,row_count=excluded.row_count,run_id=excluded.run_id;
    delete from admin_analytics.play_report_days where report_month=v_month and dimension=v_dim;
    insert into admin_analytics.play_report_days(report_month,dimension,report_date,dimension_key,metrics)
      select v_month,v_dim,(r->>'date')::date,r->>'key',r->'values' from jsonb_array_elements(v_obj->'rows') r;
    v_changed:=v_changed+1;
  end loop;
  select max(report_date) into v_latest from admin_analytics.play_report_days;
  v_status:=case when v_latest is null then 'no_reports' else 'connected' end;
  v_missing:=jsonb_array_length(p_payload->'missing');
  update admin_analytics.play_report_state set status=v_status,active_run=null,lease_until=null,last_success_at=v_now,last_error=null where singleton;
  update admin_analytics.play_report_runs set status='completed',completed_at=v_now,objects_synced=v_changed,objects_missing=v_missing,rows_synced=v_rows where id=v_id;
  return jsonb_build_object('ok',true,'status',v_status,'objects_synced',v_changed,'objects_missing',v_missing,'rows_synced',v_rows,
    'latest_report_date',v_latest,'last_success_at',v_now);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
  return jsonb_build_object('ok',false,'error','invalid_request');
end$$;
revoke all on function public.vq_admin_google_play_reports_v1(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.vq_admin_google_play_reports_v1(uuid,text,jsonb) to service_role;
commit;
