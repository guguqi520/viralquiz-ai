-- ViralQuiz AI: PRIVATE, READ-ONLY administrator draft review preview.
-- Run only in Supabase Sydney SQL Editor as trusted DB owner.
-- Never copy private questions or answer keys to GitHub or screenshots.
-- No OpenAI calls, no edits, no member/course authorization.
DO $guard$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Trusted database owner required';
  END IF;
END;
$guard$;

-- Review dashboard: counts per module and status, without answer content.
SELECT m.position AS module_no, m.title_en,
       count(d.id) AS drafts,
       count(d.id) FILTER (WHERE d.review_state='pending_review') AS pending_review,
       count(d.id) FILTER (WHERE d.review_state='approved') AS approved,
       count(d.id) FILTER (WHERE d.review_state='rejected') AS rejected
FROM premium_private.modules m
LEFT JOIN premium_private.question_drafts d ON d.module_id=m.id
GROUP BY m.position,m.title_en
ORDER BY m.position;

-- Display only 12 preview stems + review metadata in admin SQL Editor.
-- DO NOT screenshot content if it contains private health-related material.
SELECT d.id,d.batch_id,m.position AS module_no,
       d.review_state,
       d.question_data->'question'->>0 AS question_en,
       d.question_data->'question'->>1 AS question_zh,
       d.question_data->'sources'->>0 AS reference_url,
       d.created_at
FROM premium_private.question_drafts d
JOIN premium_private.modules m ON m.id=d.module_id
ORDER BY d.created_at,d.id
LIMIT 12;

SELECT (SELECT enabled FROM premium_private.release_control
        WHERE singleton=true) AS course_release_enabled,
       (SELECT count(*) FROM premium_private.question_drafts)
         AS total_drafts,
       (SELECT count(*) FROM premium_private.questions WHERE published=true)
         AS published_course_questions;
