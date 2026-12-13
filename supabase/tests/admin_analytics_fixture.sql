-- Disposable fixture only. Synthetic records; never run against production.
do $$begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin;end if;
end$$;
create schema auth;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,raw_app_meta_data jsonb default '{}',raw_user_meta_data jsonb default '{}',created_at timestamptz default now());
create schema player_insights;
create schema google_play_billing;
create schema general_billing;
create schema daily_habit;
create schema premium_learning;
create schema general_content;
create schema player_support;
create table daily_habit.questions (category text,free_only boolean,source_kind text,canonical_id text);
create table daily_habit.sessions (id uuid,state text,locale text,user_id uuid,credited boolean,created_at timestamptz,expires_at timestamptz,request_id uuid,started_day date,completed_at timestamptz,rule_version text,completed_day date,new_reward_keys text[],completion_reason text);
create table general_billing.live_membership_periods (id uuid,plan_id text,user_id uuid,created_at timestamptz,period_end timestamptz,adult_access boolean,period_start timestamptz,access_eligible boolean,payment_verified boolean,stripe_invoice_id text,stripe_checkout_id text,stripe_customer_id text,stripe_subscription_id text);
create table general_billing.live_webhook_receipts (event_type text,recorded_at timestamptz,adult_access boolean,evidence_sha256 text,stripe_event_id text,subject_user_id uuid,processing_state text,created_by_worker boolean,stripe_created_at timestamptz,verified_livemode boolean,provider_object_id text);
create table general_billing.play_review_accounts (purpose text,user_id uuid,expires_at timestamptz,revoked_at timestamptz,approved_at timestamptz,package_name text,approval_evidence_sha256 text);
create table general_billing.test_customer_bindings (user_id uuid,livemode boolean,verified_at timestamptz,verified_source text,stripe_account_id text,stripe_customer_id text);
create table general_content.daily_accepted_questions_v1 (day date,tier text,category text,difficulty text,accepted_at timestamptz,question_id text,release_ref text,review_data jsonb,published_at timestamptz,question_data jsonb,reasoning_key text,payload_sha256 text);
create table general_content.daily_api_calls_v1 (day date,stage text,outcome text,settled_at timestamptz,billing_day date,request_key text,reserved_at timestamptz,max_cost_usd numeric,actual_cost_usd numeric);
create table general_content.questions (audience text,hints_en jsonb,hints_zh jsonb,created_at timestamptz,options_en jsonb,options_zh jsonb,question_en text,question_id text,question_zh text,reviewed_at timestamptz,source_mode text,source_urls jsonb,is_published boolean,published_at timestamptz,correct_index smallint,explanation_en text,explanation_zh text,editorial_status text);
create table google_play_billing.orders (order_id text,owner_id uuid,token_hash text,environment text,first_seen_at timestamptz);
create table google_play_billing.purchases (status text,lease_id uuid,order_id text,owner_id uuid,auto_renew boolean,lease_user uuid,period_end timestamptz,product_id text,token_hash text,updated_at timestamptz,environment text,last_reason text,lease_until timestamptz,acknowledged boolean,period_start timestamptz,lease_product text,next_check_at timestamptz,check_failures integer,token_envelope jsonb,account_binding text,lease_started_at timestamptz,provider_checked_at timestamptz,replaced_by_token_hash text);
create table google_play_billing.test_accounts (user_id uuid,expires_at timestamptz,approved_at timestamptz);
create table player_insights.profiles (user_id uuid,age_band text,created_at timestamptz,last_seen_at timestamptz,consent_source text,rate_window_at timestamptz,age_declared_at timestamptz,consent_version text,marketing_opt_in boolean,rate_window_count integer,survey_updated_at timestamptz,age_policy_version text,marketing_opt_in_at timestamptz,marketing_updated_at timestamptz,preferred_categories text[],preferred_difficulty text,marketing_withdrawn_at timestamptz,marketing_age_paused_at timestamptz,preferred_session_minutes smallint);
create table player_insights.rounds (surface text,user_id uuid,category text,ended_at timestamptz,round_id uuid,completed boolean,started_at timestamptz,correct_count integer,last_sequence integer,active_seconds integer,answered_count integer,question_count integer,timeouts_count integer,last_received_at timestamptz,client_active_seconds integer);
create table player_support.tickets (id uuid,mode text,topic text,locale text,status text,message text,platform text,request_id uuid,updated_at timestamptz,app_version text,question_id text,received_at timestamptz,reply_email text,request_sha256 text,ticket_reference text,verified_account boolean);
create table premium_learning.sessions (id uuid,mode text,track text,locale text,unit_id text,user_id uuid,created_at timestamptz,expires_at timestamptz,request_id uuid,fresh_count smallint,completed_at timestamptz,unit_version integer,superseded_at timestamptz);
create table premium_learning.unit_questions (pool text,unit_id text,position smallint,question_id text,unit_version integer,source_sha256 text);
alter default privileges grant usage on schemas to service_role;
alter default privileges grant all on tables to service_role;
alter default privileges grant all on sequences to service_role;
alter default privileges grant all on functions to service_role;
\ir ../migrations/20261213105947_admin_command_center_v1.sql

