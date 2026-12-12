-- Idempotent closure of this exact run; never closes a different/newer run.
-- Keeps receipt maintenance, historical approvals and all global release flags.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='20s';
LOCK TABLE google_play_billing.release_policy,google_play_billing.test_access_policy
 IN SHARE ROW EXCLUSIVE MODE;
DO $close$
DECLARE expected_run constant uuid:='__RUN_ID__'; original_release jsonb;
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'test_window_operator_required'; END IF;
 IF (SELECT run_id FROM google_play_billing.test_access_policy WHERE singleton)
   IS DISTINCT FROM expected_run THEN RAISE EXCEPTION 'test_window_run_changed'; END IF;
 SELECT to_jsonb(r)-'test_enabled' INTO STRICT original_release
 FROM google_play_billing.release_policy r WHERE singleton;
 UPDATE google_play_billing.release_policy SET test_enabled=false WHERE singleton AND test_enabled;
 UPDATE google_play_billing.test_access_policy SET enabled=false WHERE singleton AND enabled;
 IF (SELECT to_jsonb(r)-'test_enabled' FROM google_play_billing.release_policy r WHERE singleton)
   IS DISTINCT FROM original_release
  OR EXISTS(SELECT 1 FROM google_play_billing.test_accounts a
   WHERE google_play_billing.test_approval_current_v1(a.user_id))
 THEN RAISE EXCEPTION 'test_window_close_postcondition_failed'; END IF;
END $close$;
COMMIT;
SELECT jsonb_build_object('test_intake_enabled',r.test_enabled,'test_access_enabled',t.enabled,
 'production_enabled',r.enabled,'worker_enabled',r.worker_enabled,
 'billing_tests_passed',r.billing_tests_passed,'device_tests_passed',r.device_tests_passed,
 'reconciliation_ready',r.reconciliation_ready,'expires_at',t.expires_at) AS closed_window
FROM google_play_billing.release_policy r CROSS JOIN google_play_billing.test_access_policy t
WHERE r.singleton AND t.singleton AND t.run_id='__RUN_ID__'::uuid;
