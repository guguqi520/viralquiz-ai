-- ViralQuiz controlled first-money pilot.
-- Activate ONLY the one-time A$2.99 3-day plan in PRIVATE billing catalog.
-- Keep monthly/annual disabled. Public Checkout still requires verified
-- GoTrue editor + approved consumer terms + service flag + paid webhook proof.
-- All DDL and DML is an atomic PostgreSQL DO statement.
DO $pilot$
DECLARE n integer; n_signed integer; n_other integer;
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'Database owner only' USING ERRCODE='42501';END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(867541,20261210);
 PERFORM 1 FROM general_content.release_control WHERE singleton=true FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Content gate missing';END IF;
 PERFORM 1 FROM general_billing.release_control WHERE singleton=true FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Billing gate missing';END IF;
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true)
    IS DISTINCT FROM true OR
    (SELECT enabled FROM general_billing.release_control WHERE singleton=true)
    IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'Controlled shared eligibility gates not ready';END IF;
 IF (SELECT count(*) FROM general_billing.live_checkout_reservations)<>0
 OR (SELECT count(*) FROM general_billing.live_customer_bindings)<>0
 OR (SELECT count(*) FROM general_billing.live_membership_periods)<>0
 OR (SELECT count(*) FROM general_billing.live_webhook_receipts)<>0
 OR (SELECT count(*) FROM general_billing.live_fulfillment_attestations)<>0
 THEN RAISE EXCEPTION 'Existing customer/payment events require operator reconciliation';END IF;
 SELECT count(*) INTO n FROM general_billing.plan_catalog;
 IF n<>3 OR (SELECT count(*) FROM general_billing.plan_catalog WHERE enabled)<>0 OR
    (SELECT count(*) FROM general_billing.plan_catalog WHERE
       (plan_id='general_pass_3d' AND amount_minor=299 AND currency='AUD'
        AND billing_kind='one_time' AND grants_adult_access=false)
       OR (plan_id='general_premium_monthly' AND amount_minor=999 AND currency='AUD'
        AND billing_kind='recurring' AND grants_adult_access=false)
       OR (plan_id='general_premium_annual' AND amount_minor=7999 AND currency='AUD'
        AND billing_kind='recurring' AND grants_adult_access=false))<>3
 THEN RAISE EXCEPTION 'Unexpected plan catalog or already enabled plan';END IF;
 SELECT count(*) INTO n_signed FROM general_content.questions q
 JOIN general_content.editorial_signoffs s USING(question_id)
 JOIN general_content.premium_release_staging_v1 st USING(question_id)
 WHERE q.is_published IS TRUE AND q.published_at IS NOT NULL
  AND q.editorial_status='approved' AND q.audience='general'
  AND s.question_snapshot_sha256=general_content.question_content_sha256_v1(q)
  AND st.snapshot_sha256=s.question_snapshot_sha256
  AND s.approval_source='authenticated_editor'
  AND s.fact_check='PASS' AND s.translation_check='PASS'
  AND s.answer_check='PASS' AND s.source_check='PASS'
  AND s.play_value_check='PASS';
 IF n_signed<1000 OR n_signed<>(SELECT count(*) FROM general_content.premium_release_staging_v1)
 THEN RAISE EXCEPTION 'Premium signed publication integrity mismatch';END IF;

 -- The old CHECK(false) was installed for the earlier development phase.
 -- Replace it with an even tighter *canary-only* check. It is not possible
 -- to turn on monthly/yearly by accident or through a service role.
 IF (SELECT count(*) FROM pg_catalog.pg_constraint
     WHERE conrelid='general_billing.plan_catalog'::regclass
     AND conname='plan_catalog_enabled_check'
     AND pg_catalog.pg_get_constraintdef(oid)='CHECK ((enabled = false))')<>1
 THEN RAISE EXCEPTION 'Unexpected plan catalog hard constraint';END IF;
 IF pg_catalog.has_table_privilege('anon','general_billing.plan_catalog','UPDATE')
 OR pg_catalog.has_table_privilege('authenticated','general_billing.plan_catalog','UPDATE')
 OR pg_catalog.has_table_privilege('service_role','general_billing.plan_catalog','UPDATE')
 THEN RAISE EXCEPTION 'Untrusted role can change billing plan';END IF;

 EXECUTE 'ALTER TABLE general_billing.plan_catalog DROP CONSTRAINT plan_catalog_enabled_check';
 EXECUTE 'ALTER TABLE general_billing.plan_catalog ADD CONSTRAINT plan_catalog_canary_only_enabled_check CHECK (enabled IS FALSE OR (enabled IS TRUE AND plan_id=''general_pass_3d'' AND amount_minor=299 AND currency=''AUD'' AND billing_kind=''one_time'' AND grants_adult_access IS FALSE))';
 UPDATE general_billing.plan_catalog SET enabled=true
  WHERE plan_id='general_pass_3d' AND enabled=false
    AND amount_minor=299 AND currency='AUD'
    AND billing_kind='one_time' AND grants_adult_access=false;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 OR (SELECT count(*) FROM general_billing.plan_catalog WHERE enabled)<>1
 OR (SELECT count(*) FROM general_billing.plan_catalog WHERE enabled=true AND plan_id='general_pass_3d')<>1
 OR (SELECT count(*) FROM general_billing.live_checkout_reservations)<>0
 OR (SELECT count(*) FROM general_billing.live_membership_periods)<>0
 THEN RAISE EXCEPTION 'Only one-time pilot can be available and no charges can exist';END IF;
 RAISE NOTICE '3-day operator-only Premium pilot catalog prepared; recurring plans remain off';
END $pilot$;
