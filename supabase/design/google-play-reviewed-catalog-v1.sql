-- REVIEWABLE ONE-TIME CATALOG INITIALIZATION. Not a payment/API acceptance record.
-- IDs were checked in the actual Play Console on 11 December 2026. Products are
-- ACTIVE for internal testing; all native production/test/worker gates stay OFF.
BEGIN;
DO $catalog_review$
DECLARE prior_policy jsonb; resulting_policy jsonb; changed integer; actual text;
 reviewed_catalog jsonb:='{"monthly":{"productId":"general_premium_monthly_google","basePlanId":"monthly"},"annual":{"productId":"general_premium_annual_google","basePlanId":"annual"},"three_day":{"productId":"general_pass_3d_google","purchaseOptionId":"three-day"}}'::jsonb;
 reviewed_hash text:='e598c4b71c3b2cfeacb0f50e30d3a69f23cdcc96d1521cba4ccf5dce51dc073e';
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'Review the catalog as postgres'; END IF;
 SELECT to_jsonb(p) INTO STRICT prior_policy FROM google_play_billing.release_policy p
  WHERE singleton FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM google_play_billing.release_policy WHERE singleton
  AND NOT enabled AND NOT test_enabled AND NOT worker_enabled
  AND catalog IS NULL AND catalog_sha256 IS NULL AND catalog_reviewed_at IS NULL
  AND release_evidence_sha256 IS NULL AND NOT billing_tests_passed
  AND NOT device_tests_passed AND NOT reconciliation_ready) THEN
  RAISE EXCEPTION 'Catalog or native release state changed; review before initialization';
 END IF;
 IF EXISTS(SELECT 1 FROM google_play_billing.test_accounts)
  OR EXISTS(SELECT 1 FROM google_play_billing.test_access_accounts)
  OR EXISTS(SELECT 1 FROM google_play_billing.purchases)
  OR EXISTS(SELECT 1 FROM google_play_billing.notifications)
  OR NOT EXISTS(SELECT 1 FROM google_play_billing.test_access_policy WHERE singleton
   AND NOT enabled AND run_id IS NULL AND approved_at IS NULL AND expires_at IS NULL
   AND catalog_sha256 IS NULL AND build_artifact_sha256 IS NULL AND approval_evidence_sha256 IS NULL) THEN
  RAISE EXCEPTION 'Native test approvals or receipt state changed; review before initialization';
 END IF;
 SELECT encode(extensions.digest(convert_to(prosrc,'UTF8'),'sha256'),'hex') INTO actual
 FROM pg_proc WHERE oid='google_play_billing.catalog_ready_v1()'::regprocedure;
 IF actual IS DISTINCT FROM '1363f3c0ee283431af00b22096ff50e876251af00d08b8863109be3c62c26bbf'
  OR encode(extensions.digest(convert_to(reviewed_catalog::text,'UTF8'),'sha256'),'hex') IS DISTINCT FROM reviewed_hash THEN
  RAISE EXCEPTION 'Catalog validator or reviewed JSON seal changed';
 END IF;
 UPDATE google_play_billing.release_policy
  SET catalog=reviewed_catalog,catalog_sha256=reviewed_hash,catalog_reviewed_at=clock_timestamp()
  WHERE singleton;
 GET DIAGNOSTICS changed=ROW_COUNT;
 SELECT to_jsonb(p) INTO STRICT resulting_policy FROM google_play_billing.release_policy p WHERE singleton;
 IF changed<>1 OR NOT google_play_billing.catalog_ready_v1()
  OR (resulting_policy-ARRAY['catalog','catalog_sha256','catalog_reviewed_at'])
   IS DISTINCT FROM (prior_policy-ARRAY['catalog','catalog_sha256','catalog_reviewed_at']) THEN
  RAISE EXCEPTION 'Catalog initialization changed more than the reviewed catalog fields';
 END IF;
END $catalog_review$;
COMMIT;
