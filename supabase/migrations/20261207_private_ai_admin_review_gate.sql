-- ViralQuiz AI: administrative AI draft review state update.
-- INSTALL ONLY AS TRUSTED SYDNEY postgres while course release is OFF.
-- This NEVER copies drafts to the published question table or unlocks access.
BEGIN;
DO $guard$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Trusted admin only';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM premium_private.release_control
    WHERE singleton=true AND enabled=false
  ) THEN
    RAISE EXCEPTION 'Course release must remain OFF';
  END IF;
END;
$guard$;

CREATE OR REPLACE FUNCTION premium_private.admin_review_question_draft(
  p_draft_id uuid,
  p_decision text
) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET search_path=''
AS $review$
DECLARE
  v_rows integer;
BEGIN
  IF current_user <> 'postgres' OR session_user <> 'postgres' THEN
    RAISE EXCEPTION 'Only interactive trusted administrator may review drafts'
      USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM premium_private.release_control
    WHERE singleton=true AND enabled=false
  ) THEN
    RAISE EXCEPTION 'Private course release must be OFF'
      USING ERRCODE='42501';
  END IF;
  IF p_draft_id IS NULL OR p_decision NOT IN ('approved','rejected')
     OR p_decision IS NULL THEN
    RAISE EXCEPTION 'Draft ID and explicit review decision required'
      USING ERRCODE='22023';
  END IF;
  UPDATE premium_private.question_drafts
     SET review_state=p_decision, reviewed_at=now()
   WHERE id=p_draft_id AND review_state='pending_review';
  GET DIAGNOSTICS v_rows=ROW_COUNT;
  IF v_rows<>1 THEN
    RAISE EXCEPTION 'Draft missing or already reviewed; no changes'
      USING ERRCODE='22023';
  END IF;
  RETURN 'review_recorded_not_published';
END;
$review$;

REVOKE ALL ON FUNCTION premium_private.admin_review_question_draft(uuid,text)
 FROM PUBLIC,anon,authenticated,service_role,vq_stripe_test_worker;
-- No execute grants. PostgreSQL owner can call from trusted SQL editor.
COMMIT;

SELECT pg_catalog.has_function_privilege(
  'authenticated','premium_private.admin_review_question_draft(uuid,text)',
  'EXECUTE') AS member_can_review,
  pg_catalog.has_function_privilege(
  'service_role','premium_private.admin_review_question_draft(uuid,text)',
  'EXECUTE') AS service_role_can_review,
  (SELECT enabled FROM premium_private.release_control WHERE singleton=true)
    AS course_release_enabled;
-- Expected false,false,false. This installer does NOT review any draft.
