-- PREPARED ONLY. Install after deployment review; this file has not been run
-- against production. It changes no payment, content, advertising or release gate.
-- Permanent ad removal is independent of expiring Premium content access.
BEGIN;
CREATE SCHEMA ad_entitlements;
REVOKE ALL ON SCHEMA ad_entitlements FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE ad_entitlements.permanent_sources (
 provider text NOT NULL CHECK(provider IN ('google_play','stripe')),
 environment text NOT NULL CHECK(environment IN ('production','test')),
 source_id text NOT NULL,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 plan text NOT NULL CHECK(plan IN ('monthly','annual','remove_ads')),
 token_hash text,
 customer_id text,
 subscription_id text,
 charge_id text,
 evidence_reference text NOT NULL,
 verified_at timestamptz NOT NULL CHECK(isfinite(verified_at)),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(provider,environment,source_id),
 CHECK((provider='google_play' AND source_id ~ '^GPA\.[A-Za-z0-9.-]{5,128}$'
  AND token_hash IS NOT NULL AND token_hash ~ '^[0-9a-f]{64}$' AND customer_id IS NULL AND subscription_id IS NULL AND charge_id IS NULL)
  OR (provider='stripe' AND source_id ~ '^in_[A-Za-z0-9]+$' AND token_hash IS NULL
   AND customer_id IS NOT NULL AND customer_id ~ '^cus_[A-Za-z0-9]+$'
   AND subscription_id IS NOT NULL AND subscription_id ~ '^sub_[A-Za-z0-9]+$' AND plan<>'remove_ads'))
);
CREATE INDEX ad_permanent_sources_owner ON ad_entitlements.permanent_sources(user_id,environment);
CREATE INDEX google_play_orders_ad_owner ON google_play_billing.orders(owner_id,environment);
CREATE INDEX google_play_history_ad_order ON google_play_billing.receipt_history(token_hash,(evidence->>'orderId'))
 WHERE evidence->>'decision'='verified' AND evidence->>'reason'='paid';
CREATE INDEX stripe_live_ad_period_owner ON general_billing.live_membership_periods(user_id,stripe_invoice_id) WHERE payment_verified;
CREATE INDEX stripe_live_ad_paid_event ON general_billing.live_webhook_receipts(provider_object_id,subject_user_id)
 WHERE event_type='invoice.paid' AND processing_state='verified' AND verified_livemode;
CREATE INDEX stripe_test_ad_invoice_owner ON general_billing.test_subscription_invoice_receipts(user_id);

-- The standalone product is prepared but has no invented store option/seal.
-- Its purchase switches remain false until separate store and lifecycle review.
CREATE TABLE ad_entitlements.remove_ads_policy (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 product_id text NOT NULL DEFAULT 'general_remove_ads_google' CHECK(product_id='general_remove_ads_google'),
 purchase_option_id text CHECK(purchase_option_id ~ '^[a-z][a-z0-9-]{0,62}$'),
 catalog_sha256 text CHECK(catalog_sha256 ~ '^[0-9a-f]{64}$'),
 reviewed_at timestamptz CHECK(isfinite(reviewed_at)),
 production_enabled boolean NOT NULL DEFAULT false,
 test_enabled boolean NOT NULL DEFAULT false,
 CHECK(NOT (production_enabled OR test_enabled) OR
  (purchase_option_id IS NOT NULL AND catalog_sha256 IS NOT NULL AND reviewed_at IS NOT NULL))
);
INSERT INTO ad_entitlements.remove_ads_policy(singleton) VALUES(true);

CREATE TABLE ad_entitlements.remove_ads_purchases (
 token_hash text PRIMARY KEY CHECK(token_hash ~ '^[0-9a-f]{64}$'),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 environment text NOT NULL CHECK(environment IN ('production','test')),
 account_binding text NOT NULL CHECK(account_binding ~ '^[0-9a-f]{64}$'),
 order_id text UNIQUE CHECK(order_id ~ '^GPA\.[A-Za-z0-9.-]{5,128}$'),
 status text NOT NULL DEFAULT 'unverified' CHECK(status IN ('unverified','pending','verified','revoked')),
 purchased_at timestamptz CHECK(isfinite(purchased_at)),
 acknowledged boolean NOT NULL DEFAULT false,
 token_envelope jsonb,
 provider_checked_at timestamptz,
 next_check_at timestamptz,
 lease_id uuid,
 lease_started_at timestamptz,
 lease_until timestamptz,
 last_reason text NOT NULL DEFAULT 'not_verified',
 CHECK(status<>'verified' OR (order_id IS NOT NULL AND purchased_at IS NOT NULL
   AND provider_checked_at IS NOT NULL AND token_envelope IS NOT NULL)),
 CHECK((lease_id IS NULL AND lease_started_at IS NULL AND lease_until IS NULL)
  OR (lease_id IS NOT NULL AND lease_started_at IS NOT NULL AND lease_until>lease_started_at))
);
CREATE INDEX ad_remove_purchases_due ON ad_entitlements.remove_ads_purchases(next_check_at)
 WHERE next_check_at IS NOT NULL;
