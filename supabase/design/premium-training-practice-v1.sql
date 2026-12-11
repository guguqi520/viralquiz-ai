-- Additive, independently reviewed method-specific practice for the existing courses.
-- Requires premium-training-all-tracks-v1.sql. Leaves all old units and receipts intact.
-- No content, publication switches, entitlements, budgets or existing progress are changed.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';
CREATE TABLE premium_learning.practice_reviews (
 question_id text PRIMARY KEY REFERENCES general_content.questions(question_id) ON DELETE RESTRICT
  CHECK(question_id ~ '^gq-practice-[a-f0-9]{24}$'),
 batch_id text NOT NULL CHECK(batch_id='foundation_practice_v1'),
 unit_id text NOT NULL,
 unit_version integer NOT NULL CHECK(unit_version=1),
 pool text NOT NULL CHECK(pool='practice'),
 family_id text NOT NULL CHECK(family_id ~ '^[a-z0-9][a-z0-9._:-]{2,159}$'),
 base_problem_id text NOT NULL CHECK(base_problem_id ~ '^[a-z0-9][a-z0-9._:-]{2,159}$'),
 stage text NOT NULL CHECK(stage='foundation'),
 source_sha256 text NOT NULL CHECK(source_sha256 ~ '^[a-f0-9]{64}$'),
 payload_canonical text NOT NULL CHECK(octet_length(payload_canonical) BETWEEN 100 AND 32000),
 payload_sha256 text NOT NULL CHECK(payload_sha256 ~ '^[a-f0-9]{64}$'),
 assignment_canonical text NOT NULL CHECK(octet_length(assignment_canonical) BETWEEN 100 AND 33000),
 assignment_sha256 text NOT NULL CHECK(assignment_sha256 ~ '^[a-f0-9]{64}$'),
 author_agent_id text NOT NULL CHECK(length(btrim(author_agent_id)) BETWEEN 3 AND 200),
 author_evidence_id text NOT NULL CHECK(length(btrim(author_evidence_id)) BETWEEN 8 AND 200),
 author_evidence_sha256 text NOT NULL CHECK(author_evidence_sha256 ~ '^[a-f0-9]{64}$'),
 blind_agent_id text NOT NULL CHECK(length(btrim(blind_agent_id)) BETWEEN 3 AND 200),
 blind_evidence_id text NOT NULL CHECK(length(btrim(blind_evidence_id)) BETWEEN 8 AND 200),
 blind_evidence_sha256 text NOT NULL CHECK(blind_evidence_sha256 ~ '^[a-f0-9]{64}$'),
 editorial_agent_id text NOT NULL CHECK(length(btrim(editorial_agent_id)) BETWEEN 3 AND 200),
 editorial_evidence_id text NOT NULL CHECK(length(btrim(editorial_evidence_id)) BETWEEN 8 AND 200),
 editorial_evidence_sha256 text NOT NULL CHECK(editorial_evidence_sha256 ~ '^[a-f0-9]{64}$'),
 blind_selected_index smallint NOT NULL CHECK(blind_selected_index BETWEEN 0 AND 3),
 checks jsonb NOT NULL CHECK(checks='{"structure":"PASS","answer":"PASS","translation":"PASS","source":"SELF_CONTAINED","safety":"PASS","play_value":"PASS","novelty":"PASS","unit_alignment":"PASS","pool_separation":"PASS"}'::jsonb),
 approved_at timestamptz NOT NULL,
 revoked_at timestamptz CHECK(revoked_at IS NULL OR revoked_at>=approved_at),
 approval_source text NOT NULL DEFAULT 'ai_independent_practice_review_v1'
  CHECK(approval_source='ai_independent_practice_review_v1'),
 FOREIGN KEY(unit_id,unit_version) REFERENCES premium_learning.units(unit_id,version),
 CHECK(author_agent_id<>blind_agent_id AND author_agent_id<>editorial_agent_id AND blind_agent_id<>editorial_agent_id),
 CHECK(author_evidence_id<>blind_evidence_id AND author_evidence_id<>editorial_evidence_id AND blind_evidence_id<>editorial_evidence_id),
 CHECK(payload_sha256=encode(extensions.digest(convert_to(payload_canonical,'UTF8'),'sha256'),'hex')),
 CHECK(assignment_sha256=encode(extensions.digest(convert_to(assignment_canonical,'UTF8'),'sha256'),'hex')),
 CHECK(general_content.daily_candidate_shape_valid_v1(payload_canonical::jsonb,'premium') IS TRUE),
 CHECK(payload_canonical::jsonb->>'id'=question_id),
 CHECK(payload_canonical::jsonb->>'category'=CASE
  WHEN unit_id LIKE 'logic-%' OR unit_id LIKE 'planning-%' THEN 'logic'
  WHEN unit_id LIKE 'numbers-%' OR unit_id LIKE 'probability-%' THEN 'math'
  WHEN unit_id LIKE 'patterns-%' THEN 'patterns' WHEN unit_id LIKE 'words-%' THEN 'words' ELSE '__unknown__' END),
 CHECK(payload_canonical::jsonb->>'difficulty' IN ('easy','medium')),
 CHECK((payload_canonical::jsonb->>'correct')::integer=blind_selected_index),
 CHECK(assignment_canonical::jsonb=jsonb_build_object('unit_id',unit_id,'unit_version',unit_version,'pool',pool,'family_id',family_id,'base_problem_id',base_problem_id,'stage',stage,'question',payload_canonical::jsonb))
);

