-- Reviewed candidate: verified-player preferences and private usage insights.
-- Apply only after the disposable PostgreSQL fixture and Edge tests pass.
-- This migration neither reads nor changes billing, entitlements or question data.
begin;

create schema if not exists player_insights;
revoke all on schema player_insights from public, anon, authenticated, service_role;
alter default privileges in schema player_insights revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema player_insights revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges in schema player_insights revoke all on functions from public, anon, authenticated, service_role;

create table player_insights.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  last_seen_at timestamptz not null default clock_timestamp(),
  marketing_opt_in boolean not null default false,
  marketing_updated_at timestamptz,
  marketing_opt_in_at timestamptz,
  marketing_withdrawn_at timestamptz,
  consent_version text,
  consent_source text check (consent_source is null or consent_source = 'player-preferences'),
  preferred_categories text[] not null default '{}',
  preferred_difficulty text not null default 'any' check (preferred_difficulty in ('any','easy','medium','hard')),
  preferred_session_minutes smallint check (preferred_session_minutes in (5,10,20)),
  survey_updated_at timestamptz,
  rate_window_at timestamptz not null default clock_timestamp(),
  rate_window_count integer not null default 0 check (rate_window_count between 0 and 60),
  check (cardinality(preferred_categories) <= 15),
  check (preferred_categories <@ array['logic','trivia','visual','featured','ai','daily','random','personality','memory','reflex','speed','couple','video','fortune','premium']::text[]),
  check (not marketing_opt_in or (marketing_opt_in_at is not null and consent_version is not null and consent_source is not null))
);

create table player_insights.consent_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  opted_in boolean not null,
  recorded_at timestamptz not null default clock_timestamp(),
  consent_version text not null check (consent_version = '2026-12-10'),
  consent_source text not null default 'player-preferences' check (consent_source = 'player-preferences')
);
create index player_consent_user_time_idx on player_insights.consent_history(user_id, recorded_at desc);

create table player_insights.rounds (
  round_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('logic','trivia','visual','featured','ai','daily','random','personality','memory','reflex','speed','couple','video','fortune','premium')),
  surface text not null check (surface in ('home','free_library','premium_library')),
  started_at timestamptz not null default clock_timestamp(),
  last_received_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  completed boolean not null default false,
  question_count integer not null check (question_count between 1 and 1000),
  last_sequence integer not null default 0 check (last_sequence between 0 and 100000),
  client_active_seconds integer not null default 0 check (client_active_seconds between 0 and 7200),
  active_seconds integer not null default 0 check (active_seconds between 0 and 7200),
  answered_count integer not null default 0 check (answered_count between 0 and 1000),
  correct_count integer not null default 0 check (correct_count between 0 and 1000),
  timeouts_count integer not null default 0 check (timeouts_count between 0 and 1000),
  check (answered_count <= question_count and correct_count + timeouts_count <= answered_count),
  check (category not in ('personality','couple','fortune') or (correct_count = 0 and timeouts_count = 0)),
  check (not completed or ended_at is not null)
);
create unique index player_one_open_round_idx on player_insights.rounds(user_id) where ended_at is null;
create index player_round_user_time_idx on player_insights.rounds(user_id, started_at desc);
create index player_round_time_category_idx on player_insights.rounds(started_at, category);

alter table player_insights.profiles enable row level security;
alter table player_insights.profiles force row level security;
alter table player_insights.consent_history enable row level security;
alter table player_insights.consent_history force row level security;
alter table player_insights.rounds enable row level security;
alter table player_insights.rounds force row level security;
-- No direct client policies or grants. Own-account operations use the verified gateway.
revoke all on all tables in schema player_insights from public, anon, authenticated, service_role;
revoke all on all sequences in schema player_insights from public, anon, authenticated, service_role;

create function player_insights.profile_json(p_user_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'marketing_opt_in',p.marketing_opt_in,'marketing_updated_at',p.marketing_updated_at,
    'marketing_opt_in_at',p.marketing_opt_in_at,'marketing_withdrawn_at',p.marketing_withdrawn_at,
    'consent_version',p.consent_version,'consent_source',p.consent_source,
    'preferred_categories',p.preferred_categories,'preferred_difficulty',p.preferred_difficulty,
    'preferred_session_minutes',p.preferred_session_minutes,'survey_updated_at',p.survey_updated_at)
  from player_insights.profiles p where p.user_id = p_user_id;
