-- Additive course catalog extension: Patterns, Probability, Planning and Words.
-- Requires premium-training-units-v1.sql. Never rewrite the applied predecessor.
-- No source questions, reviews, assignments, progress or billing/daily controls are
-- updated here. The twelve new unit versions remain disabled until reviewed import.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';
ALTER TABLE premium_learning.units
 DROP CONSTRAINT units_unit_id_check,
 DROP CONSTRAINT units_batch_id_check,
 DROP CONSTRAINT units_track_check,
 DROP CONSTRAINT units_check,
 ADD CONSTRAINT units_unit_id_check CHECK(unit_id IN (
  'logic-ordering','logic-exclusion','logic-case-table',
  'numbers-decomposition','numbers-compensation','numbers-cycles',
  'patterns-differences','patterns-interleaving','patterns-rule-check',
  'probability-counting','probability-complement','probability-two-draws',
  'planning-routes','planning-states','planning-scheduling',
  'words-relations','words-quantifiers','words-conditionals')),
 ADD CONSTRAINT units_batch_id_check CHECK(batch_id IN ('logic_numbers_starter_v1','four_tracks_starter_v1')),
 ADD CONSTRAINT units_track_check CHECK(track IN ('logic','numbers','patterns','probability','planning','words')),
 ADD CONSTRAINT units_check CHECK(
  (unit_id LIKE 'logic-%' AND track='logic') OR (unit_id LIKE 'numbers-%' AND track='numbers') OR
  (unit_id LIKE 'patterns-%' AND track='patterns') OR (unit_id LIKE 'probability-%' AND track='probability') OR
  (unit_id LIKE 'planning-%' AND track='planning') OR (unit_id LIKE 'words-%' AND track='words')),
 ADD CONSTRAINT units_unit_batch_check CHECK(batch_id=CASE WHEN unit_id IN (
  'logic-ordering','logic-exclusion','logic-case-table',
  'numbers-decomposition','numbers-compensation','numbers-cycles')
  THEN 'logic_numbers_starter_v1' ELSE 'four_tracks_starter_v1' END);

ALTER TABLE premium_learning.curated_reviews
 DROP CONSTRAINT curated_reviews_batch_id_check,
 DROP CONSTRAINT curated_reviews_check6,
 ADD CONSTRAINT curated_reviews_batch_id_check CHECK(batch_id IN ('logic_numbers_starter_v1','four_tracks_starter_v1')),
 ADD CONSTRAINT curated_reviews_category_check CHECK(payload_canonical::jsonb->>'category'=CASE
  WHEN unit_id IN ('logic-ordering','logic-exclusion','logic-case-table','planning-routes','planning-states','planning-scheduling') THEN 'logic'
  WHEN unit_id IN ('numbers-decomposition','numbers-compensation','numbers-cycles','probability-counting','probability-complement','probability-two-draws') THEN 'math'
  WHEN unit_id IN ('patterns-differences','patterns-interleaving','patterns-rule-check') THEN 'patterns'
  WHEN unit_id IN ('words-relations','words-quantifiers','words-conditionals') THEN 'words'
  ELSE '__unrecognized_course_unit__' END);

INSERT INTO premium_learning.units(unit_id,version,batch_id,track,position,lesson_id,recommended_after,enabled) VALUES
 ('patterns-differences',1,'four_tracks_starter_v1','patterns',1,'patterns-gaps',NULL,false),
 ('patterns-interleaving',1,'four_tracks_starter_v1','patterns',2,'patterns-alternate','patterns-differences',false),
 ('patterns-rule-check',1,'four_tracks_starter_v1','patterns',3,'patterns-rules','patterns-interleaving',false),
 ('probability-counting',1,'four_tracks_starter_v1','probability',1,'probability-outcomes',NULL,false),
 ('probability-complement',1,'four_tracks_starter_v1','probability',2,'probability-complement','probability-counting',false),
 ('probability-two-draws',1,'four_tracks_starter_v1','probability',3,'probability-without-replacement','probability-complement',false),
 ('planning-routes',1,'four_tracks_starter_v1','planning',1,'planning-routes',NULL,false),
 ('planning-states',1,'four_tracks_starter_v1','planning',2,'planning-states','planning-routes',false),
 ('planning-scheduling',1,'four_tracks_starter_v1','planning',3,'planning-scheduling','planning-states',false),
 ('words-relations',1,'four_tracks_starter_v1','words',1,'words-analogy',NULL,false),
 ('words-quantifiers',1,'four_tracks_starter_v1','words',2,'words-qualifiers','words-relations',false),
 ('words-conditionals',1,'four_tracks_starter_v1','words',3,'words-conditionals','words-quantifiers',false);