-- Reproduce observations emitted by unreleased native QA before the scope fix.
insert into admin_analytics.traffic(event_id,session_id,page,platform,language,device,referrer) values
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3','index.html','android','en','mobile','direct'),
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4','index.html','ios','en','mobile','direct');
\ir ../migrations/20261213113115_admin_web_traffic_scope_v1.sql
\ir ../migrations/20261213122500_admin_ai_limits_v1.sql

-- Canonical entitlement boundaries are separate from raw paid-period counting.
create table fixture_entitlements(user_id uuid,provider text,active boolean);
create function google_play_billing.entitlement_check_v1(p_user_id uuid) returns boolean language sql as $$select exists(select 1 from public.fixture_entitlements where user_id=p_user_id and provider='google' and active)$$;
create function google_play_billing.test_entitlement_check_v1(p_user_id uuid) returns boolean language sql as $$select exists(select 1 from public.fixture_entitlements where user_id=p_user_id and provider='google_test' and active)$$;
create function general_billing.live_stripe_general_entitlement_check_v1(p_user_id uuid) returns boolean language sql as $$select exists(select 1 from public.fixture_entitlements where user_id=p_user_id and provider='stripe' and active)$$;

create schema fixture;
create function fixture.assert(p_ok boolean,p_message text) returns void language plpgsql as $$begin if p_ok is not true then raise exception 'Admin fixture: %',p_message;end if;end$$;
insert into auth.users(id,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at) values
('11111111-1111-4111-8111-111111111111',now(),'{}','{}',now()-interval '10 days'),
('22222222-2222-4222-8222-222222222222',now(),'{}','{}',now()-interval '10 days'),
('33333333-3333-4333-8333-333333333333',now(),'{"analytics_admin":true}','{}',now()-interval '12 days'),
('44444444-4444-4444-8444-444444444444',now(),'{"analytics_admin":true}','{}',now()-interval '12 days'),
('55555555-5555-4555-8555-555555555555',now(),'{}','{"analytics_admin":true}',now()-interval '12 days'),
('66666666-6666-4666-8666-666666666666',now(),'{"premium_editor":true}','{}',now()-interval '12 days');
insert into google_play_billing.test_accounts(user_id) values('22222222-2222-4222-8222-222222222222');
insert into player_insights.profiles(user_id,age_band) values('11111111-1111-4111-8111-111111111111','13_17'),('22222222-2222-4222-8222-222222222222','18_or_over');
insert into player_insights.rounds(round_id,user_id,category,surface,started_at,last_received_at,completed,active_seconds,answered_count,correct_count) values
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','11111111-1111-4111-8111-111111111111','logic','home',now()-interval '1 hour',now(),true,120,5,4),
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','22222222-2222-4222-8222-222222222222','logic','home',now()-interval '1 hour',now(),true,900,5,5);
insert into google_play_billing.purchases(token_hash,owner_id,product_id,environment,order_id,status,period_end,acknowledged,provider_checked_at) values
('fixture-live','11111111-1111-4111-8111-111111111111','monthly','production','live-order','verified',now()+interval '20 days',true,now()),
('fixture-test','22222222-2222-4222-8222-222222222222','annual','test','test-order','verified',now()+interval '20 days',true,now());
insert into google_play_billing.orders(order_id,token_hash,owner_id,environment,first_seen_at) values
('live-order','fixture-live','11111111-1111-4111-8111-111111111111','production',now()),
('test-order','fixture-test','22222222-2222-4222-8222-222222222222','test',now());