ALTER TABLE premium_learning.practice_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE premium_learning.practice_reviews FORCE ROW LEVEL SECURITY;
REVOKE ALL ON premium_learning.practice_reviews FROM PUBLIC,anon,authenticated,service_role;
CREATE INDEX training_practice_unit_active ON premium_learning.practice_reviews(unit_id,unit_version,family_id,base_problem_id) WHERE revoked_at IS NULL;
CREATE FUNCTION premium_learning.prevent_practice_rewrite_v1()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $fn$
BEGIN
 IF TG_OP='UPDATE' AND OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL
  AND (to_jsonb(NEW)-'revoked_at')=(to_jsonb(OLD)-'revoked_at') THEN RETURN NEW; END IF;
 RAISE EXCEPTION 'Reviewed practice assignment is immutable; use a newly reviewed item' USING ERRCODE='23514';
END $fn$;
CREATE TRIGGER training_practice_reviews_immutable BEFORE UPDATE OR DELETE ON premium_learning.practice_reviews
 FOR EACH ROW EXECUTE FUNCTION premium_learning.prevent_practice_rewrite_v1();
ALTER TABLE premium_learning.sessions DROP CONSTRAINT sessions_mode_check,
 ADD CONSTRAINT sessions_mode_check CHECK(mode IN ('learn','checkpoint','review','practice')),
 ADD CONSTRAINT training_practice_requires_unit CHECK(mode<>'practice' OR unit_id IS NOT NULL);
ALTER TABLE premium_learning.items ADD COLUMN practice_base_problem_id text,
 ADD COLUMN practice_assignment_sha256 text CHECK(practice_assignment_sha256 ~ '^[a-f0-9]{64}$'),
 ADD CONSTRAINT training_practice_item_binding CHECK((practice_base_problem_id IS NULL)=(practice_assignment_sha256 IS NULL));
CREATE INDEX training_items_practice_base_seen ON premium_learning.items(practice_base_problem_id,seen_at) WHERE practice_base_problem_id IS NOT NULL AND seen_at IS NOT NULL;
CREATE FUNCTION premium_learning.practice_payload_matches_v1(q general_content.questions,r premium_learning.practice_reviews)
RETURNS boolean LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog AS $fn$
 WITH payload AS (SELECT r.payload_canonical::jsonb AS p)
 SELECT q.question_id=r.question_id AND q.source_mode='self_contained' AND q.source_urls='[]'::jsonb
  AND p->>'id'=q.question_id AND p->>'tier'='premium'
  AND p->'question'=jsonb_build_array(q.question_en,q.question_zh)
  AND p->'explanation'=jsonb_build_array(q.explanation_en,q.explanation_zh)
  AND (p->>'correct')::integer=q.correct_index AND r.blind_selected_index=q.correct_index
  AND (SELECT jsonb_agg(v->0 ORDER BY ord) FROM jsonb_array_elements(p->'options') WITH ORDINALITY a(v,ord))=q.options_en
  AND (SELECT jsonb_agg(v->1 ORDER BY ord) FROM jsonb_array_elements(p->'options') WITH ORDINALITY a(v,ord))=q.options_zh
  AND (SELECT jsonb_agg(v->0 ORDER BY ord) FROM jsonb_array_elements(p->'hints') WITH ORDINALITY a(v,ord))=q.hints_en
  AND (SELECT jsonb_agg(v->1 ORDER BY ord) FROM jsonb_array_elements(p->'hints') WITH ORDINALITY a(v,ord))=q.hints_zh
 FROM payload
$fn$;

CREATE OR REPLACE FUNCTION general_content.is_current_review_approved_v1(q general_content.questions)
RETURNS boolean LANGUAGE sql STABLE STRICT SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT q.audience='general' AND q.reviewed_at IS NOT NULL AND (
  (q.source_mode='external_reference' AND q.question_id !~ '^gq-practice-[a-f0-9]{24}$' AND EXISTS(
   SELECT 1 FROM general_content.editorial_signoffs s
   WHERE s.question_id=q.question_id
     AND s.question_snapshot_sha256=general_content.question_content_sha256_v1(q)
     AND s.approved_at=q.reviewed_at AND s.reviewer_auth_user_id IS NOT NULL
     AND s.approval_source='authenticated_editor'
     AND s.fact_check='PASS' AND s.translation_check='PASS'
     AND s.answer_check='PASS' AND s.source_check='PASS' AND s.play_value_check='PASS'
  )) OR (q.source_mode='self_contained' AND q.question_id !~ '^gq-practice-[a-f0-9]{24}$' AND EXISTS(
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
   )) OR (q.source_mode='self_contained' AND q.question_id ~ '^gq-practice-[a-f0-9]{24}$'
   AND NOT EXISTS(SELECT 1 FROM general_content.editorial_signoffs s WHERE s.question_id=q.question_id)
   AND NOT EXISTS(SELECT 1 FROM general_content.daily_accepted_questions_v1 a WHERE a.question_id=q.question_id)
   AND NOT EXISTS(SELECT 1 FROM general_content.machine_approvals_v1 m WHERE m.question_id=q.question_id)
   AND NOT EXISTS(SELECT 1 FROM premium_learning.curated_reviews r WHERE r.question_id=q.question_id)
   AND NOT EXISTS(SELECT 1 FROM premium_learning.unit_questions m WHERE m.question_id=q.question_id)
   AND EXISTS(
    SELECT 1 FROM premium_learning.practice_reviews r
    WHERE r.question_id=q.question_id AND r.batch_id='foundation_practice_v1' AND r.unit_version=1
     AND r.source_sha256=general_content.question_content_sha256_v1(q)
     AND r.approved_at=q.reviewed_at AND r.revoked_at IS NULL
     AND r.approval_source='ai_independent_practice_review_v1'
     AND r.checks='{"structure":"PASS","answer":"PASS","translation":"PASS","source":"SELF_CONTAINED","safety":"PASS","play_value":"PASS","novelty":"PASS","unit_alignment":"PASS","pool_separation":"PASS"}'::jsonb
     AND premium_learning.practice_payload_matches_v1(q,r)
   ))
 );
