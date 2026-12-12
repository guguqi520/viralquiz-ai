-- Read only. Reuse before checkout, while pending, after purchase, after each
-- Restore/restart and after closure. Device steps must be recorded separately.
-- Outputs no email, user/order ID, purchase token, token hash or envelope.
WITH tester AS (
 SELECT user_id FROM google_play_billing.test_accounts
 WHERE (SELECT count(*) FROM google_play_billing.test_accounts)=1
), r AS (
 SELECT * FROM google_play_billing.release_policy WHERE singleton
), t AS (
 SELECT * FROM google_play_billing.test_access_policy WHERE singleton
)
SELECT jsonb_build_object(
 'observed_at',clock_timestamp(),
 'historical_test_accounts',(SELECT count(*) FROM google_play_billing.test_accounts),
 'window',jsonb_build_object('enabled',t.enabled,'approved_at',t.approved_at,'expires_at',t.expires_at,
  'build_artifact_sha256',t.build_artifact_sha256,
  'approval_current',(SELECT google_play_billing.test_approval_current_v1(user_id) FROM tester),
  'purchase_ready',(SELECT google_play_billing.test_purchase_ready_v1(user_id) FROM tester)),
 'gates',jsonb_build_object('production_enabled',r.enabled,'test_intake_enabled',r.test_enabled,
  'worker_enabled',r.worker_enabled,'billing_tests_passed',r.billing_tests_passed,
  'device_tests_passed',r.device_tests_passed,'reconciliation_ready',r.reconciliation_ready,
  'catalog_sha256',r.catalog_sha256,'catalog_ready',google_play_billing.catalog_ready_v1(),
  'maintenance_ready',google_play_billing.maintenance_ready_v1()),
 'test_membership',(SELECT google_play_billing.test_entitlement_check_v1(user_id) FROM tester),
 'shared_membership',(SELECT general_billing.live_general_entitlement_check_v1(user_id) FROM tester),
 'existing_product_totals',COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.product_id,s.environment)
  FROM (SELECT p.product_id,p.environment,count(*) AS receipts,
    (SELECT count(*) FROM google_play_billing.orders o
     JOIN google_play_billing.purchases q ON q.token_hash=o.token_hash
     WHERE q.owner_id=(SELECT user_id FROM tester) AND q.product_id=p.product_id
      AND q.environment=p.environment) AS orders
   FROM google_play_billing.purchases p WHERE p.owner_id=(SELECT user_id FROM tester)
   GROUP BY p.product_id,p.environment) s),'[]'::jsonb),
 'pass_receipts',COALESCE((SELECT jsonb_agg(jsonb_build_object(
  'environment',p.environment,'status',p.status,'reason',p.last_reason,
  'acknowledged',p.acknowledged,'period_start',p.period_start,'period_end',p.period_end,
  'duration_seconds',extract(epoch FROM p.period_end-p.period_start),
  'period_started_in_this_window',p.period_start>=t.approved_at AND p.period_start<t.expires_at,
  'provider_checked_at',p.provider_checked_at,'check_failures',p.check_failures,
  'orders',(SELECT count(*) FROM google_play_billing.orders o WHERE o.token_hash=p.token_hash),
  'positive_provider_history',(SELECT count(*) FROM google_play_billing.receipt_history h
   WHERE h.token_hash=p.token_hash AND h.evidence->>'decision'='verified'
    AND h.evidence->>'environment'='test' AND h.evidence->>'acknowledged'='true'),
  'exact_order_fence',EXISTS(SELECT 1 FROM google_play_billing.order_fences f WHERE f.order_id=p.order_id),
  'consumption_intent',EXISTS(SELECT 1 FROM google_play_billing.pass_consumptions c WHERE c.token_hash=p.token_hash),
  'consumption_confirmed',EXISTS(SELECT 1 FROM google_play_billing.pass_consumptions c
   WHERE c.token_hash=p.token_hash AND c.confirmed_at IS NOT NULL)
 ) ORDER BY p.period_start,p.token_hash) FROM google_play_billing.purchases p
 WHERE p.owner_id=(SELECT user_id FROM tester) AND p.product_id='general_pass_3d_google'),'[]'::jsonb),
 'notification_backlog',(SELECT count(*) FROM google_play_billing.notifications WHERE status IN ('queued','processing')),
 'notification_manual_review',(SELECT count(*) FROM google_play_billing.notifications WHERE status='manual_review')
) AS acceptance_snapshot
FROM r CROSS JOIN t;