select fixture.assert(not has_function_privilege('anon','public.vq_admin_analytics_gateway_v1(uuid,text,jsonb)','EXECUTE'),'anon cannot invoke service RPC');
select fixture.assert(not has_function_privilege('authenticated','public.vq_admin_analytics_gateway_v1(uuid,text,jsonb)','EXECUTE'),'client cannot substitute user ID');
select fixture.assert(has_function_privilege('service_role','public.vq_admin_analytics_gateway_v1(uuid,text,jsonb)','EXECUTE'),'server can invoke gateway');
select fixture.assert(not has_schema_privilege('service_role','admin_analytics','USAGE'),'direct server schema grant revoked');
select fixture.assert(not has_table_privilege('service_role','admin_analytics.messages','SELECT'),'direct messages denied');
select fixture.assert(not has_function_privilege('service_role','admin_analytics.dashboard(uuid,jsonb)','EXECUTE'),'helper cannot bypass authorization');
select fixture.assert((select bool_and(relrowsecurity and relforcerowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='admin_analytics' and relkind='r'),'all private tables force RLS');
select fixture.assert(public.vq_admin_analytics_gateway_v1('55555555-5555-4555-8555-555555555555','dashboard','{}')->>'error'='admin_required','editable user metadata denied');
select fixture.assert(public.vq_admin_analytics_gateway_v1('66666666-6666-4666-8666-666666666666','dashboard','{}')->>'error'='admin_required','question editor has no financial analytics permission');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{}')#>>'{kpis,active_seconds}'='120','production excludes test players and staff');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{}')#>>'{kpis,paid_orders}'='1','production excludes test purchases');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{}')#>>'{kpis,active_members}'='0','raw paid record cannot override canonical revoked entitlement');
insert into fixture_entitlements values('11111111-1111-4111-8111-111111111111','google',true);
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{}')#>>'{kpis,active_members}'='1','active membership follows canonical check');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{"environment":"test"}')#>>'{kpis,paid_orders}'='1','test purchases separately readable');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{"platform":"android"}')#>'{kpis,active_seconds}'='null'::jsonb,'historical activity platform unknown');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{}')#>'{kpis,store_downloads}'='null'::jsonb,'disconnected downloads unavailable');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{}')#>>'{purchases,amounts_available}'='false','catalog prices are not actual sales amounts');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{}')#>'{series,0,active_players}'='null'::jsonb,'days before observed coverage are not zero');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{"platform":"ios"}')#>'{kpis,accounts}'='null'::jsonb,'unknown account platform cannot be claimed');

