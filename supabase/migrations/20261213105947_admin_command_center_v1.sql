-- Owner analytics only: business release gates and payment entitlements are read-only.
begin;
create schema if not exists admin_analytics;
revoke all on schema admin_analytics from public,anon,authenticated,service_role;
alter default privileges in schema admin_analytics revoke all on tables from public,anon,authenticated,service_role;
alter default privileges in schema admin_analytics revoke all on sequences from public,anon,authenticated,service_role;
alter default privileges in schema admin_analytics revoke all on functions from public,anon,authenticated,service_role;

create table admin_analytics.settings (
 singleton boolean primary key default true check(singleton),
 traffic_started_at timestamptz not null default clock_timestamp(),
 created_at timestamptz not null default clock_timestamp()
);
insert into admin_analytics.settings(singleton) values(true);
create table admin_analytics.traffic (
 event_id uuid primary key,session_id uuid not null,user_id uuid references auth.users(id) on delete cascade,
 received_at timestamptz not null default clock_timestamp(),
 page text not null check(page~'^[a-z0-9][a-z0-9_-]{0,79}\.html$'),
 platform text not null check(platform in ('web','android','ios')),
 language text not null check(language~'^[a-z]{2,3}(-[a-z0-9]{2,8})?$'),
 device text not null check(device in ('desktop','mobile','tablet','unknown')),
 referrer text not null check(length(referrer)<=120 and referrer~'^[a-z0-9.-]+$')
);
create index admin_traffic_time_idx on admin_analytics.traffic(received_at);
create index admin_traffic_session_idx on admin_analytics.traffic(session_id,received_at);
create table admin_analytics.request_limits (
 key text primary key,window_at timestamptz not null,calls integer not null default 0
);
create table admin_analytics.store_imports (
 id uuid primary key default gen_random_uuid(),source text not null check(source in ('google_play','apple')),
 report_key text not null check(length(report_key) between 1 and 150),dimension text not null,
 payload_hash text not null,rows_count integer not null,imported_by uuid references auth.users(id) on delete set null,
 imported_at timestamptz not null default clock_timestamp(),unique(source,report_key,payload_hash)
);
create table admin_analytics.store_daily (
 source text not null check(source in ('google_play','apple')),
 dimension text not null check(dimension in ('total','country','language','app_version','product')),
 report_date date not null,dimension_key text not null check(length(dimension_key) between 1 and 100),
 metric text not null check(metric in ('downloads','redownloads','updates','uninstalls','store_visitors','purchases','gross_sales','refunds','net_proceeds')),
 currency text not null default '' check(currency='' or currency~'^[A-Z]{3}$'),
 value numeric(20,6) check(value is null or (value between -1000000000000 and 1000000000000 and (value>=0 or metric='net_proceeds'))),
 timezone text not null check(timezone in ('America/Los_Angeles','UTC')),
 import_id uuid not null references admin_analytics.store_imports(id),
 imported_at timestamptz not null default clock_timestamp(),
 primary key(source,dimension,report_date,dimension_key,metric,currency),
 check((metric in ('gross_sales','refunds','net_proceeds'))=(currency<>''))
);
create index admin_store_date_idx on admin_analytics.store_daily(report_date);
create table admin_analytics.threads (
 id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(length(title) between 1 and 150),
 created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp()
);
create index admin_threads_owner_idx on admin_analytics.threads(owner_id,updated_at desc);
create table admin_analytics.messages (
 id uuid primary key default gen_random_uuid(),thread_id uuid not null references admin_analytics.threads(id) on delete cascade,
 role text not null check(role in ('user','assistant')),
 content text not null check(length(content) between 1 and 24000),
 created_at timestamptz not null default clock_timestamp()
);
create index admin_messages_thread_idx on admin_analytics.messages(thread_id,created_at);
create table admin_analytics.context_notes (
 id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(length(title) between 1 and 150),content text not null check(length(content) between 1 and 12000),
 updated_at timestamptz not null default clock_timestamp(),unique(owner_id,title)
);
create table admin_analytics.strategies (
 id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(length(title) between 1 and 150),description text not null check(length(description) between 1 and 8000),
 status text not null default 'planned' check(status in ('planned','in_progress','done','archived')),
 created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp()
);
create table admin_analytics.ai_requests (
 id uuid primary key,owner_id uuid not null references auth.users(id) on delete cascade,
 thread_id uuid not null references admin_analytics.threads(id) on delete cascade,
 request_day date not null default (clock_timestamp() at time zone 'UTC')::date,
 state text not null default 'reserved' check(state in ('reserved','completed','failed')),
 message_hash text not null,model text not null check(length(model) between 1 and 100),
 reserved_usd numeric(12,8) not null check(reserved_usd between 0.000001 and 0.03),
 charged_usd numeric(12,8) not null default 0 check(charged_usd>=0),
 reserved_tokens integer not null check(reserved_tokens between 1 and 30000),
 input_tokens integer not null default 0,output_tokens integer not null default 0,
 response_text text,error_code text,
 created_at timestamptz not null default clock_timestamp(),settled_at timestamptz
);
create index admin_ai_day_idx on admin_analytics.ai_requests(request_day);

do $$declare t record;begin
 for t in select tablename from pg_tables where schemaname='admin_analytics' loop
 execute format('alter table admin_analytics.%I enable row level security',t.tablename);
 execute format('alter table admin_analytics.%I force row level security',t.tablename);
 end loop;
