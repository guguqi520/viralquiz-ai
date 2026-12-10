-- ViralQuiz ordinary Premium: category-balanced five-question rounds.
-- No data mutation, no content publication, no pricing, no new execution role.
-- Replaces only the existing service-role RPC contract; every failed gate denies.
CREATE OR REPLACE FUNCTION public.vq_general_premium_question_index_v1(
  p_user_id uuid, p_limit integer DEFAULT 5
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  ids jsonb;
BEGIN
  IF p_user_id IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 10 THEN
    RETURN jsonb_build_object('ok',false,'reason','invalid_request');
  END IF;
  IF (SELECT enabled FROM general_content.release_control WHERE singleton=true)
     IS DISTINCT FROM true THEN
    RETURN jsonb_build_object('ok',false,'reason','content_not_available');
  END IF;
  IF NOT general_billing.live_general_entitlement_check_v1(p_user_id) THEN
    RETURN jsonb_build_object('ok',false,'reason','entitlement_not_available');
  END IF;

  -- Prefer a different reasoning category for each of the five questions.
  -- Among equally preferred categories, prefer distinct normalized templates.
  -- Fall back to repeats only when too few categories/templates are published.
  -- Category is private editorial metadata; only opaque question IDs leave RPC.
  WITH eligible AS (
    SELECT
      q.question_id,
      COALESCE(MIN(NULLIF(btrim(c.question_data->>'category'),'')),
               'uncategorized') AS category_key,
      regexp_replace(lower(btrim(q.question_en)),
                     '[[:digit:]]+([.][[:digit:]]+)?','<n>','g') AS template_key
    FROM general_content.questions q
    JOIN general_content.editorial_signoffs s
      ON s.question_id=q.question_id
     AND s.question_snapshot_sha256=general_content.question_content_sha256_v1(q)
    LEFT JOIN general_content.editorial_candidates c
      ON c.audience='general'
     AND c.question_data #>> '{question,0}' = q.question_en
     AND c.question_data #>> '{question,1}' = q.question_zh
    WHERE q.audience='general'
      AND q.editorial_status='approved'
      AND q.is_published IS TRUE
      AND q.reviewed_at IS NOT NULL AND q.published_at IS NOT NULL
    GROUP BY q.question_id,q.question_en
  ),
  ranked AS (
    SELECT
      question_id,
      row_number() OVER (PARTITION BY category_key ORDER BY random()) AS category_rank,
      row_number() OVER (PARTITION BY template_key ORDER BY random()) AS template_rank,
      random() AS draw
    FROM eligible
  ),
  picked AS (
    SELECT question_id, category_rank, template_rank, draw
    FROM ranked
    ORDER BY
      CASE WHEN category_rank=1 AND template_rank=1 THEN 0
           WHEN category_rank=1 THEN 1
           WHEN template_rank=1 THEN 2
           ELSE 3 END,
      category_rank,template_rank,draw,question_id
    LIMIT p_limit
  )
  SELECT COALESCE(jsonb_agg(question_id ORDER BY
      CASE WHEN category_rank=1 AND template_rank=1 THEN 0
           WHEN category_rank=1 THEN 1
           WHEN template_rank=1 THEN 2
           ELSE 3 END,
      category_rank,template_rank,draw,question_id),'[]'::jsonb)
    INTO ids FROM picked;

  RETURN jsonb_build_object('ok',true,'question_ids',ids,
                            'count',jsonb_array_length(ids));
END
$function$;

-- Preserve an exclusively server-side call path after the function replacement.
REVOKE ALL ON FUNCTION public.vq_general_premium_question_index_v1(uuid,integer)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_general_premium_question_index_v1(uuid,integer)
  TO service_role;