-- The two existing human/daily review branches are unchanged. The independently
-- reviewed curriculum branch accepts exactly the two constrained course batches.
CREATE OR REPLACE FUNCTION general_content.is_current_review_approved_v1(q general_content.questions)
RETURNS boolean LANGUAGE sql STABLE STRICT SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT q.audience='general' AND q.reviewed_at IS NOT NULL AND (
  (q.source_mode='external_reference' AND EXISTS(
   SELECT 1 FROM general_content.editorial_signoffs s
   WHERE s.question_id=q.question_id
     AND s.question_snapshot_sha256=general_content.question_content_sha256_v1(q)
     AND s.approved_at=q.reviewed_at AND s.reviewer_auth_user_id IS NOT NULL
     AND s.approval_source='authenticated_editor'
     AND s.fact_check='PASS' AND s.translation_check='PASS'
     AND s.answer_check='PASS' AND s.source_check='PASS' AND s.play_value_check='PASS'
  )) OR (q.source_mode='self_contained' AND EXISTS(
   SELECT 1 FROM general_content.machine_approvals_v1 m
   JOIN general_content.daily_accepted_questions_v1 a ON a.question_id=m.accepted_id
   WHERE m.question_id=q.question_id AND a.tier='premium'
     AND m.question_snapshot_sha256=general_content.question_content_sha256_v1(q)
     AND m.approved_at=q.reviewed_at AND m.revoked_at IS NULL
     AND m.approval_source='ai_independent_review_v1'
     AND m.checks='{"structure":"PASS","answer":"PASS","translation":"PASS","source":"SELF_CONTAINED","safety":"PASS","play_value":"PASS","novelty":"PASS"}'::jsonb
  )) OR (q.source_mode='self_contained' AND q.question_id ~ '^gq-course-[a-f0-9]{24}$'
   AND NOT EXISTS(SELECT 1 FROM general_content.editorial_signoffs s WHERE s.question_id=q.question_id)
   AND NOT EXISTS(SELECT 1 FROM general_content.daily_accepted_questions_v1 a WHERE a.question_id=q.question_id)
   AND NOT EXISTS(SELECT 1 FROM general_content.machine_approvals_v1 m WHERE m.question_id=q.question_id)
   AND EXISTS(
    SELECT 1 FROM premium_learning.curated_reviews r
    WHERE r.question_id=q.question_id AND r.batch_id IN ('logic_numbers_starter_v1','four_tracks_starter_v1') AND r.unit_version=1
     AND r.source_sha256=general_content.question_content_sha256_v1(q)
     AND r.approved_at=q.reviewed_at AND r.revoked_at IS NULL
     AND r.approval_source='ai_independent_curriculum_review_v1'
     AND r.checks='{"structure":"PASS","answer":"PASS","translation":"PASS","source":"SELF_CONTAINED","safety":"PASS","play_value":"PASS","novelty":"PASS","unit_alignment":"PASS","pool_separation":"PASS"}'::jsonb
     AND premium_learning.curated_payload_matches_v1(q,r)
   ))
 );
$fn$;

