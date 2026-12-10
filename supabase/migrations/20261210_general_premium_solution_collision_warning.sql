-- Ordinary Premium private QA: detect identical bilingual worked solutions
-- even when the question stems have been rewritten. No approval or publishing.
-- This only preserves/raises editorial_duplicate_warning on an independent
-- answer-check row. Never suppresses existing warnings or touches billing.
CREATE FUNCTION general_content.flag_exact_solution_collision_v1()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $guard$
DECLARE
  current_payload jsonb;
BEGIN
  SELECT c.question_data INTO current_payload
  FROM general_content.editorial_candidates AS c
  WHERE c.batch_id = NEW.batch_id AND c.ordinal = NEW.ordinal;
  IF current_payload IS NULL THEN
    RAISE EXCEPTION 'Candidate missing for private answer check';
  END IF;

  -- Only an exact answer+choice+worked-solution collision triggers this
  -- hard machine warning. Mere shared terminology is NOT sufficient.
  -- When two questions differ only in wording but have identical choices,
  -- correct answer and both language explanations, review them as duplicates.
  IF EXISTS (
    SELECT 1
    FROM general_content.editorial_candidates AS other
    WHERE (other.batch_id, other.ordinal) <> (NEW.batch_id, NEW.ordinal)
      AND other.question_data -> 'options' = current_payload -> 'options'
      AND other.question_data -> 'explanation' = current_payload -> 'explanation'
      AND other.question_data -> 'correct' = current_payload -> 'correct'
      AND pg_catalog.jsonb_typeof(other.question_data -> 'options') = 'array'
      AND pg_catalog.jsonb_typeof(current_payload -> 'options') = 'array'
      AND pg_catalog.jsonb_typeof(other.question_data -> 'explanation') = 'array'
      AND pg_catalog.jsonb_typeof(current_payload -> 'explanation') = 'array'
  ) THEN
    NEW.editorial_duplicate_warning := true;
  END IF;
  RETURN NEW;
END
$guard$;

-- The private schema is not exposed. Trigger code must not gain definer
-- privileges; callers need existing restricted table permissions.
REVOKE ALL ON FUNCTION general_content.flag_exact_solution_collision_v1()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_flag_exact_solution_collision_v1
BEFORE INSERT OR UPDATE OF editorial_duplicate_warning
ON general_content.independent_answer_checks
FOR EACH ROW
EXECUTE FUNCTION general_content.flag_exact_solution_collision_v1();

-- Migration never enables content, sales, adult routes, or member SELECT.
-- All old candidate and independent check rows remain intact.