select fixture.assert(public.vq_admin_analytics_gateway_v1(null,'traffic','{"event_id":"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1","session_id":"ffffffff-ffff-4fff-8fff-fffffffffff1","page":"index.html","platform":"web","language":"en","device":"desktop","referrer":"direct"}')->>'ok'='true','anonymous page event accepted');
select fixture.assert(public.vq_admin_analytics_gateway_v1(null,'traffic','{"event_id":"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1","session_id":"ffffffff-ffff-4fff-8fff-fffffffffff1","page":"index.html","platform":"web","language":"en","device":"desktop","referrer":"direct"}')->>'duplicate'='true','page replay idempotent');
select fixture.assert((select count(*)=1 from admin_analytics.traffic where platform='web'),'one page event after retry');
select fixture.assert((select count(*)=2 and bool_and(is_internal) from admin_analytics.traffic where platform in ('android','ios')),'pre-release QA rows preserved and annotated');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{}')#>>'{kpis,page_views}'='1','live traffic excludes native QA rows');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{"environment":"test"}')#>>'{kpis,page_views}'='2','test traffic includes preserved native QA rows');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{"environment":"all"}')#>>'{kpis,page_views}'='3','all traffic preserves both live and internal observations');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{"platform":"android"}')#>'{kpis,page_views}'='null'::jsonb,'unsupported Android traffic is unavailable not zero');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{"platform":"ios"}')#>'{series,0,traffic_sessions}'='null'::jsonb,'unsupported iOS traffic series unavailable');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{}')#>'{coverage,traffic_platforms}'='["web"]'::jsonb,'traffic coverage explicitly web only');
select fixture.assert(public.vq_admin_analytics_gateway_v1(null,'traffic','{"event_id":"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3","session_id":"ffffffff-ffff-4fff-8fff-fffffffffff3","page":"index.html","platform":"android","language":"en","device":"mobile","referrer":"direct"}')->>'error'='invalid_request','database rejects new unmarked native traffic');
select fixture.assert(public.vq_admin_analytics_gateway_v1(null,'traffic','{"event_id":"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2","session_id":"ffffffff-ffff-4fff-8fff-fffffffffff1","page":"index.html?email=private","platform":"web","language":"en","device":"desktop","referrer":"direct"}')->>'error'='invalid_request','raw query parameters rejected');
update admin_analytics.request_limits set calls=100000 where key like 'traffic-day:%';
select fixture.assert(public.vq_admin_analytics_gateway_v1(null,'traffic','{"event_id":"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2","session_id":"ffffffff-ffff-4fff-8fff-fffffffffff2","page":"index.html","platform":"web","language":"en","device":"desktop","referrer":"direct"}')->>'error'='rate_limited','global cap denies new session');
select fixture.assert(not exists(select 1 from admin_analytics.request_limits where key='session:ffffffff-ffff-4fff-8fff-fffffffffff2'),'global cap does not allocate attacker session keys');

select public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','import_store',jsonb_build_object('source','google_play','dimension','country','timezone','America/Los_Angeles','report_key','fixture-country','rows',jsonb_build_array(jsonb_build_object('date',current_date-1,'key','AU','metric','downloads','value',3,'currency',null),jsonb_build_object('date',current_date-1,'key','US','metric','downloads','value',7,'currency',null))));
select public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','import_store',jsonb_build_object('source','google_play','dimension','language','timezone','America/Los_Angeles','report_key','fixture-language','rows',jsonb_build_array(jsonb_build_object('date',current_date-1,'key','en','metric','downloads','value',10,'currency',null))));
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{}')#>>'{kpis,store_downloads}'='10.000000','overlapping country and language never summed');
select public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','import_store',jsonb_build_object('source','google_play','dimension','country','timezone','America/Los_Angeles','report_key','fixture-correction','rows',jsonb_build_array(jsonb_build_object('date',current_date-1,'key','AU','metric','downloads','value',5,'currency',null))));
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{}')#>>'{kpis,store_downloads}'='12.000000','late correction replaces cell');
select public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','import_store',jsonb_build_object('source','google_play','dimension','country','timezone','America/Los_Angeles','report_key','fixture-suppressed','rows',jsonb_build_array(jsonb_build_object('date',current_date-1,'key','AU','metric','downloads','value',null,'currency',null))));
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{}')#>'{kpis,store_downloads}'='null'::jsonb,'suppressed cell not converted to zero');

do $$declare a jsonb;b jsonb;r jsonb;begin
 a:=jsonb_build_object('source','apple','dimension','country','timezone','UTC','report_key','fixture-apple-full','rows',jsonb_build_array(jsonb_build_object('date',current_date-1,'key','AU','metric','downloads','value',3,'currency',null),jsonb_build_object('date',current_date-1,'key','US','metric','downloads','value',4,'currency',null)));
 b:=jsonb_set(a,'{rows}',jsonb_build_array(jsonb_build_object('date',current_date-1,'key','AU','metric','downloads','value',5,'currency',null)));
 perform public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','import_store',a);
 perform public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','import_store',b);
 perform fixture.assert((select sum(value)=5 and count(*)=1 from admin_analytics.store_daily where source='apple'),'replacement removes vanished rows');
 perform fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','import_store',a)->>'error'='stale_report_revision','A B A stale replay explicitly rejected');
 perform fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','import_store',b)->>'duplicate'='true','latest identical revision idempotent');
 r:=jsonb_set(jsonb_set(b,'{report_key}','"fixture-apple-other"'),' {rows,0,value}'::text[],'6'::jsonb);
 perform public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','import_store',r);
 perform fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','import_store',b)->>'error'='report_cells_changed','different-report correction not silently overwritten');
