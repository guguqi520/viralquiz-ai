-- Read only. No user, account, order, credential or purchase token is returned.
WITH r AS (
 SELECT * FROM google_play_billing.release_policy WHERE singleton
), t AS (
 SELECT * FROM google_play_billing.test_access_policy WHERE singleton
), state AS (
 SELECT jsonb_build_object('release',to_jsonb(r),'test_policy',to_jsonb(t),
  'test_accounts',COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.user_id)
   FROM google_play_billing.test_accounts a),'[]'::jsonb),
  'prior_run_accounts',COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.user_id)
   FROM google_play_billing.test_access_accounts a WHERE a.run_id=t.run_id),'[]'::jsonb)) AS body
 FROM r CROSS JOIN t
)
SELECT jsonb_build_object(
 'observed_at',clock_timestamp(),
 'state_sha256',encode(extensions.digest(convert_to(state.body::text,'UTF8'),'sha256'),'hex'),
 'historical_test_accounts',(SELECT count(*) FROM google_play_billing.test_accounts),
 'prior_run_accounts',(SELECT count(*) FROM google_play_billing.test_access_accounts a WHERE a.run_id=t.run_id),
 'production_enabled',r.enabled,'test_intake_enabled',r.test_enabled,
 'test_access_enabled',t.enabled,'worker_enabled',r.worker_enabled,
 'billing_tests_passed',r.billing_tests_passed,'device_tests_passed',r.device_tests_passed,
 'reconciliation_ready',r.reconciliation_ready,
 'release_evidence_recorded',r.release_evidence_sha256 IS NOT NULL,
 'previous_window_expired',t.expires_at<=clock_timestamp(),
 'catalog_sha256',r.catalog_sha256,
 'catalog_ready',google_play_billing.catalog_ready_v1(),
 'maintenance_ready',google_play_billing.maintenance_ready_v1(),
 'sole_account_eligible',EXISTS(SELECT 1 FROM google_play_billing.test_accounts a
  JOIN auth.users u ON u.id=a.user_id
  WHERE (SELECT count(*) FROM google_play_billing.test_accounts)=1
   AND u.email_confirmed_at IS NOT NULL AND u.is_anonymous IS FALSE AND u.deleted_at IS NULL
   AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())),
 'shared_member_count',(SELECT count(*) FROM google_play_billing.test_accounts a
  WHERE general_billing.live_general_entitlement_check_v1(a.user_id))
) AS preflight
FROM r CROSS JOIN t CROSS JOIN state;
