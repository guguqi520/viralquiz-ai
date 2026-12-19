-- Capture the origin observed by the verified game Edge on newly inserted
-- gameplay only. Existing rows retain NULL; Origin is a measurement signal,
-- never device attestation or an authorization/entitlement decision.
BEGIN;

ALTER TABLE player_insights.rounds
 ADD COLUMN observed_platform text CHECK(observed_platform IN ('web','android','ios')),
 ADD COLUMN platform_observed_at timestamptz,
 ADD CONSTRAINT round_platform_observation_pair CHECK((observed_platform IS NULL)=(platform_observed_at IS NULL));
ALTER TABLE daily_habit.sessions
 ADD COLUMN observed_platform text CHECK(observed_platform IN ('web','android','ios')),
 ADD COLUMN platform_observed_at timestamptz,
 ADD CONSTRAINT habit_platform_observation_pair CHECK((observed_platform IS NULL)=(platform_observed_at IS NULL));
ALTER TABLE premium_learning.sessions
 ADD COLUMN observed_platform text CHECK(observed_platform IN ('web','android','ios')),
 ADD COLUMN platform_observed_at timestamptz,
 ADD CONSTRAINT training_platform_observation_pair CHECK((observed_platform IS NULL)=(platform_observed_at IS NULL));

CREATE TABLE admin_analytics.gameplay_measurement_v1 (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 capture_started_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO admin_analytics.gameplay_measurement_v1(singleton) VALUES(true);
ALTER TABLE admin_analytics.gameplay_measurement_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_analytics.gameplay_measurement_v1 FORCE ROW LEVEL SECURITY;
REVOKE ALL ON admin_analytics.gameplay_measurement_v1 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION admin_analytics.stamp_gameplay_origin_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE v_platform text:=current_setting('vq.gameplay_platform',true);
BEGIN
 -- A direct INSERT cannot supply its own observation. Only the transaction
 -- context of one of the service-only wrappers below is used.
 NEW.observed_platform:=NULL;
 NEW.platform_observed_at:=NULL;
 IF v_platform IN ('web','android','ios') THEN
  NEW.observed_platform:=v_platform;
  NEW.platform_observed_at:=clock_timestamp();
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION admin_analytics.stamp_gameplay_origin_v1() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER player_round_observed_origin BEFORE INSERT ON player_insights.rounds
 FOR EACH ROW EXECUTE FUNCTION admin_analytics.stamp_gameplay_origin_v1();
CREATE TRIGGER daily_session_observed_origin BEFORE INSERT ON daily_habit.sessions
 FOR EACH ROW EXECUTE FUNCTION admin_analytics.stamp_gameplay_origin_v1();
CREATE TRIGGER training_session_observed_origin BEFORE INSERT ON premium_learning.sessions
 FOR EACH ROW EXECUTE FUNCTION admin_analytics.stamp_gameplay_origin_v1();

CREATE FUNCTION public.vq_player_analytics_observed_v1(p_user_id uuid,p_action text,p_payload jsonb,p_platform text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_previous text:=current_setting('vq.gameplay_platform',true);v_out jsonb;
BEGIN
 IF p_platform IS NULL OR p_platform NOT IN ('web','android','ios') THEN
  RETURN jsonb_build_object('ok',false,'error','invalid_request');
 END IF;
 PERFORM set_config('vq.gameplay_platform',p_platform,true);
 v_out:=public.vq_player_analytics_gateway_v1(p_user_id,p_action,p_payload);
 PERFORM set_config('vq.gameplay_platform',coalesce(v_previous,''),true);
 RETURN v_out;
END;
$$;
CREATE FUNCTION public.vq_daily_habit_observed_v1(p_user_id uuid,p_auth_session_id uuid,p_action text,p_payload jsonb,p_platform text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_previous text:=current_setting('vq.gameplay_platform',true);v_out jsonb;
BEGIN
 IF p_platform IS NULL OR p_platform NOT IN ('web','android','ios') THEN
  RETURN jsonb_build_object('ok',false,'error','invalid_request');
 END IF;
 PERFORM set_config('vq.gameplay_platform',p_platform,true);
 v_out:=public.vq_daily_habit_gateway_v1(p_user_id,p_auth_session_id,p_action,p_payload);
 PERFORM set_config('vq.gameplay_platform',coalesce(v_previous,''),true);
 RETURN v_out;
END;
$$;
CREATE FUNCTION public.vq_premium_training_observed_v1(p_user_id uuid,p_action text,p_payload jsonb,p_platform text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_previous text:=current_setting('vq.gameplay_platform',true);v_out jsonb;
BEGIN
 IF p_platform IS NULL OR p_platform NOT IN ('web','android','ios') THEN
  RETURN jsonb_build_object('ok',false,'reason','invalid_request');
 END IF;
 PERFORM set_config('vq.gameplay_platform',p_platform,true);
 v_out:=public.vq_premium_training_gateway_v1(p_user_id,p_action,p_payload);
 PERFORM set_config('vq.gameplay_platform',coalesce(v_previous,''),true);
 RETURN v_out;
END;
$$;

CREATE FUNCTION public.vq_admin_gameplay_metrics_v1(p_user_id uuid,p_days integer,p_platform text,p_environment text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_today date:=(clock_timestamp() AT TIME ZONE 'UTC')::date;
 v_since timestamptz;v_capture timestamptz;v_out jsonb;
BEGIN
 IF auth.uid() IS NOT NULL OR NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_user_id AND u.email_confirmed_at IS NOT NULL
  AND u.role='authenticated' AND u.is_anonymous=false
  AND u.raw_app_meta_data->'analytics_admin'='true'::jsonb) THEN
  RETURN jsonb_build_object('ok',false,'error','admin_required');
 END IF;
 IF p_days IS NULL OR p_days NOT IN (7,30,90) OR p_platform IS NULL OR p_platform NOT IN ('all','web','android','ios')
  OR p_environment IS NULL OR p_environment NOT IN ('all','live','test') THEN
  RETURN jsonb_build_object('ok',false,'error','invalid_request');
 END IF;
 v_since:=(v_today-p_days+1)::timestamp AT TIME ZONE 'UTC';
 SELECT capture_started_at INTO STRICT v_capture FROM admin_analytics.gameplay_measurement_v1 WHERE singleton;
 WITH users AS MATERIALIZED (
  SELECT u.id FROM auth.users u WHERE u.email_confirmed_at IS NOT NULL AND admin_analytics.in_environment(u.id,p_environment)
 ), all_activity AS MATERIALIZED (
  SELECT r.user_id,r.started_at AS at,r.last_received_at AS last_activity_at,r.observed_platform,r.platform_observed_at,
   'round'::text AS source,r.completed FROM player_insights.rounds r JOIN users u ON u.id=r.user_id
  UNION ALL
  SELECT s.user_id,s.created_at,s.created_at,s.observed_platform,s.platform_observed_at,'daily',s.completed_at IS NOT NULL
   FROM daily_habit.sessions s JOIN users u ON u.id=s.user_id
  UNION ALL
  SELECT s.user_id,s.created_at,s.created_at,s.observed_platform,s.platform_observed_at,'training',s.completed_at IS NOT NULL
   FROM premium_learning.sessions s JOIN users u ON u.id=s.user_id
 ), history AS (SELECT min(at) AS first_at FROM all_activity),
 in_range AS MATERIALIZED (SELECT * FROM all_activity WHERE at>=v_since),
 selected AS MATERIALIZED (SELECT * FROM in_range WHERE p_platform='all' OR observed_platform=p_platform),
 daily AS (
  SELECT d::date AS date,
   coalesce(d::date<v_today AND d::date>(CASE WHEN p_platform='all' THEN (SELECT first_at FROM history) ELSE v_capture END AT TIME ZONE 'UTC')::date,false) AS complete,
   CASE WHEN d::date>=(CASE WHEN p_platform='all' THEN (SELECT first_at FROM history) ELSE v_capture END AT TIME ZONE 'UTC')::date
    THEN (SELECT count(DISTINCT a.user_id) FROM selected a WHERE (a.at AT TIME ZONE 'UTC')::date=d::date) END AS active_players,
   CASE WHEN d::date>=(CASE WHEN p_platform='all' THEN (SELECT first_at FROM history) ELSE v_capture END AT TIME ZONE 'UTC')::date
    THEN (SELECT count(*) FROM selected a WHERE a.source='round' AND (a.at AT TIME ZONE 'UTC')::date=d::date) END AS rounds,
   CASE WHEN d::date>=(CASE WHEN p_platform='all' THEN (SELECT first_at FROM history) ELSE v_capture END AT TIME ZONE 'UTC')::date
    THEN (SELECT count(*) FROM selected a WHERE a.source='round' AND a.completed AND (a.at AT TIME ZONE 'UTC')::date=d::date) END AS completed_rounds,
   CASE WHEN d::date>=(CASE WHEN p_platform='all' THEN (SELECT first_at FROM history) ELSE v_capture END AT TIME ZONE 'UTC')::date
    THEN (SELECT count(*) FROM selected a WHERE a.source='daily' AND (a.at AT TIME ZONE 'UTC')::date=d::date) END AS daily_sessions,
   CASE WHEN d::date>=(CASE WHEN p_platform='all' THEN (SELECT first_at FROM history) ELSE v_capture END AT TIME ZONE 'UTC')::date
    THEN (SELECT count(*) FROM selected a WHERE a.source='training' AND (a.at AT TIME ZONE 'UTC')::date=d::date) END AS training_sessions
  FROM generate_series(v_today-p_days+1,v_today,interval '1 day') d
 ), platform_counts AS (
  SELECT coalesce(observed_platform,'unknown') AS key,count(DISTINCT user_id) AS active_players,count(*) AS game_starts
   FROM in_range GROUP BY observed_platform
 ), source_coverage AS (
  SELECT source,min(platform_observed_at) AS first_tagged_at FROM all_activity GROUP BY source
 )
 SELECT jsonb_build_object(
  'ok',true,'schema_version',1,'generated_at',clock_timestamp(),'timezone','UTC','days',p_days,
  'filters',jsonb_build_object('platform',p_platform,'environment',p_environment),
  'measurement',jsonb_build_object('basis','verified_account_game_starts','platform_basis','request_origin',
   'platform_attested',false,'capture_started_at',v_capture,'history_before_capture','platform_unknown',
   'countries_available',false,'online_basis','round_heartbeat_within_5_minutes',
   'daily_assignment','UTC_date_of_game_start','test_accounts_excluded',p_environment='live'),
  'kpis',jsonb_build_object('active_players',(SELECT count(DISTINCT user_id) FROM selected),
   'rounds',(SELECT count(*) FROM selected WHERE source='round'),
   'completed_rounds',(SELECT count(*) FROM selected WHERE source='round' AND completed),
   'daily_sessions',(SELECT count(*) FROM selected WHERE source='daily'),
   'training_sessions',(SELECT count(*) FROM selected WHERE source='training'),
   'online_players',(SELECT count(DISTINCT user_id) FROM selected WHERE source='round' AND last_activity_at>clock_timestamp()-interval '5 minutes'),
   'last_activity_at',(SELECT max(last_activity_at) FROM selected)),
  'daily',(SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY date),'[]'::jsonb) FROM daily d),
  'platforms',(SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY key),'[]'::jsonb) FROM platform_counts p),
  'coverage',jsonb_build_object('tagged_game_starts',(SELECT count(*) FROM in_range WHERE observed_platform IS NOT NULL),
   'unknown_game_starts',(SELECT count(*) FROM in_range WHERE observed_platform IS NULL),
   'history_started_at',(SELECT first_at FROM history),
   'source_since',(SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY source),'[]'::jsonb) FROM source_coverage s))
 ) INTO v_out;
 RETURN v_out;
END;
$$;

REVOKE ALL ON FUNCTION public.vq_player_analytics_observed_v1(uuid,text,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.vq_daily_habit_observed_v1(uuid,uuid,text,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.vq_premium_training_observed_v1(uuid,text,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.vq_admin_gameplay_metrics_v1(uuid,integer,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vq_player_analytics_observed_v1(uuid,text,jsonb,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.vq_daily_habit_observed_v1(uuid,uuid,text,jsonb,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.vq_premium_training_observed_v1(uuid,text,jsonb,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.vq_admin_gameplay_metrics_v1(uuid,integer,text,text) TO service_role;
COMMENT ON FUNCTION public.vq_admin_gameplay_metrics_v1(uuid,integer,text,text) IS
 'Private aggregate of verified-account gameplay starts. Platform is an observed Origin signal, never attestation. Existing history stays unknown; no IP, country, answers, or new identity data are collected.';
COMMIT;