$fn$;


CREATE FUNCTION premium_learning.practice_eligible_v1(p_locale text)
RETURNS TABLE(question_id text,track text,source_sha256 text,locale_sha256 text,
 template_key text,difficulty_rank integer,daily_source boolean,unit_id text,unit_version integer,family_id text,base_problem_id text,assignment_sha256 text)
LANGUAGE sql STABLE SET search_path=pg_catalog AS $fn$
 SELECT q.question_id,u.track,r.source_sha256,NULL::text,r.family_id,
  CASE r.payload_canonical::jsonb->>'difficulty' WHEN 'easy' THEN 1 WHEN 'medium' THEN 2 ELSE 4 END,
  false,u.unit_id,u.version,r.family_id,r.base_problem_id,r.assignment_sha256
 FROM premium_learning.units u JOIN premium_learning.practice_reviews r ON r.unit_id=u.unit_id AND r.unit_version=u.version
 JOIN general_content.questions q ON q.question_id=r.question_id
 WHERE p_locale IN ('en','zh-CN') AND u.enabled AND r.revoked_at IS NULL
  AND q.audience='general' AND q.editorial_status='approved' AND q.is_published
  AND q.reviewed_at IS NOT NULL AND q.published_at IS NOT NULL
  AND r.source_sha256=general_content.question_content_sha256_v1(q)
  AND general_content.is_current_review_approved_v1(q)
$fn$;
CREATE OR REPLACE FUNCTION premium_learning.eligible(p_locale text)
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
   AND NOT EXISTS(SELECT 1 FROM premium_learning.curated_reviews r WHERE r.question_id=q.question_id)
   AND NOT EXISTS(SELECT 1 FROM premium_learning.unit_questions uq WHERE uq.question_id=q.question_id)
   AND NOT EXISTS(SELECT 1 FROM premium_learning.practice_reviews r WHERE r.question_id=q.question_id)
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
 UNION ALL
 SELECT c.question_id,c.track,c.source_sha256,c.locale_sha256,c.template_key,c.difficulty_rank,c.daily_source
 FROM premium_learning.curated_eligible_v1(p_locale) c
 UNION ALL
 SELECT p.question_id,p.track,p.source_sha256,p.locale_sha256,p.template_key,p.difficulty_rank,p.daily_source
 FROM premium_learning.practice_eligible_v1(p_locale) p
$eligible$;


