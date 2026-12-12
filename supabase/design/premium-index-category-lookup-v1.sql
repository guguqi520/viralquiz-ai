-- Collapse the candidate-category lookup into one aggregate per statement.
-- All authorization, current-review checks, pool separation, random ranking
-- and response fields are unchanged. CREATE OR REPLACE preserves owner/ACL.
BEGIN;
DO $preflight$
BEGIN
 IF to_regprocedure('public.vq_general_premium_question_index_v1(uuid,integer)') IS NULL THEN
  RAISE EXCEPTION 'Existing Premium index function is required';
 END IF;
 IF md5(pg_get_functiondef('public.vq_general_premium_question_index_v1(uuid,integer)'::regprocedure))
    IS DISTINCT FROM '5ba2f7324c455894bfe3d517e836b162' THEN
  RAISE EXCEPTION 'Premium index definition changed; review before replacing it';
 END IF;
 IF NOT EXISTS (
  SELECT 1 FROM pg_constraint c
  WHERE c.conrelid='general_content.daily_accepted_questions_v1'::regclass
   AND c.contype IN ('p','u') AND c.convalidated AND NOT c.condeferrable
   AND c.conkey=ARRAY[(SELECT a.attnum FROM pg_attribute a
    WHERE a.attrelid=c.conrelid AND a.attname='question_id' AND NOT a.attisdropped)]::smallint[]
 ) THEN
  RAISE EXCEPTION 'Daily question identity must have an immediate unique constraint';
 END IF;
END $preflight$;

CREATE OR REPLACE FUNCTION public.vq_general_premium_question_index_v1(p_user_id uuid, p_limit integer DEFAULT 5)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE ids jsonb;
BEGIN
 IF auth.uid() IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','server_only'); END IF;
 IF p_user_id IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 10 THEN
  RETURN jsonb_build_object('ok',false,'reason','invalid_request'); END IF;
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM true THEN
  RETURN jsonb_build_object('ok',false,'reason','content_not_available'); END IF;
 IF general_billing.live_general_entitlement_check_v1(p_user_id) IS DISTINCT FROM true THEN
  RETURN jsonb_build_object('ok',false,'reason','entitlement_not_available'); END IF;
 WITH candidate_categories AS MATERIALIZED (
  SELECT c.question_data#>>'{question,0}' AS question_en,
   c.question_data#>>'{question,1}' AS question_zh,
   min(NULLIF(btrim(c.question_data->>'category'),'')) AS category_key
  FROM general_content.editorial_candidates c WHERE c.audience='general'
  GROUP BY c.question_data#>>'{question,0}',c.question_data#>>'{question,1}'
 ), eligible AS (
  SELECT q.question_id,
   COALESCE(a.category,c.category_key,'uncategorized') AS category_key,
   regexp_replace(lower(btrim(q.question_en)),'[[:digit:]]+([.][[:digit:]]+)?','<n>','g') AS template_key
  FROM general_content.questions q
  LEFT JOIN general_content.daily_accepted_questions_v1 a ON a.question_id=q.question_id
  LEFT JOIN candidate_categories c ON c.question_en=q.question_en AND c.question_zh=q.question_zh
  WHERE q.audience='general' AND q.editorial_status='approved'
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
END $function$;

COMMIT;

