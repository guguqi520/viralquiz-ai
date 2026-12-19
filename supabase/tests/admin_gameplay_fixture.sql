-- Disposable synthetic PostgreSQL only; no provider calls or production data.
DO $$BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END$$;
CREATE SCHEMA auth;
CREATE SCHEMA player_insights;
CREATE SCHEMA daily_habit;
CREATE SCHEMA premium_learning;
CREATE SCHEMA admin_analytics;
CREATE SCHEMA fixture;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email_confirmed_at timestamptz,raw_app_meta_data jsonb DEFAULT '{}',raw_user_meta_data jsonb DEFAULT '{}',role text DEFAULT 'authenticated',is_anonymous boolean DEFAULT false);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
CREATE TABLE player_insights.rounds(round_id uuid PRIMARY KEY,user_id uuid,started_at timestamptz DEFAULT clock_timestamp(),last_received_at timestamptz DEFAULT clock_timestamp(),completed boolean DEFAULT false);
CREATE TABLE daily_habit.sessions(id uuid PRIMARY KEY,user_id uuid,created_at timestamptz DEFAULT clock_timestamp(),completed_at timestamptz);
CREATE TABLE premium_learning.sessions(id uuid PRIMARY KEY,user_id uuid,created_at timestamptz DEFAULT clock_timestamp(),completed_at timestamptz);
CREATE TABLE fixture.forwarded(flow text,user_id uuid,session_id uuid,action text,payload jsonb);
CREATE FUNCTION fixture.assert(p_ok boolean,p_message text) RETURNS void LANGUAGE plpgsql AS $$BEGIN
 IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'Gameplay fixture: %',p_message; END IF;