end$$;

do $$declare t uuid;n jsonb;begin
 n:=public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','thread_create','{"title":"Private strategy"}');t:=(n#>>'{thread,id}')::uuid;
 perform fixture.assert(public.vq_admin_analytics_gateway_v1('44444444-4444-4444-8444-444444444444','thread_read',jsonb_build_object('thread_id',t))->>'error'='not_found','other admin cannot read owner thread');
end$$;
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','chat_reserve','{"request_id":"cccccccc-cccc-4ccc-8ccc-ccccccccccc1","message":"Explain activity","model":"fixture","reservation_usd":0.004,"reservation_tokens":12000}')->>'ok'='true','chat reserve accepted');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','chat_reserve','{"request_id":"cccccccc-cccc-4ccc-8ccc-ccccccccccc1","message":"Explain activity","model":"fixture","reservation_usd":0.004,"reservation_tokens":12000}')->>'error'='request_in_progress','same pending request cannot double spend');
select fixture.assert(public.vq_admin_analytics_gateway_v1('44444444-4444-4444-8444-444444444444','chat_commit','{"request_id":"cccccccc-cccc-4ccc-8ccc-ccccccccccc1","response_text":"forged","input_tokens":1,"output_tokens":1,"actual_cost_usd":0.001,"model":"fixture"}')->>'error'='not_found','other admin cannot commit someone else request');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','chat_commit','{"request_id":"cccccccc-cccc-4ccc-8ccc-ccccccccccc1","response_text":"One real player.","input_tokens":100,"output_tokens":20,"actual_cost_usd":0.000035,"model":"fixture"}')->>'ok'='true','chat settles and persists');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','chat_reserve','{"request_id":"cccccccc-cccc-4ccc-8ccc-ccccccccccc1","message":"Explain activity","model":"fixture","reservation_usd":0.004,"reservation_tokens":12000}')->>'replayed'='true','completed idempotency reply available');
select fixture.assert((select count(*)=2 from admin_analytics.messages where thread_id=(select thread_id from admin_analytics.ai_requests where id='cccccccc-cccc-4ccc-8ccc-ccccccccccc1')),'only one user and one assistant message');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','chat_status','{}')#>>'{last_success,model}'='fixture','owner can see last successful model');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','chat_status','{}')#>>'{last_success,completed_at}' is not null,'last success has settlement timestamp');
select fixture.assert(public.vq_admin_analytics_gateway_v1('44444444-4444-4444-8444-444444444444','chat_status','{}')->'last_success'='null'::jsonb,'connection history is private to owner');
do $$declare p jsonb;r jsonb;begin
 p:='{"request_id":"cccccccc-cccc-4ccc-8ccc-ccccccccccc3","message":"Explain Android test orders","model":"fixture","reservation_usd":0.004,"reservation_tokens":12000,"days":7,"platform":"android","environment":"test"}';
 r:=public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','chat_reserve',p);
 perform fixture.assert(r->>'ok'='true','filtered chat accepted');
 perform fixture.assert(r#>>'{dashboard,days}'='7' and r#>>'{dashboard,filters,platform}'='android' and r#>>'{dashboard,filters,environment}'='test','AI receives selected days platform and environment');
 perform fixture.assert(r#>>'{dashboard,kpis,paid_orders}'='1' and r#>'{dashboard,kpis,page_views}'='null'::jsonb,'AI uses filtered test order metrics and missing native traffic');
 perform fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','chat_reserve',jsonb_set(p,'{environment}','"live"'))->>'error'='request_conflict','same request cannot replay a different data scope');
 perform fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','chat_reserve',jsonb_set(p,'{days}','30'))->>'error'='request_conflict','same request cannot replay a different report range');
 perform fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','chat_reserve',jsonb_set(p,'{platform}','"unknown"'))->>'error'='invalid_request','invalid AI platform rejected before booking');
 perform fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','chat_reserve',jsonb_set(p,'{environment}','null'))->>'error'='invalid_request','explicit null environment rejected');
 perform fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','chat_reserve',jsonb_set(p,'{platform}','3'))->>'error'='invalid_request','nonstring platform rejected');
 perform fixture.assert((select request_day=(created_at at time zone 'UTC')::date from admin_analytics.ai_requests where id=(p->>'request_id')::uuid),'reservation booked to its UTC budget day');
 perform public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','chat_fail',jsonb_build_object('request_id',p->>'request_id','error_code','fixture_complete','charge_reserved',false));
end$$;
-- Preserve retries for the successful request created before this migration.
update admin_analytics.ai_requests set message_hash=md5('Explain activity') where id='cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','chat_reserve','{"request_id":"cccccccc-cccc-4ccc-8ccc-ccccccccccc1","message":"Explain activity","model":"fixture","reservation_usd":0.004,"reservation_tokens":12000}')->>'replayed'='true','legacy default-scope replay preserved');
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','chat_reserve','{"request_id":"cccccccc-cccc-4ccc-8ccc-ccccccccccc1","message":"Explain activity","model":"fixture","reservation_usd":0.004,"reservation_tokens":12000,"platform":"android"}')->>'error'='request_conflict','legacy call cannot claim a newly selected scope');
-- Deterministic midnight regression uses an instrumented copy only in this disposable fixture.
-- It seeds the new day at its cap and simulates acquiring the budget lock after midnight.
do $$declare body text;begin
 body:=pg_get_functiondef('public.vq_admin_analytics_gateway_v1(uuid,text,jsonb)'::regprocedure);
 body:=replace(body,'public.vq_admin_analytics_gateway_v1(','fixture.midnight_gateway(');
 body:=replace(body,'v_now timestamptz:=clock_timestamp();','v_now timestamptz:=''2030-01-01T23:59:59Z''::timestamptz;');
 body:=replace(body,'v_now:=clock_timestamp();','v_now:=''2030-01-02T00:00:01Z''::timestamptz;');
 execute body;
