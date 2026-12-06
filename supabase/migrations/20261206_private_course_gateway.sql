-- ViralQuiz AI private premium course gateway, December 2026
-- APPLY only in Supabase project viralquiz-premium-au, SQL Editor as administrator.
-- Requires the original premium_private schema and the member status migration.
-- IMPORTANT: No premium questions or correct answers should be committed to GitHub.
BEGIN;

-- Independent, server-side release flag. Remains OFF until content, payment
-- provider approval, age assurance, and end-to-end access tests are complete.
CREATE TABLE IF NOT EXISTS premium_private.release_control (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false,
  modified_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO premium_private.release_control (singleton,enabled)
VALUES (true,false) ON CONFLICT (singleton) DO NOTHING;
ALTER TABLE premium_private.release_control ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON premium_private.release_control FROM PUBLIC, anon, authenticated;

-- Do not expose direct table contents to browser roles.
REVOKE ALL ON premium_private.modules FROM PUBLIC, anon, authenticated;
REVOKE ALL ON premium_private.questions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON premium_private.memberships FROM PUBLIC, anon, authenticated;
REVOKE ALL ON premium_private.age_eligibility FROM PUBLIC, anon, authenticated;
ALTER TABLE premium_private.modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE premium_private.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE premium_private.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE premium_private.age_eligibility ENABLE ROW LEVEL SECURITY;

-- Central privilege check, repeated INSIDE every sensitive database function.
CREATE OR REPLACE FUNCTION premium_private.may_read_paid_course()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND auth.role() = 'authenticated'
    AND EXISTS (
      SELECT 1 FROM premium_private.release_control AS r
      WHERE r.singleton=true AND r.enabled=true
    )
    AND EXISTS (
      SELECT 1 FROM premium_private.memberships AS m
      WHERE m.user_id=auth.uid()
        AND m.status='active'
        AND m.expires_at IS NOT NULL AND m.expires_at>now()
    )
    AND EXISTS (
      SELECT 1 FROM premium_private.age_eligibility AS a
      WHERE a.user_id=auth.uid()
        AND a.verified_adult=true
        AND a.expires_at IS NOT NULL AND a.expires_at>now()
    );
$$;
REVOKE ALL ON FUNCTION premium_private.may_read_paid_course() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.premium_course_modules()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE payload jsonb;
BEGIN
  IF NOT premium_private.may_read_paid_course() THEN
    RAISE EXCEPTION 'Premium access not available'
      USING ERRCODE='42501';
  END IF;
  SELECT coalesce(jsonb_agg(
    jsonb_build_object('id',m.id,'title_en',m.title_en,
      'title_zh',m.title_zh,'position',m.position)
    ORDER BY m.position
  ),'[]'::jsonb) INTO payload
  FROM premium_private.modules AS m WHERE m.published=true;
  RETURN payload;
END;
$$;

-- Never transmit question_data wholesale: it may contain answer/explanation.
CREATE OR REPLACE FUNCTION public.premium_course_question(p_question_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE item jsonb;
BEGIN
  IF NOT premium_private.may_read_paid_course() THEN
    RAISE EXCEPTION 'Premium access not available' USING ERRCODE='42501';
  END IF;
  SELECT jsonb_build_object(
     'id',q.id,
     'module_id',q.module_id,
     'question',q.question_data->'question',
     'options',q.question_data->'options'
  ) INTO item
  FROM premium_private.questions AS q
  JOIN premium_private.modules AS m ON m.id=q.module_id
  WHERE q.id=p_question_id AND q.published=true AND m.published=true;
  RETURN item;
END;
$$;

-- Grade on the server. Explanations appear only AFTER submitting an answer.
-- Expected private JSON structure:
-- {"question":["English","中文"],"options":[["English","中文"],...],
--  "correct":0,"explanation":["English","中文"],"sources":[...]}
CREATE OR REPLACE FUNCTION public.premium_course_submit(
  p_question_id uuid, p_answer integer
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE item jsonb; answer_no integer; n integer;
BEGIN
  IF NOT premium_private.may_read_paid_course() THEN
    RAISE EXCEPTION 'Premium access not available' USING ERRCODE='42501';
  END IF;
  SELECT q.question_data INTO item
  FROM premium_private.questions AS q
  JOIN premium_private.modules AS m ON m.id=q.module_id
  WHERE q.id=p_question_id AND q.published=true AND m.published=true;
  IF item IS NULL THEN RAISE EXCEPTION 'Question not found' USING ERRCODE='22023'; END IF;
  IF jsonb_typeof(item->'options') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid question format' USING ERRCODE='22023';
  END IF;
  n:=jsonb_array_length(item->'options');
  IF p_answer IS NULL OR p_answer<0 OR p_answer>=n THEN
    RAISE EXCEPTION 'Invalid answer option' USING ERRCODE='22023';
  END IF;
  answer_no:=(item->>'correct')::integer;
  RETURN jsonb_build_object(
    'correct',p_answer=answer_no,
    'correct_option',answer_no,
    'explanation',item->'explanation',
    'sources',coalesce(item->'sources','[]'::jsonb)
  );
END;
$$;

-- Functions in the public API schema get default PUBLIC execute grants
-- in PostgreSQL unless explicitly revoked.
REVOKE ALL ON FUNCTION public.premium_course_modules() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.premium_course_question(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.premium_course_submit(uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.premium_course_modules() TO authenticated;
GRANT EXECUTE ON FUNCTION public.premium_course_question(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.premium_course_submit(uuid,integer) TO authenticated;

-- Enforce a private-schema boundary as in the existing migration.
REVOKE ALL ON SCHEMA premium_private FROM PUBLIC,anon,authenticated;

COMMIT;
SELECT 'Private course gateway installed; release disabled' AS result;
