-- ViralQuiz AI | Private premium learning progress (stage 5)
-- Run only in Sydney project viralquiz-premium-au, AFTER stages 1-4.
-- NO paid lessons are made public; the release flag stays OFF.
BEGIN;

CREATE TABLE IF NOT EXISTS premium_private.learning_progress (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES premium_private.questions(id) ON DELETE CASCADE,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  ever_correct boolean NOT NULL DEFAULT false,
  last_correct boolean,
  last_answer_at timestamptz,
  PRIMARY KEY (user_id, question_id)
);
CREATE INDEX IF NOT EXISTS learning_progress_user_last_answer_idx
ON premium_private.learning_progress (user_id, last_answer_at DESC);
ALTER TABLE premium_private.learning_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON premium_private.learning_progress FROM PUBLIC, anon, authenticated;

-- Replace server grading with an atomic answer-and-record operation.
-- Every invocation verifies paid membership, age eligibility and release flag.
CREATE OR REPLACE FUNCTION public.premium_course_submit(
  p_question_id uuid, p_answer integer
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  item jsonb;
  answer_no integer;
  option_count integer;
  is_correct boolean;
  previous_answer timestamptz;
BEGIN
  IF NOT premium_private.may_read_paid_course() THEN
    RAISE EXCEPTION 'Premium access not available' USING ERRCODE='42501';
  END IF;
  IF p_question_id IS NULL THEN
    RAISE EXCEPTION 'Question is required' USING ERRCODE='22023';
  END IF;

  -- Serialize concurrent answers for the same user and question.
  PERFORM pg_advisory_xact_lock(
    hashtext(auth.uid()::text),
    hashtext(p_question_id::text)
  );
  SELECT q.question_data INTO item
  FROM premium_private.questions q
  JOIN premium_private.modules m ON m.id=q.module_id
  WHERE q.id=p_question_id AND q.published=true AND m.published=true;
  IF item IS NULL THEN
    RAISE EXCEPTION 'Question not found' USING ERRCODE='22023';
  END IF;
  IF jsonb_typeof(item->'options') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid options' USING ERRCODE='22023';
  END IF;
  option_count := jsonb_array_length(item->'options');
  IF p_answer IS NULL OR p_answer < 0 OR p_answer >= option_count
    OR option_count < 2 OR option_count > 8 THEN
    RAISE EXCEPTION 'Invalid answer' USING ERRCODE='22023';
  END IF;
  answer_no := (item->>'correct')::integer;
  IF answer_no IS NULL OR answer_no < 0 OR answer_no >= option_count THEN
    RAISE EXCEPTION 'Invalid answer key' USING ERRCODE='22023';
  END IF;

  SELECT last_answer_at INTO previous_answer
  FROM premium_private.learning_progress
  WHERE user_id=auth.uid() AND question_id=p_question_id;
  IF previous_answer IS NOT NULL
      AND previous_answer > now() - interval '3 seconds' THEN
    RAISE EXCEPTION 'Please wait before trying again' USING ERRCODE='P0001';
  END IF;

  is_correct := p_answer = answer_no;
  INSERT INTO premium_private.learning_progress
      (user_id, question_id, attempts, ever_correct, last_correct, last_answer_at)
  VALUES (auth.uid(), p_question_id, 1, is_correct, is_correct, now())
  ON CONFLICT (user_id, question_id)
  DO UPDATE SET
    attempts = premium_private.learning_progress.attempts + 1,
    ever_correct = premium_private.learning_progress.ever_correct OR EXCLUDED.ever_correct,
    last_correct = EXCLUDED.last_correct,
    last_answer_at = EXCLUDED.last_answer_at;

  RETURN jsonb_build_object(
    'correct', is_correct,
    'correct_option', answer_no,
    'explanation', item->'explanation',
    'sources', coalesce(item->'sources','[]'::jsonb)
  );
END;
$$;

-- Progress RPC exposes only this signed-in user's aggregate information
-- and wrong-question IDs; it never exposes private answers.
CREATE OR REPLACE FUNCTION public.premium_course_progress(p_module_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  result jsonb;
BEGIN
  IF NOT premium_private.may_read_paid_course() THEN
    RAISE EXCEPTION 'Premium access not available' USING ERRCODE='42501';
  END IF;
  IF p_module_id IS NULL THEN
    RAISE EXCEPTION 'Module is required' USING ERRCODE='22023';
  END IF;

  SELECT jsonb_build_object(
    'total', count(q.id),
    'attempted', count(p.question_id),
    'mastered', count(p.question_id) FILTER (WHERE p.ever_correct=true),
    'needs_review', coalesce(
      jsonb_agg(q.id ORDER BY q.created_at,q.id)
        FILTER (WHERE p.question_id IS NOT NULL AND p.last_correct=false),
      '[]'::jsonb
    )
  ) INTO result
  FROM premium_private.questions q
  JOIN premium_private.modules m ON m.id=q.module_id
  LEFT JOIN premium_private.learning_progress p
    ON p.question_id=q.id AND p.user_id=auth.uid()
  WHERE q.module_id=p_module_id AND q.published=true AND m.published=true;
  RETURN result;
END;
$$;

-- Allow members to permanently delete their recorded quiz progress,
-- even after membership expiry (but only for their own account).
CREATE OR REPLACE FUNCTION public.delete_my_premium_progress()
RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.role() IS DISTINCT FROM 'authenticated' THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000';
  END IF;
  DELETE FROM premium_private.learning_progress WHERE user_id=auth.uid();
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.premium_course_submit(uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.premium_course_submit(uuid,integer) TO authenticated;
REVOKE ALL ON FUNCTION public.premium_course_progress(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.premium_course_progress(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.delete_my_premium_progress() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.delete_my_premium_progress() TO authenticated;

COMMIT;
SELECT 'Learning progress functions installed; premium release remains disabled' AS result;
