-- OPERATOR ROLLBACK ONLY, NOT AUTOMATICALLY EXECUTED.
-- Revert the exact previously staged private batch only while both
-- independent public access gates are OFF. Does not change signatures or keys.
DO $rollback$
DECLARE before_count int;after_count int;
BEGIN
 IF current_user<>'postgres' THEN
  RAISE EXCEPTION 'Database owner only' USING ERRCODE='42501';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(867541,20261210);
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true)
     IS DISTINCT FROM false OR
    (SELECT enabled FROM general_billing.release_control WHERE singleton=true)
     IS DISTINCT FROM false THEN
   RAISE EXCEPTION 'Must close both release gates before rollback';
 END IF;
 SELECT count(*) INTO before_count FROM general_content.premium_release_staging_v1;
 IF before_count<1000 OR
    (SELECT count(*) FROM general_content.questions q
       JOIN general_content.premium_release_staging_v1 st USING(question_id)
       WHERE q.is_published IS TRUE)<>before_count
 THEN RAISE EXCEPTION 'Prepared batch identity mismatch'; END IF;
 UPDATE general_content.questions q
 SET is_published=false,published_at=NULL
 FROM general_content.premium_release_staging_v1 st
 WHERE q.question_id=st.question_id AND q.audience='general'
  AND q.editorial_status='approved' AND q.is_published=true
  AND st.snapshot_sha256=general_content.question_content_sha256_v1(q);
 GET DIAGNOSTICS after_count=ROW_COUNT;
 IF after_count<>before_count THEN RAISE EXCEPTION 'Private rollback count mismatch';END IF;
END $rollback$;
