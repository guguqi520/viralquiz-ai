-- ViralQuiz Premium private AI drafts: separate, review-only staging table.
-- INSTALLATION ONLY. Does NOT invoke OpenAI, copy rows to paid questions,
-- alter memberships, or release private course material.
BEGIN;
DO $guard$
BEGIN
 IF current_user <> 'postgres' THEN
   RAISE EXCEPTION 'Trusted Sydney DB owner required';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM premium_private.release_control
                WHERE singleton=true AND enabled=false) THEN
   RAISE EXCEPTION 'Private course release must be OFF';
 END IF;
END;
$guard$;

CREATE TABLE IF NOT EXISTS premium_private.question_drafts (
  id uuid PRIMARY KEY,
  batch_id uuid NOT NULL,
  module_id uuid NOT NULL REFERENCES premium_private.modules(id),
  question_data jsonb NOT NULL,
  review_state text NOT NULL DEFAULT 'pending_review'
    CHECK (review_state IN ('pending_review','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  CHECK (jsonb_typeof(question_data)='object'),
  CHECK ((review_state='pending_review' AND reviewed_at IS NULL)
      OR (review_state IN ('approved','rejected') AND reviewed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS question_drafts_batch_review_idx
 ON premium_private.question_drafts(batch_id,review_state,created_at);
ALTER TABLE premium_private.question_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE premium_private.question_drafts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON premium_private.question_drafts
 FROM PUBLIC,anon,authenticated,service_role,vq_stripe_test_worker;
-- No public RPC, policy or membership grants. Admin-only review.
COMMIT;

SELECT
 (SELECT count(*) FROM premium_private.question_drafts) AS draft_count,
 (SELECT enabled FROM premium_private.release_control WHERE singleton=true)
  AS course_release_enabled,
 pg_catalog.has_table_privilege('authenticated',
  'premium_private.question_drafts','SELECT') AS member_can_read_drafts,
 pg_catalog.has_table_privilege('service_role',
  'premium_private.question_drafts','INSERT') AS service_role_can_insert_drafts;
-- Expected 0,false,false,false on initial installation.
