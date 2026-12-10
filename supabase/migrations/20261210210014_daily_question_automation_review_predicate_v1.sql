BEGIN;
CREATE OR REPLACE FUNCTION general_content.question_content_sha256_v1(q general_content.questions)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT encode(extensions.digest(convert_to(
   (jsonb_build_array(q.question_en,q.question_zh,q.options_en,q.options_zh,
      q.correct_index,q.explanation_en,q.explanation_zh,q.hints_en,q.hints_zh,q.source_urls)
     || CASE WHEN q.source_mode='self_contained' THEN '["self_contained"]'::jsonb ELSE '[]'::jsonb END)::text,
   'UTF8'),'sha256'),'hex');
$fn$;

CREATE FUNCTION general_content.is_current_review_approved_v1(q general_content.questions)
RETURNS boolean LANGUAGE sql STABLE STRICT SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT q.audience='general' AND q.reviewed_at IS NOT NULL AND (
  (q.source_mode='external_reference' AND EXISTS(
   SELECT 1 FROM general_content.editorial_signoffs s
   WHERE s.question_id=q.question_id
     AND s.question_snapshot_sha256=general_content.question_content_sha256_v1(q)
     AND s.approved_at=q.reviewed_at AND s.reviewer_auth_user_id IS NOT NULL
     AND s.approval_source='authenticated_editor'
     AND s.fact_check='PASS' AND s.translation_check='PASS'
     AND s.answer_check='PASS' AND s.source_check='PASS' AND s.play_value_check='PASS'
  )) OR (q.source_mode='self_contained' AND EXISTS(
   SELECT 1 FROM general_content.machine_approvals_v1 m
   JOIN general_content.daily_accepted_questions_v1 a ON a.question_id=m.accepted_id
   WHERE m.question_id=q.question_id AND a.tier='premium'
     AND m.question_snapshot_sha256=general_content.question_content_sha256_v1(q)
     AND m.approved_at=q.reviewed_at AND m.revoked_at IS NULL
     AND m.approval_source='ai_independent_review_v1'
     AND m.checks='{"structure":"PASS","answer":"PASS","translation":"PASS","source":"SELF_CONTAINED","safety":"PASS","play_value":"PASS","novelty":"PASS"}'::jsonb
  ))
 );
$fn$;
REVOKE ALL ON FUNCTION general_content.question_content_sha256_v1(general_content.questions), general_content.is_current_review_approved_v1(general_content.questions) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;