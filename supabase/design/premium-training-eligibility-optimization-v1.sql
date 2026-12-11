-- Performance-only replacement for the already installed private training helper.
-- Exact bilingual stem match, ambiguous-category exclusion, review predicates,
-- hashes, locales and grants are unchanged. No content or account writes.
BEGIN;
CREATE OR REPLACE FUNCTION premium_learning.eligible(p_locale text)
RETURNS TABLE(question_id text,track text,source_sha256 text,locale_sha256 text,
 template_key text,difficulty_rank integer,daily_source boolean)
LANGUAGE sql STABLE SET search_path=pg_catalog AS $eligible$
 WITH editorial AS MATERIALIZED (
  SELECT e.question_data#>>'{question,0}' AS question_en,e.question_data#>>'{question,1}' AS question_zh,
   CASE WHEN count(DISTINCT premium_learning.track_for_category(e.question_data->>'category'))=1
    THEN min(premium_learning.track_for_category(e.question_data->>'category')) END AS track,
   min(e.question_data->>'difficulty') AS difficulty
  FROM general_content.editorial_candidates e WHERE e.audience='general'
  GROUP BY e.question_data#>>'{question,0}',e.question_data#>>'{question,1}'
 ), metadata AS (
  SELECT q.*,a.category AS daily_category,a.reasoning_key,a.difficulty AS daily_difficulty,
   a.question_id IS NOT NULL AS daily_source,
   c.track AS editorial_track,c.difficulty AS editorial_difficulty
  FROM general_content.questions q
  LEFT JOIN general_content.daily_accepted_questions_v1 a ON a.question_id=q.question_id AND a.tier='premium'
  LEFT JOIN editorial c ON c.question_en=q.question_en AND c.question_zh=q.question_zh
  WHERE q.audience='general' AND q.editorial_status='approved' AND q.is_published
   AND q.reviewed_at IS NOT NULL AND q.published_at IS NOT NULL
   AND general_content.is_current_review_approved_v1(q)
 ), mapped AS (
  SELECT m.question_id,
   CASE WHEN m.daily_source THEN premium_learning.track_for_category(m.daily_category) ELSE m.editorial_track END AS track,
   general_content.question_content_sha256_v1(q) AS source_sha256,
   CASE WHEN p_locale NOT IN ('en','zh-CN') THEN l.reviewed_sha256 END AS locale_sha256,
   COALESCE(NULLIF(m.reasoning_key,''),regexp_replace(lower(btrim(m.question_en)),'[[:digit:]]+([.][[:digit:]]+)?','<n>','g')) AS template_key,
   CASE COALESCE(m.daily_difficulty,m.editorial_difficulty) WHEN 'easy' THEN 1 WHEN 'medium' THEN 2 WHEN 'hard' THEN 3 ELSE 4 END AS difficulty_rank,
   m.daily_source
  FROM metadata m JOIN general_content.questions q ON q.question_id=m.question_id
  LEFT JOIN general_content.question_localizations_v1 l ON l.question_id=m.question_id AND l.locale=p_locale
   AND l.source_sha256=general_content.question_content_sha256_v1(q)
   AND general_content.is_current_localization_approved_v1(l)
  WHERE p_locale IN ('en','zh-CN') OR l.question_id IS NOT NULL
 ) SELECT * FROM mapped WHERE track IS NOT NULL
$eligible$;
REVOKE ALL ON FUNCTION premium_learning.eligible(text) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
