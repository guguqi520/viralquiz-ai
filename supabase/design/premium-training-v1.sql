-- Additive ordinary Premium training. Apply only after independent review/tests.
-- No prices, entitlements, publication switches or existing game RPCs change.
BEGIN;
CREATE SCHEMA premium_learning;
REVOKE ALL ON SCHEMA premium_learning FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE premium_learning.sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 request_id uuid NOT NULL,
 track text NOT NULL CHECK(track IN ('logic','numbers','patterns','probability','planning','words')),
 mode text NOT NULL CHECK(mode IN ('learn','checkpoint','review')),
 locale text NOT NULL CHECK(locale IN ('en','zh-CN','es','pt-BR','ja','de','fr')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '24 hours',
 completed_at timestamptz,
 superseded_at timestamptz,
 UNIQUE(user_id,request_id),
 CHECK(expires_at>created_at)
);
CREATE INDEX training_sessions_user_created ON premium_learning.sessions(user_id,created_at DESC);
CREATE TABLE premium_learning.items (
 session_id uuid NOT NULL REFERENCES premium_learning.sessions(id) ON DELETE CASCADE,
 question_id text NOT NULL REFERENCES general_content.questions(question_id) ON DELETE CASCADE,
 position smallint NOT NULL CHECK(position BETWEEN 1 AND 5),
 source_sha256 text NOT NULL CHECK(source_sha256 ~ '^[a-f0-9]{64}$'),
 locale_sha256 text CHECK(locale_sha256 ~ '^[a-f0-9]{64}$'),
 seen_at timestamptz,
 first_exposure boolean NOT NULL DEFAULT false,
 hints_used smallint NOT NULL DEFAULT 0 CHECK(hints_used BETWEEN 0 AND 3),
 selected_index smallint CHECK(selected_index BETWEEN 0 AND 3),
 confidence text CHECK(confidence IN ('sure','unsure')),
 is_correct boolean,
 independent boolean NOT NULL DEFAULT false,
 answered_at timestamptz,
 review_due_at timestamptz,
 PRIMARY KEY(session_id,question_id),
 UNIQUE(session_id,position),
 CHECK((answered_at IS NULL)=(selected_index IS NULL)),
 CHECK((answered_at IS NULL)=(is_correct IS NULL)),
 CHECK((answered_at IS NULL)=(confidence IS NULL)),
 CHECK(answered_at IS NULL OR seen_at IS NOT NULL),
 CHECK(NOT independent OR (hints_used=0 AND first_exposure AND confidence='sure' AND answered_at IS NOT NULL))
);
CREATE INDEX training_items_question_seen ON premium_learning.items(question_id,seen_at) WHERE seen_at IS NOT NULL;
CREATE TABLE premium_learning.review_queue (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 question_id text NOT NULL REFERENCES general_content.questions(question_id) ON DELETE CASCADE,
 track text NOT NULL CHECK(track IN ('logic','numbers','patterns','probability','planning','words')),
 source_sha256 text NOT NULL CHECK(source_sha256 ~ '^[a-f0-9]{64}$'),
 interval_stage smallint NOT NULL DEFAULT 0 CHECK(interval_stage BETWEEN 0 AND 3),
 attempts integer NOT NULL DEFAULT 1 CHECK(attempts BETWEEN 1 AND 100000),
 last_answered_at timestamptz NOT NULL,
 last_correct boolean NOT NULL,
 due_at timestamptz NOT NULL,
 PRIMARY KEY(user_id,question_id)
);
CREATE INDEX training_review_due ON premium_learning.review_queue(user_id,track,due_at);
CREATE TABLE premium_learning.request_limits (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 window_at timestamptz NOT NULL,
 request_count integer NOT NULL CHECK(request_count BETWEEN 1 AND 300)
);
ALTER TABLE premium_learning.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE premium_learning.sessions FORCE ROW LEVEL SECURITY;
ALTER TABLE premium_learning.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE premium_learning.items FORCE ROW LEVEL SECURITY;
ALTER TABLE premium_learning.review_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE premium_learning.review_queue FORCE ROW LEVEL SECURITY;
ALTER TABLE premium_learning.request_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE premium_learning.request_limits FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA premium_learning FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA premium_learning FROM PUBLIC,anon,authenticated,service_role;