end$$;
revoke all on all tables in schema admin_analytics from public,anon,authenticated,service_role;
revoke all on all sequences in schema admin_analytics from public,anon,authenticated,service_role;

create function admin_analytics.is_test_user(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select p_id is not null and (
 exists(select 1 from auth.users u where u.id=p_id and (u.raw_app_meta_data->'premium_editor'='true'::jsonb or u.raw_app_meta_data->'analytics_admin'='true'::jsonb))
 or exists(select 1 from google_play_billing.test_accounts t where t.user_id=p_id)
 or exists(select 1 from general_billing.test_customer_bindings t where t.user_id=p_id)
 or exists(select 1 from general_billing.play_review_accounts t where t.user_id=p_id));
$$;
create function admin_analytics.in_environment(p_id uuid,p_environment text) returns boolean
language sql stable security definer set search_path='' as $$
 select p_environment='all' or (p_environment='test')=admin_analytics.is_test_user(p_id);
$$;
create function admin_analytics.dashboard(p_user_id uuid,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 v_days integer:=coalesce((p_payload->>'days')::integer,30);
 v_platform text:=coalesce(p_payload->>'platform','all');v_env text:=coalesce(p_payload->>'environment','live');
 v_today date:=(clock_timestamp() at time zone 'UTC')::date;v_since timestamptz;v_out jsonb;
begin
 if v_days not in (7,30,90) or v_platform not in ('all','web','android','ios') or v_env not in ('live','test','all') then
 return jsonb_build_object('ok',false,'error','invalid_request');end if;
 v_since:=(v_today-v_days+1)::timestamp at time zone 'UTC';
 with
 users as (select u.id,u.created_at from auth.users u where u.email_confirmed_at is not null and admin_analytics.in_environment(u.id,v_env)),
 activity_start as (select min(at)::date as day from (
 select started_at at time zone 'UTC' as at from player_insights.rounds
 union all select created_at at time zone 'UTC' from daily_habit.sessions
 union all select created_at at time zone 'UTC' from premium_learning.sessions) x),
 round_start as (select (min(started_at) at time zone 'UTC')::date as day from player_insights.rounds),
 rounds as (select r.* from player_insights.rounds r join users u on u.id=r.user_id where r.started_at>=v_since),
 activities as (
 select r.user_id,r.started_at at time zone 'UTC' as at from rounds r
 union all select s.user_id,s.created_at at time zone 'UTC' from daily_habit.sessions s join users u on u.id=s.user_id where s.created_at>=v_since
 union all select s.user_id,s.created_at at time zone 'UTC' from premium_learning.sessions s join users u on u.id=s.user_id where s.created_at>=v_since),
 traffic as (select t.* from admin_analytics.traffic t where t.received_at>=v_since and (v_platform='all' or t.platform=v_platform) and admin_analytics.in_environment(t.user_id,v_env)),
 google_orders as (select o.order_id,o.owner_id as user_id,o.first_seen_at as at,case o.environment when 'production' then 'live' else o.environment end as environment,p.product_id,p.status,p.period_end,p.acknowledged
 from google_play_billing.orders o join google_play_billing.purchases p on p.token_hash=o.token_hash
 where (v_env='all' or o.environment=case v_env when 'live' then 'production' else v_env end) and (v_platform in ('all','android')) and o.first_seen_at>=v_since),
 stripe_orders as (select distinct on (coalesce(m.stripe_invoice_id,m.stripe_checkout_id,m.id::text)) m.id,m.user_id,m.plan_id,m.created_at as at,m.period_end,m.access_eligible
 from general_billing.live_membership_periods m where m.payment_verified and m.created_at>=v_since and v_env in ('all','live') and v_platform in ('all','web')
 order by coalesce(m.stripe_invoice_id,m.stripe_checkout_id,m.id::text),m.created_at desc),
 order_events as (select g.at,'google_play'::text provider,g.environment,g.product_id product,g.status,g.user_id from google_orders g
 union all select s.at,'stripe','live',s.plan_id,'verified',s.user_id from stripe_orders s),
 day_series as (
 select d::date as date,coalesce(d::date<v_today and d::date>(select day from activity_start),false) as complete,
 case when v_platform='all' then (select count(*) from users u where (u.created_at at time zone 'UTC')::date=d::date) end as new_accounts,
 case when v_platform='all' and d::date>=(select day from activity_start) then (select count(distinct a.user_id) from activities a where a.at::date=d::date) end as active_players,
 case when v_platform='all' and d::date>=(select day from round_start) then (select count(*) from rounds r where (r.started_at at time zone 'UTC')::date=d::date) end as rounds,
 case when v_platform='all' and d::date>=(select day from round_start) then (select count(*) from rounds r where (r.started_at at time zone 'UTC')::date=d::date and r.completed) end as completed_rounds,
 case when v_platform='all' and d::date>=(select day from round_start) then (select coalesce(sum(r.active_seconds),0) from rounds r where (r.started_at at time zone 'UTC')::date=d::date) end as active_seconds,
 case when d::date>=(select (traffic_started_at at time zone 'UTC')::date from admin_analytics.settings) then (select count(*) from traffic t where (t.received_at at time zone 'UTC')::date=d::date) end as page_views,
 case when d::date>=(select (traffic_started_at at time zone 'UTC')::date from admin_analytics.settings) then (select count(distinct t.session_id) from traffic t where (t.received_at at time zone 'UTC')::date=d::date) end as traffic_sessions,
 (select count(*) from order_events o where (o.at at time zone 'UTC')::date=d::date) as paid_orders
 from generate_series(v_today-v_days+1,v_today,interval '1 day') d),
 store_candidates as (
 select source,report_date,metric,currency,dimension,timezone,
 case when count(*) filter(where value is null)>0 then null else sum(value) end value,
 row_number() over(partition by source,report_date,metric,currency order by case dimension when 'total' then 1 when 'country' then 2 when 'language' then 3 when 'app_version' then 4 else 5 end) as preference
 from admin_analytics.store_daily where report_date>=v_today-v_days+1 and v_env<>'test'
 and (v_platform='all' or (v_platform='android' and source='google_play') or (v_platform='ios' and source='apple'))
 group by source,report_date,metric,currency,dimension,timezone),
 chosen_store as (select * from store_candidates where preference=1),
 category_values as (select category as key,count(*) as value,count(*) as rounds,count(*) filter(where completed) as completed_rounds,
 sum(active_seconds) as active_seconds,round(100.0*sum(correct_count)/nullif(sum(answered_count),0),2) as correct_rate
 from rounds where v_platform='all' group by category),
 language_values as (
 select locale as key,count(*) as value,'daily_sessions'::text as basis from daily_habit.sessions s join users u on u.id=s.user_id where s.created_at>=v_since and v_platform='all' group by locale
 union all select locale,count(*),'training_sessions' from premium_learning.sessions s join users u on u.id=s.user_id where s.created_at>=v_since and v_platform='all' group by locale
 union all select language,count(*),'page_views' from traffic group by language),
 age_values as (select coalesce(p.age_band,'unknown') as key,count(*) as value from users u left join player_insights.profiles p on p.user_id=u.id group by coalesce(p.age_band,'unknown')),
 mature as (select u.*,(u.created_at at time zone 'UTC')::date as day from users u where u.created_at>=v_since and (u.created_at at time zone 'UTC')::date>(select day from activity_start))
 select jsonb_build_object(
 'ok',true,'schema_version',1,'generated_at',clock_timestamp(),'days',v_days,'filters',jsonb_build_object('platform',v_platform,'environment',v_env),'timezone','UTC',
 'kpis',jsonb_build_object(
 'accounts',case when v_platform='all' then (select count(*) from users) end,'new_accounts',case when v_platform='all' then (select count(*) from users where created_at>=v_since) end,
 'active_players',case when v_platform='all' then (select count(distinct user_id) from activities) end,
 'online_players',case when v_platform='all' then (select count(distinct r.user_id) from rounds r where r.last_received_at>clock_timestamp()-interval '5 minutes') end,
 'rounds',case when v_platform='all' then (select count(*) from rounds) end,'completed_rounds',case when v_platform='all' then (select count(*) from rounds where completed) end,
 'active_seconds',case when v_platform='all' then (select coalesce(sum(active_seconds),0) from rounds) end,
 'average_active_seconds',case when v_platform='all' then (select coalesce(round(sum(active_seconds)::numeric/nullif(count(distinct user_id),0)),0) from rounds) end,
 'page_views',(select count(*) from traffic),'traffic_sessions',(select count(distinct session_id) from traffic),
 'paid_orders',(select count(*) from order_events),
 'active_members',(select count(distinct user_id) from (
 select p.owner_id as user_id from google_play_billing.purchases p where (v_env='all' or p.environment=case v_env when 'live' then 'production' else v_env end) and v_platform in ('all','android')
 and case p.environment when 'production' then google_play_billing.entitlement_check_v1(p.owner_id) when 'test' then google_play_billing.test_entitlement_check_v1(p.owner_id) else false end
 union select m.user_id from general_billing.live_membership_periods m where general_billing.live_stripe_general_entitlement_check_v1(m.user_id) and v_env in ('all','live') and v_platform in ('all','web')) z),
 'store_downloads',(select case when count(*) filter(where value is null)>0 then null else sum(value) end from chosen_store where metric='downloads'),
 'completion_rate',case when v_platform='all' then (select round(100.0*count(*) filter(where completed)/nullif(count(*),0),2) from rounds) end,
 'correct_rate',case when v_platform='all' then (select round(100.0*sum(correct_count)/nullif(sum(answered_count),0),2) from rounds) end),
 'series',(select coalesce(jsonb_agg(to_jsonb(s) order by date),'[]'::jsonb) from day_series s),
 'breakdowns',jsonb_build_object(
 'ages',(select coalesce(jsonb_agg(to_jsonb(a) order by key),'[]'::jsonb) from age_values a where v_platform='all'),
 'languages',(select coalesce(jsonb_agg(to_jsonb(l) order by value desc),'[]'::jsonb) from language_values l),
 'countries','[]'::jsonb,
 'platforms',(select coalesce(jsonb_agg(to_jsonb(q) order by value desc),'[]'::jsonb) from (select platform as key,count(*) as value from traffic group by platform) q),
 'categories',(select coalesce(jsonb_agg(to_jsonb(c) order by value desc),'[]'::jsonb) from category_values c),
 'pages',(select coalesce(jsonb_agg(to_jsonb(q) order by value desc),'[]'::jsonb) from (select page as key,count(*) as value from traffic group by page order by count(*) desc limit 30) q),
 'referrers',(select coalesce(jsonb_agg(to_jsonb(q) order by value desc),'[]'::jsonb) from (select referrer as key,count(*) as value from traffic group by referrer order by count(*) desc limit 20) q)),
 'purchases',jsonb_build_object(
 'by_provider',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select provider,environment,count(*) as paid_orders from order_events group by provider,environment) q),
 'by_product',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select provider,environment,product,count(*) as paid_orders from order_events group by provider,environment,product) q),
 'states',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select 'google_play'::text provider,case p.environment when 'production' then 'live' else p.environment end environment,p.status,count(*) as count from google_play_billing.purchases p where (v_env='all' or p.environment=case v_env when 'live' then 'production' else v_env end) and v_platform in ('all','android') group by p.environment,p.status) q),
 'revenue',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select source,metric,currency,case when count(*) filter(where value is null)>0 then null else sum(value) end as value from chosen_store where metric in ('gross_sales','refunds','net_proceeds') group by source,metric,currency) q),
 'amounts_available',exists(select 1 from chosen_store where metric in ('gross_sales','refunds','net_proceeds')),
 'note','Verified order records are counted. Operational ledgers do not record actual paid currency amounts; official financial reports are required.'),
 'stores',jsonb_build_object(
 'series',(select coalesce(jsonb_agg(jsonb_build_object('source',source,'date',report_date,'metric',metric,'value',value,'currency',nullif(currency,''),'dimension',dimension,'timezone',timezone) order by report_date),'[]'::jsonb) from chosen_store),
 'breakdowns',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select source,dimension,dimension_key as key,metric,nullif(currency,'') as currency,case when count(*) filter(where value is null)>0 then null else sum(value) end value
 from admin_analytics.store_daily where report_date>=v_today-v_days+1 and v_env<>'test' and (v_platform='all' or (v_platform='android' and source='google_play') or (v_platform='ios' and source='apple')) group by source,dimension,dimension_key,metric,currency) q),
 'totals',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select source,metric,nullif(currency,'') as currency,case when count(*) filter(where value is null)>0 then null else sum(value) end as value from chosen_store group by source,metric,currency) q),
 'imports',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select id,source,report_key,dimension,rows_count,imported_at from admin_analytics.store_imports order by imported_at desc limit 20) q)),
 'retention',case when v_platform<>'all' then jsonb_build_object('d1',jsonb_build_object('eligible',null,'returned',null,'rate',null),'d7',jsonb_build_object('eligible',null,'returned',null,'rate',null)) else jsonb_build_object(
 'd1',jsonb_build_object('eligible',(select count(*) from mature where day+1<v_today),'returned',(select count(*) from mature m where m.day+1<v_today and exists(select 1 from activities a where a.user_id=m.id and a.at::date=m.day+1)),
 'rate',(select round(100.0*count(*) filter(where exists(select 1 from activities a where a.user_id=m.id and a.at::date=m.day+1))/nullif(count(*),0),2) from mature m where m.day+1<v_today)),
 'd7',jsonb_build_object('eligible',(select count(*) from mature where day+7<v_today),'returned',(select count(*) from mature m where m.day+7<v_today and exists(select 1 from activities a where a.user_id=m.id and a.at::date=m.day+7)),
 'rate',(select round(100.0*count(*) filter(where exists(select 1 from activities a where a.user_id=m.id and a.at::date=m.day+7))/nullif(count(*),0),2) from mature m where m.day+7<v_today))) end,
 'operations',jsonb_build_object(
 'questions',jsonb_build_object('premium',(select count(*) from general_content.questions where is_published),'daily',(select count(*) from daily_habit.questions),'training',(select count(*) from premium_learning.unit_questions)),
 'daily_generation',(select coalesce(jsonb_agg(to_jsonb(q) order by day),'[]'::jsonb) from (select day,tier,count(*) as accepted,count(*) filter(where published_at is not null) as published from general_content.daily_accepted_questions_v1 where day>=v_today-v_days+1 group by day,tier) q),
 'ai_spend_usd',(select coalesce(sum(actual_cost_usd),0) from general_content.daily_api_calls_v1 where billing_day>=v_today-v_days+1),
 'feedback',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select status,count(*) as count from player_support.tickets where received_at>=v_since group by status) q),
 'daily_sessions',(select count(*) from daily_habit.sessions s join users u on u.id=s.user_id where s.created_at>=v_since),
 'training_sessions',(select count(*) from premium_learning.sessions s join users u on u.id=s.user_id where s.created_at>=v_since)),
 'sources',jsonb_build_array(
 jsonb_build_object('id','player_activity','status','connected','latest_event_at',(select max(last_received_at) from player_insights.rounds),'note','Confirmed accounts; game activity is aggregated and retained for 90 days.'),
 jsonb_build_object('id','web_traffic','status','collecting','latest_event_at',(select max(received_at) from admin_analytics.traffic),'updated_at',(select traffic_started_at from admin_analytics.settings),'note','First-party page views and session-scoped observations; no historic backfill.'),
 jsonb_build_object('id','google_play_downloads','status',case when exists(select 1 from admin_analytics.store_daily where source='google_play') then 'manual_import' else 'not_connected' end,'latest_report_date',(select max(report_date) from admin_analytics.store_daily where source='google_play'),'note','Official daily report import; reports may be delayed 3–7 days. API authorization is separate from billing.'),
 jsonb_build_object('id','apple_downloads','status',case when exists(select 1 from admin_analytics.store_daily where source='apple') then 'manual_import' else 'not_connected' end,'latest_report_date',(select max(report_date) from admin_analytics.store_daily where source='apple'),'note','App Store Connect reports not connected; app preparation has not started.'),
 jsonb_build_object('id','google_play_purchases','status','connected','latest_event_at',(select max(provider_checked_at) from google_play_billing.purchases),'note','Verified operational purchases; test and live environments remain separate.'),
 jsonb_build_object('id','stripe_purchases','status','connected','latest_event_at',(select max(recorded_at) from general_billing.live_webhook_receipts),'note','Verified membership ledger; actual currency amounts require financial reconciliation.'),
 jsonb_build_object('id','ad_revenue','status','not_connected','note','AdMob revenue is not connected.')), 
 'coverage',jsonb_build_object('activity_since',(select day from activity_start),'rounds_since',(select day from round_start),'traffic_since',(select traffic_started_at from admin_analytics.settings),'activity_platform',false,'account_platform',false,'operations_scope','all_platforms','languages','daily_and_training_sessions_plus_new_traffic','ages','self_declared','traffic','session_scoped_observations','test_accounts_excluded',v_env='live'),
 'context_notes',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select id,title,content,updated_at from admin_analytics.context_notes where owner_id=p_user_id order by updated_at desc limit 20) q),
 'strategies',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select id,title,description,status,created_at,updated_at from admin_analytics.strategies where owner_id=p_user_id order by updated_at desc limit 100) q)
 ) into v_out;
 return v_out;
