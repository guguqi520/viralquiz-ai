-- Prepare one immutable inventory of previously signed ordinary Premium
-- questions. PRIVATE STAGING ONLY; never grants payment access or publishes.
-- A full candidate-set check occurs BEFORE any staging table is created.
DO $guard$
DECLARE v_approved integer; v_eligible integer; v_signed integer;
BEGIN
  IF (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM false
     OR (SELECT enabled FROM general_billing.release_control WHERE singleton=true) IS DISTINCT FROM false
  THEN RAISE EXCEPTION 'Release controls must remain OFF while staging'; END IF;
  IF EXISTS (SELECT 1 FROM general_content.questions WHERE is_published=true)
  THEN RAISE EXCEPTION 'Already published questions require reconciliation'; END IF;

  SELECT count(*) INTO v_approved
    FROM general_content.questions
   WHERE audience='general' AND editorial_status='approved';

  SELECT count(*) INTO v_eligible
    FROM general_content.questions q
    JOIN general_content.editorial_signoffs s ON s.question_id=q.question_id
    JOIN general_content.editorial_review_queue_v1 r ON r.question_id=q.question_id
   WHERE q.audience='general' AND q.editorial_status='approved'
     AND q.is_published=false AND q.reviewed_at IS NOT NULL
     AND s.approval_source='authenticated_editor'
     AND s.fact_check='PASS' AND s.translation_check='PASS'
     AND s.answer_check='PASS' AND s.source_check='PASS'
     AND s.play_value_check='PASS'
     AND s.question_snapshot_sha256=r.current_snapshot_sha256
     AND s.question_snapshot_sha256 ~ '^[a-f0-9]{64}$'
     AND r.independent_answer_verified IS TRUE
     AND r.editorial_duplicate_warning IS FALSE
     AND jsonb_array_length(q.options_en)=4
     AND jsonb_array_length(q.options_zh)=4
     AND q.correct_index BETWEEN 0 AND 3
     AND jsonb_array_length(q.source_urls)>=1
     AND jsonb_array_length(q.hints_en)>=3
     AND jsonb_array_length(q.hints_zh)>=3;

  SELECT count(*) INTO v_signed FROM general_content.editorial_signoffs;
  IF v_approved < 1000 OR v_eligible <> v_approved OR v_signed <> v_approved
  THEN RAISE EXCEPTION 'Approved and independently checked snapshots do not match'; END IF;
  IF EXISTS (
    SELECT 1 FROM general_content.questions q
    WHERE q.audience='general' AND q.editorial_status='approved'
    GROUP BY lower(btrim(q.question_en))
    HAVING count(*)>1
  ) OR EXISTS (
    SELECT 1 FROM general_content.questions q
    WHERE q.audience='general' AND q.editorial_status='approved'
    GROUP BY lower(btrim(q.question_zh))
    HAVING count(*)>1
  ) THEN RAISE EXCEPTION 'Approved bank contains duplicate question text'; END IF;
END
$guard$;

CREATE TABLE general_content.premium_release_staging_v1 (
  question_id text PRIMARY KEY REFERENCES general_content.questions(question_id) ON DELETE RESTRICT,
  snapshot_sha256 text NOT NULL CHECK (snapshot_sha256 ~ '^[a-f0-9]{64}$'),
  reviewer_auth_user_id uuid NOT NULL,
  signed_at timestamptz NOT NULL,
  batch_key text NOT NULL DEFAULT 'signed_ordinary_premium_20261210_v1',
  stage_state text NOT NULL DEFAULT 'private_pending_live_verification'
    CHECK (stage_state='private_pending_live_verification'),
  staged_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
ALTER TABLE general_content.premium_release_staging_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_content.premium_release_staging_v1 FORCE ROW LEVEL SECURITY;
REVOKE ALL ON general_content.premium_release_staging_v1
  FROM PUBLIC, anon, authenticated, service_role;

-- Reuse existing authenticated human signoffs verbatim; DO NOT forge approvals.
INSERT INTO general_content.premium_release_staging_v1
  (question_id, snapshot_sha256, reviewer_auth_user_id, signed_at)
SELECT q.question_id, s.question_snapshot_sha256, s.reviewer_auth_user_id, s.approved_at
FROM general_content.questions q
JOIN general_content.editorial_signoffs s ON s.question_id=q.question_id
JOIN general_content.editorial_review_queue_v1 r ON r.question_id=q.question_id
WHERE q.audience='general' AND q.editorial_status='approved'
  AND q.is_published=false AND q.reviewed_at IS NOT NULL
  AND s.approval_source='authenticated_editor'
  AND s.fact_check='PASS' AND s.translation_check='PASS'
  AND s.answer_check='PASS' AND s.source_check='PASS'
  AND s.play_value_check='PASS'
  AND s.question_snapshot_sha256=r.current_snapshot_sha256
  AND s.question_snapshot_sha256 ~ '^[a-f0-9]{64}$'
  AND r.independent_answer_verified IS TRUE
  AND r.editorial_duplicate_warning IS FALSE
  AND jsonb_array_length(q.options_en)=4
  AND jsonb_array_length(q.options_zh)=4
  AND q.correct_index BETWEEN 0 AND 3
  AND jsonb_array_length(q.source_urls)>=1
  AND jsonb_array_length(q.hints_en)>=3
  AND jsonb_array_length(q.hints_zh)>=3;

DO $verify$
DECLARE v_staged integer; v_approved integer;
BEGIN
 SELECT count(*) INTO v_staged FROM general_content.premium_release_staging_v1;
 SELECT count(*) INTO v_approved FROM general_content.questions
  WHERE audience='general' AND editorial_status='approved';
 IF v_staged <> v_approved OR v_staged < 1000
 THEN RAISE EXCEPTION 'Staged snapshot is incomplete'; END IF;
END
$verify$;

COMMENT ON TABLE general_content.premium_release_staging_v1 IS
 'Private signed content snapshots for pending verified Premium release. No questions, answers, billing entitlements, publication state or live activation stored here.';
