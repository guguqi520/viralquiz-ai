-- Private fixed-course and ongoing-practice localization support.
-- CLI-created migration. No question import, publication switch or account update.
-- Requires the exact reviewed practice gateway plus selected-answer patch.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

CREATE TEMP TABLE vq_course_locale_function_before ON COMMIT DROP AS
 SELECT p.oid,to_jsonb(p)-'prosrc' AS metadata FROM pg_proc p WHERE p.oid IN (
  'premium_learning.curated_eligible_v1(text)'::regprocedure,
  'premium_learning.practice_eligible_v1(text)'::regprocedure,
  'premium_learning.units_overview_v1(uuid,text,timestamptz)'::regprocedure,
  'public.vq_premium_training_gateway_v1(uuid,text,jsonb)'::regprocedure);

DO $precondition$
DECLARE expected record; actual pg_proc%ROWTYPE;
BEGIN
 FOR expected IN SELECT * FROM (VALUES
  ('premium_learning.curated_eligible_v1(text)','442f7cd55b554e652c209020ff644306e531b6fbb62593a29ed3f555c616c340',false),
  ('premium_learning.practice_eligible_v1(text)','c65dbd5a00d6bad8f20c244430715337acfeefc162e68b5e6b0b9b5f2044b0d1',false),
  ('premium_learning.units_overview_v1(uuid,text,timestamp with time zone)','c8ccdd564cc3066636547caaffd3c6761b6d1041c94c0fc9a631976d9e90b6ab',false),
  ('public.vq_premium_training_gateway_v1(uuid,text,jsonb)','159f439396ffc3f4c221afa04b6ea0bfa99cc0f15fe0397c09b8adc178715c34',true)
 ) AS f(signature,source_sha256,security_definer) LOOP
  SELECT * INTO STRICT actual FROM pg_proc WHERE oid=expected.signature::regprocedure;
  IF encode(extensions.digest(convert_to(actual.prosrc,'UTF8'),'sha256'),'hex') IS DISTINCT FROM expected.source_sha256
   OR actual.prosecdef IS DISTINCT FROM expected.security_definer
   OR actual.proconfig IS DISTINCT FROM ARRAY['search_path=pg_catalog']::text[]
   OR pg_get_userbyid(actual.proowner) IS DISTINCT FROM 'postgres'
   OR has_function_privilege('anon',actual.oid,'EXECUTE')
   OR has_function_privilege('authenticated',actual.oid,'EXECUTE')
   OR has_function_privilege('service_role',actual.oid,'EXECUTE') IS DISTINCT FROM expected.security_definer
  THEN RAISE EXCEPTION 'Unexpected course function source or security metadata: %',expected.signature; END IF;
 END LOOP;
END $precondition$;

CREATE OR REPLACE FUNCTION premium_learning.curated_eligible_v1(p_locale text)
RETURNS TABLE(question_id text,track text,source_sha256 text,locale_sha256 text,
 template_key text,difficulty_rank integer,daily_source boolean,unit_id text,unit_version integer,pool text,unit_position smallint)
LANGUAGE sql STABLE SET search_path=pg_catalog AS $fn$
 SELECT q.question_id,u.track,r.source_sha256,CASE WHEN p_locale NOT IN ('en','zh-CN') THEN l.reviewed_sha256 END,
  r.payload_canonical::jsonb->>'reasoning_key',
  CASE r.payload_canonical::jsonb->>'difficulty' WHEN 'easy' THEN 1 WHEN 'medium' THEN 2 WHEN 'hard' THEN 3 ELSE 4 END,
  false,u.unit_id,u.version,m.pool,m.position
 FROM premium_learning.units u JOIN premium_learning.unit_questions m ON m.unit_id=u.unit_id AND m.unit_version=u.version
 JOIN premium_learning.curated_reviews r ON r.question_id=m.question_id AND r.unit_id=m.unit_id AND r.unit_version=m.unit_version
  AND r.pool=m.pool AND r.position=m.position AND r.source_sha256=m.source_sha256
 JOIN general_content.questions q ON q.question_id=m.question_id
 LEFT JOIN general_content.question_localizations_v1 l ON l.question_id=q.question_id AND l.locale=p_locale
  AND l.source_sha256=general_content.question_content_sha256_v1(q)
  AND general_content.is_current_localization_approved_v1(l)
 WHERE p_locale IN ('en','zh-CN','es','pt-BR','ja','de','fr')
  AND (p_locale IN ('en','zh-CN') OR l.question_id IS NOT NULL)
  AND u.enabled AND r.revoked_at IS NULL
  AND q.audience='general' AND q.editorial_status='approved' AND q.is_published
  AND q.reviewed_at IS NOT NULL AND q.published_at IS NOT NULL
  AND m.source_sha256=general_content.question_content_sha256_v1(q)
  AND general_content.is_current_review_approved_v1(q)
