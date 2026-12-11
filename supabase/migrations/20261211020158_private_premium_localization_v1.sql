-- Private translations of already approved questions. No new billing or AI calls.
-- Translation approval is independent from, and cannot replace, source approval.
BEGIN;

CREATE TABLE general_content.question_localizations_v1 (
 question_id text NOT NULL REFERENCES general_content.questions(question_id) ON DELETE CASCADE,
 locale text NOT NULL CHECK(locale IN ('es','pt-BR','ja','de','fr')),
 source_sha256 text NOT NULL CHECK(source_sha256 ~ '^[0-9a-f]{64}$'),
 question text NOT NULL CHECK(length(btrim(question)) BETWEEN 3 AND 1600),
 options jsonb NOT NULL CHECK(CASE WHEN jsonb_typeof(options)='array' THEN jsonb_array_length(options)=4 ELSE false END),
 hints jsonb NOT NULL CHECK(CASE WHEN jsonb_typeof(hints)='array' THEN jsonb_array_length(hints)=3 ELSE false END),
 explanation text NOT NULL CHECK(length(btrim(explanation)) BETWEEN 12 AND 2400),
 review_method text NOT NULL DEFAULT 'agent_translation_review_v1' CHECK(review_method='agent_translation_review_v1'),
 reviewed_sha256 text CHECK(reviewed_sha256 ~ '^[0-9a-f]{64}$'),
 reviewed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(question_id,locale),
 CHECK((reviewed_at IS NULL)=(reviewed_sha256 IS NULL))
);
ALTER TABLE general_content.question_localizations_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_content.question_localizations_v1 FORCE ROW LEVEL SECURITY;
REVOKE ALL ON general_content.question_localizations_v1 FROM PUBLIC,anon,authenticated,service_role;
CREATE INDEX question_localizations_ready_locale_v1 ON general_content.question_localizations_v1(locale,question_id)
 WHERE reviewed_at IS NOT NULL;

CREATE FUNCTION general_content.localization_content_sha256_v1(q general_content.question_localizations_v1)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SECURITY INVOKER SET search_path=pg_catalog AS $hash$
 SELECT encode(extensions.digest(convert_to(jsonb_build_array(q.question_id,q.locale,q.source_sha256,
  q.question,q.options,q.hints,q.explanation,q.review_method)::text,'UTF8'),'sha256'),'hex')
$hash$;

CREATE FUNCTION general_content.is_current_localization_approved_v1(q general_content.question_localizations_v1)
RETURNS boolean LANGUAGE plpgsql STABLE STRICT SECURITY INVOKER SET search_path=pg_catalog AS $review$
DECLARE value jsonb;
BEGIN
 IF q.reviewed_at IS NULL OR q.reviewed_sha256 IS DISTINCT FROM general_content.localization_content_sha256_v1(q)
  OR q.review_method<>'agent_translation_review_v1' THEN RETURN false; END IF;
 FOR value IN SELECT v FROM jsonb_array_elements(q.options) AS x(v) LOOP
  IF jsonb_typeof(value)<>'string' OR length(btrim(value#>>'{}')) NOT BETWEEN 1 AND 600 THEN RETURN false; END IF;
 END LOOP;
 IF (SELECT count(DISTINCT lower(btrim(v))) FROM jsonb_array_elements_text(q.options) AS x(v))<>4 THEN RETURN false; END IF;
 FOR value IN SELECT v FROM jsonb_array_elements(q.hints) AS x(v) LOOP
  IF jsonb_typeof(value)<>'string' OR length(btrim(value#>>'{}')) NOT BETWEEN 3 AND 800 THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
END $review$;

REVOKE ALL ON FUNCTION general_content.localization_content_sha256_v1(general_content.question_localizations_v1),
 general_content.is_current_localization_approved_v1(general_content.question_localizations_v1)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.vq_general_premium_localized_action_v1(
 p_user_id uuid,p_action text,p_locale text,p_question_id text DEFAULT NULL,
 p_selected_index integer DEFAULT NULL,p_limit integer DEFAULT 5)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $localized$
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
 IF NOT general_billing.live_general_entitlement_check_v1(p_user_id) THEN
  RETURN jsonb_build_object('ok',false,'reason','entitlement_not_available'); END IF;

 IF p_locale IN ('en','zh-CN') THEN
  suffix:=CASE WHEN p_locale='zh-CN' THEN 'zh' ELSE 'en' END;
  IF p_action='list' THEN
   base:=public.vq_general_premium_question_index_v1(p_user_id,p_limit);
   SELECT count(*) INTO available FROM general_content.questions q WHERE q.audience='general'
    AND q.editorial_status='approved' AND q.is_published AND q.reviewed_at IS NOT NULL
    AND q.published_at IS NOT NULL AND general_content.is_current_review_approved_v1(q);
   RETURN base||jsonb_build_object('locale',p_locale,'available_count',available);
  ELSIF p_action='get' THEN
   base:=public.vq_general_premium_question_read_v1(p_user_id,p_question_id);
   IF (base->>'ok')::boolean IS DISTINCT FROM true THEN RETURN base; END IF;
   RETURN base||jsonb_build_object('locale',p_locale,'question',(base->'question')||jsonb_build_object(
    'locale',p_locale,'question',base#>ARRAY['question','question_'||suffix],
    'options',base#>ARRAY['question','options_'||suffix],'hints',base#>ARRAY['question','hints_'||suffix]));
  ELSE
   base:=public.vq_general_premium_answer_check_v1(p_user_id,p_question_id,p_selected_index);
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
REVOKE ALL ON FUNCTION public.vq_general_premium_localized_action_v1(uuid,text,text,text,integer,integer)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_general_premium_localized_action_v1(uuid,text,text,text,integer,integer) TO service_role;

COMMIT;

