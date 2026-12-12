-- REVIEWED OPERATION TEMPLATE. Render the four placeholders before execution.
-- Opens only the single historical test account for exactly 90 minutes.
-- Product/count limits are operator checks; these existing DB tables enforce
-- identity, deadline, catalog/build approval and provider-backed test receipts.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='20s';
LOCK TABLE google_play_billing.release_policy,google_play_billing.test_access_policy,
 google_play_billing.test_accounts,google_play_billing.test_access_accounts
 IN SHARE ROW EXCLUSIVE MODE;

DO $open$
DECLARE
 expected_state constant text:='__STATE_SHA256__';
 artifact constant text:='__BUILD_SHA256__';
 approval constant text:='__APPROVAL_SHA256__';
 new_run constant uuid:='__RUN_ID__';
 r google_play_billing.release_policy%ROWTYPE;
 t google_play_billing.test_access_policy%ROWTYPE;
 original_release jsonb; original_history jsonb; actual_state text;
 tester uuid; starts timestamptz; ends timestamptz;
BEGIN
 IF current_user<>'postgres' OR expected_state!~'^[0-9a-f]{64}$'
  OR artifact!~'^[0-9a-f]{64}$' OR approval!~'^[0-9a-f]{64}$'
 THEN RAISE EXCEPTION 'test_window_invalid_operation_input'; END IF;
 SELECT * INTO STRICT r FROM google_play_billing.release_policy WHERE singleton;
 SELECT * INTO STRICT t FROM google_play_billing.test_access_policy WHERE singleton;
 SELECT encode(extensions.digest(convert_to(jsonb_build_object(
  'release',to_jsonb(r),'test_policy',to_jsonb(t),
  'test_accounts',COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.user_id)
   FROM google_play_billing.test_accounts a),'[]'::jsonb),
  'prior_run_accounts',COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.user_id)
   FROM google_play_billing.test_access_accounts a WHERE a.run_id=t.run_id),'[]'::jsonb))::text,'UTF8'),'sha256'),'hex')
 INTO actual_state;
 IF actual_state IS DISTINCT FROM expected_state THEN
  RAISE EXCEPTION 'test_window_preflight_changed'; END IF;
 IF r.enabled OR r.test_enabled OR t.enabled OR NOT r.worker_enabled
  OR t.expires_at IS NULL OR t.expires_at>clock_timestamp()
  OR NOT google_play_billing.catalog_ready_v1() OR NOT google_play_billing.maintenance_ready_v1()
 THEN RAISE EXCEPTION 'test_window_gates_not_ready'; END IF;
 IF (SELECT count(*) FROM google_play_billing.test_accounts)<>1
  OR (SELECT count(*) FROM google_play_billing.test_access_accounts WHERE run_id=t.run_id)<>1
 THEN RAISE EXCEPTION 'test_window_historical_account_ambiguous'; END IF;
 SELECT user_id INTO STRICT tester FROM google_play_billing.test_accounts;
 IF NOT EXISTS(SELECT 1 FROM google_play_billing.test_access_accounts a
  WHERE a.run_id=t.run_id AND a.user_id=tester)
  OR NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=tester AND u.email_confirmed_at IS NOT NULL
   AND u.is_anonymous IS FALSE AND u.deleted_at IS NULL
   AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()))
  OR general_billing.live_general_entitlement_check_v1(tester)
  OR EXISTS(SELECT 1 FROM google_play_billing.test_access_accounts WHERE run_id=new_run)
 THEN RAISE EXCEPTION 'test_window_account_or_run_not_ready'; END IF;
 original_release:=to_jsonb(r)-'test_enabled';
 SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.run_id,a.user_id),'[]'::jsonb)
 INTO original_history FROM google_play_billing.test_access_accounts a;
 -- Readiness helpers use statement_timestamp(); use that same instant so the
 -- new approval is immediately eligible in this statement, without backdating.
 starts:=statement_timestamp(); ends:=starts+interval '90 minutes';
 INSERT INTO google_play_billing.test_access_accounts
  (run_id,user_id,approved_at,expires_at,approval_evidence_sha256,revoked_at)
 VALUES(new_run,tester,starts,ends,approval,NULL);
 UPDATE google_play_billing.test_accounts SET approved_at=starts,expires_at=ends
 WHERE user_id=tester;
 UPDATE google_play_billing.test_access_policy SET enabled=true,run_id=new_run,
  approved_at=starts,expires_at=ends,catalog_sha256=r.catalog_sha256,
  build_artifact_sha256=artifact,approval_evidence_sha256=approval WHERE singleton;
 UPDATE google_play_billing.release_policy SET test_enabled=true WHERE singleton;
 IF (SELECT to_jsonb(p)-'test_enabled' FROM google_play_billing.release_policy p WHERE singleton)
   IS DISTINCT FROM original_release
  OR (SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.run_id,a.user_id),'[]'::jsonb)
   FROM google_play_billing.test_access_accounts a WHERE a.run_id<>new_run)
   IS DISTINCT FROM original_history
  OR NOT google_play_billing.test_approval_current_v1(tester)
  OR NOT google_play_billing.test_purchase_ready_v1(tester)
 THEN RAISE EXCEPTION 'test_window_postcondition_failed'; END IF;
END $open$;
COMMIT;

SELECT jsonb_build_object('opened',enabled,'approved_at',approved_at,'expires_at',expires_at,
 'duration_minutes',extract(epoch FROM expires_at-approved_at)/60,
 'build_artifact_sha256',build_artifact_sha256,
 'production_enabled',(SELECT enabled FROM google_play_billing.release_policy WHERE singleton),
 'worker_enabled',(SELECT worker_enabled FROM google_play_billing.release_policy WHERE singleton)) AS opened_window
FROM google_play_billing.test_access_policy WHERE singleton AND run_id='__RUN_ID__'::uuid;
