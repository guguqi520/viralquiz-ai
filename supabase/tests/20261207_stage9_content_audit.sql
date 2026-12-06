-- ViralQuiz AI stage 9: READ-ONLY aggregate audit; no question text or answers displayed.
-- Run in Sydney Supabase SQL Editor AFTER importing the private Stage 9 SQL.
WITH item_checks AS (
 SELECT q.id, m.position,
  CASE WHEN jsonb_typeof(q.question_data->'question')='array'
    THEN jsonb_array_length(q.question_data->'question') ELSE -1 END AS question_languages,
  CASE WHEN jsonb_typeof(q.question_data->'options')='array'
    THEN jsonb_array_length(q.question_data->'options') ELSE -1 END AS option_count,
  CASE WHEN jsonb_typeof(q.question_data->'explanation')='array'
    THEN jsonb_array_length(q.question_data->'explanation') ELSE -1 END AS explanation_languages,
  CASE WHEN jsonb_typeof(q.question_data->'sources')='array'
    THEN jsonb_array_length(q.question_data->'sources') ELSE -1 END AS source_count,
  q.question_data->>'correct' AS correct_index,
  lower(regexp_replace(coalesce(q.question_data->'question'->>0,''),'[^a-zA-Z0-9]+','','g')) AS normalized_en
 FROM premium_private.questions q
 JOIN premium_private.modules m ON m.id=q.module_id
), duplicate_groups AS (
 SELECT count(*)-1 AS extras FROM item_checks
 WHERE normalized_en <> '' GROUP BY normalized_en HAVING count(*)>1
)
SELECT
 (SELECT count(*) FROM premium_private.modules) AS modules,
 (SELECT count(*) FROM premium_private.questions) AS questions,
 (SELECT count(*) FROM premium_private.questions WHERE published=true) AS published_questions,
 (SELECT count(*) FROM premium_private.modules WHERE published=true) AS published_modules,
 (SELECT enabled FROM premium_private.release_control WHERE singleton=true) AS release_enabled,
 (SELECT count(*) FROM item_checks
   WHERE question_languages<>2 OR option_count<>4
      OR explanation_languages<>2 OR source_count<1
      OR correct_index !~ '^[0-3]$' OR normalized_en=''
 ) AS invalid_structure,
 coalesce((SELECT sum(extras) FROM duplicate_groups),0) AS duplicate_en_question_stems;

-- Each of the 12 modules should contain 7 draft questions:
SELECT m.position, count(q.id) AS question_count
FROM premium_private.modules m
LEFT JOIN premium_private.questions q ON q.module_id=m.id
GROUP BY m.position ORDER BY m.position;

-- Expected: 12 modules, 84 questions, 0 published modules/questions,
-- release_enabled=false, invalid_structure=0, duplicates=0.
-- This checks data shape and exact-normalised English duplicates,
-- NOT medical accuracy, sources, translations, privacy or production readiness.