END$$;
CREATE FUNCTION admin_analytics.in_environment(p_id uuid,p_environment text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT p_environment='all' OR (p_environment='test')=coalesce((SELECT raw_app_meta_data->'analytics_admin'='true'::jsonb OR raw_app_meta_data->'test'='true'::jsonb FROM auth.users WHERE id=p_id),false);
$$;
-- Delegated gateways stand in for existing independently tested business logic.
-- The wrapper must pass the same user/session/action/payload without weakening it.
CREATE FUNCTION public.vq_player_analytics_gateway_v1(p_user_id uuid,p_action text,p_payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE e jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=p_user_id AND email_confirmed_at IS NOT NULL) THEN RETURN '{"ok":false,"error":"verified_email_required"}'; END IF;
 INSERT INTO fixture.forwarded VALUES('round',p_user_id,NULL,p_action,p_payload);
 IF p_action='event_batch' THEN
  FOR e IN SELECT value FROM jsonb_array_elements(p_payload->'events') LOOP
   IF e->>'type'='start' THEN
    INSERT INTO player_insights.rounds(round_id,user_id,started_at) VALUES((e->>'round_id')::uuid,p_user_id,coalesce((e->>'at')::timestamptz,clock_timestamp())) ON CONFLICT DO NOTHING;
   END IF;
  END LOOP;
 END IF;
 RETURN '{"ok":true}';
END$$;
CREATE FUNCTION public.vq_daily_habit_gateway_v1(p_user_id uuid,p_auth_session_id uuid,p_action text,p_payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_auth_session_id IS DISTINCT FROM 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid THEN RETURN '{"ok":false,"error":"verified_email_required"}'; END IF;
 INSERT INTO fixture.forwarded VALUES('daily',p_user_id,p_auth_session_id,p_action,p_payload);
 IF p_action='start' THEN INSERT INTO daily_habit.sessions(id,user_id,created_at) VALUES((p_payload->>'request_id')::uuid,p_user_id,coalesce((p_payload->>'at')::timestamptz,clock_timestamp())) ON CONFLICT DO NOTHING; END IF;
 RETURN '{"ok":true}';
END$$;
CREATE FUNCTION public.vq_premium_training_gateway_v1(p_user_id uuid,p_action text,p_payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=p_user_id AND email_confirmed_at IS NOT NULL) THEN RETURN '{"ok":false,"reason":"verified_email_required"}'; END IF;
 INSERT INTO fixture.forwarded VALUES('training',p_user_id,NULL,p_action,p_payload);
 IF p_action='start' THEN INSERT INTO premium_learning.sessions(id,user_id,created_at) VALUES((p_payload->>'request_id')::uuid,p_user_id,coalesce((p_payload->>'at')::timestamptz,clock_timestamp())) ON CONFLICT DO NOTHING; END IF;
 RETURN '{"ok":true}';
END$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC,anon,authenticated;
INSERT INTO auth.users(id,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) VALUES
('11111111-1111-4111-8111-111111111111',now(),'{}','{}'),
('22222222-2222-4222-8222-222222222222',now(),'{}','{}'),
('33333333-3333-4333-8333-333333333333',now(),'{"analytics_admin":true}','{}'),
('44444444-4444-4444-8444-444444444444',now(),'{}','{"analytics_admin":true}'),
('55555555-5555-4555-8555-555555555555',NULL,'{}','{}');
INSERT INTO player_insights.rounds(round_id,user_id,started_at,last_received_at)
 VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa0','11111111-1111-4111-8111-111111111111',now()-interval '4 days',now()-interval '4 days');
\ir ../migrations/20261219063624_admin_gameplay_platform_v1.sql

SELECT fixture.assert((SELECT observed_platform IS NULL AND platform_observed_at IS NULL FROM player_insights.rounds WHERE round_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa0'),'historical rows remain unassigned');
SELECT fixture.assert((SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid='admin_analytics.gameplay_measurement_v1'::regclass),'measurement settings force RLS');
DO $$DECLARE r text;f text;BEGIN
 FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
  FOREACH f IN ARRAY ARRAY['public.vq_player_analytics_observed_v1(uuid,text,jsonb,text)','public.vq_daily_habit_observed_v1(uuid,uuid,text,jsonb,text)','public.vq_premium_training_observed_v1(uuid,text,jsonb,text)','public.vq_admin_gameplay_metrics_v1(uuid,integer,text,text)'] LOOP
   PERFORM fixture.assert(NOT has_function_privilege(r,f,'EXECUTE'),'client cannot call '||f);
   PERFORM fixture.assert(has_function_privilege('service_role',f,'EXECUTE'),'service gateway granted '||f);
  END LOOP;
 END LOOP;
 FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  PERFORM fixture.assert(NOT has_table_privilege(r,'admin_analytics.gameplay_measurement_v1','SELECT'),'no direct metadata reads '||r);
 END LOOP;
END$$;

-- Start retry must not rewrite a historical row's unknown origin.
SELECT public.vq_player_analytics_observed_v1('11111111-1111-4111-8111-111111111111','event_batch',
 '{"events":[{"type":"start","round_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa0"}]}','android');
SELECT fixture.assert((SELECT observed_platform IS NULL FROM player_insights.rounds WHERE round_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa0'),'retry cannot backfill history');
SELECT public.vq_player_analytics_observed_v1('11111111-1111-4111-8111-111111111111','event_batch',
 jsonb_build_object('events',jsonb_build_array(jsonb_build_object('type','start','round_id','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','at',now()-interval '1 day'))),'android');
SELECT public.vq_daily_habit_observed_v1('11111111-1111-4111-8111-111111111111','dddddddd-dddd-4ddd-8ddd-dddddddddddd','start',
 jsonb_build_object('request_id','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1','at',now()-interval '1 day'),'android');
SELECT public.vq_premium_training_observed_v1('11111111-1111-4111-8111-111111111111','start',
 jsonb_build_object('request_id','cccccccc-cccc-4ccc-8ccc-ccccccccccc1','at',now()-interval '1 day'),'android');
SELECT public.vq_player_analytics_observed_v1('22222222-2222-4222-8222-222222222222','event_batch',
 jsonb_build_object('events',jsonb_build_array(jsonb_build_object('type','start','round_id','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','at',now()-interval '1 day'))),'web');
SELECT public.vq_player_analytics_observed_v1('33333333-3333-4333-8333-333333333333','event_batch',
 '{"events":[{"type":"start","round_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3"}]}','android');
SELECT fixture.assert((SELECT observed_platform='android' FROM player_insights.rounds WHERE round_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'),'round stamped Android');
SELECT fixture.assert((SELECT observed_platform='android' FROM daily_habit.sessions WHERE id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'),'daily stamped Android');
SELECT fixture.assert((SELECT observed_platform='android' FROM premium_learning.sessions WHERE id='cccccccc-cccc-4ccc-8ccc-ccccccccccc1'),'training stamped Android');
SELECT fixture.assert((SELECT session_id='dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid FROM fixture.forwarded WHERE flow='daily' LIMIT 1),'Auth session unchanged');
SELECT fixture.assert(public.vq_daily_habit_observed_v1('11111111-1111-4111-8111-111111111111',NULL,'start','{}','android')->>'error'='verified_email_required','original gateway denial preserved');
SELECT fixture.assert(public.vq_player_analytics_observed_v1('55555555-5555-4555-8555-555555555555','profile_get','{}','web')->>'error'='verified_email_required','unverified identity denial preserved');
SELECT fixture.assert(public.vq_player_analytics_observed_v1('11111111-1111-4111-8111-111111111111','profile_get','{}',NULL)->>'error'='invalid_request','NULL source rejected');
SELECT fixture.assert(public.vq_premium_training_observed_v1('11111111-1111-4111-8111-111111111111','start','{}','forged')->>'reason'='invalid_request','unknown source rejected');

BEGIN;
SELECT set_config('vq.gameplay_platform','',true);
SELECT public.vq_player_analytics_observed_v1('11111111-1111-4111-8111-111111111111','profile_get','{}','ios');
SELECT fixture.assert(current_setting('vq.gameplay_platform',true)='','wrapper restores transaction context');
INSERT INTO player_insights.rounds(round_id,user_id,observed_platform,platform_observed_at)
 VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9','11111111-1111-4111-8111-111111111111','android',now());
SELECT fixture.assert((SELECT observed_platform IS NULL FROM player_insights.rounds WHERE round_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9'),'direct column injection is ignored without wrapper context');
ROLLBACK;

UPDATE admin_analytics.gameplay_measurement_v1 SET capture_started_at=now()-interval '2 days';
DO $$DECLARE r jsonb;v_day text:=((now() AT TIME ZONE 'UTC')::date-1)::text;BEGIN
 r:=public.vq_admin_gameplay_metrics_v1('33333333-3333-4333-8333-333333333333',7,'android','live');
 PERFORM fixture.assert(r->>'ok'='true','admin aggregate succeeds');
 PERFORM fixture.assert(r#>>'{kpis,active_players}'='1','one Android player deduplicated across three sources');
 PERFORM fixture.assert(r#>>'{kpis,rounds}'='1' AND r#>>'{kpis,daily_sessions}'='1' AND r#>>'{kpis,training_sessions}'='1','three source counts correct');
 PERFORM fixture.assert(r#>>'{coverage,unknown_game_starts}'='1','unknown historical record disclosed');
 PERFORM fixture.assert(r#>>'{measurement,platform_attested}'='false','origin not presented as attestation');
 PERFORM fixture.assert((SELECT x->>'active_players'='1' AND (x->>'complete')::boolean FROM jsonb_array_elements(r->'daily') x WHERE x->>'date'=v_day),'daily count deduplicated and full covered date complete');
 PERFORM fixture.assert((SELECT bool_and(x->'active_players'='null'::jsonb) FROM jsonb_array_elements(r->'daily') x WHERE (x->>'date')::date<(now() AT TIME ZONE 'UTC')::date-2),'pre-capture Android counts remain NULL');
 PERFORM fixture.assert(NOT(r::text LIKE '%11111111-1111%' OR r::text LIKE '%email%'),'response contains no player identity');
 r:=public.vq_admin_gameplay_metrics_v1('33333333-3333-4333-8333-333333333333',7,'all','live');
 PERFORM fixture.assert(r#>>'{kpis,active_players}'='2' AND r#>>'{kpis,rounds}'='3','all-platform keeps unknown history and web records');
 r:=public.vq_admin_gameplay_metrics_v1('33333333-3333-4333-8333-333333333333',7,'android','test');
 PERFORM fixture.assert(r#>>'{kpis,active_players}'='1' AND r#>>'{kpis,rounds}'='1','existing test cohort separation preserved');
END$$;
SELECT fixture.assert(public.vq_admin_gameplay_metrics_v1('11111111-1111-4111-8111-111111111111',7,'all','live')->>'error'='admin_required','ordinary player blocked');
SELECT fixture.assert(public.vq_admin_gameplay_metrics_v1('44444444-4444-4444-8444-444444444444',7,'all','live')->>'error'='admin_required','editable metadata cannot authorize');
SELECT fixture.assert(public.vq_admin_gameplay_metrics_v1('33333333-3333-4333-8333-333333333333',1,'all','live')->>'error'='invalid_request','invalid range blocked');
BEGIN;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
SELECT fixture.assert(public.vq_admin_gameplay_metrics_v1('33333333-3333-4333-8333-333333333333',7,'all','live')->>'error'='admin_required','end-user claims cannot invoke service-only aggregate with another identity');
ROLLBACK;
UPDATE auth.users SET is_anonymous=true WHERE id='33333333-3333-4333-8333-333333333333';
SELECT fixture.assert(public.vq_admin_gameplay_metrics_v1('33333333-3333-4333-8333-333333333333',7,'all','live')->>'error'='admin_required','anonymous identity cannot administer');
UPDATE auth.users SET is_anonymous=false,role='service_role' WHERE id='33333333-3333-4333-8333-333333333333';
SELECT fixture.assert(public.vq_admin_gameplay_metrics_v1('33333333-3333-4333-8333-333333333333',7,'all','live')->>'error'='admin_required','admin must be a real authenticated account');
UPDATE auth.users SET role='authenticated' WHERE id='33333333-3333-4333-8333-333333333333';
UPDATE auth.users SET raw_app_meta_data='{}' WHERE id='33333333-3333-4333-8333-333333333333';
SELECT fixture.assert(public.vq_admin_gameplay_metrics_v1('33333333-3333-4333-8333-333333333333',7,'all','live')->>'error'='admin_required','role revocation is fresh in database');