end$$;
insert into admin_analytics.ai_requests(id,owner_id,thread_id,request_day,state,message_hash,model,reserved_usd,charged_usd,reserved_tokens)
select 'cccccccc-cccc-4ccc-8ccc-ccccccccccc4',owner_id,thread_id,'2030-01-02','failed','fixture-midnight','fixture',0.004,0.10,12000
from admin_analytics.ai_requests where id='cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
select fixture.assert(fixture.midnight_gateway('33333333-3333-4333-8333-333333333333','chat_reserve','{"request_id":"cccccccc-cccc-4ccc-8ccc-ccccccccccc5","message":"After midnight","model":"fixture","reservation_usd":0.004,"reservation_tokens":12000}')->>'error'='daily_budget_reached','post-lock UTC day cap is enforced across midnight');
select fixture.assert(not exists(select 1 from admin_analytics.ai_requests where id='cccccccc-cccc-4ccc-8ccc-ccccccccccc5'),'midnight rejection books no request');
update admin_analytics.ai_requests set charged_usd=0.099 where id='cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
select fixture.assert(public.vq_admin_analytics_gateway_v1('44444444-4444-4444-8444-444444444444','chat_reserve','{"request_id":"cccccccc-cccc-4ccc-8ccc-ccccccccccc2","message":"Spend again","model":"fixture","reservation_usd":0.004,"reservation_tokens":12000}')->>'error'='daily_budget_reached','budget global across owners');
update auth.users set raw_app_meta_data='{}' where id='33333333-3333-4333-8333-333333333333';
select fixture.assert(public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{}')->>'error'='admin_required','role revocation immediate');
select jsonb_build_object('ok',true,'suite','admin_analytics_fixture') as result;