$fn$;

CREATE OR REPLACE FUNCTION premium_learning.practice_eligible_v1(p_locale text)
RETURNS TABLE(question_id text,track text,source_sha256 text,locale_sha256 text,
 template_key text,difficulty_rank integer,daily_source boolean,unit_id text,unit_version integer,family_id text,base_problem_id text,assignment_sha256 text)
LANGUAGE sql STABLE SET search_path=pg_catalog AS $fn$
 SELECT q.question_id,u.track,r.source_sha256,CASE WHEN p_locale NOT IN ('en','zh-CN') THEN l.reviewed_sha256 END,r.family_id,
  CASE r.payload_canonical::jsonb->>'difficulty' WHEN 'easy' THEN 1 WHEN 'medium' THEN 2 ELSE 4 END,
  false,u.unit_id,u.version,r.family_id,r.base_problem_id,r.assignment_sha256
 FROM premium_learning.units u JOIN premium_learning.practice_reviews r ON r.unit_id=u.unit_id AND r.unit_version=u.version
 JOIN general_content.questions q ON q.question_id=r.question_id
 LEFT JOIN general_content.question_localizations_v1 l ON l.question_id=q.question_id AND l.locale=p_locale
  AND l.source_sha256=general_content.question_content_sha256_v1(q)
  AND general_content.is_current_localization_approved_v1(l)
 WHERE p_locale IN ('en','zh-CN','es','pt-BR','ja','de','fr')
  AND (p_locale IN ('en','zh-CN') OR l.question_id IS NOT NULL)
  AND u.enabled AND r.revoked_at IS NULL
  AND q.audience='general' AND q.editorial_status='approved' AND q.is_published
  AND q.reviewed_at IS NOT NULL AND q.published_at IS NOT NULL
  AND r.source_sha256=general_content.question_content_sha256_v1(q)
  AND general_content.is_current_review_approved_v1(q)
$fn$;