CREATE OR REPLACE FUNCTION premium_learning.units_overview_v1(p_user_id uuid,p_locale text,p_stamp timestamptz)
RETURNS jsonb LANGUAGE sql STABLE SET search_path=pg_catalog AS $fn$
 WITH exposure AS (SELECT DISTINCT i.question_id FROM premium_learning.items i JOIN premium_learning.sessions s ON s.id=i.session_id
  WHERE s.user_id=p_user_id AND i.seen_at IS NOT NULL),
 inventory AS (SELECT e.unit_id,e.unit_version,
  count(*) FILTER(WHERE e.pool='guided') AS guided_count,
  count(*) FILTER(WHERE e.pool='checkpoint') AS checkpoint_count,
  count(*) FILTER(WHERE e.pool='guided' AND x.question_id IS NULL) AS guided_fresh_count,
  count(*) FILTER(WHERE e.pool='checkpoint' AND x.question_id IS NULL) AS checkpoint_fresh_count,
  count(*) FILTER(WHERE r.due_at<=p_stamp AND r.source_sha256=e.source_sha256) AS due_count
  FROM premium_learning.curated_eligible_v1(p_locale) e LEFT JOIN exposure x ON x.question_id=e.question_id
  LEFT JOIN premium_learning.review_queue r ON r.user_id=p_user_id AND r.question_id=e.question_id
  GROUP BY e.unit_id,e.unit_version),
 practice_inventory AS (SELECT e.unit_id,e.unit_version,
  count(DISTINCT e.base_problem_id) AS available_count,
  count(DISTINCT e.base_problem_id) FILTER(WHERE NOT EXISTS(
   SELECT 1 FROM premium_learning.items pi JOIN premium_learning.sessions ps ON ps.id=pi.session_id
   WHERE ps.user_id=p_user_id AND pi.seen_at IS NOT NULL AND pi.practice_base_problem_id=e.base_problem_id)) AS fresh_count,
  count(*) FILTER(WHERE r.due_at<=p_stamp AND r.source_sha256=e.source_sha256) AS due_count
  FROM premium_learning.practice_eligible_v1(p_locale) e
  LEFT JOIN premium_learning.review_queue r ON r.user_id=p_user_id AND r.question_id=e.question_id
  GROUP BY e.unit_id,e.unit_version),
 history AS (SELECT s.unit_id,s.unit_version,
  bool_or(s.mode='learn') AS guided_completed,bool_or(s.mode='checkpoint') AS checkpoint_completed,
  CASE WHEN bool_or(s.mode='learn') AND bool_or(s.mode='checkpoint') THEN
   greatest(min(s.completed_at) FILTER(WHERE s.mode='learn'),min(s.completed_at) FILTER(WHERE s.mode='checkpoint')) END AS completed_at
  FROM premium_learning.sessions s WHERE s.user_id=p_user_id AND s.unit_id IS NOT NULL AND s.completed_at IS NOT NULL
  GROUP BY s.unit_id,s.unit_version)
 SELECT COALESCE(jsonb_agg(jsonb_build_object('id',u.unit_id,'version',u.version,'track',u.track,'position',u.position,
  'lesson_id',u.lesson_id,'locales',jsonb_build_array('en','zh-CN'),'available_in_locale',p_locale IN ('en','zh-CN'),
  'guided_count',COALESCE(i.guided_count,0),'checkpoint_count',COALESCE(i.checkpoint_count,0),
  'guided_fresh_count',COALESCE(i.guided_fresh_count,0),'checkpoint_fresh_count',COALESCE(i.checkpoint_fresh_count,0),
  'practice_available',COALESCE(pi.available_count,0)>=5,'practice_fresh_available',COALESCE(pi.fresh_count,0)>0,
  'practice_available_count',COALESCE(pi.available_count,0),'practice_fresh_count',COALESCE(pi.fresh_count,0),
  'due_count',COALESCE(i.due_count,0)+COALESCE(pi.due_count,0),'recommended_after',u.recommended_after,
  'guided_completed',COALESCE(h.guided_completed,false),'checkpoint_completed',COALESCE(h.checkpoint_completed,false),
  'completed',COALESCE(h.guided_completed AND h.checkpoint_completed,false),'completed_at',h.completed_at,
  'last_guided',(SELECT premium_learning.unit_result_v1(s.id) FROM premium_learning.sessions s
   WHERE s.user_id=p_user_id AND s.unit_id=u.unit_id AND s.unit_version=u.version AND s.mode='learn' AND s.completed_at IS NOT NULL
   ORDER BY s.completed_at DESC,s.id DESC LIMIT 1),
  'last_checkpoint',(SELECT premium_learning.unit_result_v1(s.id) FROM premium_learning.sessions s
   WHERE s.user_id=p_user_id AND s.unit_id=u.unit_id AND s.unit_version=u.version AND s.mode='checkpoint' AND s.completed_at IS NOT NULL
   ORDER BY s.completed_at DESC,s.id DESC LIMIT 1),
  'last_practice',(SELECT premium_learning.unit_result_v1(s.id) FROM premium_learning.sessions s
   WHERE s.user_id=p_user_id AND s.unit_id=u.unit_id AND s.unit_version=u.version AND s.mode='practice' AND s.completed_at IS NOT NULL
   ORDER BY s.completed_at DESC,s.id DESC LIMIT 1),
  'first_checkpoint',(SELECT premium_learning.unit_result_v1(s.id) FROM premium_learning.sessions s
   WHERE s.user_id=p_user_id AND s.unit_id=u.unit_id AND s.unit_version=u.version AND s.mode='checkpoint' AND s.completed_at IS NOT NULL
   ORDER BY s.completed_at,s.id LIMIT 1)
 ) ORDER BY u.track,u.position),'[]'::jsonb)
 FROM premium_learning.units u LEFT JOIN inventory i ON i.unit_id=u.unit_id AND i.unit_version=u.version
 LEFT JOIN history h ON h.unit_id=u.unit_id AND h.unit_version=u.version
 LEFT JOIN practice_inventory pi ON pi.unit_id=u.unit_id AND pi.unit_version=u.version
$fn$;

