-- ViralQuiz AI stage 8 — READ-ONLY course content audit
-- Safe for Supabase SQL Editor in the Sydney project, administrator only.
-- This script does not retrieve question text or correct answers.
SELECT
 (SELECT COUNT(*) FROM premium_private.modules) AS modules,
 (SELECT COUNT(*) FROM premium_private.questions) AS questions,
 (SELECT COUNT(*) FROM premium_private.modules WHERE published) AS published_modules,
 (SELECT COUNT(*) FROM premium_private.questions WHERE published) AS published_questions,
 (SELECT enabled FROM premium_private.release_control WHERE singleton) AS release_enabled,
 (SELECT COUNT(*) FROM premium_private.questions q WHERE
     jsonb_typeof(q.question_data->'question') IS DISTINCT FROM 'array'
     OR jsonb_array_length(q.question_data->'question') <> 2
     OR jsonb_typeof(q.question_data->'options') IS DISTINCT FROM 'array'
     OR jsonb_array_length(q.question_data->'options') NOT BETWEEN 3 AND 8
     OR jsonb_typeof(q.question_data->'explanation') IS DISTINCT FROM 'array'
     OR jsonb_array_length(q.question_data->'explanation') <> 2
     OR jsonb_typeof(q.question_data->'sources') IS DISTINCT FROM 'array'
     OR jsonb_array_length(q.question_data->'sources') < 1
     OR (q.question_data->>'correct') !~ '^[0-7]$'
   ) AS malformed_question_shapes;

-- In a fresh stage-8 installation expect:
-- modules=12, questions=60, published_modules=0,
-- published_questions=0, release_enabled=false, malformed_question_shapes=0
-- Each module should have exactly 5 unpublished questions:
SELECT m.position, COUNT(q.id) AS question_count
FROM premium_private.modules m
LEFT JOIN premium_private.questions q ON q.module_id=m.id
GROUP BY m.position ORDER BY m.position;
-- This checks shape and flags, not scientific accuracy, factual uniqueness,
-- payment approval, data access via every API, or identity/age assurance.
