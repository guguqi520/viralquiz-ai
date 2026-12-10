-- ViralQuiz one-time preparation of the editor-signed Premium batch for controlled Live cutover.
-- THIS CHANGES ONLY PRIVATE ROW PUBLICATION METADATA, NOT PUBLIC ACCESS.
-- Neither Stripe checkout nor member entitlement nor the two release controls
-- may be enabled by this migration. All public entrypoints continue to deny.
-- On any error, the entire PostgreSQL statement rolls back atomically.
DO $prepare$
DECLARE v_total integer;v_verified integer;v_changed integer;v_batches integer;
BEGIN
 IF current_user <> 'postgres' THEN
  RAISE EXCEPTION 'Database owner only' USING ERRCODE='42501';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(867541,20261210);
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true)
    IS DISTINCT FROM false
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton=true)
    IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'Premium controls must both remain off during private preparation'
      USING ERRCODE='42501';
 END IF;
 LOCK TABLE general_content.questions IN SHARE ROW EXCLUSIVE MODE;
 LOCK TABLE general_content.premium_release_staging_v1 IN SHARE MODE;
 SELECT count(*)::int,count(DISTINCT batch_key)::int
 INTO v_total,v_batches FROM general_content.premium_release_staging_v1;
 IF v_total<1000 OR v_batches<>1 THEN
  RAISE EXCEPTION 'Expected one private signed batch containing at least 1000 questions';
 END IF;
 SELECT count(*)::int INTO v_verified
 FROM general_content.premium_release_staging_v1 st
 JOIN general_content.questions q ON q.question_id=st.question_id
 JOIN general_content.editorial_signoffs s ON s.question_id=q.question_id
 JOIN general_content.editorial_review_queue_v1 rq ON rq.question_id=q.question_id
 WHERE q.audience='general'
   AND q.editorial_status='approved'
   AND q.is_published IS FALSE
   AND q.published_at IS NULL
   AND q.reviewed_at IS NOT NULL
   AND st.stage_state='private_pending_live_verification'
   AND st.snapshot_sha256=general_content.question_content_sha256_v1(q)
   AND st.snapshot_sha256=s.question_snapshot_sha256
   AND st.snapshot_sha256=rq.current_snapshot_sha256
   AND st.reviewer_auth_user_id=s.reviewer_auth_user_id
   AND st.signed_at=s.approved_at
   AND q.reviewed_at=s.approved_at
   AND s.reviewer_auth_user_id IS NOT NULL
   AND s.approval_source='authenticated_editor'
   AND s.fact_check='PASS'
   AND s.translation_check='PASS'
   AND s.answer_check='PASS'
   AND s.source_check='PASS'
   AND s.play_value_check='PASS'
   AND rq.independent_answer_verified IS TRUE
   AND rq.editorial_duplicate_warning IS FALSE;
 IF v_verified<>v_total THEN
  RAISE EXCEPTION 'Private signed batch has % eligible rows out of %',v_verified,v_total;
 END IF;
 IF (SELECT count(*) FROM general_content.questions WHERE editorial_status='approved')<>v_total
 OR EXISTS (SELECT 1 FROM general_content.questions WHERE is_published IS TRUE)
 THEN RAISE EXCEPTION 'Unstaged approval or prior publication found';
 END IF;
 UPDATE general_content.questions q
 SET is_published=true,published_at=pg_catalog.statement_timestamp()
 FROM general_content.premium_release_staging_v1 st
 JOIN general_content.editorial_signoffs s ON s.question_id=st.question_id
 JOIN general_content.editorial_review_queue_v1 rq ON rq.question_id=st.question_id
 WHERE q.question_id=st.question_id
  AND q.is_published IS FALSE AND q.published_at IS NULL
  AND q.audience='general' AND q.editorial_status='approved'
  AND q.reviewed_at=s.approved_at
  AND st.stage_state='private_pending_live_verification'
  AND st.snapshot_sha256=general_content.question_content_sha256_v1(q)
  AND st.snapshot_sha256=s.question_snapshot_sha256
  AND st.snapshot_sha256=rq.current_snapshot_sha256
  AND st.reviewer_auth_user_id=s.reviewer_auth_user_id
  AND st.signed_at=s.approved_at
  AND s.reviewer_auth_user_id IS NOT NULL
  AND s.approval_source='authenticated_editor'
  AND s.fact_check='PASS' AND s.translation_check='PASS'
  AND s.answer_check='PASS' AND s.source_check='PASS'
  AND s.play_value_check='PASS'
  AND rq.independent_answer_verified IS TRUE
  AND rq.editorial_duplicate_warning IS FALSE;
 GET DIAGNOSTICS v_changed=ROW_COUNT;
 IF v_changed<>v_total THEN
  RAISE EXCEPTION 'Private preparation count mismatch: % updated, % expected',v_changed,v_total;
 END IF;
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true)
    IS DISTINCT FROM false
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton=true)
    IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'Release flags drifted during transaction'; END IF;
 RAISE NOTICE 'Prepared % fully signed questions privately; both public release gates remain off',v_changed;
END
$prepare$;