end;
$$;

create function admin_analytics.take_limit(p_key text,p_limit integer,p_seconds integer) returns boolean
language plpgsql security definer set search_path='' as $$
declare v_calls integer;begin
 insert into admin_analytics.request_limits(key,window_at,calls) values(p_key,clock_timestamp(),1)
 on conflict(key) do update set
 calls=case when admin_analytics.request_limits.window_at<clock_timestamp()-make_interval(secs=>p_seconds) then 1 else admin_analytics.request_limits.calls+1 end,
 window_at=case when admin_analytics.request_limits.window_at<clock_timestamp()-make_interval(secs=>p_seconds) then clock_timestamp() else admin_analytics.request_limits.window_at end
 returning calls into v_calls;
 return v_calls<=p_limit;
end$$;

create function public.vq_admin_analytics_gateway_v1(p_user_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_now timestamptz:=clock_timestamp();v_id uuid;v_thread uuid;v_row jsonb;v_rec record;v_hash text;
 v_source text;v_dimension text;v_timezone text;v_key text;v_metric text;v_currency text;v_value numeric;v_day date;
 v_count integer;v_existing admin_analytics.ai_requests%rowtype;v_reservation numeric;v_tokens integer;v_budget numeric;
 v_requests integer;v_reserved numeric;v_charged numeric;v_reserved_tokens bigint;v_used_tokens bigint;v_message text;v_result jsonb;
begin
 if jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>524288 then return jsonb_build_object('ok',false,'error','invalid_request');end if;
 if p_action='traffic' then
   if p_user_id is not null and not exists(select 1 from auth.users where id=p_user_id and email_confirmed_at is not null) then
     return jsonb_build_object('ok',false,'error','verified_email_required');end if;
   if not(p_payload ?& array['event_id','session_id','page','platform','language','device','referrer'])
     or p_payload->>'page' !~ '^[a-z0-9][a-z0-9_-]{0,79}\.html$'
     or p_payload->>'platform' not in ('web','android','ios')
     or p_payload->>'language' !~ '^[a-z]{2,3}(-[a-z0-9]{2,8})?$'
     or p_payload->>'device' not in ('desktop','mobile','tablet','unknown')
     or length(p_payload->>'referrer')>120 or p_payload->>'referrer' !~ '^[a-z0-9.-]+$'
     then return jsonb_build_object('ok',false,'error','invalid_request');end if;
   v_id:=(p_payload->>'event_id')::uuid;v_thread:=(p_payload->>'session_id')::uuid;
   if exists(select 1 from admin_analytics.traffic where event_id=v_id) then return jsonb_build_object('ok',true,'duplicate',true);end if;
   -- Global capacity is checked before any attacker-chosen session key is stored.
   if not admin_analytics.take_limit('traffic-day:'||(v_now at time zone 'UTC')::date::text,100000,86400)
     then return jsonb_build_object('ok',false,'error','rate_limited');end if;
   if not admin_analytics.take_limit('session:'||v_thread::text,120,3600)
     then return jsonb_build_object('ok',false,'error','rate_limited');end if;
   insert into admin_analytics.traffic(event_id,session_id,user_id,page,platform,language,device,referrer)
   values(v_id,v_thread,p_user_id,p_payload->>'page',p_payload->>'platform',p_payload->>'language',p_payload->>'device',p_payload->>'referrer') on conflict(event_id) do nothing;
   delete from admin_analytics.traffic where event_id in (select event_id from admin_analytics.traffic where received_at<v_now-interval '90 days' order by received_at limit 1000);
   delete from admin_analytics.request_limits where key in (select key from admin_analytics.request_limits where window_at<v_now-interval '2 days' limit 1000);
   return jsonb_build_object('ok',true,'received_at',v_now);
 end if;
 if p_user_id is null or not exists(select 1 from auth.users u where u.id=p_user_id and u.email_confirmed_at is not null) then
   return jsonb_build_object('ok',false,'error','verified_email_required');end if;
 if not exists(select 1 from auth.users u where u.id=p_user_id and u.raw_app_meta_data->'analytics_admin'='true'::jsonb) then
   return jsonb_build_object('ok',false,'error','admin_required');end if;
 if not admin_analytics.take_limit('admin:'||p_user_id::text,120,60) then return jsonb_build_object('ok',false,'error','rate_limited');end if;
 if p_action='dashboard' then return admin_analytics.dashboard(p_user_id,p_payload);end if;
 if p_action='chat_status' then
   return jsonb_build_object('ok',true,'day_usage',(select jsonb_build_object('requests',count(*),
   'reserved_usd',coalesce(sum(reserved_usd) filter(where state='reserved'),0),'charged_usd',coalesce(sum(charged_usd),0),
   'reserved_tokens',coalesce(sum(reserved_tokens) filter(where state='reserved'),0),'used_tokens',coalesce(sum(input_tokens+output_tokens),0))
   from admin_analytics.ai_requests where request_day=(v_now at time zone 'UTC')::date));
 end if;

 if p_action='import_store' then
   v_source:=p_payload->>'source';v_dimension:=p_payload->>'dimension';v_timezone:=p_payload->>'timezone';v_key:=btrim(p_payload->>'report_key');
   if v_source not in ('google_play','apple') or v_dimension not in ('total','country','language','app_version','product')
     or v_timezone not in ('America/Los_Angeles','UTC') or length(v_key) not between 1 and 150
     or jsonb_typeof(p_payload->'rows')<>'array' or jsonb_array_length(p_payload->'rows') not between 1 and 1000
     then return jsonb_build_object('ok',false,'error','invalid_request');end if;
   for v_row in select value from jsonb_array_elements(p_payload->'rows') loop
     v_metric:=v_row->>'metric';v_currency:=coalesce(v_row->>'currency','');v_day:=(v_row->>'date')::date;v_value:=(v_row->>'value')::numeric;
     if jsonb_typeof(v_row)<>'object' or v_day is null or v_day>(v_now at time zone 'UTC')::date+1 or v_day<'2020-01-01'::date
       or length(v_row->>'key') not between 1 and 100
       or v_metric not in ('downloads','redownloads','updates','uninstalls','store_visitors','purchases','gross_sales','refunds','net_proceeds')
       or v_value< -1000000000000 or (v_value<0 and v_metric<>'net_proceeds') or v_value>1000000000000 or (v_metric not in ('gross_sales','refunds','net_proceeds') and v_value<>trunc(v_value))
       or (v_metric in ('gross_sales','refunds','net_proceeds') and v_currency !~ '^[A-Z]{3}$')
       or (v_metric not in ('gross_sales','refunds','net_proceeds') and v_currency<>'')
       or (v_dimension='total' and v_row->>'key'<>'all')
       then return jsonb_build_object('ok',false,'error','invalid_report_row');end if;
     if v_metric in ('downloads','redownloads','updates','uninstalls','store_visitors') and
       ((v_source='google_play' and v_timezone<>'America/Los_Angeles') or (v_source='apple' and v_timezone<>'UTC')) then
       return jsonb_build_object('ok',false,'error','report_timezone_mismatch');end if;
   end loop;
   if exists(select 1 from jsonb_array_elements(p_payload->'rows') r group by r->>'date',r->>'key',r->>'metric',coalesce(r->>'currency','') having count(*)>1) then
     return jsonb_build_object('ok',false,'error','duplicate_report_rows');end if;
   v_hash:=md5(p_payload::text);
   perform pg_advisory_xact_lock(hashtext('admin-store:'||v_source||':'||v_key));
   if exists(select 1 from jsonb_array_elements(p_payload->'rows') r
    join admin_analytics.store_daily d on d.source=v_source and d.dimension=v_dimension and d.report_date=(r->>'date')::date
     and d.metric=r->>'metric' and d.currency=coalesce(r->>'currency','') and d.timezone<>v_timezone
    join admin_analytics.store_imports i on i.id=d.import_id where not(i.source=v_source and i.report_key=v_key)) then
    return jsonb_build_object('ok',false,'error','report_timezone_mismatch');end if;
   select id into v_id from admin_analytics.store_imports where source=v_source and report_key=v_key and payload_hash=v_hash;
   if v_id is not null then
     if (select id from admin_analytics.store_imports where source=v_source and report_key=v_key order by imported_at desc,id desc limit 1)<>v_id then
       return jsonb_build_object('ok',false,'error','stale_report_revision');end if;
     if (select count(*) from admin_analytics.store_daily where import_id=v_id)<>jsonb_array_length(p_payload->'rows') then
       return jsonb_build_object('ok',false,'error','report_cells_changed');end if;
     return jsonb_build_object('ok',true,'duplicate',true,'import_id',v_id,'report_key',v_key,'imported_rows',jsonb_array_length(p_payload->'rows'));
   end if;
   -- Whole-report revision: only cells still owned by an older revision of this
   -- exact report are removed. Cells corrected by a different report stay intact.
   delete from admin_analytics.store_daily d using admin_analytics.store_imports i
   where d.import_id=i.id and i.source=v_source and i.report_key=v_key;
   insert into admin_analytics.store_imports(source,report_key,dimension,payload_hash,rows_count,imported_by)
   values(v_source,v_key,v_dimension,v_hash,jsonb_array_length(p_payload->'rows'),p_user_id) returning id into v_id;
   insert into admin_analytics.store_daily(source,dimension,report_date,dimension_key,metric,currency,value,timezone,import_id)
   select v_source,v_dimension,(r->>'date')::date,r->>'key',r->>'metric',coalesce(r->>'currency',''),(r->>'value')::numeric,v_timezone,v_id from jsonb_array_elements(p_payload->'rows') r
   on conflict(source,dimension,report_date,dimension_key,metric,currency) do update set value=excluded.value,timezone=excluded.timezone,import_id=excluded.import_id,imported_at=v_now;
   return jsonb_build_object('ok',true,'import_id',v_id,'report_key',v_key,'imported_rows',jsonb_array_length(p_payload->'rows'));
 end if;
 if p_action='threads' then
   return jsonb_build_object('ok',true,'threads',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select id,title,created_at,updated_at from admin_analytics.threads where owner_id=p_user_id order by updated_at desc limit 100) q));
 end if;
 if p_action='thread_create' then
   if length(btrim(p_payload->>'title')) not between 1 and 150 then return jsonb_build_object('ok',false,'error','invalid_request');end if;
   if (select count(*) from admin_analytics.threads where owner_id=p_user_id)>=500 then return jsonb_build_object('ok',false,'error','storage_limit');end if;
   insert into admin_analytics.threads(owner_id,title) values(p_user_id,btrim(p_payload->>'title')) returning id into v_id;
   return jsonb_build_object('ok',true,'thread',(select to_jsonb(t)-'owner_id' from admin_analytics.threads t where id=v_id));
 end if;
 if p_action='thread_read' then
   v_thread:=(p_payload->>'thread_id')::uuid;
   if not exists(select 1 from admin_analytics.threads where id=v_thread and owner_id=p_user_id) then return jsonb_build_object('ok',false,'error','not_found');end if;
   return jsonb_build_object('ok',true,'thread',(select to_jsonb(t)-'owner_id' from admin_analytics.threads t where id=v_thread),
   'messages',(select coalesce(jsonb_agg(to_jsonb(q) order by created_at),'[]'::jsonb) from (select id,role,content,created_at from admin_analytics.messages where thread_id=v_thread order by created_at desc limit 100) q),
   'context_notes',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select id,title,content,updated_at from admin_analytics.context_notes where owner_id=p_user_id order by updated_at desc limit 20) q));
 end if;
 if p_action='context_save' then
   if length(btrim(p_payload->>'title')) not between 1 and 150 or length(btrim(p_payload->>'content')) not between 1 and 12000 then return jsonb_build_object('ok',false,'error','invalid_request');end if;
   if (select count(*) from admin_analytics.context_notes where owner_id=p_user_id)>=20 and not exists(select 1 from admin_analytics.context_notes where owner_id=p_user_id and title=btrim(p_payload->>'title')) then return jsonb_build_object('ok',false,'error','storage_limit');end if;
   insert into admin_analytics.context_notes(owner_id,title,content) values(p_user_id,btrim(p_payload->>'title'),btrim(p_payload->>'content'))
   on conflict(owner_id,title) do update set content=excluded.content,updated_at=v_now returning id into v_id;
   return jsonb_build_object('ok',true,'note',(select to_jsonb(t)-'owner_id' from admin_analytics.context_notes t where id=v_id));
 end if;
 if p_action='strategy_save' then
   if length(btrim(p_payload->>'title')) not between 1 and 150 or length(btrim(p_payload->>'description')) not between 1 and 8000 then return jsonb_build_object('ok',false,'error','invalid_request');end if;
   if (select count(*) from admin_analytics.strategies where owner_id=p_user_id)>=1000 then return jsonb_build_object('ok',false,'error','storage_limit');end if;
   insert into admin_analytics.strategies(owner_id,title,description) values(p_user_id,btrim(p_payload->>'title'),btrim(p_payload->>'description')) returning id into v_id;
   return jsonb_build_object('ok',true,'strategy',(select to_jsonb(t)-'owner_id' from admin_analytics.strategies t where id=v_id));
 end if;
 if p_action='strategy_update' then
   v_id:=(p_payload->>'strategy_id')::uuid;
   if p_payload->>'status' not in ('planned','in_progress','done','archived') then return jsonb_build_object('ok',false,'error','invalid_request');end if;
   update admin_analytics.strategies set status=p_payload->>'status',updated_at=v_now where id=v_id and owner_id=p_user_id;
   if not found then return jsonb_build_object('ok',false,'error','not_found');end if;
   return jsonb_build_object('ok',true,'strategy',(select to_jsonb(t)-'owner_id' from admin_analytics.strategies t where id=v_id));
 end if;
 if p_action='chat_reserve' then
   v_id:=(p_payload->>'request_id')::uuid;v_thread:=(p_payload->>'thread_id')::uuid;v_message:=btrim(p_payload->>'message');
   v_reservation:=(p_payload->>'reservation_usd')::numeric;v_tokens:=(p_payload->>'reservation_tokens')::integer;v_budget:=least(0.10,coalesce((p_payload->>'daily_budget_usd')::numeric,0.10));
   if v_id is null or length(v_message) not between 1 and 8000 or v_reservation is null or v_reservation<=0 or v_reservation>0.03
     or v_tokens is null or v_tokens not between 1 and 30000 or v_budget<=0 or length(p_payload->>'model') not between 1 and 100
     then return jsonb_build_object('ok',false,'error','invalid_request');end if;
   perform pg_advisory_xact_lock(hashtext('viralquiz-admin-ai-budget'));
   select * into v_existing from admin_analytics.ai_requests where id=v_id;
   if found then
     if v_existing.owner_id<>p_user_id or v_existing.message_hash<>md5(v_message) or v_existing.model<>p_payload->>'model' or (v_thread is not null and v_existing.thread_id<>v_thread) then return jsonb_build_object('ok',false,'error','request_conflict');end if;
     if v_existing.state='completed' then return jsonb_build_object('ok',true,'replayed',true,'thread_id',v_existing.thread_id,'request_id',v_id,'response_text',v_existing.response_text,'input_tokens',v_existing.input_tokens,'output_tokens',v_existing.output_tokens,'actual_cost_usd',v_existing.charged_usd,'model',v_existing.model);end if;
     return jsonb_build_object('ok',false,'error',case when v_existing.state='reserved' then 'request_in_progress' else 'request_failed' end);
   end if;
   select count(*),coalesce(sum(reserved_usd) filter(where state='reserved'),0),coalesce(sum(charged_usd),0),coalesce(sum(reserved_tokens) filter(where state='reserved'),0),coalesce(sum(input_tokens+output_tokens),0)
   into v_requests,v_reserved,v_charged,v_reserved_tokens,v_used_tokens from admin_analytics.ai_requests where request_day=(v_now at time zone 'UTC')::date;
   if v_requests>=20 or v_reserved+v_charged+v_reservation>v_budget or v_reserved_tokens+v_used_tokens+v_tokens>250000 then return jsonb_build_object('ok',false,'error','daily_budget_reached');end if;
   if v_thread is null then
     if (select count(*) from admin_analytics.threads where owner_id=p_user_id)>=500 then return jsonb_build_object('ok',false,'error','storage_limit');end if;
     insert into admin_analytics.threads(owner_id,title) values(p_user_id,left(v_message,100)) returning id into v_thread;
   elsif not exists(select 1 from admin_analytics.threads where id=v_thread and owner_id=p_user_id) then return jsonb_build_object('ok',false,'error','not_found');end if;
   if (select count(*) from admin_analytics.messages where thread_id=v_thread)>=500 then return jsonb_build_object('ok',false,'error','storage_limit');end if;
   insert into admin_analytics.ai_requests(id,owner_id,thread_id,message_hash,model,reserved_usd,reserved_tokens)
   values(v_id,p_user_id,v_thread,md5(v_message),p_payload->>'model',v_reservation,v_tokens);
   insert into admin_analytics.messages(thread_id,role,content) values(v_thread,'user',v_message);
   update admin_analytics.threads set updated_at=v_now where id=v_thread;
   return jsonb_build_object('ok',true,'thread_id',v_thread,'request_id',v_id,
   'messages',(select coalesce(jsonb_agg(to_jsonb(q) order by created_at),'[]'::jsonb) from (select role,content,created_at from admin_analytics.messages where thread_id=v_thread order by created_at desc limit 12) q),
   'project_context',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select title,content from admin_analytics.context_notes where owner_id=p_user_id order by updated_at desc limit 20) q),
   'dashboard',admin_analytics.dashboard(p_user_id,jsonb_build_object('days',coalesce((p_payload->>'days')::integer,30),'platform','all','environment','live')),
   'day_usage',jsonb_build_object('requests',v_requests+1,'reserved_usd',v_reserved+v_reservation,'charged_usd',v_charged,'reserved_tokens',v_reserved_tokens+v_tokens,'used_tokens',v_used_tokens));
 end if;
 if p_action in ('chat_commit','chat_fail') then
   v_id:=(p_payload->>'request_id')::uuid;
   select * into v_existing from admin_analytics.ai_requests where id=v_id and owner_id=p_user_id for update;
   if not found then return jsonb_build_object('ok',false,'error','not_found');end if;
   if v_existing.state<>'reserved' then return jsonb_build_object('ok',true,'duplicate',true,'thread_id',v_existing.thread_id,'request_id',v_id);end if;
   if p_action='chat_commit' then
     if length(p_payload->>'response_text') not between 1 and 24000 or (p_payload->>'input_tokens')::integer not between 0 and 1000000
      or (p_payload->>'output_tokens')::integer not between 0 and 100000 or (p_payload->>'actual_cost_usd')::numeric not between 0 and 10
      or p_payload->>'model'<>v_existing.model then return jsonb_build_object('ok',false,'error','invalid_request');end if;
     update admin_analytics.ai_requests set state='completed',response_text=p_payload->>'response_text',input_tokens=(p_payload->>'input_tokens')::integer,
       output_tokens=(p_payload->>'output_tokens')::integer,charged_usd=(p_payload->>'actual_cost_usd')::numeric,settled_at=v_now where id=v_id;
     insert into admin_analytics.messages(thread_id,role,content) values(v_existing.thread_id,'assistant',p_payload->>'response_text');
     update admin_analytics.threads set updated_at=v_now where id=v_existing.thread_id;
   else
     update admin_analytics.ai_requests set state='failed',error_code=left(coalesce(p_payload->>'error_code','unknown'),100),
       charged_usd=case when coalesce((p_payload->>'charge_reserved')::boolean,true) then reserved_usd else 0 end,
       input_tokens=case when coalesce((p_payload->>'charge_reserved')::boolean,true) then reserved_tokens else 0 end,settled_at=v_now where id=v_id;
   end if;
   return jsonb_build_object('ok',true,'thread_id',v_existing.thread_id,'request_id',v_id);
 end if;
 return jsonb_build_object('ok',false,'error','invalid_request');
exception when invalid_text_representation or numeric_value_out_of_range or datetime_field_overflow or check_violation or not_null_violation then
 return jsonb_build_object('ok',false,'error','invalid_request');
end$$;
revoke all on all functions in schema admin_analytics from public,anon,authenticated,service_role;
revoke all on function public.vq_admin_analytics_gateway_v1(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.vq_admin_analytics_gateway_v1(uuid,text,jsonb) to service_role;
comment on function public.vq_admin_analytics_gateway_v1(uuid,text,jsonb) is 'Service-only owner analytics, report import, traffic and private AI state; no billing/release writes.';
commit;
