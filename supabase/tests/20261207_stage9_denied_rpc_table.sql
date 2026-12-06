-- ViralQuiz AI: visible, read-only-in-effect negative access test.
-- RUN THE ENTIRE SCRIPT in Sydney Supabase SQL Editor; do NOT run snippets.
-- Uses a TEMP table and simulated claims inside a rollback-only transaction.
-- Does not create accounts, grant lasting privileges or enable content.
BEGIN;

CREATE TEMP TABLE vq_stage9_results (
  actor text NOT NULL,
  test_number int NOT NULL,
  result text NOT NULL,
  detail text NOT NULL
) ON COMMIT DROP;

GRANT SELECT, INSERT ON vq_stage9_results TO anon, authenticated;

-- Allow temporary test roles to write only this session's temp result table.
DO $setup$
DECLARE temp_schema text;
BEGIN
  SELECT n.nspname INTO temp_schema FROM pg_namespace n
  WHERE n.oid = pg_my_temp_schema();
  EXECUTE format('GRANT USAGE ON SCHEMA %I TO anon, authenticated',temp_schema);
END
$setup$;

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.role','anon',true);
SELECT set_config('request.jwt.claim.sub','',true);
DO $anon_test$
DECLARE
  tests text[] := ARRAY[
    'SELECT public.premium_course_modules()',
    'SELECT public.premium_course_question_index(''00000000-0000-4000-8000-000000000001''::uuid)',
    'SELECT public.premium_course_question(''00000000-0000-4000-8000-000000000001''::uuid)',
    'SELECT public.premium_course_submit(''00000000-0000-4000-8000-000000000001''::uuid,0)',
    'SELECT public.premium_course_progress(''00000000-0000-4000-8000-000000000001''::uuid)'
  ];
  i integer;
  state_code text;
BEGIN
  FOR i IN 1..5 LOOP
    BEGIN
      EXECUTE tests[i];
      INSERT INTO vq_stage9_results VALUES ('anonymous',i,'FAIL','Unexpectedly allowed');
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS state_code = RETURNED_SQLSTATE;
      INSERT INTO vq_stage9_results VALUES
        ('anonymous',i,CASE WHEN state_code='42501' THEN 'PASS' ELSE 'ERROR' END,
          'SQLSTATE ' || state_code);
    END;
  END LOOP;
END
$anon_test$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
DO $member_test$
DECLARE
  tests text[] := ARRAY[
    'SELECT public.premium_course_modules()',
    'SELECT public.premium_course_question_index(''00000000-0000-4000-8000-000000000001''::uuid)',
    'SELECT public.premium_course_question(''00000000-0000-4000-8000-000000000001''::uuid)',
    'SELECT public.premium_course_submit(''00000000-0000-4000-8000-000000000001''::uuid,0)',
    'SELECT public.premium_course_progress(''00000000-0000-4000-8000-000000000001''::uuid)'
  ];
  i integer;
  state_code text;
BEGIN
  FOR i IN 1..5 LOOP
    BEGIN
      EXECUTE tests[i];
      INSERT INTO vq_stage9_results VALUES ('unentitled member',i,'FAIL','Unexpectedly allowed');
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS state_code = RETURNED_SQLSTATE;
      INSERT INTO vq_stage9_results VALUES
        ('unentitled member',i,CASE WHEN state_code='42501' THEN 'PASS' ELSE 'ERROR' END,
          'SQLSTATE ' || state_code);
    END;
  END LOOP;
END
$member_test$;

RESET ROLE;

-- Supabase should display THIS final SELECT as a 10-row table.
-- Every row must show PASS and SQLSTATE 42501.
SELECT actor, test_number, result, detail FROM vq_stage9_results
ORDER BY CASE actor WHEN 'anonymous' THEN 1 ELSE 2 END, test_number;

-- Roll back the temporary objects and all grants as well.
ROLLBACK;