CREATE TABLE ad_entitlements.remove_ads_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 token_hash text NOT NULL REFERENCES ad_entitlements.remove_ads_purchases(token_hash) ON DELETE CASCADE,
 evidence jsonb NOT NULL CHECK(jsonb_typeof(evidence)='object' AND NOT evidence ? 'tokenEnvelope'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- Explicit revocations verified by the authenticated worker, distinct from
-- natural expiry, cancellation of renewal and a billing retry/hold.
CREATE TABLE ad_entitlements.google_revocations (
 order_id text PRIMARY KEY CHECK(order_id ~ '^GPA\.[A-Za-z0-9.-]{5,128}$'),
 token_hash text NOT NULL CHECK(token_hash ~ '^[0-9a-f]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE ad_entitlements.permanent_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE ad_entitlements.permanent_sources FORCE ROW LEVEL SECURITY;
ALTER TABLE ad_entitlements.remove_ads_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE ad_entitlements.remove_ads_policy FORCE ROW LEVEL SECURITY;
ALTER TABLE ad_entitlements.remove_ads_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE ad_entitlements.remove_ads_purchases FORCE ROW LEVEL SECURITY;
ALTER TABLE ad_entitlements.remove_ads_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE ad_entitlements.remove_ads_history FORCE ROW LEVEL SECURITY;
ALTER TABLE ad_entitlements.google_revocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ad_entitlements.google_revocations FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA ad_entitlements FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA ad_entitlements FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION ad_entitlements.remove_ads_catalog_v1()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT CASE WHEN purchase_option_id IS NOT NULL AND reviewed_at IS NOT NULL
  AND reviewed_at<=statement_timestamp()
  AND catalog_sha256=encode(extensions.digest(convert_to(jsonb_build_object(
    'productId',product_id,'purchaseOptionId',purchase_option_id)::text,'UTF8'),'sha256'),'hex')
 THEN jsonb_build_object('productId',product_id,'purchaseOptionId',purchase_option_id) END
 FROM ad_entitlements.remove_ads_policy WHERE singleton
$fn$;

-- Idempotent backfill from authoritative payment evidence. No email, grant,
-- reviewer flag, client plan name, present membership or expiry invents a source.
-- Existing immutable paid evidence is retained after natural membership expiry.
CREATE FUNCTION ad_entitlements.refresh_sources_v1(p_user_id uuid,p_environment text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
BEGIN
 IF p_user_id IS NULL OR p_environment NOT IN ('production','test') THEN RETURN; END IF;
 INSERT INTO ad_entitlements.permanent_sources(provider,environment,source_id,user_id,plan,token_hash,evidence_reference,verified_at)
 SELECT DISTINCT ON(o.order_id) 'google_play',o.environment,o.order_id,o.owner_id,
  CASE p.product_id WHEN 'general_premium_monthly_google' THEN 'monthly' ELSE 'annual' END,
  p.token_hash,'google_receipt:'||h.id::text,h.recorded_at
 FROM google_play_billing.orders o
 JOIN google_play_billing.purchases p ON p.token_hash=o.token_hash AND p.owner_id=o.owner_id AND p.environment=o.environment
 JOIN google_play_billing.account_bindings b ON b.account_binding=p.account_binding AND b.owner_id=o.owner_id
 JOIN google_play_billing.receipt_history h ON h.token_hash=p.token_hash
 WHERE o.owner_id=p_user_id AND o.environment=p_environment
  AND p.product_id IN ('general_premium_monthly_google','general_premium_annual_google')
  AND google_play_billing.envelope_valid_v1(p.token_envelope)
  AND h.evidence->>'decision'='verified' AND h.evidence->>'reason'='paid'
  AND h.evidence->>'orderId'=o.order_id AND h.evidence->>'environment'=o.environment
  AND h.evidence->>'productId'=p.product_id AND h.evidence->>'accountBinding'=p.account_binding
  AND NOT EXISTS(SELECT 1 FROM ad_entitlements.permanent_sources s WHERE s.provider='google_play'
   AND s.environment=o.environment AND s.source_id=o.order_id)
  -- Google acknowledgement is token-level; the positive exact-order snapshot
  -- independently proves payment. A later acknowledged renewal is not itself
  -- payment evidence for an order without that historical positive snapshot.
  AND (h.evidence->>'acknowledged'='true' OR p.acknowledged)
 ORDER BY o.order_id,h.id
 ON CONFLICT(provider,environment,source_id) DO NOTHING;

 INSERT INTO ad_entitlements.permanent_sources(provider,environment,source_id,user_id,plan,token_hash,evidence_reference,verified_at)
 SELECT 'google_play',p.environment,p.order_id,p.user_id,'remove_ads',p.token_hash,
  'google_remove_ads:'||p.order_id,p.provider_checked_at
 FROM ad_entitlements.remove_ads_purchases p
 WHERE p.user_id=p_user_id AND p.environment=p_environment AND p.status='verified' AND p.acknowledged
  AND google_play_billing.envelope_valid_v1(p.token_envelope)
 ON CONFLICT(provider,environment,source_id) DO NOTHING;

 IF p_environment='production' THEN
  INSERT INTO ad_entitlements.permanent_sources(provider,environment,source_id,user_id,plan,
   customer_id,subscription_id,evidence_reference,verified_at)
  SELECT DISTINCT ON(p.stripe_invoice_id) 'stripe','production',p.stripe_invoice_id,p.user_id,
   CASE p.plan_id WHEN 'general_premium_monthly' THEN 'monthly' ELSE 'annual' END,
   p.stripe_customer_id,p.stripe_subscription_id,'stripe_attestation:'||a.stripe_event_id,e.recorded_at
  FROM general_billing.live_membership_periods p
  JOIN general_billing.live_customer_bindings b ON b.user_id=p.user_id
   AND b.stripe_customer_id=p.stripe_customer_id AND b.stripe_account_id='acct_1Ujciy6Y3OnFo1tH' AND b.provider_verified
  JOIN general_billing.live_checkout_reservations r ON r.user_id=p.user_id AND r.stripe_customer_id=p.stripe_customer_id
   AND r.stripe_subscription_id=p.stripe_subscription_id AND r.plan_id=p.plan_id AND r.customer_charge_authorized
  JOIN general_billing.live_webhook_receipts e ON e.provider_object_id=p.stripe_invoice_id AND e.subject_user_id=p.user_id
   AND e.verified_livemode AND e.event_type='invoice.paid' AND e.processing_state='verified'
  JOIN general_billing.live_fulfillment_attestations a ON a.stripe_event_id=e.stripe_event_id
   AND a.kind='paid' AND a.user_id=p.user_id AND a.stripe_customer_id=p.stripe_customer_id
   AND a.stripe_invoice_id=p.stripe_invoice_id AND a.evidence_sha256=e.evidence_sha256
  WHERE p.user_id=p_user_id AND p.payment_verified AND NOT p.adult_access AND NOT r.adult_access
   AND p.plan_id IN ('general_premium_monthly','general_premium_annual')
   AND p.stripe_invoice_id IS NOT NULL AND p.period_start<=statement_timestamp()
   AND NOT EXISTS(SELECT 1 FROM ad_entitlements.permanent_sources s WHERE s.provider='stripe'
    AND s.environment='production' AND s.source_id=p.stripe_invoice_id)
  ORDER BY p.stripe_invoice_id,e.recorded_at
  ON CONFLICT(provider,environment,source_id) DO NOTHING;
 ELSE
  INSERT INTO ad_entitlements.permanent_sources(provider,environment,source_id,user_id,plan,
   customer_id,subscription_id,charge_id,evidence_reference,verified_at)
  SELECT 'stripe','test',i.invoice_id,i.user_id,
   CASE i.plan_id WHEN 'general_premium_monthly' THEN 'monthly' ELSE 'annual' END,
   i.stripe_customer_id,i.stripe_subscription_id,i.stripe_charge_id,'stripe_test_invoice:'||i.event_id,i.recorded_at
  FROM general_billing.test_subscription_invoice_receipts i
  JOIN general_billing.test_customer_bindings b ON b.user_id=i.user_id AND b.stripe_customer_id=i.stripe_customer_id
   AND b.stripe_account_id=i.stripe_account_id AND NOT b.livemode
   AND b.verified_source='stripe_test_api_independent_lookup'
  WHERE i.user_id=p_user_id AND NOT i.livemode AND i.amount_minor>0
   AND i.plan_id IN ('general_premium_monthly','general_premium_annual') AND i.period_starts_at<=statement_timestamp()
  ON CONFLICT(provider,environment,source_id) DO NOTHING;
 END IF;
END $fn$;

CREATE FUNCTION ad_entitlements.source_revoked_v1(s ad_entitlements.permanent_sources)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT CASE WHEN s.provider='google_play' THEN
  EXISTS(SELECT 1 FROM google_play_billing.order_fences f WHERE f.order_id=s.source_id)
  OR EXISTS(SELECT 1 FROM ad_entitlements.google_revocations r WHERE r.order_id=s.source_id)
  OR EXISTS(SELECT 1 FROM ad_entitlements.remove_ads_purchases p WHERE p.token_hash=s.token_hash AND p.status='revoked')
 WHEN s.environment='production' THEN EXISTS(
  SELECT 1 FROM general_billing.live_membership_suppressions n
  WHERE n.user_id=s.user_id AND n.stripe_customer_id=s.customer_id
   AND n.suppression_reason NOT IN ('cancellation','failed_renewal')
   AND (n.stripe_invoice_id=s.source_id OR n.stripe_subscription_id=s.subscription_id))
 ELSE EXISTS(SELECT 1 FROM general_billing.test_membership_suppressions n
  WHERE NOT n.livemode AND n.user_id=s.user_id AND n.stripe_customer_id=s.customer_id
   AND n.source_type IN ('charge_refunded','charge_disputed') AND n.source_object_id=s.charge_id)
 END
$fn$;

CREATE FUNCTION public.vq_ad_entitlement_v1(p_user_id uuid,p_test_mode_enabled boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE mode text; source_plan text; active_member boolean; pass_end timestamptz; checked timestamptz:=clock_timestamp();
BEGIN
 IF auth.uid() IS NOT NULL OR p_user_id IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users u
  WHERE u.id=p_user_id AND NOT coalesce(u.is_anonymous,false) AND u.email_confirmed_at IS NOT NULL
   AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp()))
 THEN RETURN jsonb_build_object('ok',false,'verified',false,'reason','verified_account_required'); END IF;
 mode:=CASE WHEN p_test_mode_enabled AND google_play_billing.test_purchase_ready_v1(p_user_id) THEN 'test' ELSE 'production' END;
 PERFORM ad_entitlements.refresh_sources_v1(p_user_id,mode);
 SELECT s.plan INTO source_plan FROM ad_entitlements.permanent_sources s
 WHERE s.user_id=p_user_id AND s.environment=mode AND NOT ad_entitlements.source_revoked_v1(s)
 ORDER BY CASE s.plan WHEN 'remove_ads' THEN 0 WHEN 'annual' THEN 1 ELSE 2 END,s.recorded_at LIMIT 1;
 active_member:=CASE WHEN mode='test' THEN google_play_billing.test_entitlement_check_v1(p_user_id)
  ELSE google_play_billing.entitlement_check_v1(p_user_id) OR general_billing.live_stripe_general_entitlement_check_v1(p_user_id) END
  OR general_billing.play_reviewer_entitlement_check_v1(p_user_id);
 IF source_plan IS NOT NULL THEN
  RETURN jsonb_build_object('ok',true,'verified',true,'isAdFree',true,'activeMembership',active_member,
   'reason',CASE source_plan WHEN 'remove_ads' THEN 'permanent_purchase' ELSE 'permanent_'||source_plan END,
   'expiresAt',NULL,'environment',mode,'checkedAt',checked);
 END IF;
 IF active_member THEN
  SELECT max(x.period_end) INTO pass_end FROM (
   SELECT p.period_end FROM google_play_billing.purchases p
   WHERE p.owner_id=p_user_id AND p.environment=mode AND p.product_id='general_pass_3d_google'
    AND p.status='verified' AND p.acknowledged AND p.period_start<=statement_timestamp() AND p.period_end>statement_timestamp()
    AND NOT EXISTS(SELECT 1 FROM google_play_billing.order_fences f WHERE f.order_id=p.order_id)
   UNION ALL
   SELECT p.period_end FROM general_billing.live_membership_periods p
   WHERE mode='production' AND p.user_id=p_user_id AND p.plan_id='general_pass_3d' AND p.payment_verified AND p.access_eligible
    AND p.period_start<=statement_timestamp() AND p.period_end>statement_timestamp()
    AND general_billing.live_stripe_general_entitlement_check_v1(p_user_id)
  ) x;
  RETURN jsonb_build_object('ok',true,'verified',true,'isAdFree',true,'activeMembership',true,
   'reason',CASE WHEN pass_end IS NOT NULL THEN 'three_day' ELSE 'active_membership' END,
   'expiresAt',pass_end,'environment',mode,'checkedAt',checked);
 END IF;
 -- Closing test checkout does not prove that an already admitted test pass is
 -- free. Preserve an unknown ad decision only in the server-enabled test mode,
 -- with an independent historical approval covering the original purchase.
 -- This grants neither test content access nor production ad-removal rights.
 -- A stale provider observation is still uncertainty, never proof of expiry.
 IF p_test_mode_enabled AND mode='production' AND EXISTS(
  SELECT 1 FROM google_play_billing.purchases p
  WHERE p.owner_id=p_user_id AND p.environment='test' AND p.product_id='general_pass_3d_google'
   AND p.status='verified' AND p.acknowledged AND p.replaced_by_token_hash IS NULL
   AND p.period_start<=statement_timestamp() AND p.period_end>statement_timestamp()
   AND p.period_end-p.period_start=interval '72 hours'
   AND google_play_billing.bound_test_receipt_v1(p_user_id,p.token_hash,p.product_id,p.account_binding)
   AND EXISTS(SELECT 1 FROM google_play_billing.test_access_accounts a
    WHERE a.user_id=p_user_id AND a.revoked_at IS NULL
     AND a.approved_at<=p.period_start AND a.expires_at>p.period_start)
   AND EXISTS(SELECT 1 FROM google_play_billing.receipt_history h WHERE h.token_hash=p.token_hash
    AND h.evidence->>'decision'='verified' AND h.evidence->>'reason'='paid'
    AND h.evidence->>'orderId'=p.order_id AND h.evidence->>'environment'='test'
    AND h.evidence->>'productId'=p.product_id AND h.evidence->>'accountBinding'=p.account_binding)
   AND NOT EXISTS(SELECT 1 FROM google_play_billing.order_fences f WHERE f.order_id=p.order_id)
   AND NOT EXISTS(SELECT 1 FROM ad_entitlements.google_revocations r WHERE r.order_id=p.order_id)
   AND NOT EXISTS(SELECT 1 FROM google_play_billing.token_fences f WHERE f.token_hash=p.token_hash)
 ) THEN
  RETURN jsonb_build_object('ok',false,'verified',false,'reason','entitlement_unavailable',
   'environment','test','checkedAt',checked);
 END IF;
 -- An unhealthy refund/receipt worker is unknown, never affirmative evidence
 -- that an account is free. Clients keep ads and promotion hidden in this case.
 IF NOT google_play_billing.maintenance_ready_v1()
  OR EXISTS(SELECT 1 FROM google_play_billing.purchases p WHERE p.owner_id=p_user_id AND p.environment=mode
   AND p.product_id='general_pass_3d_google' AND p.status='verified' AND p.acknowledged
   AND p.period_start<=statement_timestamp() AND p.period_end>statement_timestamp()
   AND NOT EXISTS(SELECT 1 FROM google_play_billing.order_fences f WHERE f.order_id=p.order_id))
  OR EXISTS(SELECT 1 FROM general_billing.live_membership_periods p WHERE mode='production' AND p.user_id=p_user_id
   AND p.plan_id='general_pass_3d' AND p.payment_verified AND p.period_start<=statement_timestamp() AND p.period_end>statement_timestamp())
 THEN
  RETURN jsonb_build_object('ok',false,'verified',false,'reason','entitlement_unavailable','environment',mode,'checkedAt',checked);
 END IF;
 RETURN jsonb_build_object('ok',true,'verified',true,'isAdFree',false,'activeMembership',false,
  'reason','none','expiresAt',NULL,'environment',mode,'checkedAt',checked);
END $fn$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ad_entitlements FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.vq_ad_entitlement_v1(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_ad_entitlement_v1(uuid,boolean) TO service_role;
COMMENT ON SCHEMA ad_entitlements IS 'Prepared independent ad-removal evidence. No Premium-content grants and no advertising or payment activation.';
COMMIT;
