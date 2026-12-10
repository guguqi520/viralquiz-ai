BEGIN;
CREATE OR REPLACE FUNCTION public.vq_general_premium_question_read_v1(p_user_id uuid,p_question_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE item general_content.questions%ROWTYPE;
BEGIN
 IF p_user_id IS NULL OR p_question_id IS NULL OR p_question_id !~ '^gq-[a-z0-9][a-z0-9-]{6,63}$' THEN
  RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
 IF NOT general_billing.live_general_entitlement_check_v1(p_user_id) THEN
  RETURN jsonb_build_object('ok',false,'reason','entitlement_not_available'); END IF;
 SELECT q.* INTO item FROM general_content.questions q WHERE q.question_id=p_question_id
  AND q.audience='general' AND q.editorial_status='approved' AND q.is_published
  AND q.reviewed_at IS NOT NULL AND q.published_at IS NOT NULL
  AND general_content.is_current_review_approved_v1(q);
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;
 RETURN jsonb_build_object('ok',true,'question',jsonb_build_object('question_id',item.question_id,
  'question_en',item.question_en,'question_zh',item.question_zh,'options_en',item.options_en,'options_zh',item.options_zh,
  'hints_en',item.hints_en,'hints_zh',item.hints_zh),'adult_access',false);
END $fn$;

CREATE OR REPLACE FUNCTION public.vq_general_premium_answer_check_v1(p_user_id uuid,p_question_id text,p_selected_index integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE item general_content.questions%ROWTYPE;
BEGIN
 IF p_user_id IS NULL OR p_question_id IS NULL OR p_question_id !~ '^gq-[a-z0-9][a-z0-9-]{6,63}$'
  OR p_selected_index IS NULL OR p_selected_index NOT BETWEEN 0 AND 3 THEN
  RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
 IF NOT general_billing.live_general_entitlement_check_v1(p_user_id) THEN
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
 IF p_user_id IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 10 THEN
  RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM true THEN
  RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;
 IF NOT general_billing.live_general_entitlement_check_v1(p_user_id) THEN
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
REVOKE ALL ON FUNCTION public.vq_general_premium_question_index_v1(uuid,integer),public.vq_general_premium_question_read_v1(uuid,text),public.vq_general_premium_answer_check_v1(uuid,text,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vq_general_premium_question_index_v1(uuid,integer),public.vq_general_premium_question_read_v1(uuid,text),public.vq_general_premium_answer_check_v1(uuid,text,integer) TO service_role;
COMMIT;