-- Gateway behavior is identical except for the explicit eighteen-unit allowlist.
CREATE OR REPLACE FUNCTION public.vq_premium_training_gateway_v1(p_user_id uuid,p_action text,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $gateway$
#variable_conflict use_variable
DECLARE
 stamp timestamptz:=clock_timestamp();
 session_row premium_learning.sessions%ROWTYPE;
 unit_row premium_learning.units%ROWTYPE;
 wanted_unit text; wanted_version integer;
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
  WHEN 'overview' THEN ARRAY['locale'] WHEN 'start' THEN ARRAY['track','mode','locale','request_id']||CASE WHEN p_payload ? 'unit_id' THEN ARRAY['unit_id'] ELSE ARRAY[]::text[] END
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
  IF p_payload ? 'unit_id' THEN
   wanted_unit:=p_payload->>'unit_id';
   IF jsonb_typeof(p_payload->'unit_id') IS DISTINCT FROM 'string' OR wanted_unit NOT IN
    ('logic-ordering','logic-exclusion','logic-case-table','numbers-decomposition','numbers-compensation','numbers-cycles',
     'patterns-differences','patterns-interleaving','patterns-rule-check',
     'probability-counting','probability-complement','probability-two-draws',
     'planning-routes','planning-states','planning-scheduling',
     'words-relations','words-quantifiers','words-conditionals')
   THEN RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
  END IF;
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
  inventory AS (SELECT e.track,count(*) FILTER(WHERE uq.question_id IS NULL) AS available_count,
   count(*) FILTER(WHERE uq.question_id IS NULL AND x.question_id IS NULL) AS fresh_count,
   count(*) FILTER(WHERE r.due_at<=stamp AND r.source_sha256=e.source_sha256) AS due_count
   FROM eligible e LEFT JOIN exposure x ON x.question_id=e.question_id
   LEFT JOIN premium_learning.unit_questions uq ON uq.question_id=e.question_id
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
   'units',premium_learning.units_overview_v1(p_user_id,locale,stamp),
   'measurement',jsonb_build_object('scope','recorded_training_only','independent','confident_first_training_exposure_without_hints',
    'difficulty','mixed','review_intervals_days',jsonb_build_array(1,3,7,14),'review_schedule','product_heuristic','ability_score',false));
 END IF;

 IF p_action='start' THEN
  IF wanted_unit IS NOT NULL THEN
   IF locale NOT IN ('en','zh-CN') THEN RETURN jsonb_build_object('ok',false,'reason','unit_locale_unavailable','unit_id',wanted_unit,'locale',locale); END IF;
   SELECT * INTO unit_row FROM premium_learning.units u WHERE u.unit_id=wanted_unit AND u.enabled ORDER BY u.version DESC LIMIT 1 FOR SHARE;
   IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','unit_content_unavailable','unit_id',wanted_unit,'available_count',0); END IF;
   IF unit_row.track<>wanted_track THEN RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
   wanted_version:=unit_row.version;
  END IF;
  SELECT * INTO session_row FROM premium_learning.sessions s WHERE s.user_id=p_user_id AND s.request_id=request_id;
  IF FOUND THEN
   IF session_row.track<>wanted_track OR session_row.mode<>wanted_mode OR session_row.locale<>locale
    OR session_row.unit_id IS DISTINCT FROM wanted_unit OR session_row.unit_version IS DISTINCT FROM wanted_version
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
    r.due_at,uq.position AS unit_position FROM premium_learning.eligible(locale) e
    LEFT JOIN premium_learning.unit_questions uq ON uq.question_id=e.question_id
    LEFT JOIN premium_learning.review_queue r ON r.user_id=p_user_id AND r.question_id=e.question_id AND r.source_sha256=e.source_sha256
   WHERE e.track=wanted_track
    AND ((wanted_unit IS NULL AND (wanted_mode='review' OR uq.question_id IS NULL))
      OR (wanted_unit IS NOT NULL AND uq.unit_id=wanted_unit AND uq.unit_version=wanted_version
       AND (wanted_mode='review' OR uq.pool=CASE wanted_mode WHEN 'learn' THEN 'guided' ELSE 'checkpoint' END)))
  ), filtered AS (
   SELECT * FROM pool WHERE (wanted_unit IS NOT NULL OR wanted_mode<>'checkpoint' OR NOT seen) AND (wanted_mode<>'review' OR due_at<=stamp)
  ), ranked AS (
   SELECT *,row_number() OVER(PARTITION BY template_key ORDER BY seen,difficulty_rank,random()) AS template_rank,random() AS draw FROM filtered
  ), chosen AS (
   SELECT * FROM ranked ORDER BY CASE WHEN wanted_unit IS NOT NULL AND wanted_mode<>'review' THEN unit_position END,seen,template_rank,
    CASE WHEN wanted_mode='review' THEN due_at END,
    CASE WHEN wanted_mode='learn' THEN difficulty_rank ELSE 0 END,
    CASE WHEN wanted_mode='learn' AND daily_source THEN 0 ELSE 1 END,draw,question_id LIMIT 5
  ) SELECT COALESCE(jsonb_agg(to_jsonb(chosen) ORDER BY CASE WHEN wanted_unit IS NOT NULL AND wanted_mode<>'review' THEN unit_position END,seen,template_rank,
    CASE WHEN wanted_mode='review' THEN due_at END,
    CASE WHEN wanted_mode='learn' THEN difficulty_rank ELSE 0 END,
    CASE WHEN wanted_mode='learn' AND daily_source THEN 0 ELSE 1 END,draw,question_id),'[]'::jsonb),
    (SELECT count(*) FROM filtered) INTO picked,available FROM chosen;
  n:=jsonb_array_length(picked);
  IF n<(CASE WHEN wanted_mode='review' THEN 1 ELSE 5 END)
  THEN RETURN jsonb_build_object('ok',false,'reason',CASE WHEN wanted_unit IS NULL THEN 'track_content_unavailable' ELSE 'unit_content_unavailable' END,'unit_id',wanted_unit,'track',wanted_track,'mode',wanted_mode,'locale',locale,'available_count',available); END IF;
  UPDATE premium_learning.sessions s SET superseded_at=stamp WHERE s.user_id=p_user_id AND s.completed_at IS NULL AND s.superseded_at IS NULL;
  INSERT INTO premium_learning.sessions(user_id,request_id,track,mode,locale,created_at,expires_at,unit_id,unit_version,fresh_count)
   VALUES(p_user_id,request_id,wanted_track,wanted_mode,locale,stamp,stamp+interval '24 hours',wanted_unit,wanted_version,
    (SELECT count(*) FROM jsonb_array_elements(picked) v WHERE v->>'seen'='false')) RETURNING * INTO session_row;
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
 -- A course session stays bound to its reviewed assignment and enabled version.
 -- Shared row locks prevent a concurrent course revocation during this action.
 IF source_row.question_id ~ '^gq-course-[a-f0-9]{24}$' OR session_row.unit_id IS NOT NULL THEN
  PERFORM 1 FROM premium_learning.units u JOIN premium_learning.unit_questions m ON m.unit_id=u.unit_id AND m.unit_version=u.version
   JOIN premium_learning.curated_reviews r ON r.question_id=m.question_id AND r.unit_id=m.unit_id AND r.unit_version=m.unit_version
    AND r.pool=m.pool AND r.position=m.position AND r.source_sha256=m.source_sha256
   WHERE m.question_id=item.question_id AND m.source_sha256=item.source_sha256 AND u.enabled AND r.revoked_at IS NULL
    AND u.track=session_row.track AND session_row.locale IN ('en','zh-CN')
    AND ((session_row.unit_id IS NULL AND session_row.mode='review') OR
     (u.unit_id=session_row.unit_id AND u.version=session_row.unit_version
      AND (session_row.mode='review' OR m.pool=CASE session_row.mode WHEN 'learn' THEN 'guided' ELSE 'checkpoint' END)))
   FOR SHARE OF u,m,r;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','unit_content_unavailable'); END IF;
 END IF;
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

-- Replacements retain the predecessor's grants; repeat the explicit service-only
-- boundary so a deployment never adds direct access to catalog or private evidence.
REVOKE ALL ON FUNCTION general_content.is_current_review_approved_v1(general_content.questions) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.vq_premium_training_gateway_v1(uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vq_premium_training_gateway_v1(uuid,text,jsonb) TO service_role;
COMMIT;