CREATE OR REPLACE FUNCTION premium_learning.units_overview_v1(p_user_id uuid,p_locale text,p_stamp timestamptz)
RETURNS jsonb LANGUAGE sql STABLE SET search_path=pg_catalog AS $fn$
 WITH supported_locales AS (SELECT locale,ordinality AS position
  FROM unnest(ARRAY['en','zh-CN','es','pt-BR','ja','de','fr']) WITH ORDINALITY x(locale,ordinality)),
 -- Validate each private source/assignment once; language inventory never
 -- needs to re-evaluate the source review predicate seven times.
 curated_base AS MATERIALIZED (SELECT * FROM premium_learning.curated_eligible_v1('en')),
 practice_base AS MATERIALIZED (SELECT * FROM premium_learning.practice_eligible_v1('en')),
 approved_translations AS MATERIALIZED (SELECT l.question_id,l.locale
  FROM general_content.question_localizations_v1 l
  JOIN (SELECT question_id,source_sha256 FROM curated_base
   UNION ALL SELECT question_id,source_sha256 FROM practice_base) b
   ON b.question_id=l.question_id AND b.source_sha256=l.source_sha256
  WHERE general_content.is_current_localization_approved_v1(l)),
 curated_all AS MATERIALIZED (SELECT l.locale,e.question_id,e.unit_id,e.unit_version,e.pool,e.source_sha256
  FROM curated_base e CROSS JOIN supported_locales l
  LEFT JOIN approved_translations t ON t.question_id=e.question_id AND t.locale=l.locale
  WHERE l.locale IN ('en','zh-CN') OR t.question_id IS NOT NULL),
 practice_all AS MATERIALIZED (SELECT l.locale,e.question_id,e.unit_id,e.unit_version,e.base_problem_id,e.source_sha256
  FROM practice_base e CROSS JOIN supported_locales l
  LEFT JOIN approved_translations t ON t.question_id=e.question_id AND t.locale=l.locale
  WHERE l.locale IN ('en','zh-CN') OR t.question_id IS NOT NULL),
 fixed_locale_counts AS (SELECT e.unit_id,e.unit_version,e.locale,
  count(*) FILTER(WHERE e.pool='guided') AS guided_count,
  count(*) FILTER(WHERE e.pool='checkpoint') AS checkpoint_count
  FROM curated_all e GROUP BY e.unit_id,e.unit_version,e.locale),
 practice_locale_counts AS (SELECT e.unit_id,e.unit_version,e.locale,
  count(DISTINCT e.base_problem_id) AS practice_count
  FROM practice_all e GROUP BY e.unit_id,e.unit_version,e.locale),
 available_locales AS (SELECT u.unit_id,u.version,
  COALESCE(jsonb_agg(l.locale ORDER BY l.position) FILTER(WHERE c.guided_count>=5 AND c.checkpoint_count>=5),'[]'::jsonb) AS locales,
  COALESCE(jsonb_agg(l.locale ORDER BY l.position) FILTER(WHERE c.guided_count>=5),'[]'::jsonb) AS guided_locales,
  COALESCE(jsonb_agg(l.locale ORDER BY l.position) FILTER(WHERE c.checkpoint_count>=5),'[]'::jsonb) AS checkpoint_locales,
  COALESCE(jsonb_agg(l.locale ORDER BY l.position) FILTER(WHERE p.practice_count>=5),'[]'::jsonb) AS practice_locales
  FROM premium_learning.units u CROSS JOIN supported_locales l
  LEFT JOIN fixed_locale_counts c ON c.unit_id=u.unit_id AND c.unit_version=u.version AND c.locale=l.locale
  LEFT JOIN practice_locale_counts p ON p.unit_id=u.unit_id AND p.unit_version=u.version AND p.locale=l.locale
  GROUP BY u.unit_id,u.version),
 exposure AS (SELECT DISTINCT i.question_id FROM premium_learning.items i JOIN premium_learning.sessions s ON s.id=i.session_id
  WHERE s.user_id=p_user_id AND i.seen_at IS NOT NULL),
 inventory AS (SELECT e.unit_id,e.unit_version,
  count(*) FILTER(WHERE e.pool='guided') AS guided_count,
  count(*) FILTER(WHERE e.pool='checkpoint') AS checkpoint_count,
  count(*) FILTER(WHERE e.pool='guided' AND x.question_id IS NULL) AS guided_fresh_count,
  count(*) FILTER(WHERE e.pool='checkpoint' AND x.question_id IS NULL) AS checkpoint_fresh_count,
  count(*) FILTER(WHERE r.due_at<=p_stamp AND r.source_sha256=e.source_sha256) AS due_count
  FROM curated_all e LEFT JOIN exposure x ON x.question_id=e.question_id
  LEFT JOIN premium_learning.review_queue r ON r.user_id=p_user_id AND r.question_id=e.question_id
  WHERE e.locale=p_locale GROUP BY e.unit_id,e.unit_version),
 practice_inventory AS (SELECT e.unit_id,e.unit_version,
  count(DISTINCT e.base_problem_id) AS available_count,
  count(DISTINCT e.base_problem_id) FILTER(WHERE NOT EXISTS(
   SELECT 1 FROM premium_learning.items pi JOIN premium_learning.sessions ps ON ps.id=pi.session_id
   WHERE ps.user_id=p_user_id AND pi.seen_at IS NOT NULL AND pi.practice_base_problem_id=e.base_problem_id)) AS fresh_count,
  count(*) FILTER(WHERE r.due_at<=p_stamp AND r.source_sha256=e.source_sha256) AS due_count
  FROM practice_all e
  LEFT JOIN premium_learning.review_queue r ON r.user_id=p_user_id AND r.question_id=e.question_id
  WHERE e.locale=p_locale GROUP BY e.unit_id,e.unit_version),
 history AS (SELECT s.unit_id,s.unit_version,
  bool_or(s.mode='learn') AS guided_completed,bool_or(s.mode='checkpoint') AS checkpoint_completed,
  CASE WHEN bool_or(s.mode='learn') AND bool_or(s.mode='checkpoint') THEN
   greatest(min(s.completed_at) FILTER(WHERE s.mode='learn'),min(s.completed_at) FILTER(WHERE s.mode='checkpoint')) END AS completed_at
  FROM premium_learning.sessions s WHERE s.user_id=p_user_id AND s.unit_id IS NOT NULL AND s.completed_at IS NOT NULL
  GROUP BY s.unit_id,s.unit_version)
 SELECT COALESCE(jsonb_agg(jsonb_build_object('id',u.unit_id,'version',u.version,'track',u.track,'position',u.position,
  'lesson_id',u.lesson_id,'locales',al.locales,
  'guided_locales',al.guided_locales,'checkpoint_locales',al.checkpoint_locales,'practice_locales',al.practice_locales,
  'available_in_locale',COALESCE(i.guided_count,0)>=5 AND COALESCE(i.checkpoint_count,0)>=5,
  'guided_available',COALESCE(i.guided_count,0)>=5,'checkpoint_available',COALESCE(i.checkpoint_count,0)>=5,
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
 FROM premium_learning.units u JOIN available_locales al ON al.unit_id=u.unit_id AND al.version=u.version
 LEFT JOIN inventory i ON i.unit_id=u.unit_id AND i.unit_version=u.version
 LEFT JOIN history h ON h.unit_id=u.unit_id AND h.unit_version=u.version
 LEFT JOIN practice_inventory pi ON pi.unit_id=u.unit_id AND pi.unit_version=u.version
$fn$;

DO $gateway_patch$
DECLARE definition text:=pg_get_functiondef('public.vq_premium_training_gateway_v1(uuid,text,jsonb)'::regprocedure);
BEGIN
 IF (length(definition)-length(replace(definition,$old0$   IF locale NOT IN ('en','zh-CN') THEN RETURN jsonb_build_object('ok',false,'reason','unit_locale_unavailable','unit_id',wanted_unit,'locale',locale); END IF;$old0$,'')))/length($old0$   IF locale NOT IN ('en','zh-CN') THEN RETURN jsonb_build_object('ok',false,'reason','unit_locale_unavailable','unit_id',wanted_unit,'locale',locale); END IF;$old0$)<>1
  THEN RAISE EXCEPTION 'Unexpected course gateway patch location 1'; END IF;
 definition:=replace(definition,$old0$   IF locale NOT IN ('en','zh-CN') THEN RETURN jsonb_build_object('ok',false,'reason','unit_locale_unavailable','unit_id',wanted_unit,'locale',locale); END IF;$old0$,$new0$   -- Locale availability is decided by reviewed pool eligibility below.$new0$);
 IF (length(definition)-length(replace(definition,$old1$CASE WHEN wanted_mode='practice' THEN 'practice_content_unavailable'$old1$,'')))/length($old1$CASE WHEN wanted_mode='practice' THEN 'practice_content_unavailable'$old1$)<>1
  THEN RAISE EXCEPTION 'Unexpected course gateway patch location 2'; END IF;
 definition:=replace(definition,$old1$CASE WHEN wanted_mode='practice' THEN 'practice_content_unavailable'$old1$,$new1$CASE WHEN wanted_unit IS NOT NULL AND locale NOT IN ('en','zh-CN') AND available=0 THEN 'unit_locale_unavailable'
   WHEN wanted_mode='practice' THEN 'practice_content_unavailable'$new1$);
 IF (length(definition)-length(replace(definition,$old2$ AND session_row.locale IN ('en','zh-CN')$old2$,'')))/length($old2$ AND session_row.locale IN ('en','zh-CN')$old2$)<>2
  THEN RAISE EXCEPTION 'Unexpected course gateway patch location 3'; END IF;
 definition:=replace(definition,$old2$ AND session_row.locale IN ('en','zh-CN')$old2$,$new2$$new2$);
 IF (length(definition)-length(replace(definition,$old3$  IF NOT FOUND OR item.locale_sha256 IS DISTINCT FROM translation_row.reviewed_sha256$old3$,'')))/length($old3$  IF NOT FOUND OR item.locale_sha256 IS DISTINCT FROM translation_row.reviewed_sha256$old3$)<>1
  THEN RAISE EXCEPTION 'Unexpected course gateway patch location 4'; END IF;
 definition:=replace(definition,$old3$  IF NOT FOUND OR item.locale_sha256 IS DISTINCT FROM translation_row.reviewed_sha256$old3$,$new3$  IF NOT FOUND OR item.locale_sha256 IS NULL
   OR item.locale_sha256 IS DISTINCT FROM translation_row.reviewed_sha256
   OR translation_row.source_sha256 IS DISTINCT FROM item.source_sha256
   OR general_content.is_current_localization_approved_v1(translation_row) IS DISTINCT FROM true$new3$);
 IF (length(definition)-length(replace(definition,$old4$'capabilities',jsonb_build_object('unit_practice',true)$old4$,'')))/length($old4$'capabilities',jsonb_build_object('unit_practice',true)$old4$)<>1
  THEN RAISE EXCEPTION 'Unexpected course gateway patch location 5'; END IF;
 definition:=replace(definition,$old4$'capabilities',jsonb_build_object('unit_practice',true)$old4$,$new4$'capabilities',jsonb_build_object('unit_practice',true,'unit_localization',true)$new4$);
 EXECUTE definition;
END $gateway_patch$;

DO $preservation$
DECLARE expected record; actual pg_proc%ROWTYPE;
BEGIN
 IF EXISTS(SELECT 1 FROM vq_course_locale_function_before b LEFT JOIN pg_proc p ON p.oid=b.oid
  WHERE (to_jsonb(p)-'prosrc') IS DISTINCT FROM b.metadata)
 THEN RAISE EXCEPTION 'Course localization changed function identity or security metadata'; END IF;
 FOR expected IN SELECT * FROM (VALUES
  ('premium_learning.curated_eligible_v1(text)','28743742b65aed6dabf373263a4c661ea768f0ddce1927a98edcfb8e9dd04bd7'),
  ('premium_learning.practice_eligible_v1(text)','cb9b83db0cd3ae1963153a5ac6a5427debf71e15fbe62105badc4d2402e724ef'),
  ('premium_learning.units_overview_v1(uuid,text,timestamp with time zone)','dc2c005894a7421cd7ece71592a3535a82a02ac250a18374aa72b6b9065798d4'),
  ('public.vq_premium_training_gateway_v1(uuid,text,jsonb)','3a2d475c7cda5fed39f888ddeb8139265268e8252b1248fbcdef22d6d3c0cb3e')
 ) AS f(signature,source_sha256) LOOP
  SELECT * INTO STRICT actual FROM pg_proc WHERE oid=expected.signature::regprocedure;
  IF encode(extensions.digest(convert_to(actual.prosrc,'UTF8'),'sha256'),'hex') IS DISTINCT FROM expected.source_sha256
  THEN RAISE EXCEPTION 'Course localization result did not match reviewed source: %',expected.signature; END IF;
 END LOOP;
END $preservation$;
COMMIT;