-- Internal readers retain the existing membership/content checks; no direct grants.
CREATE FUNCTION premium_learning.question_read_internal_v1(p_user_id uuid,p_question_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
DECLARE item general_content.questions%ROWTYPE;
BEGIN
 IF auth.uid() IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','server_only'); END IF;
 IF p_user_id IS NULL OR p_question_id IS NULL OR p_question_id !~ '^gq-[a-z0-9][a-z0-9-]{6,63}$' THEN
  RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM true THEN
  RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;
 IF general_billing.live_general_entitlement_check_v1(p_user_id) IS DISTINCT FROM true THEN
  RETURN jsonb_build_object('ok',false,'reason','entitlement_not_available'); END IF;
 SELECT q.* INTO item FROM general_content.questions q WHERE q.question_id=p_question_id
  AND q.audience='general' AND q.editorial_status='approved' AND q.is_published
  AND q.reviewed_at IS NOT NULL AND q.published_at IS NOT NULL
  AND general_content.is_current_review_approved_v1(q);
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;
 RETURN jsonb_build_object('ok',true,'question',jsonb_build_object('question_id',item.question_id,
  'question_en',item.question_en,'question_zh',item.question_zh,'options_en',item.options_en,'options_zh',item.options_zh,
  'hints_en',item.hints_en,'hints_zh',item.hints_zh));
END $fn$;

CREATE FUNCTION premium_learning.answer_check_internal_v1(p_user_id uuid,p_question_id text,p_selected_index integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
DECLARE item general_content.questions%ROWTYPE;
BEGIN
 IF auth.uid() IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','server_only'); END IF;
 IF p_user_id IS NULL OR p_question_id IS NULL OR p_question_id !~ '^gq-[a-z0-9][a-z0-9-]{6,63}$'
  OR p_selected_index IS NULL OR p_selected_index NOT BETWEEN 0 AND 3 THEN
  RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM true THEN
  RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;
 IF general_billing.live_general_entitlement_check_v1(p_user_id) IS DISTINCT FROM true THEN
  RETURN jsonb_build_object('ok',false,'reason','entitlement_not_available'); END IF;
 SELECT q.* INTO item FROM general_content.questions q WHERE q.question_id=p_question_id
  AND q.audience='general' AND q.editorial_status='approved' AND q.is_published
  AND q.reviewed_at IS NOT NULL AND q.published_at IS NOT NULL
  AND general_content.is_current_review_approved_v1(q);
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;
 RETURN jsonb_build_object('ok',true,'is_correct',item.correct_index=p_selected_index,'correct_index',item.correct_index,
  'explanation_en',item.explanation_en,'explanation_zh',item.explanation_zh);
END $fn$;

CREATE OR REPLACE FUNCTION public.vq_general_premium_question_index_v1(p_user_id uuid,p_limit integer DEFAULT 5)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE ids jsonb;
BEGIN
 IF auth.uid() IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','server_only'); END IF;
 IF p_user_id IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 10 THEN
  RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM true THEN
  RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;
 IF general_billing.live_general_entitlement_check_v1(p_user_id) IS DISTINCT FROM true THEN
  RETURN jsonb_build_object('ok',false,'reason','entitlement_not_available'); END IF;
 WITH eligible AS (
  SELECT q.question_id,
   COALESCE((SELECT a.category FROM general_content.daily_accepted_questions_v1 a WHERE a.question_id=q.question_id),
    (SELECT min(NULLIF(btrim(c.question_data->>'category'),'')) FROM general_content.editorial_candidates c
     WHERE c.audience='general' AND c.question_data#>>'{question,0}'=q.question_en AND c.question_data#>>'{question,1}'=q.question_zh),'uncategorized') AS category_key,
   regexp_replace(lower(btrim(q.question_en)),'[[:digit:]]+([.][[:digit:]]+)?','<n>','g') AS template_key
  FROM general_content.questions q WHERE q.audience='general' AND q.editorial_status='approved'
   AND q.is_published AND q.reviewed_at IS NOT NULL AND q.published_at IS NOT NULL
   AND general_content.is_current_review_approved_v1(q)
   AND NOT EXISTS(SELECT 1 FROM premium_learning.unit_questions uq WHERE uq.question_id=q.question_id)
   AND NOT EXISTS(SELECT 1 FROM premium_learning.practice_reviews pr WHERE pr.question_id=q.question_id)
 ), ranked AS (
  SELECT question_id,row_number() OVER(PARTITION BY category_key ORDER BY random()) AS category_rank,
   row_number() OVER(PARTITION BY template_key ORDER BY random()) AS template_rank,random() AS draw FROM eligible
 ), picked AS (
  SELECT * FROM ranked ORDER BY CASE WHEN category_rank=1 AND template_rank=1 THEN 0 WHEN category_rank=1 THEN 1 WHEN template_rank=1 THEN 2 ELSE 3 END,
   category_rank,template_rank,draw,question_id LIMIT p_limit
 ) SELECT COALESCE(jsonb_agg(question_id ORDER BY CASE WHEN category_rank=1 AND template_rank=1 THEN 0 WHEN category_rank=1 THEN 1 WHEN template_rank=1 THEN 2 ELSE 3 END,
    category_rank,template_rank,draw,question_id),'[]'::jsonb) INTO ids FROM picked;
 RETURN jsonb_build_object('ok',true,'question_ids',ids,'count',jsonb_array_length(ids));
END $fn$;

CREATE FUNCTION premium_learning.localized_action_internal_v1(
 p_user_id uuid,p_action text,p_locale text,p_question_id text DEFAULT NULL,
 p_selected_index integer DEFAULT NULL,p_limit integer DEFAULT 5)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $localized$
DECLARE item general_content.questions%ROWTYPE;
 translated general_content.question_localizations_v1%ROWTYPE;
 base jsonb; ids jsonb; available integer; suffix text;
BEGIN
 IF auth.uid() IS NOT NULL THEN
  RETURN jsonb_build_object('ok',false,'reason','server_only'); END IF;
 IF p_user_id IS NULL OR p_action IS NULL OR p_action NOT IN ('list','get','answer')
  OR p_locale IS NULL OR p_locale NOT IN ('en','zh-CN','es','pt-BR','ja','de','fr')
  OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 10
  OR (p_action='list' AND (p_question_id IS NOT NULL OR p_selected_index IS NOT NULL))
  OR (p_action IN ('get','answer') AND (p_question_id IS NULL OR p_question_id !~ '^gq-[a-z0-9][a-z0-9-]{6,63}$'))
  OR (p_action='get' AND p_selected_index IS NOT NULL)
  OR (p_action='answer' AND (p_selected_index IS NULL OR p_selected_index NOT BETWEEN 0 AND 3))
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM true THEN
  RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;
 IF general_billing.live_general_entitlement_check_v1(p_user_id) IS DISTINCT FROM true THEN
  RETURN jsonb_build_object('ok',false,'reason','entitlement_not_available'); END IF;

 IF p_locale IN ('en','zh-CN') THEN
  suffix:=CASE WHEN p_locale='zh-CN' THEN 'zh' ELSE 'en' END;
  IF p_action='list' THEN
   base:=public.vq_general_premium_question_index_v1(p_user_id,p_limit);
   SELECT count(*) INTO available FROM general_content.questions q WHERE q.audience='general'
    AND q.editorial_status='approved' AND q.is_published AND q.reviewed_at IS NOT NULL
    AND q.published_at IS NOT NULL AND general_content.is_current_review_approved_v1(q)
   AND NOT EXISTS(SELECT 1 FROM premium_learning.unit_questions uq WHERE uq.question_id=q.question_id)
   AND NOT EXISTS(SELECT 1 FROM premium_learning.practice_reviews pr WHERE pr.question_id=q.question_id);
   RETURN base||jsonb_build_object('locale',p_locale,'available_count',available);
  ELSIF p_action='get' THEN
   base:=premium_learning.question_read_internal_v1(p_user_id,p_question_id);
   IF (base->>'ok')::boolean IS DISTINCT FROM true THEN RETURN base; END IF;
   RETURN base||jsonb_build_object('locale',p_locale,'question',(base->'question')||jsonb_build_object(
    'locale',p_locale,'question',base#>ARRAY['question','question_'||suffix],
    'options',base#>ARRAY['question','options_'||suffix],'hints',base#>ARRAY['question','hints_'||suffix]));
  ELSE
   base:=premium_learning.answer_check_internal_v1(p_user_id,p_question_id,p_selected_index);
   IF (base->>'ok')::boolean IS DISTINCT FROM true THEN RETURN base; END IF;
   RETURN base||jsonb_build_object('locale',p_locale,'explanation',base->('explanation_'||suffix));
  END IF;
 END IF;

 IF p_action='list' THEN
  WITH eligible AS (
   SELECT q.question_id,COALESCE(a.category,'logic') AS category
   FROM general_content.questions q
   JOIN general_content.question_localizations_v1 l ON l.question_id=q.question_id AND l.locale=p_locale
   LEFT JOIN general_content.daily_accepted_questions_v1 a ON a.question_id=q.question_id AND a.tier='premium'
   WHERE q.audience='general' AND q.editorial_status='approved' AND q.is_published
    AND q.reviewed_at IS NOT NULL AND q.published_at IS NOT NULL
    AND general_content.is_current_review_approved_v1(q)
   AND NOT EXISTS(SELECT 1 FROM premium_learning.unit_questions uq WHERE uq.question_id=q.question_id)
   AND NOT EXISTS(SELECT 1 FROM premium_learning.practice_reviews pr WHERE pr.question_id=q.question_id)
    AND l.source_sha256=general_content.question_content_sha256_v1(q)
    AND general_content.is_current_localization_approved_v1(l)
  ), ranked AS (
   SELECT question_id,row_number() OVER(PARTITION BY category ORDER BY random()) AS category_rank,
    random() AS draw FROM eligible
  ), picked AS (
   SELECT * FROM ranked ORDER BY category_rank,draw,question_id LIMIT p_limit
  ) SELECT (SELECT count(*) FROM eligible),
   COALESCE(jsonb_agg(question_id ORDER BY category_rank,draw,question_id),'[]'::jsonb)
   INTO available,ids FROM picked;
  -- A paid account remains active when its selected language has no approved
  -- translations. An empty index is content availability, not lost membership.
  RETURN jsonb_build_object('ok',true,'locale',p_locale,'question_ids',ids,'count',jsonb_array_length(ids),'available_count',available);
 END IF;

 SELECT q.* INTO item FROM general_content.questions q WHERE q.question_id=p_question_id
  AND q.audience='general' AND q.editorial_status='approved' AND q.is_published
  AND q.reviewed_at IS NOT NULL AND q.published_at IS NOT NULL
  AND general_content.is_current_review_approved_v1(q);
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;
 SELECT l.* INTO translated FROM general_content.question_localizations_v1 l
  WHERE l.question_id=item.question_id AND l.locale=p_locale
  AND l.source_sha256=general_content.question_content_sha256_v1(item)
  AND general_content.is_current_localization_approved_v1(l);
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','language_content_unavailable','locale',p_locale); END IF;
 IF p_action='get' THEN
  RETURN jsonb_build_object('ok',true,'locale',p_locale,'question',jsonb_build_object(
   'question_id',item.question_id,'locale',p_locale,'question',translated.question,
   'options',translated.options,'hints',translated.hints));
 END IF;
 RETURN jsonb_build_object('ok',true,'locale',p_locale,'is_correct',item.correct_index=p_selected_index,
  'correct_index',item.correct_index,'explanation',translated.explanation);
END $localized$;

-- Ordinary quiz endpoints must not expose a dedicated course/practice item even
-- if a caller supplies a known ID. Training uses the private helpers above only
-- after its owned-session, assignment, exposure and entitlement checks.
CREATE OR REPLACE FUNCTION public.vq_general_premium_question_read_v1(p_user_id uuid,p_question_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
BEGIN
 IF p_question_id ~ '^gq-(course|practice)-' THEN
  RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;
 RETURN premium_learning.question_read_internal_v1(p_user_id,p_question_id);
END $fn$;
CREATE OR REPLACE FUNCTION public.vq_general_premium_answer_check_v1(p_user_id uuid,p_question_id text,p_selected_index integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
BEGIN
 IF p_question_id ~ '^gq-(course|practice)-' THEN
  RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;
 RETURN premium_learning.answer_check_internal_v1(p_user_id,p_question_id,p_selected_index);
END $fn$;
CREATE OR REPLACE FUNCTION public.vq_general_premium_localized_action_v1(
 p_user_id uuid,p_action text,p_locale text,p_question_id text DEFAULT NULL,
 p_selected_index integer DEFAULT NULL,p_limit integer DEFAULT 5)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
BEGIN
 IF p_action IN ('get','answer') AND p_question_id ~ '^gq-(course|practice)-' THEN
  RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;
 RETURN premium_learning.localized_action_internal_v1(p_user_id,p_action,p_locale,p_question_id,p_selected_index,p_limit);
END $fn$;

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
   OR jsonb_typeof(p_payload->'mode') IS DISTINCT FROM 'string' OR wanted_mode NOT IN ('learn','checkpoint','review','practice')
   OR (wanted_mode='practice' AND NOT (p_payload ? 'unit_id'))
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
  inventory AS (SELECT e.track,count(*) FILTER(WHERE uq.question_id IS NULL AND pr.question_id IS NULL) AS available_count,
   count(*) FILTER(WHERE uq.question_id IS NULL AND pr.question_id IS NULL AND x.question_id IS NULL) AS fresh_count,
   count(*) FILTER(WHERE r.due_at<=stamp AND r.source_sha256=e.source_sha256) AS due_count
   FROM eligible e LEFT JOIN exposure x ON x.question_id=e.question_id
   LEFT JOIN premium_learning.unit_questions uq ON uq.question_id=e.question_id
   LEFT JOIN premium_learning.practice_reviews pr ON pr.question_id=e.question_id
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
   'capabilities',jsonb_build_object('unit_practice',true),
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
     WHERE s.user_id=p_user_id AND i.seen_at IS NOT NULL
      AND (i.question_id=e.question_id OR (pr.base_problem_id IS NOT NULL AND i.practice_base_problem_id=pr.base_problem_id))) AS seen,
    r.due_at,uq.position AS unit_position,pr.base_problem_id,pr.assignment_sha256 AS practice_assignment_sha256
   FROM premium_learning.eligible(locale) e
   LEFT JOIN premium_learning.unit_questions uq ON uq.question_id=e.question_id
   LEFT JOIN premium_learning.practice_reviews pr ON pr.question_id=e.question_id
   LEFT JOIN premium_learning.review_queue r ON r.user_id=p_user_id AND r.question_id=e.question_id AND r.source_sha256=e.source_sha256
   WHERE e.track=wanted_track
    AND ((wanted_unit IS NULL AND (wanted_mode='review' OR (uq.question_id IS NULL AND pr.question_id IS NULL)))
      OR (wanted_unit IS NOT NULL AND uq.unit_id=wanted_unit AND uq.unit_version=wanted_version
       AND wanted_mode IN ('learn','checkpoint','review')
       AND (wanted_mode='review' OR uq.pool=CASE wanted_mode WHEN 'learn' THEN 'guided' ELSE 'checkpoint' END))
      OR (wanted_unit IS NOT NULL AND pr.unit_id=wanted_unit AND pr.unit_version=wanted_version AND wanted_mode IN ('practice','review')))
  ), filtered AS (
   SELECT * FROM pool WHERE (wanted_unit IS NOT NULL OR wanted_mode<>'checkpoint' OR NOT seen) AND (wanted_mode<>'review' OR due_at<=stamp)
  ), distinct_bases AS (
   SELECT f.*,row_number() OVER(PARTITION BY COALESCE(f.base_problem_id,f.question_id) ORDER BY f.seen,f.difficulty_rank,random()) AS base_rank FROM filtered f
  ), ranked AS (
   SELECT *,row_number() OVER(PARTITION BY template_key ORDER BY seen,difficulty_rank,random()) AS template_rank,random() AS draw
   FROM distinct_bases WHERE base_rank=1
  ), chosen AS (
   SELECT * FROM ranked ORDER BY CASE WHEN wanted_unit IS NOT NULL AND wanted_mode IN ('learn','checkpoint') THEN unit_position END,seen,template_rank,
    CASE WHEN wanted_mode='review' THEN due_at END,
    CASE WHEN wanted_mode IN ('learn','practice') THEN difficulty_rank ELSE 0 END,
    CASE WHEN wanted_mode='learn' AND daily_source THEN 0 ELSE 1 END,draw,question_id LIMIT 5
  ) SELECT COALESCE(jsonb_agg(to_jsonb(chosen) ORDER BY CASE WHEN wanted_unit IS NOT NULL AND wanted_mode IN ('learn','checkpoint') THEN unit_position END,seen,template_rank,
    CASE WHEN wanted_mode='review' THEN due_at END,
    CASE WHEN wanted_mode IN ('learn','practice') THEN difficulty_rank ELSE 0 END,
    CASE WHEN wanted_mode='learn' AND daily_source THEN 0 ELSE 1 END,draw,question_id),'[]'::jsonb),
    (SELECT count(*) FROM ranked) INTO picked,available FROM chosen;
  n:=jsonb_array_length(picked);
  IF n<(CASE WHEN wanted_mode='review' THEN 1 ELSE 5 END)
  THEN RETURN jsonb_build_object('ok',false,'reason',CASE WHEN wanted_mode='practice' THEN 'practice_content_unavailable'
   WHEN wanted_unit IS NULL THEN 'track_content_unavailable' ELSE 'unit_content_unavailable' END,
   'unit_id',wanted_unit,'track',wanted_track,'mode',wanted_mode,'locale',locale,'available_count',available); END IF;
  UPDATE premium_learning.sessions s SET superseded_at=stamp WHERE s.user_id=p_user_id AND s.completed_at IS NULL AND s.superseded_at IS NULL;
  INSERT INTO premium_learning.sessions(user_id,request_id,track,mode,locale,created_at,expires_at,unit_id,unit_version,fresh_count)
   VALUES(p_user_id,request_id,wanted_track,wanted_mode,locale,stamp,stamp+interval '24 hours',wanted_unit,wanted_version,
    (SELECT count(*) FROM jsonb_array_elements(picked) v WHERE v->>'seen'='false')) RETURNING * INTO session_row;
  INSERT INTO premium_learning.items(session_id,question_id,position,source_sha256,locale_sha256,practice_base_problem_id,practice_assignment_sha256)
   SELECT session_row.id,v->>'question_id',ord::smallint,v->>'source_sha256',v->>'locale_sha256',v->>'base_problem_id',v->>'practice_assignment_sha256'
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
 IF source_row.question_id ~ '^gq-practice-[a-f0-9]{24}$' THEN
  PERFORM 1 FROM premium_learning.units u JOIN premium_learning.practice_reviews r ON r.unit_id=u.unit_id AND r.unit_version=u.version
   WHERE r.question_id=item.question_id AND r.source_sha256=item.source_sha256
    AND r.assignment_sha256=item.practice_assignment_sha256 AND r.base_problem_id=item.practice_base_problem_id
    AND u.enabled AND r.revoked_at IS NULL AND u.track=session_row.track AND session_row.locale IN ('en','zh-CN')
    AND ((session_row.unit_id IS NULL AND session_row.mode='review') OR
     (u.unit_id=session_row.unit_id AND u.version=session_row.unit_version AND session_row.mode IN ('practice','review')))
   FOR SHARE OF u,r;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','practice_content_unavailable'); END IF;
 ELSIF session_row.mode='practice' THEN
  RETURN jsonb_build_object('ok',false,'reason','practice_content_unavailable');
 ELSIF source_row.question_id ~ '^gq-course-[a-f0-9]{24}$' OR session_row.unit_id IS NOT NULL THEN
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
 result:=premium_learning.localized_action_internal_v1(p_user_id,'get',session_row.locale,item.question_id);
 IF result->>'ok' IS DISTINCT FROM 'true' THEN RETURN result; END IF;
 hints:=result#>'{question,hints}';
 IF jsonb_typeof(hints) IS DISTINCT FROM 'array' OR jsonb_array_length(hints)<>3
 THEN RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;

 IF p_action='get' THEN
  IF item.seen_at IS NULL THEN
   first_seen:=NOT EXISTS(SELECT 1 FROM premium_learning.items i JOIN premium_learning.sessions s ON s.id=i.session_id
    WHERE s.user_id=p_user_id AND i.seen_at IS NOT NULL
     AND (i.question_id=item.question_id OR (item.practice_base_problem_id IS NOT NULL AND i.practice_base_problem_id=item.practice_base_problem_id)));
   UPDATE premium_learning.items i SET seen_at=stamp,first_exposure=first_seen
    WHERE i.session_id=item.session_id AND i.question_id=item.question_id RETURNING * INTO item;
  END IF;
  IF item.answered_at IS NOT NULL THEN
   grade:=premium_learning.localized_action_internal_v1(p_user_id,'answer',session_row.locale,item.question_id,item.selected_index);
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
 grade:=premium_learning.localized_action_internal_v1(p_user_id,'answer',session_row.locale,item.question_id,selected);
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


REVOKE ALL ON FUNCTION premium_learning.prevent_practice_rewrite_v1() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION premium_learning.practice_payload_matches_v1(general_content.questions,premium_learning.practice_reviews) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION premium_learning.practice_eligible_v1(text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION premium_learning.eligible(text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION premium_learning.units_overview_v1(uuid,text,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION general_content.is_current_review_approved_v1(general_content.questions) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.vq_premium_training_gateway_v1(uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vq_premium_training_gateway_v1(uuid,text,jsonb) TO service_role;

REVOKE ALL ON FUNCTION premium_learning.question_read_internal_v1(uuid,text),
 premium_learning.answer_check_internal_v1(uuid,text,integer),
 premium_learning.localized_action_internal_v1(uuid,text,text,text,integer,integer)
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.vq_general_premium_question_read_v1(uuid,text),
 public.vq_general_premium_answer_check_v1(uuid,text,integer),
 public.vq_general_premium_question_index_v1(uuid,integer),
 public.vq_general_premium_localized_action_v1(uuid,text,text,text,integer,integer)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vq_general_premium_question_read_v1(uuid,text),
 public.vq_general_premium_answer_check_v1(uuid,text,integer),
 public.vq_general_premium_question_index_v1(uuid,integer),
 public.vq_general_premium_localized_action_v1(uuid,text,text,text,integer,integer)
 TO service_role;
COMMIT;