-- An explicit product taxonomy, not an inference about general cognition.
-- Unknown/science/trivia categories are intentionally excluded.
CREATE FUNCTION premium_learning.track_for_category(p_category text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $mapping$
 SELECT CASE lower(btrim(p_category))
  WHEN 'logic' THEN 'logic'
  WHEN 'constraint_logic_switch_satisfiability' THEN 'logic'
  WHEN 'math' THEN 'numbers'
  WHEN 'numbers' THEN 'numbers'
  WHEN 'counting' THEN 'numbers'
  WHEN 'arithmetic' THEN 'numbers'
  WHEN 'fixed_weight_binary_divisible_codes' THEN 'numbers'
  WHEN 'restricted_bipartite_perfect_matchings' THEN 'numbers'
  WHEN 'bracelet_dihedral_orbits' THEN 'numbers'
  WHEN 'forbidden_substring_binary_strings' THEN 'numbers'
  WHEN 'bounded_balanced_parentheses' THEN 'numbers'
  WHEN 'committee_multiple_quota_constraints' THEN 'numbers'
  WHEN 'domino_tiling_blocked_column' THEN 'numbers'
  WHEN 'bounded_compositions_parity' THEN 'numbers'
  WHEN 'bounded_identical_token_allocations' THEN 'numbers'
  WHEN 'eulerian_exact_ascents' THEN 'numbers'
  WHEN 'binary_nonadjacent_fixed_weight' THEN 'numbers'
  WHEN 'three_modulus_chinese_remainder' THEN 'numbers'
  WHEN 'cycle_closed_walks_exact_steps' THEN 'numbers'
  WHEN 'cycle_coloring_first_fixed' THEN 'numbers'
  WHEN 'cycle_independent_sets_cardinality' THEN 'numbers'
  WHEN 'unlabeled_nonempty_set_partitions' THEN 'numbers'
  WHEN 'binary_fixed_weight_avoid_triple_runs' THEN 'numbers'
  WHEN 'rook_placements_blocked_board' THEN 'numbers'
  WHEN 'nonadjacent_subset_exact_sum' THEN 'numbers'
  WHEN 'exactly_one_fixed_point_permutation' THEN 'numbers'
  WHEN 'circular_seating_two_constraints' THEN 'numbers'
  WHEN 'exactly_one_three_set_membership' THEN 'numbers'
  WHEN 'partial_derangement_assignment' THEN 'numbers'
  WHEN 'patterns' THEN 'patterns'
  WHEN 'probability' THEN 'probability'
  WHEN 'parallel_disjoint_network_reliability' THEN 'probability'
  WHEN 'two_state_markov_exact_probability' THEN 'probability'
  WHEN 'ordered_dice_conditional_probability' THEN 'probability'
  WHEN 'strategy' THEN 'planning'
  WHEN 'planning' THEN 'planning'
  WHEN 'minimum_change_noncanonical_coins' THEN 'planning'
  WHEN 'dag_linear_extension_count' THEN 'planning'
  WHEN 'weighted_interval_nonoverlap' THEN 'planning'
  WHEN 'exact_minimum_sensor_set_cover' THEN 'planning'
  WHEN 'max_flow_min_cut_network' THEN 'planning'
  WHEN 'required_forbidden_grid_routes' THEN 'planning'
  WHEN 'words' THEN 'words'
 END
$mapping$;

CREATE FUNCTION premium_learning.eligible(p_locale text)
RETURNS TABLE(question_id text,track text,source_sha256 text,locale_sha256 text,
 template_key text,difficulty_rank integer,daily_source boolean)
LANGUAGE sql STABLE SET search_path=pg_catalog AS $eligible$
 WITH editorial AS MATERIALIZED (
  SELECT e.question_data#>>'{question,0}' AS question_en,e.question_data#>>'{question,1}' AS question_zh,
   CASE WHEN count(DISTINCT premium_learning.track_for_category(e.question_data->>'category'))=1
    THEN min(premium_learning.track_for_category(e.question_data->>'category')) END AS track,
   min(e.question_data->>'difficulty') AS difficulty
  FROM general_content.editorial_candidates e WHERE e.audience='general'
  GROUP BY e.question_data#>>'{question,0}',e.question_data#>>'{question,1}'
 ), metadata AS (
  SELECT q.*,a.category AS daily_category,a.reasoning_key,a.difficulty AS daily_difficulty,
   a.question_id IS NOT NULL AS daily_source,
   c.track AS editorial_track,c.difficulty AS editorial_difficulty
  FROM general_content.questions q
  LEFT JOIN general_content.daily_accepted_questions_v1 a ON a.question_id=q.question_id AND a.tier='premium'
  LEFT JOIN editorial c ON c.question_en=q.question_en AND c.question_zh=q.question_zh
  WHERE q.audience='general' AND q.editorial_status='approved' AND q.is_published
   AND q.reviewed_at IS NOT NULL AND q.published_at IS NOT NULL
   AND general_content.is_current_review_approved_v1(q)
 ), mapped AS (
  SELECT m.question_id,
   CASE WHEN m.daily_source THEN premium_learning.track_for_category(m.daily_category) ELSE m.editorial_track END AS track,
   general_content.question_content_sha256_v1(q) AS source_sha256,
   CASE WHEN p_locale NOT IN ('en','zh-CN') THEN l.reviewed_sha256 END AS locale_sha256,
   COALESCE(NULLIF(m.reasoning_key,''),regexp_replace(lower(btrim(m.question_en)),'[[:digit:]]+([.][[:digit:]]+)?','<n>','g')) AS template_key,
   CASE COALESCE(m.daily_difficulty,m.editorial_difficulty) WHEN 'easy' THEN 1 WHEN 'medium' THEN 2 WHEN 'hard' THEN 3 ELSE 4 END AS difficulty_rank,
   m.daily_source
  FROM metadata m JOIN general_content.questions q ON q.question_id=m.question_id
  LEFT JOIN general_content.question_localizations_v1 l ON l.question_id=m.question_id AND l.locale=p_locale
   AND l.source_sha256=general_content.question_content_sha256_v1(q)
   AND general_content.is_current_localization_approved_v1(l)
  WHERE p_locale IN ('en','zh-CN') OR l.question_id IS NOT NULL
 ) SELECT * FROM mapped WHERE track IS NOT NULL
$eligible$;

CREATE FUNCTION premium_learning.session_json(p_session_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path=pg_catalog AS $session$
 SELECT jsonb_build_object('id',s.id,'track',s.track,'mode',s.mode,'locale',s.locale,
  'question_ids',(SELECT jsonb_agg(i.question_id ORDER BY i.position) FROM premium_learning.items i WHERE i.session_id=s.id),
  'answered_count',(SELECT count(*) FROM premium_learning.items i WHERE i.session_id=s.id AND i.answered_at IS NOT NULL),
  'completed_at',s.completed_at,'expires_at',s.expires_at)
 FROM premium_learning.sessions s WHERE s.id=p_session_id
$session$;

CREATE FUNCTION public.vq_premium_training_gateway_v1(p_user_id uuid,p_action text,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $gateway$
#variable_conflict use_variable
DECLARE
 stamp timestamptz:=clock_timestamp();
 session_row premium_learning.sessions%ROWTYPE;
 item premium_learning.items%ROWTYPE;
 queue_row premium_learning.review_queue%ROWTYPE;
 source_row general_content.questions%ROWTYPE;
 translation_row general_content.question_localizations_v1%ROWTYPE;
 limit_row premium_learning.request_limits%ROWTYPE;
 locale text; wanted_track text; wanted_mode text; request_id uuid; session_id uuid; question_id text;
 wanted_hint integer; selected integer; confidence text;
 allowed text[]; picked jsonb; result jsonb; grade jsonb; tracks jsonb; active jsonb; totals jsonb; hints jsonb;
 available integer; n integer; stage integer; days integer; due timestamptz; first_seen boolean;
BEGIN
 IF auth.uid() IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','server_only'); END IF;
 IF p_user_id IS NULL OR p_action IS NULL OR p_action NOT IN ('overview','start','get','hint','answer','reset')
  OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR octet_length(p_payload::text)>800
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_user_id AND u.email_confirmed_at IS NOT NULL)
 THEN RETURN jsonb_build_object('ok',false,'reason','verified_email_required'); END IF;
 allowed:=CASE p_action
  WHEN 'overview' THEN ARRAY['locale'] WHEN 'start' THEN ARRAY['track','mode','locale','request_id']
  WHEN 'get' THEN ARRAY['session_id','question_id'] WHEN 'hint' THEN ARRAY['session_id','question_id','hint_index']
  WHEN 'answer' THEN ARRAY['session_id','question_id','selected_index','confidence']
  WHEN 'reset' THEN ARRAY['confirmation'] END;
 IF (SELECT count(*) FROM jsonb_object_keys(p_payload))<>cardinality(allowed)
  OR NOT p_payload ?& allowed OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k<>ALL(allowed))
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
 IF p_action IN ('overview','start') THEN
  locale:=p_payload->>'locale';
  IF jsonb_typeof(p_payload->'locale') IS DISTINCT FROM 'string' OR locale NOT IN ('en','zh-CN','es','pt-BR','ja','de','fr')
  THEN RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
 END IF;
 IF p_action='start' THEN
  wanted_track:=p_payload->>'track';wanted_mode:=p_payload->>'mode';
  IF jsonb_typeof(p_payload->'track') IS DISTINCT FROM 'string' OR wanted_track NOT IN ('logic','numbers','patterns','probability','planning','words')
   OR jsonb_typeof(p_payload->'mode') IS DISTINCT FROM 'string' OR wanted_mode NOT IN ('learn','checkpoint','review')
   OR jsonb_typeof(p_payload->'request_id') IS DISTINCT FROM 'string'
   OR p_payload->>'request_id' !~* '^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$'
  THEN RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
  request_id:=(p_payload->>'request_id')::uuid;
 END IF;
 IF p_action IN ('get','hint','answer') THEN
  IF jsonb_typeof(p_payload->'session_id') IS DISTINCT FROM 'string'
   OR p_payload->>'session_id' !~* '^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$'
   OR jsonb_typeof(p_payload->'question_id') IS DISTINCT FROM 'string'
   OR p_payload->>'question_id' !~ '^gq-[a-z0-9][a-z0-9-]{6,63}$'
  THEN RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
  session_id:=(p_payload->>'session_id')::uuid;question_id:=p_payload->>'question_id';
 END IF;
 IF p_action='hint' THEN
  IF jsonb_typeof(p_payload->'hint_index') IS DISTINCT FROM 'number' OR p_payload->>'hint_index' !~ '^[1-3]$'
  THEN RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
  wanted_hint:=(p_payload->>'hint_index')::integer;
 END IF;
 IF p_action='answer' THEN
  IF jsonb_typeof(p_payload->'selected_index') IS DISTINCT FROM 'number' OR p_payload->>'selected_index' !~ '^[0-3]$'
   OR jsonb_typeof(p_payload->'confidence') IS DISTINCT FROM 'string' OR p_payload->>'confidence' NOT IN ('sure','unsure')
  THEN RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
  selected:=(p_payload->>'selected_index')::integer;confidence:=p_payload->>'confidence';
 END IF;
 IF p_action='reset' AND p_payload->>'confirmation' IS DISTINCT FROM 'RESET_MY_TRAINING'
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;

 -- Serialize each player's sessions, exposures, hints, scoring and deletion.
 PERFORM pg_advisory_xact_lock(hashtextextended('vq-training:'||p_user_id::text,0));
 -- Authorization and scheduling use current time after any lock wait.
 stamp:=clock_timestamp();
 SELECT * INTO limit_row FROM premium_learning.request_limits r WHERE r.user_id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN
  INSERT INTO premium_learning.request_limits VALUES(p_user_id,stamp,1);
 ELSIF limit_row.window_at<stamp-interval '5 minutes' THEN
  UPDATE premium_learning.request_limits r SET window_at=stamp,request_count=1 WHERE r.user_id=p_user_id;
 ELSIF limit_row.request_count>=300 THEN RETURN jsonb_build_object('ok',false,'reason','rate_limited');
 ELSE UPDATE premium_learning.request_limits r SET request_count=request_count+1 WHERE r.user_id=p_user_id;
 END IF;
 IF p_action='reset' THEN
  DELETE FROM premium_learning.sessions s WHERE s.user_id=p_user_id;
  DELETE FROM premium_learning.review_queue q WHERE q.user_id=p_user_id;
  RETURN jsonb_build_object('ok',true,'reset',true);
 END IF;
 IF general_billing.live_general_entitlement_check_v1(p_user_id) IS DISTINCT FROM true
 THEN RETURN jsonb_build_object('ok',false,'reason','entitlement_not_available'); END IF;
 IF (SELECT enabled FROM general_content.release_control WHERE singleton) IS DISTINCT FROM true
 THEN RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;

 IF p_action='overview' THEN
  WITH eligible AS MATERIALIZED(SELECT * FROM premium_learning.eligible(locale)),
  exposure AS (SELECT DISTINCT i.question_id FROM premium_learning.items i JOIN premium_learning.sessions s ON s.id=i.session_id
   WHERE s.user_id=p_user_id AND i.seen_at IS NOT NULL),
  inventory AS (SELECT e.track,count(*) AS available_count,count(*) FILTER(WHERE x.question_id IS NULL) AS fresh_count,
   count(*) FILTER(WHERE r.due_at<=stamp AND r.source_sha256=e.source_sha256) AS due_count
   FROM eligible e LEFT JOIN exposure x ON x.question_id=e.question_id
   LEFT JOIN premium_learning.review_queue r ON r.user_id=p_user_id AND r.question_id=e.question_id GROUP BY e.track),
  attempts AS (SELECT s.track,count(*) FILTER(WHERE i.independent) AS independent_attempts,
   count(*) FILTER(WHERE i.independent AND i.is_correct) AS independent_correct,
   count(*) FILTER(WHERE NOT i.independent) AS practice_attempts
   FROM premium_learning.items i JOIN premium_learning.sessions s ON s.id=i.session_id
   WHERE s.user_id=p_user_id AND i.answered_at IS NOT NULL GROUP BY s.track),
  completions AS (SELECT s.track,count(*) AS completed_sessions FROM premium_learning.sessions s
   WHERE s.user_id=p_user_id AND s.completed_at IS NOT NULL GROUP BY s.track),
  all_tracks AS (SELECT unnest(ARRAY['logic','numbers','patterns','probability','planning','words']) AS id)
  SELECT jsonb_agg(jsonb_build_object('id',t.id,'available_count',COALESCE(v.available_count,0),'fresh_count',COALESCE(v.fresh_count,0),
   'due_count',COALESCE(v.due_count,0),'independent_attempts',COALESCE(a.independent_attempts,0),'independent_correct',COALESCE(a.independent_correct,0),
   'practice_attempts',COALESCE(a.practice_attempts,0),'completed_sessions',COALESCE(c.completed_sessions,0))) INTO tracks
  FROM all_tracks t LEFT JOIN inventory v ON v.track=t.id LEFT JOIN attempts a ON a.track=t.id LEFT JOIN completions c ON c.track=t.id;
  SELECT premium_learning.session_json(s.id) INTO active FROM premium_learning.sessions s
   WHERE s.user_id=p_user_id AND s.completed_at IS NULL AND s.superseded_at IS NULL AND s.expires_at>stamp
   ORDER BY s.created_at DESC LIMIT 1;
  SELECT jsonb_build_object('completed_sessions',(SELECT count(*) FROM premium_learning.sessions s WHERE s.user_id=p_user_id AND s.completed_at IS NOT NULL),
   'answered_questions',(SELECT count(*) FROM premium_learning.items i JOIN premium_learning.sessions s ON s.id=i.session_id WHERE s.user_id=p_user_id AND i.answered_at IS NOT NULL)) INTO totals;
  RETURN jsonb_build_object('ok',true,'locale',locale,'tracks',tracks,'totals',totals,'active_session',active,
   'measurement',jsonb_build_object('scope','recorded_training_only','independent','confident_first_training_exposure_without_hints',
    'difficulty','mixed','review_intervals_days',jsonb_build_array(1,3,7,14),'review_schedule','product_heuristic','ability_score',false));
 END IF;

 IF p_action='start' THEN
  SELECT * INTO session_row FROM premium_learning.sessions s WHERE s.user_id=p_user_id AND s.request_id=request_id;
  IF FOUND THEN
   IF session_row.track<>wanted_track OR session_row.mode<>wanted_mode OR session_row.locale<>locale
   THEN RETURN jsonb_build_object('ok',false,'reason','request_conflict'); END IF;
   IF session_row.expires_at<=stamp THEN RETURN jsonb_build_object('ok',false,'reason','session_expired'); END IF;
   IF session_row.superseded_at IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','session_replaced'); END IF;
   RETURN jsonb_build_object('ok',true,'session',premium_learning.session_json(session_row.id));
  END IF;
  IF (SELECT count(*) FROM premium_learning.sessions s WHERE s.user_id=p_user_id AND s.created_at>stamp-interval '24 hours')>=120
  THEN RETURN jsonb_build_object('ok',false,'reason','rate_limited'); END IF;
  WITH pool AS MATERIALIZED(
   SELECT e.*,EXISTS(SELECT 1 FROM premium_learning.items i JOIN premium_learning.sessions s ON s.id=i.session_id
     WHERE s.user_id=p_user_id AND i.question_id=e.question_id AND i.seen_at IS NOT NULL) AS seen,
    r.due_at FROM premium_learning.eligible(locale) e
    LEFT JOIN premium_learning.review_queue r ON r.user_id=p_user_id AND r.question_id=e.question_id AND r.source_sha256=e.source_sha256
   WHERE e.track=wanted_track
  ), filtered AS (
   SELECT * FROM pool WHERE (wanted_mode<>'checkpoint' OR NOT seen) AND (wanted_mode<>'review' OR due_at<=stamp)
  ), ranked AS (
   SELECT *,row_number() OVER(PARTITION BY template_key ORDER BY seen,difficulty_rank,random()) AS template_rank,random() AS draw FROM filtered
  ), chosen AS (
   SELECT * FROM ranked ORDER BY seen,template_rank,
    CASE WHEN wanted_mode='review' THEN due_at END,
    CASE WHEN wanted_mode='learn' THEN difficulty_rank ELSE 0 END,
    CASE WHEN wanted_mode='learn' AND daily_source THEN 0 ELSE 1 END,draw,question_id LIMIT 5
  ) SELECT COALESCE(jsonb_agg(to_jsonb(chosen) ORDER BY seen,template_rank,
    CASE WHEN wanted_mode='review' THEN due_at END,
    CASE WHEN wanted_mode='learn' THEN difficulty_rank ELSE 0 END,
    CASE WHEN wanted_mode='learn' AND daily_source THEN 0 ELSE 1 END,draw,question_id),'[]'::jsonb),
    (SELECT count(*) FROM filtered) INTO picked,available FROM chosen;
  n:=jsonb_array_length(picked);
  IF n<(CASE WHEN wanted_mode='review' THEN 1 ELSE 5 END)
  THEN RETURN jsonb_build_object('ok',false,'reason','track_content_unavailable','track',wanted_track,'mode',wanted_mode,'locale',locale,'available_count',available); END IF;
  UPDATE premium_learning.sessions s SET superseded_at=stamp WHERE s.user_id=p_user_id AND s.completed_at IS NULL AND s.superseded_at IS NULL;
  INSERT INTO premium_learning.sessions(user_id,request_id,track,mode,locale,created_at,expires_at)
   VALUES(p_user_id,request_id,wanted_track,wanted_mode,locale,stamp,stamp+interval '24 hours') RETURNING * INTO session_row;
  INSERT INTO premium_learning.items(session_id,question_id,position,source_sha256,locale_sha256)
   SELECT session_row.id,v->>'question_id',ord::smallint,v->>'source_sha256',v->>'locale_sha256'
   FROM jsonb_array_elements(picked) WITH ORDINALITY AS p(v,ord);
  RETURN jsonb_build_object('ok',true,'session',premium_learning.session_json(session_row.id));
 END IF;

 SELECT * INTO session_row FROM premium_learning.sessions s WHERE s.id=session_id AND s.user_id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','session_not_available'); END IF;
 IF session_row.expires_at<=stamp THEN RETURN jsonb_build_object('ok',false,'reason','session_expired'); END IF;
 IF session_row.superseded_at IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','session_replaced'); END IF;
 SELECT * INTO item FROM premium_learning.items i WHERE i.session_id=session_row.id AND i.question_id=question_id FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','session_not_available'); END IF;
 IF item.answered_at IS NULL AND EXISTS(SELECT 1 FROM premium_learning.items i WHERE i.session_id=session_row.id AND i.position<item.position AND i.answered_at IS NULL)
 THEN RETURN jsonb_build_object('ok',false,'reason','question_order'); END IF;

 -- Hold the current source and translation stable through the transaction.
 SELECT * INTO source_row FROM general_content.questions q WHERE q.question_id=item.question_id FOR SHARE;
 IF NOT FOUND OR item.source_sha256 IS DISTINCT FROM general_content.question_content_sha256_v1(source_row)
 THEN RETURN jsonb_build_object('ok',false,'reason','content_changed'); END IF;
 IF session_row.locale NOT IN ('en','zh-CN') THEN
  SELECT * INTO translation_row FROM general_content.question_localizations_v1 l
   WHERE l.question_id=item.question_id AND l.locale=session_row.locale FOR SHARE;
  IF NOT FOUND OR item.locale_sha256 IS DISTINCT FROM translation_row.reviewed_sha256
  THEN RETURN jsonb_build_object('ok',false,'reason','content_changed'); END IF;
 END IF;
 result:=public.vq_general_premium_localized_action_v1(p_user_id,'get',session_row.locale,item.question_id);
 IF result->>'ok' IS DISTINCT FROM 'true' THEN RETURN result; END IF;
 hints:=result#>'{question,hints}';
 IF jsonb_typeof(hints) IS DISTINCT FROM 'array' OR jsonb_array_length(hints)<>3
 THEN RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;

 IF p_action='get' THEN
  IF item.seen_at IS NULL THEN
   first_seen:=NOT EXISTS(SELECT 1 FROM premium_learning.items i JOIN premium_learning.sessions s ON s.id=i.session_id
    WHERE s.user_id=p_user_id AND i.question_id=item.question_id AND i.seen_at IS NOT NULL);
   UPDATE premium_learning.items i SET seen_at=stamp,first_exposure=first_seen
    WHERE i.session_id=item.session_id AND i.question_id=item.question_id RETURNING * INTO item;
  END IF;
  IF item.answered_at IS NOT NULL THEN
   grade:=public.vq_general_premium_localized_action_v1(p_user_id,'answer',session_row.locale,item.question_id,item.selected_index);
   IF grade->>'ok' IS DISTINCT FROM 'true' THEN RETURN grade; END IF;
   grade:=jsonb_build_object('is_correct',item.is_correct,'correct_index',grade->'correct_index','explanation',grade->'explanation',
    'confidence',item.confidence,'independent',item.independent,'review_due_at',item.review_due_at);
  END IF;
  RETURN jsonb_build_object('ok',true,'session',premium_learning.session_json(session_row.id),
   'question',jsonb_build_object('question_id',item.question_id,'locale',session_row.locale,'question',result#>'{question,question}','options',result#>'{question,options}'),
   'hints_used',item.hints_used,'can_hint',session_row.mode<>'checkpoint' AND item.answered_at IS NULL AND item.hints_used<3,
   'first_exposure',item.first_exposure,'revealed_hints',COALESCE((SELECT jsonb_agg(v ORDER BY ord) FROM jsonb_array_elements(hints) WITH ORDINALITY h(v,ord) WHERE ord<=item.hints_used),'[]'::jsonb),'answer',grade);
 END IF;
 IF item.seen_at IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','question_order'); END IF;
 IF p_action='hint' THEN
  IF session_row.mode='checkpoint' OR item.answered_at IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','hints_disabled'); END IF;
  IF wanted_hint>item.hints_used+1 THEN RETURN jsonb_build_object('ok',false,'reason','hint_order'); END IF;
  UPDATE premium_learning.items i SET hints_used=greatest(i.hints_used,wanted_hint)
   WHERE i.session_id=item.session_id AND i.question_id=item.question_id RETURNING * INTO item;
  RETURN jsonb_build_object('ok',true,'hint_index',wanted_hint,'hint',hints->(wanted_hint-1),'hints_used',item.hints_used);
 END IF;
 IF item.answered_at IS NOT NULL AND (item.selected_index<>selected OR item.confidence<>confidence)
 THEN RETURN jsonb_build_object('ok',false,'reason','answer_conflict'); END IF;
 grade:=public.vq_general_premium_localized_action_v1(p_user_id,'answer',session_row.locale,item.question_id,selected);
 IF grade->>'ok' IS DISTINCT FROM 'true' THEN RETURN grade; END IF;
 IF item.answered_at IS NULL THEN
  SELECT * INTO queue_row FROM premium_learning.review_queue q WHERE q.user_id=p_user_id AND q.question_id=item.question_id FOR UPDATE;
  stage:=0;
  IF grade->>'is_correct'='true' AND item.hints_used=0 AND confidence='sure' AND queue_row.source_sha256=item.source_sha256 THEN
   stage:=CASE WHEN queue_row.due_at<=stamp THEN least(queue_row.interval_stage+1,3) ELSE queue_row.interval_stage END;
  END IF;
  days:=(ARRAY[1,3,7,14])[stage+1];due:=stamp+make_interval(days=>days);
  -- Early practice may bring review closer, but cannot postpone an earlier due date.
  IF queue_row.source_sha256=item.source_sha256 AND queue_row.due_at>stamp THEN
   due:=least(due,queue_row.due_at);
  END IF;
  UPDATE premium_learning.items i SET selected_index=selected,confidence=confidence,is_correct=(grade->>'is_correct')::boolean,
   independent=(i.first_exposure AND i.hints_used=0 AND confidence='sure'),answered_at=stamp,review_due_at=due
   WHERE i.session_id=item.session_id AND i.question_id=item.question_id RETURNING * INTO item;
  INSERT INTO premium_learning.review_queue(user_id,question_id,track,source_sha256,interval_stage,attempts,last_answered_at,last_correct,due_at)
   VALUES(p_user_id,item.question_id,session_row.track,item.source_sha256,stage,1,stamp,item.is_correct,due)
   ON CONFLICT ON CONSTRAINT review_queue_pkey DO UPDATE SET track=EXCLUDED.track,source_sha256=EXCLUDED.source_sha256,
    interval_stage=EXCLUDED.interval_stage,attempts=least(premium_learning.review_queue.attempts+1,100000),
    last_answered_at=EXCLUDED.last_answered_at,last_correct=EXCLUDED.last_correct,due_at=EXCLUDED.due_at;
  IF NOT EXISTS(SELECT 1 FROM premium_learning.items i WHERE i.session_id=session_row.id AND i.answered_at IS NULL) THEN
   UPDATE premium_learning.sessions s SET completed_at=stamp WHERE s.id=session_row.id;
  END IF;
 END IF;
 RETURN jsonb_build_object('ok',true,'is_correct',item.is_correct,'correct_index',grade->'correct_index','explanation',grade->'explanation',
  'confidence',item.confidence,'hints_used',item.hints_used,'first_exposure',item.first_exposure,'independent',item.independent,
  'review_due_at',item.review_due_at,'session',premium_learning.session_json(session_row.id));
END $gateway$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA premium_learning FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.vq_premium_training_gateway_v1(uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vq_premium_training_gateway_v1(uuid,text,jsonb) TO service_role;
COMMENT ON FUNCTION public.vq_premium_training_gateway_v1(uuid,text,jsonb) IS
 'Private ordinary Premium training only. Edge verifies Auth and injects user ID; no client-provided scores. Metrics cover recorded training exposure, not cognitive ability. Reset deletes own learning only.';
COMMIT;
