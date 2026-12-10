-- READ-ONLY AFTER ROLLBACK: tests the real installed schema without
-- recording an editor, approving any question or exposing member content.
BEGIN;
DO $verify$
DECLARE q general_content.questions%ROWTYPE;
        digest_now text;
        n integer;
BEGIN
 SELECT * INTO q FROM general_content.questions
  WHERE editorial_status='pending_review' AND is_published=false
  ORDER BY question_id LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'No pending Premium QA fixture'; END IF;
 digest_now := general_content.question_content_sha256_v1(q);
 IF digest_now !~ '^[a-f0-9]{64}$' THEN
   RAISE EXCEPTION 'Full canonical content digest is invalid';
 END IF;

 -- A database client cannot set APPROVED just by editing the row.
 BEGIN
  UPDATE general_content.questions SET
      editorial_status='approved',reviewed_at=clock_timestamp()
  WHERE question_id=q.question_id;
  RAISE EXCEPTION 'Bad: unauthenticated SQL became approved';
 EXCEPTION WHEN OTHERS THEN
   IF SQLERRM NOT LIKE '%exact authenticated editor signoff%' THEN
     RAISE;
   END IF;
 END;

 -- No role is attributed to a fabricated reviewer UUID.
 BEGIN
  PERFORM general_content.record_verified_editorial_approval_v1(
   q.question_id,'00000000-0000-4000-8000-000000000001'::uuid,
   digest_now,
   '{"fact_check":"PASS","translation_check":"PASS","answer_check":"PASS",
     "source_check":"PASS","play_value_check":"PASS"}'::jsonb,
   'Synthetic rollback-only test; not a human editorial approval.'
  );
  RAISE EXCEPTION 'Bad: forged editor became approved';
 EXCEPTION WHEN OTHERS THEN
   IF SQLERRM NOT LIKE '%Trusted authenticated editor role missing%' THEN RAISE; END IF;
 END;
 -- Batch entrypoint must reject empty submissions and forged editor identities.
 BEGIN
  PERFORM general_content.record_verified_editorial_approvals_batch_v1(
   '00000000-0000-4000-8000-000000000001'::uuid,
   '[]'::jsonb
  );
  RAISE EXCEPTION 'Bad: empty batch was accepted';
 EXCEPTION WHEN OTHERS THEN
   IF SQLERRM NOT LIKE '%Batch must contain 1 to 100%' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM general_content.record_verified_editorial_approvals_batch_v1(
   '00000000-0000-4000-8000-000000000001'::uuid,
   jsonb_build_array(jsonb_build_object(
     'question_id',q.question_id,
     'content_sha256',digest_now,
     'checks',jsonb_build_object(
       'fact_check','PASS','translation_check','PASS',
       'answer_check','PASS','source_check','PASS','play_value_check','PASS'
     ),
     'review_notes','Synthetic rollback-only proof, never an actual approval.'
   ))
  );
  RAISE EXCEPTION 'Bad: unsigned batch became approved';
 EXCEPTION WHEN OTHERS THEN
   IF SQLERRM NOT LIKE '%Trusted authenticated editor role missing%' THEN RAISE; END IF;
 END;
 SELECT count(*) INTO n FROM general_content.editorial_signoffs;
 IF n<>0 THEN RAISE EXCEPTION 'Synthetic test unexpectedly persisted editorial signoff'; END IF;
 SELECT count(*) INTO n FROM general_content.questions
 WHERE editorial_status='approved' OR is_published;
 IF n<>0 THEN RAISE EXCEPTION 'Synthetic test unexpectedly approved published questions'; END IF;
END $verify$;
ROLLBACK;
