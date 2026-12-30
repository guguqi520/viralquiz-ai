-- Isolated fixture only, after website_ga4_countries_fixture.sql.
\ir ../migrations/20261230063700_admin_website_test_attribution.sql
do $test$
declare
 v_admin constant uuid := '33333333-3333-4333-8333-333333333333';
 v_test constant uuid := '22222222-2222-4222-8222-222222222222';
 v_live constant uuid := '11111111-1111-4111-8111-111111111111';
 tab_a uuid := gen_random_uuid();
 tab_b uuid := gen_random_uuid();
 tab_c uuid := gen_random_uuid();
 before_live jsonb; before_test jsonb; after_live jsonb; after_test jsonb; combined jsonb;
 payload jsonb := '{"platform":"web","days":7}';
begin
 before_live:=admin_analytics.dashboard(v_admin,payload);
 before_test:=admin_analytics.dashboard(v_admin,payload||'{"environment":"test"}'::jsonb);
 insert into admin_analytics.traffic(event_id,session_id,user_id,page,platform,language,device,referrer,received_at) values
 (gen_random_uuid(),tab_a,null,'index.html','web','en','desktop','direct',now()-interval '25 hours'),
 (gen_random_uuid(),tab_a,null,'index.html','web','en','desktop','direct',now()-interval '5 minutes'),
 (gen_random_uuid(),tab_a,v_live,'index.html','web','en','desktop','direct',now()-interval '4 minutes'),
 (gen_random_uuid(),tab_a,v_test,'member-login.html','web','en','desktop','email-signin.invalid',now()),
 (gen_random_uuid(),tab_b,null,'index.html','web','en','desktop','direct',now()-interval '1 minute'),
 (gen_random_uuid(),tab_c,null,'index.html','web','en','desktop','direct',now()-interval '3 minutes'),
 (gen_random_uuid(),tab_c,v_live,'member-login.html','web','en','desktop','email-signin.invalid',now()-interval '2 minutes'),
 (gen_random_uuid(),tab_c,v_test,'member-login.html','web','en','desktop','email-signin.invalid',now());
 after_live:=admin_analytics.dashboard(v_admin,payload);
 after_test:=admin_analytics.dashboard(v_admin,payload||'{"environment":"test"}'::jsonb);
 combined:=admin_analytics.dashboard(v_admin,payload||'{"environment":"all"}'::jsonb);
 perform fixture.assert((after_live#>>'{kpis,page_views}')::int=(before_live#>>'{kpis,page_views}')::int+4,
    'Other accounts, tabs, older visits and first non-test sign-ins remain live');
 perform fixture.assert((after_test#>>'{kpis,page_views}')::int=(before_test#>>'{kpis,page_views}')::int+1,
    'Anonymous view before a test login is counted once in test');
 perform fixture.assert((combined#>>'{kpis,page_views}')::int=(after_live#>>'{kpis,page_views}')::int+(after_test#>>'{kpis,page_views}')::int,
    'All web views still reconcile');
 perform fixture.assert((after_test#>>'{series,6,website_email_signins}')::int=1,'Distinct test account once per UTC day');
 perform fixture.assert(after_live->'website_countries'=before_live->'website_countries','GA4 stays independent');
end;
$test$;
