-- Disposable database only; base admin_analytics_fixture.sql must run first.
alter table player_insights.rounds add column observed_platform text;
alter table daily_habit.sessions add column observed_platform text;
alter table premium_learning.sessions add column observed_platform text;
create table admin_analytics.gameplay_measurement_v1(singleton boolean primary key default true, capture_started_at timestamptz not null);
insert into admin_analytics.gameplay_measurement_v1 values(true,now());
\ir ../migrations/20261228123627_admin_website_journey_metrics.sql
update auth.users set raw_app_meta_data='{"analytics_admin":true}' where id='33333333-3333-4333-8333-333333333333';
update player_insights.rounds set observed_platform='web' where user_id='11111111-1111-4111-8111-111111111111';
insert into admin_analytics.traffic(event_id,session_id,user_id,page,platform,language,device,referrer,received_at) values
('eeeeeeee-eeee-4eee-8eee-eeeeeeeeee11','ffffffff-ffff-4fff-8fff-fffffffffff1','11111111-1111-4111-8111-111111111111','member-login.html','web','en','desktop','email-signin.invalid',now()),
('eeeeeeee-eeee-4eee-8eee-eeeeeeeeee12','ffffffff-ffff-4fff-8fff-fffffffffff1','11111111-1111-4111-8111-111111111111','member-login.html','web','en','desktop','email-signin.invalid',now()),
('eeeeeeee-eeee-4eee-8eee-eeeeeeeeee13','ffffffff-ffff-4fff-8fff-fffffffffff9','11111111-1111-4111-8111-111111111111','member-login.html','web','en','desktop','email-signin.invalid',now());
-- Exercise the real gateway validator as well as direct test rows.
delete from admin_analytics.request_limits where key like 'traffic-day:%';
select fixture.assert(public.vq_admin_analytics_gateway_v1('11111111-1111-4111-8111-111111111111','traffic','{"event_id":"eeeeeeee-eeee-4eee-8eee-eeeeeeeeee14","session_id":"ffffffff-ffff-4fff-8fff-fffffffffff1","page":"member-login.html","platform":"web","language":"und","device":"unknown","referrer":"email-signin.invalid"}')->>'ok'='true','real gateway accepts signin marker with verified identity');
do $$declare d jsonb; today jsonb;begin
 d:=public.vq_admin_analytics_gateway_v1('33333333-3333-4333-8333-333333333333','dashboard','{"days":7,"environment":"live"}');
 select value into today from jsonb_array_elements(d->'series') where value->>'date'=(now() at time zone 'UTC')::date::text;
 perform fixture.assert((today->>'website_email_signins')::integer=1,'dedupe verified signins and require prior site view');
 perform fixture.assert((today->>'website_game_players')::integer=1,'count verified web players only');
 perform fixture.assert((today->>'page_views')::integer=1,'signin marker does not inflate page views');
 perform fixture.assert(d#>>'{coverage,website_countries_available}'='false','country is unavailable, not inferred');
 perform fixture.assert(d#>'{series,0,website_email_signins}'='null'::jsonb,'older signin coverage remains unknown');
end$$;
select jsonb_build_object('ok',true,'suite','website_journey_fixture') as result;
