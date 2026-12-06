-- ViralQuiz AI stage 4: private question index
-- Apply in Sydney Supabase project viralquiz-premium-au after private course gateway.
-- Returns only question IDs, not question content, solutions or explanations.
-- Release stays DISABLED by default.
BEGIN;

CREATE OR REPLACE FUNCTION public.premium_course_question_index(p_module_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE payload jsonb;
BEGIN
  IF NOT premium_private.may_read_paid_course() THEN
    RAISE EXCEPTION 'Premium access not available' USING ERRCODE = '42501';
  END IF;

  IF p_module_id IS NULL THEN
    RAISE EXCEPTION 'Module id is required' USING ERRCODE = '22023';
  END IF;

  SELECT coalesce(
    jsonb_agg(jsonb_build_object('id', r.id) ORDER BY r.created_at, r.id),
    '[]'::jsonb
  )
  INTO payload
  FROM (
    SELECT q.id, q.created_at
    FROM premium_private.questions AS q
    INNER JOIN premium_private.modules AS m ON m.id = q.module_id
    WHERE q.module_id = p_module_id
      AND q.published = true
      AND m.published = true
    ORDER BY q.created_at, q.id
    LIMIT 50
  ) AS r;

  RETURN payload;
END;
$$;

REVOKE ALL ON FUNCTION public.premium_course_question_index(uuid)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.premium_course_question_index(uuid)
TO authenticated;

COMMIT;

SELECT 'Private question index installed; release remains disabled' AS result;
