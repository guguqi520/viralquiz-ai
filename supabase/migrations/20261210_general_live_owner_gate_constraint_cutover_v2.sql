-- Supersedes earlier v1 gate toggle: production hard-locked CHECK(false)
-- constraints must be converted inside a guarded atomic owner-only transaction.
-- ViralQuiz first Live canary PREP: activate ONLY the shared entitlement/content
-- gates, while retaining ZERO saleable plans and ZERO paid customer periods.
-- This is not checkout approval, merchant legal signoff or public charge enablement.
-- Statements inside DO are atomic; any failed assertion rolls back both flags.
DO $prelaunch$
DECLARE n_staged int; n_ok int; n_appr int; n_prepared int;
BEGIN
 IF current_user<>'postgres' THEN
   RAISE EXCEPTION 'Database owner only' USING ERRCODE='42501';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(867541,20261210);
 PERFORM 1 FROM general_content.release_control WHERE singleton=true FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing content gate';END IF;
 PERFORM 1 FROM general_billing.release_control WHERE singleton=true FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing billing gate';END IF;
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true)
    IS DISTINCT FROM false
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton=true)
    IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'Expected locked prelaunch release controls';END IF;
 -- ALL possible means of charging remain disabled. This guard MUST NOT
 -- activate a plan, a Stripe Price, Checkout, Webhook or an external payment.
 IF (SELECT count(*) FROM general_billing.plan_catalog WHERE enabled)<>0
 OR (SELECT count(*) FROM general_billing.live_checkout_reservations)<>0
 OR (SELECT count(*) FROM general_billing.live_customer_bindings)<>0
 OR (SELECT count(*) FROM general_billing.live_membership_periods)<>0
 OR (SELECT count(*) FROM general_billing.live_webhook_receipts)<>0
 OR (SELECT count(*) FROM general_billing.live_fulfillment_attestations)<>0
 THEN RAISE EXCEPTION 'Paid entitlement/canary data must not pre-exist';END IF;

 SELECT count(*),count(*) FILTER(WHERE q.is_published=true AND q.published_at IS NOT NULL)
 INTO n_appr,n_prepared FROM general_content.questions q
 WHERE q.audience='general' AND q.editorial_status='approved';
 SELECT count(*) INTO n_staged FROM general_content.premium_release_staging_v1;
 SELECT count(*) INTO n_ok
 FROM general_content.premium_release_staging_v1 st
 JOIN general_content.questions q USING(question_id)
 JOIN general_content.editorial_signoffs s USING(question_id)
 JOIN general_content.editorial_review_queue_v1 rq USING(question_id)
 WHERE q.audience='general'
   AND q.editorial_status='approved'
   AND q.is_published IS TRUE
   AND q.published_at IS NOT NULL
   AND q.reviewed_at=s.approved_at
   AND s.reviewer_auth_user_id IS NOT NULL
   AND s.approval_source='authenticated_editor'
   AND s.fact_check='PASS' AND s.translation_check='PASS'
   AND s.answer_check='PASS' AND s.source_check='PASS'
   AND s.play_value_check='PASS'
   AND st.snapshot_sha256=general_content.question_content_sha256_v1(q)
   AND st.snapshot_sha256=s.question_snapshot_sha256
   AND st.snapshot_sha256=rq.current_snapshot_sha256
   AND st.reviewer_auth_user_id=s.reviewer_auth_user_id
   AND st.signed_at=s.approved_at
   AND rq.independent_answer_verified=true
   AND rq.editorial_duplicate_warning=false;
 IF n_appr<1000 OR n_appr<>n_prepared OR n_prepared<>n_staged OR n_ok<>n_staged
 THEN RAISE EXCEPTION 'Prepared private signed bank integrity mismatch';END IF;
 IF EXISTS(SELECT 1 FROM general_content.questions WHERE is_published=true AND editorial_status<>'approved')
 THEN RAISE EXCEPTION 'Unsigned content would become eligible';END IF;
 -- Non-privileged browser roles must not be able to call the private reads.
 IF pg_catalog.has_table_privilege('anon','general_content.questions','SELECT')
 OR pg_catalog.has_table_privilege('authenticated','general_content.questions','SELECT')
 OR pg_catalog.has_function_privilege('anon','public.vq_general_premium_question_index_v1(uuid,integer)','EXECUTE')
 OR pg_catalog.has_function_privilege('authenticated','public.vq_general_premium_question_index_v1(uuid,integer)','EXECUTE')
 OR pg_catalog.has_function_privilege('anon','public.vq_general_premium_question_read_v1(uuid,text)','EXECUTE')
 OR pg_catalog.has_function_privilege('authenticated','public.vq_general_premium_question_read_v1(uuid,text)','EXECUTE')
 OR pg_catalog.has_function_privilege('anon','public.vq_general_premium_answer_check_v1(uuid,text,integer)','EXECUTE')
 OR pg_catalog.has_function_privilege('authenticated','public.vq_general_premium_answer_check_v1(uuid,text,integer)','EXECUTE')
 THEN RAISE EXCEPTION 'Browser-role private content exposure risk';END IF;

 -- The previous owner-only safety phase deliberately enforced CHECK(enabled=false)
 -- on both release-control tables, so a direct flag update was rejected and
 -- rolled back. Replace ONLY those two constraints after exact invariants
 -- above are verified, all in the same PostgreSQL statement and transaction.
 IF (SELECT count(*) FROM pg_catalog.pg_constraint
     WHERE conrelid='general_content.release_control'::regclass
       AND conname='release_control_enabled_check'
       AND pg_catalog.pg_get_constraintdef(oid)='CHECK ((enabled = false))')<>1
 OR (SELECT count(*) FROM pg_catalog.pg_constraint
     WHERE conrelid='general_billing.release_control'::regclass
       AND conname='release_control_enabled_check'
       AND pg_catalog.pg_get_constraintdef(oid)='CHECK ((enabled = false))')<>1
 THEN RAISE EXCEPTION 'Unexpected hard-locked release constraints';END IF;
 EXECUTE 'ALTER TABLE general_content.release_control DROP CONSTRAINT release_control_enabled_check';
 EXECUTE 'ALTER TABLE general_billing.release_control DROP CONSTRAINT release_control_enabled_check';
 -- Browser and service roles still have NO UPDATE permission. The only
 -- future operator capable of changing these gates is the database owner.
 UPDATE general_content.release_control SET enabled=true,updated_at=statement_timestamp()
 WHERE singleton=true AND enabled=false;
 IF NOT FOUND THEN RAISE EXCEPTION 'Content flag not changed';END IF;
 UPDATE general_billing.release_control SET enabled=true,updated_at=statement_timestamp()
 WHERE singleton=true AND enabled=false;
 IF NOT FOUND THEN RAISE EXCEPTION 'Billing flag not changed';END IF;
 IF (SELECT count(*) FROM general_billing.plan_catalog WHERE enabled)<>0
 OR (SELECT count(*) FROM general_billing.live_membership_periods)<>0
 THEN RAISE EXCEPTION 'No paid access or saleable plan permitted';END IF;
 RAISE NOTICE 'Only shared Live eligibility gates prepared, % signed private puzzles; no plan sale, no member access',n_ok;
END
$prelaunch$;
