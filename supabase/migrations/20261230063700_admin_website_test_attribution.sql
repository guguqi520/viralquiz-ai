-- Requires 20261230063600. Access stays behind the existing dashboard gateway.
begin;
create index if not exists traffic_web_signin_by_session
 on admin_analytics.traffic (session_id,received_at,event_id)
 where referrer='email-signin.invalid' and platform='web' and user_id is not null;
CREATE OR REPLACE FUNCTION admin_analytics.dashboard_before_ga4(p_user_id uuid, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 -- Classify only anonymous web observations before the next verified email sign-in.
 -- A separate account's earlier sign-in, another tab and observations older than 24h
 -- must not be reclassified. Raw events and the all-environments series stay intact.
 observed as (
   select t.*,t.is_internal or admin_analytics.is_test_user(t.user_id)
     or (t.platform='web' and t.user_id is null and coalesce((
       select admin_analytics.is_test_user(s.user_id)
       from admin_analytics.traffic s
       where s.session_id=t.session_id and s.platform='web'
         and s.referrer='email-signin.invalid' and s.user_id is not null
         and s.received_at between t.received_at and t.received_at+interval '24 hours'
       order by s.received_at,s.event_id limit 1
     ),false)) as web_test
   from admin_analytics.traffic t
   where t.referrer<>'email-signin.invalid' and t.received_at>=v_since
     and v_platform in ('all','web') and (v_platform='all' or t.platform='web')
 ),
 traffic as (select t.* from observed t where v_env='all' or t.web_test=(v_env='test')),
 email_signins as (
 select t.user_id,t.received_at from admin_analytics.traffic t join users u on u.id=t.user_id
 where t.referrer='email-signin.invalid' and t.platform='web' and t.received_at>=v_since
 and v_platform in ('all','web') and (v_env='all' or (v_env='live' and not t.is_internal and not admin_analytics.is_test_user(t.user_id)) or (v_env='test' and (t.is_internal or admin_analytics.is_test_user(t.user_id))))
 and exists(select 1 from admin_analytics.traffic prior where prior.session_id=t.session_id and prior.referrer<>'email-signin.invalid' and prior.platform='web' and prior.received_at<=t.received_at and prior.received_at>=t.received_at-interval '24 hours')
 ),
 web_plays as (
 select r.user_id,r.started_at as at from rounds r where r.observed_platform='web'
 union all select s.user_id,s.created_at from daily_habit.sessions s join users u on u.id=s.user_id where s.created_at>=v_since and s.observed_platform='web'
 union all select s.user_id,s.created_at from premium_learning.sessions s join users u on u.id=s.user_id where s.created_at>=v_since and s.observed_platform='web'
 ),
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
 case when v_platform in ('all','web') and d::date>=(select (traffic_started_at at time zone 'UTC')::date from admin_analytics.settings) then (select count(*) from traffic t where (t.received_at at time zone 'UTC')::date=d::date) end as page_views,
 case when v_platform in ('all','web') and d::date>=(select (traffic_started_at at time zone 'UTC')::date from admin_analytics.settings) then (select count(distinct t.session_id) from traffic t where (t.received_at at time zone 'UTC')::date=d::date) end as traffic_sessions,
 case when v_platform in ('all','web') and d::date >= (select (email_signin_started_at at time zone 'UTC')::date from admin_analytics.settings) then (select count(distinct e.user_id) from email_signins e where (e.received_at at time zone 'UTC')::date=d::date) end as website_email_signins,
 case when v_platform in ('all','web') and d::date >= (select (capture_started_at at time zone 'UTC')::date from admin_analytics.gameplay_measurement_v1) then (select count(distinct w.user_id) from web_plays w where (w.at at time zone 'UTC')::date=d::date) end as website_game_players,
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
 'page_views',case when v_platform in ('all','web') then (select count(*) from traffic) end,'traffic_sessions',case when v_platform in ('all','web') then (select count(distinct session_id) from traffic) end,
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
 jsonb_build_object('id','web_traffic','status','collecting','latest_event_at',(select max(received_at) from traffic),'updated_at',(select traffic_started_at from admin_analytics.settings),'note','Web-only first-party page views; unreleased native QA observations are internal and excluded from live reports.'),
 jsonb_build_object('id','google_play_downloads','status',case when exists(select 1 from admin_analytics.store_daily where source='google_play') then 'manual_import' else 'not_connected' end,'latest_report_date',(select max(report_date) from admin_analytics.store_daily where source='google_play'),'note','Official daily report import; reports may be delayed 3–7 days. API authorization is separate from billing.'),
 jsonb_build_object('id','apple_downloads','status',case when exists(select 1 from admin_analytics.store_daily where source='apple') then 'manual_import' else 'not_connected' end,'latest_report_date',(select max(report_date) from admin_analytics.store_daily where source='apple'),'note','App Store Connect reports not connected; app preparation has not started.'),
 jsonb_build_object('id','google_play_purchases','status','connected','latest_event_at',(select max(provider_checked_at) from google_play_billing.purchases),'note','Verified operational purchases; test and live environments remain separate.'),
 jsonb_build_object('id','stripe_purchases','status','connected','latest_event_at',(select max(recorded_at) from general_billing.live_webhook_receipts),'note','Verified membership ledger; actual currency amounts require financial reconciliation.'),
 jsonb_build_object('id','ad_revenue','status','not_connected','note','AdMob revenue is not connected.')), 
 'coverage',jsonb_build_object('email_signin_since',(select email_signin_started_at from admin_analytics.settings),'web_gameplay_since',(select capture_started_at from admin_analytics.gameplay_measurement_v1),'website_countries_available',false,'activity_since',(select day from activity_start),'rounds_since',(select day from round_start),'traffic_since',(select traffic_started_at from admin_analytics.settings),'traffic_platforms',jsonb_build_array('web'),'activity_platform',false,'account_platform',false,'operations_scope','all_platforms','languages','daily_and_training_sessions_plus_new_traffic','ages','self_declared','traffic','session_scoped_observations','test_accounts_excluded',v_env='live'),
 'context_notes',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select id,title,content,updated_at from admin_analytics.context_notes where owner_id=p_user_id order by updated_at desc limit 20) q),
 'strategies',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select id,title,description,status,created_at,updated_at from admin_analytics.strategies where owner_id=p_user_id order by updated_at desc limit 100) q)
 ) into v_out;
 return v_out;
end;
$function$
;


revoke all on function admin_analytics.dashboard_before_ga4(uuid,jsonb) from public,anon,authenticated,service_role;
commit;