$$;

create function player_insights.prune_expired()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  -- Indexed, bounded and SKIP LOCKED: no full-table maintenance on a player request.
  -- Activity-triggered retention; no promise of deletion during periods with no traffic.
  with expired as (
    select r.round_id from player_insights.rounds r
    where r.started_at < clock_timestamp() - interval '90 days'
    order by r.started_at limit 500 for update skip locked
  ) delete from player_insights.rounds r using expired e where r.round_id = e.round_id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create function player_insights.dashboard(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_days integer := coalesce((p_payload->>'days')::integer,30);
  v_category text := coalesce(p_payload->>'category','all');
  v_consent text := coalesce(p_payload->>'consent','all');
  v_search text := lower(coalesce(p_payload->>'search',''));
  v_limit integer := coalesce((p_payload->>'limit')::integer,50);
  v_offset integer := coalesce((p_payload->>'offset')::integer,0);
  v_since timestamptz;
  v_result jsonb;
begin
  if v_days not in (7,30,90) or v_limit not between 1 and 50 or v_offset not between 0 and 10000
     or length(v_search)>100 or v_consent not in ('all','opted_in','not_opted_in')
     or v_category not in ('all','logic','trivia','visual','featured','ai','daily','random','personality','memory','reflex','speed','couple','video','fortune','premium') then
    return jsonb_build_object('ok',false,'error','invalid_request');
  end if;
  v_since := clock_timestamp() - make_interval(days => v_days);
  with selected_rounds as materialized (
    select r.* from player_insights.rounds r where r.started_at >= v_since
      and (v_category = 'all' or r.category = v_category)
  ), cohort as materialized (
    select p.*, u.email, u.created_at as registered_at
    from player_insights.profiles p join auth.users u on u.id = p.user_id
    where u.email_confirmed_at is not null
      and (v_search = '' or position(v_search in lower(u.email)) > 0)
      and (v_consent = 'all' or (v_consent = 'opted_in' and p.marketing_opt_in)
        or (v_consent = 'not_opted_in' and not p.marketing_opt_in))
      and (v_category = 'all' or exists(select 1 from selected_rounds r where r.user_id=p.user_id))
  ), stats as materialized (
    select c.user_id, count(r.round_id)::integer as rounds,
      count(r.round_id) filter(where r.completed)::integer as completed_rounds,
      coalesce(sum(r.active_seconds),0)::bigint as active_seconds,
      coalesce(sum(r.answered_count),0)::bigint as answered_count,
      coalesce(sum(r.correct_count),0)::bigint as correct_count,
      coalesce(sum(r.timeouts_count),0)::bigint as timeouts_count
    from cohort c left join selected_rounds r on r.user_id=c.user_id group by c.user_id
  ), page as (
    select c.*,s.rounds,s.completed_rounds,s.active_seconds,s.answered_count,s.correct_count,s.timeouts_count
    from cohort c join stats s using(user_id)
    order by s.active_seconds desc,c.last_seen_at desc,c.user_id limit v_limit offset v_offset
  ), categories as (
    select r.category,count(distinct r.user_id)::integer as players,count(*)::integer as rounds,
      count(*) filter(where r.completed)::integer as completed_rounds,
      sum(r.active_seconds)::bigint as active_seconds,sum(r.answered_count)::bigint as answered_count,
      sum(r.correct_count)::bigint as correct_count
    from selected_rounds r join cohort c using(user_id) group by r.category
  ), preference_counts as (
    select pref.category,count(*)::integer as players from cohort c
    cross join lateral unnest(c.preferred_categories) as pref(category) group by pref.category
  ) select jsonb_build_object(
    'ok',true,'days',v_days,'generated_at',clock_timestamp(),'total_players',(select count(*) from cohort),
    'limit',v_limit,'offset',v_offset,
    'measurement',jsonb_build_object('active_time','estimated','retention_days',90,'retention_mode','activity_triggered','outcomes','client_reported'),
    'totals',(select jsonb_build_object('accounts',count(*),'new_accounts',count(*) filter(where c.registered_at >= v_since),
      'active_players',count(*) filter(where s.rounds>0),'started_rounds',coalesce(sum(s.rounds),0),
      'completed_rounds',coalesce(sum(s.completed_rounds),0),'active_seconds',coalesce(sum(s.active_seconds),0),
      'answered_count',coalesce(sum(s.answered_count),0),'correct_count',coalesce(sum(s.correct_count),0),
      'marketing_opt_in_players',count(*) filter(where c.marketing_opt_in),
      'survey_respondents',count(*) filter(where c.survey_updated_at is not null))
      from cohort c join stats s using(user_id)),
    'categories',coalesce((select jsonb_agg(to_jsonb(c) order by c.active_seconds desc,c.category) from categories c),'[]'::jsonb),
    'preferences',coalesce((select jsonb_agg(to_jsonb(p) order by p.players desc,p.category) from preference_counts p),'[]'::jsonb),
    'players',coalesce((select jsonb_agg(jsonb_build_object(
      'user_id',p.user_id,'email',p.email,'registered_at',p.registered_at,'last_seen_at',p.last_seen_at,
      'rounds',p.rounds,'completed_rounds',p.completed_rounds,'active_seconds',p.active_seconds,
      'answered_count',p.answered_count,'correct_count',p.correct_count,'timeouts_count',p.timeouts_count,
      'marketing_opt_in',p.marketing_opt_in,'marketing_updated_at',p.marketing_updated_at,
      'marketing_opt_in_at',p.marketing_opt_in_at,'marketing_withdrawn_at',p.marketing_withdrawn_at,
      'consent_version',p.consent_version,'consent_source',p.consent_source,
      'preferred_categories',p.preferred_categories,'preferred_difficulty',p.preferred_difficulty,
      'preferred_session_minutes',p.preferred_session_minutes,'survey_updated_at',p.survey_updated_at,
      'top_categories',coalesce((select jsonb_agg(to_jsonb(top_category) order by top_category.active_seconds desc,top_category.category)
        from (select r.category,count(*)::integer as rounds,sum(r.active_seconds)::bigint as active_seconds
          from selected_rounds r where r.user_id=p.user_id group by r.category
          order by sum(r.active_seconds) desc,r.category limit 3) top_category),'[]'::jsonb)
      ) order by p.active_seconds desc,p.last_seen_at desc,p.user_id) from page p),'[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

create function public.vq_player_analytics_gateway_v1(p_user_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_profile player_insights.profiles%rowtype;
  v_round player_insights.rounds%rowtype;
  v_event jsonb;
  v_results jsonb := '[]'::jsonb;
  v_round_id uuid;
  v_type text;
  v_sequence integer;
  v_active integer;
  v_answered integer;
  v_correct integer;
  v_timeouts integer;
  v_question_count integer;
  v_accepted integer;
  v_opt_in boolean;
  v_categories text[];
  v_measurement jsonb := jsonb_build_object('active_time','estimated','retention_days',90,'retention_mode','activity_triggered');
begin
  if p_user_id is null or p_action not in ('profile_get','profile_update','event_batch','admin_dashboard')
    or jsonb_typeof(p_payload) <> 'object' then
    return jsonb_build_object('ok',false,'error','invalid_request');
  end if;
  if not exists(select 1 from auth.users u where u.id=p_user_id and u.email_confirmed_at is not null) then
    return jsonb_build_object('ok',false,'error','verified_email_required');
  end if;
  if p_action='admin_dashboard' and not exists(select 1 from auth.users u where u.id=p_user_id
      and u.raw_app_meta_data @> '{"premium_editor":true}'::jsonb) then
    return jsonb_build_object('ok',false,'error','admin_required');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('vq-player:'||p_user_id::text,0));
  insert into player_insights.profiles(user_id) values(p_user_id) on conflict(user_id) do nothing;
  select * into v_profile from player_insights.profiles where user_id=p_user_id for update;
  if v_profile.rate_window_at < v_now - interval '5 minutes' then
    update player_insights.profiles set rate_window_at=v_now,rate_window_count=1 where user_id=p_user_id;
  elsif v_profile.rate_window_count >= 60 then
    return jsonb_build_object('ok',false,'error','rate_limited');
  else
    update player_insights.profiles set rate_window_count=rate_window_count+1 where user_id=p_user_id;
  end if;
  perform player_insights.prune_expired();
  update player_insights.profiles set last_seen_at=v_now where user_id=p_user_id;
  if p_action='admin_dashboard' then return player_insights.dashboard(p_payload); end if;
  if p_action='profile_get' then
    return jsonb_build_object('ok',true,'profile',player_insights.profile_json(p_user_id),'measurement',v_measurement);
  end if;
  if p_action='profile_update' then
    if exists(select 1 from jsonb_object_keys(p_payload) k where k not in
      ('marketing_opt_in','consent_version','preferred_categories','preferred_difficulty','preferred_session_minutes')) then
      return jsonb_build_object('ok',false,'error','invalid_request');
    end if;
    if p_payload ? 'marketing_opt_in' then
      if jsonb_typeof(p_payload->'marketing_opt_in') <> 'boolean' or p_payload->>'consent_version' is distinct from '2026-12-10' then
        return jsonb_build_object('ok',false,'error','consent_version_required');
      end if;
      v_opt_in := (p_payload->>'marketing_opt_in')::boolean;
      if v_profile.marketing_updated_at is null or v_opt_in <> v_profile.marketing_opt_in or v_profile.consent_version is distinct from '2026-12-10' then
        insert into player_insights.consent_history(user_id,opted_in,recorded_at,consent_version)
          values(p_user_id,v_opt_in,v_now,'2026-12-10');
        update player_insights.profiles set marketing_opt_in=v_opt_in,marketing_updated_at=v_now,
          marketing_opt_in_at=case when v_opt_in then v_now else marketing_opt_in_at end,
          marketing_withdrawn_at=case when not v_opt_in and v_profile.marketing_opt_in then v_now else marketing_withdrawn_at end,
          consent_version='2026-12-10',consent_source='player-preferences' where user_id=p_user_id;
      end if;
    elsif p_payload ? 'consent_version' then
      return jsonb_build_object('ok',false,'error','invalid_request');
    end if;
    if p_payload ? 'preferred_categories' then
      if jsonb_typeof(p_payload->'preferred_categories') <> 'array' or jsonb_array_length(p_payload->'preferred_categories')>15 then
        raise check_violation using message='invalid_categories';
      end if;
      select coalesce(array_agg(distinct c),'{}'::text[]) into v_categories from jsonb_array_elements_text(p_payload->'preferred_categories') c;
      update player_insights.profiles set preferred_categories=v_categories where user_id=p_user_id;
    end if;
    if p_payload ? 'preferred_difficulty' then
      update player_insights.profiles set preferred_difficulty=p_payload->>'preferred_difficulty' where user_id=p_user_id;
    end if;
    if p_payload ? 'preferred_session_minutes' then
      update player_insights.profiles set preferred_session_minutes=(p_payload->>'preferred_session_minutes')::smallint where user_id=p_user_id;
    end if;
    if p_payload ?| array['preferred_categories','preferred_difficulty','preferred_session_minutes'] then
      update player_insights.profiles set survey_updated_at=v_now where user_id=p_user_id;
    end if;
    return jsonb_build_object('ok',true,'profile',player_insights.profile_json(p_user_id),'measurement',v_measurement);
  end if;
  if jsonb_typeof(p_payload->'events') is distinct from 'array' or jsonb_array_length(p_payload->'events') not between 1 and 5 then
    return jsonb_build_object('ok',false,'error','invalid_request');
  end if;
  for v_event in select value from jsonb_array_elements(p_payload->'events') loop
    v_round_id := (v_event->>'round_id')::uuid;
    v_type := v_event->>'type';
    v_sequence := (v_event->>'sequence')::integer;
    v_active := (v_event->>'active_seconds')::integer;
    v_answered := (v_event->>'answered_count')::integer;
    v_correct := (v_event->>'correct_count')::integer;
    v_timeouts := (v_event->>'timeouts_count')::integer;
    v_question_count := coalesce((v_event->>'question_count')::integer,1000);
    if v_round_id is null or v_type is null or v_sequence is null or v_active is null
      or v_answered is null or v_correct is null or v_timeouts is null
      or v_type not in ('start','progress','finish') or v_sequence not between 0 and 100000
      or v_active not between 0 and 7200 or v_answered not between 0 and 1000
      or v_correct not between 0 and 1000 or v_timeouts not between 0 and 1000
      or v_correct+v_timeouts>v_answered or v_question_count not between 1 and 1000 then
      raise check_violation using message='invalid_event';
    end if;
    select * into v_round from player_insights.rounds where round_id=v_round_id for update;
    if found and v_round.user_id<>p_user_id then
      v_results:=v_results||jsonb_build_array(jsonb_build_object('round_id',v_round_id,'accepted',false,'reason','unknown_round'));
      continue;
    end if;
    if v_type='start' then
      if v_round.round_id is not null then
        v_results:=v_results||jsonb_build_array(jsonb_build_object('round_id',v_round_id,'accepted',false,'reason','duplicate','active_seconds',v_round.active_seconds));
        continue;
      end if;
      if v_sequence<>0 or v_active<>0 or v_answered<>0 or v_correct<>0 or v_timeouts<>0 then
        raise check_violation using message='invalid_start';
      end if;
      if (select count(*) from player_insights.rounds where user_id=p_user_id and started_at>v_now-interval '1 hour')>=120 then
        v_results:=v_results||jsonb_build_array(jsonb_build_object('round_id',v_round_id,'accepted',false,'reason','rate_limited'));
        continue;
      end if;
      update player_insights.rounds set ended_at=v_now where user_id=p_user_id and ended_at is null;
      insert into player_insights.rounds(round_id,user_id,category,surface,question_count,started_at,last_received_at)
        values(v_round_id,p_user_id,v_event->>'category',v_event->>'surface',v_question_count,v_now,v_now);
      v_results:=v_results||jsonb_build_array(jsonb_build_object('round_id',v_round_id,'accepted',true,'active_seconds',0));
      continue;
    end if;
    if v_round.round_id is null then
      v_results:=v_results||jsonb_build_array(jsonb_build_object('round_id',v_round_id,'accepted',false,'reason','unknown_round'));
      continue;
    end if;
    if v_sequence<=v_round.last_sequence then
      v_results:=v_results||jsonb_build_array(jsonb_build_object('round_id',v_round_id,'accepted',false,'reason','duplicate','active_seconds',v_round.active_seconds));
      continue;
    end if;
    if v_round.ended_at is not null or v_now>v_round.started_at+interval '2 hours' then
      update player_insights.rounds set ended_at=coalesce(ended_at,v_now) where round_id=v_round_id;
      v_results:=v_results||jsonb_build_array(jsonb_build_object('round_id',v_round_id,'accepted',false,'reason','closed','active_seconds',v_round.active_seconds));
      continue;
    end if;
    if v_event->>'category' is distinct from v_round.category or v_event->>'surface' is distinct from v_round.surface
      or (v_event ? 'question_count' and v_question_count<>v_round.question_count)
      or v_active<v_round.client_active_seconds or v_answered<v_round.answered_count
      or v_correct<v_round.correct_count or v_timeouts<v_round.timeouts_count or v_answered>v_round.question_count then
      v_results:=v_results||jsonb_build_array(jsonb_build_object('round_id',v_round_id,'accepted',false,'reason','stale','active_seconds',v_round.active_seconds));
      continue;
    end if;
    -- Cumulative sequence prevents retries from adding time. No increment can bridge
    -- more than 90 seconds without a heartbeat, or exceed actual server wall time.
    v_accepted:=least(7200,greatest(0,floor(extract(epoch from v_now-v_round.started_at))::integer),
      v_round.active_seconds+least(v_active-v_round.client_active_seconds,90,
        greatest(0,ceil(extract(epoch from v_now-v_round.last_received_at))::integer)));
    update player_insights.rounds set last_sequence=v_sequence,last_received_at=v_now,
      client_active_seconds=v_active,active_seconds=v_accepted,answered_count=v_answered,
      correct_count=v_correct,timeouts_count=v_timeouts,
      completed=case when v_type='finish' then coalesce((v_event->>'completed')::boolean,false) else false end,
      ended_at=case when v_type='finish' then v_now else null end where round_id=v_round_id;
    v_results:=v_results||jsonb_build_array(jsonb_build_object('round_id',v_round_id,'accepted',true,'active_seconds',v_accepted));
  end loop;
  return jsonb_build_object('ok',true,'results',v_results,'measurement',v_measurement);
exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then
  return jsonb_build_object('ok',false,'error','invalid_request');
end;
$$;

revoke all on all functions in schema player_insights from public, anon, authenticated, service_role;
revoke all on function public.vq_player_analytics_gateway_v1(uuid,text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.vq_player_analytics_gateway_v1(uuid,text,jsonb) to service_role;
comment on function public.vq_player_analytics_gateway_v1(uuid,text,jsonb) is
  'Server-only verified-email gateway. p_user_id is supplied only by the Edge function after GoTrue GET /user. Admin role is checked fresh in auth.users. No billing privileges.';

commit;
