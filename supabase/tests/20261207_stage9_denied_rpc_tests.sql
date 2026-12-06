-- ViralQuiz AI stage 9: negative-access checks for private premium APIs
-- Run as project database administrator in Sydney Supabase SQL Editor.
-- This test makes NO persistent changes, creates NO users, and does NOT
-- enable the paid release. It impersonates disposable JWT claim values
-- only within a ROLLBACK-only transaction.
-- Simulated anonymous and a NONEXISTENT user cannot obtain private data.
-- It does NOT test an actual paid user, verified adult, or expiry edge cases.
BEGIN;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.role','anon',true);
SELECT set_config('request.jwt.claim.sub','',true);
DO $anonymous$
DECLARE
  cmd text;
  cmds text[] := ARRAY[
    'SELECT public.premium_course_modules()',
    'SELECT public.premium_course_question_index(''00000000-0000-4000-8000-000000000001''::uuid)',
    'SELECT public.premium_course_question(''00000000-0000-4000-8000-000000000001''::uuid)',
    'SELECT public.premium_course_submit(''00000000-0000-4000-8000-000000000001''::uuid,0)',
    'SELECT public.premium_course_progress(''00000000-0000-4000-8000-000000000001''::uuid)'
  ];
BEGIN
  FOREACH cmd IN ARRAY cmds LOOP
    BEGIN
      EXECUTE cmd;
      RAISE EXCEPTION 'FAIL: Anonymous call returned without denial: %',cmd
        USING ERRCODE='P0001';
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS anon denied: %',cmd;
    END;
  END LOOP;
END;
$anonymous$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
DO $member$
DECLARE
  cmd text;
  cmds text[] := ARRAY[
    'SELECT public.premium_course_modules()',
    'SELECT public.premium_course_question_index(''00000000-0000-4000-8000-000000000001''::uuid)',
    'SELECT public.premium_course_question(''00000000-0000-4000-8000-000000000001''::uuid)',
    'SELECT public.premium_course_submit(''00000000-0000-4000-8000-000000000001''::uuid,0)',
    'SELECT public.premium_course_progress(''00000000-0000-4000-8000-000000000001''::uuid)'
  ];
BEGIN
  FOREACH cmd IN ARRAY cmds LOOP
    BEGIN
      EXECUTE cmd;
      RAISE EXCEPTION 'FAIL: Unentitled member call returned without denial: %',cmd
        USING ERRCODE='P0001';
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS unentitled member denied: %',cmd;
    END;
  END LOOP;
END;
$member$;

RESET ROLE;
ROLLBACK;
-- PASS means all ten calls raised insufficient_privilege (SQLSTATE 42501).
-- On success SQL Editor generally reports "Success. No rows returned";
-- inspect Messages / Notices for ten PASS lines if available.
-- On any unexpected access the transaction fails with FAIL.
-- A production JWT cannot be forged by a browser in this way:
-- the claim simulation is limited to SQL Editor with admin privileges.
