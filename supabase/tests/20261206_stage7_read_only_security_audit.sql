-- ViralQuiz AI Stage 7: READ-ONLY private content / permission diagnostics.
-- Safe to run in Sydney Supabase SQL Editor. Does not change data or privileges.
SELECT
  (SELECT COUNT(*) FROM premium_private.modules) AS all_modules,
  (SELECT COUNT(*) FROM premium_private.questions) AS all_questions,
  (SELECT COUNT(*) FROM premium_private.modules WHERE published=true) AS public_modules_flagged,
  (SELECT COUNT(*) FROM premium_private.questions WHERE published=true) AS public_questions_flagged,
  (SELECT enabled FROM premium_private.release_control WHERE singleton=true) AS release_enabled,
  has_schema_privilege('anon','premium_private','USAGE') AS anon_private_schema_usage,
  has_schema_privilege('authenticated','premium_private','USAGE') AS logged_in_private_schema_usage,
  has_table_privilege('anon','premium_private.questions','SELECT') AS anon_question_select,
  has_table_privilege('authenticated','premium_private.questions','SELECT') AS logged_in_question_select,
  has_function_privilege('anon','public.premium_course_question(uuid)','EXECUTE') AS anon_question_rpc_execute,
  has_function_privilege('anon','public.premium_course_submit(uuid,integer)','EXECUTE') AS anon_submit_rpc_execute,
  has_function_privilege('anon','public.premium_course_question_index(uuid)','EXECUTE') AS anon_index_rpc_execute,
  has_function_privilege('anon','public.premium_course_progress(uuid)','EXECUTE') AS anon_progress_rpc_execute;

-- Expect after both private content imports (assuming no other data):
-- all_modules=12, all_questions=36
-- public_modules_flagged=0, public_questions_flagged=0, release_enabled=false
-- All remaining privilege columns=false.
-- This is a static ACL check, not a replacement for authenticated-vs-anon
-- endpoint tests, Stripe webhook verification, age-assurance review,
-- rate limiting, penetration testing, or clinical editorial review.
