-- ViralQuiz ordinary Premium: refuse question reads/answers after signed content changes.
-- No rows are updated; no content, billing, webhook or LIVE release flag is opened.
-- Both RPCs remain callable only via the trusted, authenticated server pathway.

CREATE OR REPLACE FUNCTION public.vq_general_premium_question_read_v1(
  p_user_id uuid,p_question_id text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog'
AS $function$
DECLARE item general_content.questions%ROWTYPE;
BEGIN
 IF p_user_id IS NULL OR p_question_id IS NULL
    OR p_question_id !~ '^gq-[a-z0-9][a-z0-9-]{6,63}$' THEN
  RETURN jsonb_build_object('ok',false,'reason','invalid_request');
 END IF;
 IF NOT general_billing.live_general_entitlement_check_v1(p_user_id) THEN
  RETURN jsonb_build_object('ok',false,'reason','entitlement_not_available');
 END IF;
 SELECT q.* INTO item FROM general_content.questions q
 WHERE q.question_id=p_question_id
  AND q.audience='general'
  AND q.editorial_status='approved'
  AND q.is_published IS TRUE
  AND q.reviewed_at IS NOT NULL
  AND q.published_at IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM general_content.editorial_signoffs s
    WHERE s.question_id=q.question_id
      AND s.question_snapshot_sha256=general_content.question_content_sha256_v1(q)
      AND s.reviewer_auth_user_id IS NOT NULL
      AND s.approval_source='authenticated_editor'
      AND s.fact_check='PASS'
      AND s.translation_check='PASS'
      AND s.answer_check='PASS'
      AND s.source_check='PASS'
      AND s.play_value_check='PASS'
  );
 IF NOT FOUND THEN
  RETURN jsonb_build_object('ok',false,'reason','content_not_available');
 END IF;
 RETURN jsonb_build_object('ok',true,'question',jsonb_build_object(
   'question_id',item.question_id,'question_en',item.question_en,
   'question_zh',item.question_zh,
   'options_en',item.options_en,'options_zh',item.options_zh,
   'hints_en',item.hints_en,'hints_zh',item.hints_zh
 ),'adult_access',false);
END $function$;

CREATE OR REPLACE FUNCTION public.vq_general_premium_answer_check_v1(
  p_user_id uuid,p_question_id text,p_selected_index integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog'
AS $function$
DECLARE item general_content.questions%ROWTYPE;
BEGIN
 IF p_user_id IS NULL OR p_question_id IS NULL
    OR p_question_id !~ '^gq-[a-z0-9][a-z0-9-]{6,63}$'
    OR p_selected_index IS NULL OR p_selected_index NOT BETWEEN 0 AND 3 THEN
  RETURN jsonb_build_object('ok',false,'reason','invalid_request');
 END IF;
 IF NOT general_billing.live_general_entitlement_check_v1(p_user_id) THEN
  RETURN jsonb_build_object('ok',false,'reason','entitlement_not_available');
 END IF;
 SELECT q.* INTO item FROM general_content.questions q
 WHERE q.question_id=p_question_id
  AND q.audience='general'
  AND q.editorial_status='approved'
  AND q.is_published IS TRUE
  AND q.reviewed_at IS NOT NULL
  AND q.published_at IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM general_content.editorial_signoffs s
    WHERE s.question_id=q.question_id
      AND s.question_snapshot_sha256=general_content.question_content_sha256_v1(q)
      AND s.reviewer_auth_user_id IS NOT NULL
      AND s.approval_source='authenticated_editor'
      AND s.fact_check='PASS'
      AND s.translation_check='PASS'
      AND s.answer_check='PASS'
      AND s.source_check='PASS'
      AND s.play_value_check='PASS'
  );
 IF NOT FOUND THEN
  RETURN jsonb_build_object('ok',false,'reason','content_not_available');
 END IF;
 -- Correct answers and explanations are delivered only after an authenticated
 -- user submits a valid answer and passes the same independent entitlement.
 RETURN jsonb_build_object('ok',true,
    'is_correct',item.correct_index=p_selected_index,
    'correct_index',item.correct_index,
    'explanation_en',item.explanation_en,
    'explanation_zh',item.explanation_zh);
END $function$;

-- Public SECURITY DEFINER functions are never executable by browser roles.
REVOKE ALL ON FUNCTION public.vq_general_premium_question_read_v1(uuid,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_general_premium_question_read_v1(uuid,text)
  TO service_role;
REVOKE ALL ON FUNCTION public.vq_general_premium_answer_check_v1(uuid,text,integer)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_general_premium_answer_check_v1(uuid,text,integer)
  TO service_role;
