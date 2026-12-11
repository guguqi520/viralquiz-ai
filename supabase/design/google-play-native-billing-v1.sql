-- REVIEWABLE DESIGN. Apply only after review; this is not a migration record.
-- No catalog, tester, release approval, purchase or entitlement is seeded.
-- Google billing is isolated from Stripe's immutable payment evidence.
BEGIN;
CREATE SCHEMA google_play_billing;
REVOKE ALL ON SCHEMA google_play_billing FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE google_play_billing.release_policy (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false,
 test_enabled boolean NOT NULL DEFAULT false,
 catalog jsonb,
 catalog_sha256 text CHECK(catalog_sha256 ~ '^[0-9a-f]{64}$'),
 catalog_reviewed_at timestamptz,
 release_evidence_sha256 text CHECK(release_evidence_sha256 ~ '^[0-9a-f]{64}$'),
 billing_tests_passed boolean NOT NULL DEFAULT false,
 device_tests_passed boolean NOT NULL DEFAULT false,
 reconciliation_ready boolean NOT NULL DEFAULT false,
 CHECK(NOT enabled OR (catalog_sha256 IS NOT NULL AND catalog_reviewed_at IS NOT NULL
  AND release_evidence_sha256 IS NOT NULL AND billing_tests_passed AND device_tests_passed AND reconciliation_ready))
);
INSERT INTO google_play_billing.release_policy(singleton) VALUES(true);
CREATE TABLE google_play_billing.test_accounts (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 approved_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL CHECK(expires_at>approved_at)
);
CREATE TABLE google_play_billing.verification_rate (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 window_start timestamptz NOT NULL,
 requests integer NOT NULL CHECK(requests BETWEEN 1 AND 10)
);
CREATE TABLE google_play_billing.purchases (
 token_hash text PRIMARY KEY CHECK(token_hash ~ '^[0-9a-f]{64}$'),
 owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
 product_id text CHECK(product_id IN ('general_premium_monthly_google','general_premium_annual_google','general_pass_3d_google')),
 environment text CHECK(environment IN ('production','test')),
 account_binding text CHECK(account_binding ~ '^[0-9a-f]{64}$'),
 order_id text CHECK(order_id ~ '^GPA\.[A-Za-z0-9.-]{5,128}$'),
 status text NOT NULL DEFAULT 'unverified' CHECK(status IN ('unverified','pending','verified','revoked')),
 period_start timestamptz,
 period_end timestamptz,
 auto_renew boolean NOT NULL DEFAULT false,
 acknowledged boolean NOT NULL DEFAULT false,
 provider_checked_at timestamptz,
 replaced_by_token_hash text CHECK(replaced_by_token_hash ~ '^[0-9a-f]{64}$'),
 lease_id uuid,
 lease_user uuid,
 lease_product text,
 lease_started_at timestamptz,
 lease_until timestamptz,
 last_reason text NOT NULL DEFAULT 'not_verified',
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((owner_id IS NULL AND account_binding IS NULL AND environment IS NULL AND product_id IS NULL)
  OR (owner_id IS NOT NULL AND account_binding IS NOT NULL AND environment IS NOT NULL AND product_id IS NOT NULL)),
 CHECK(status<>'verified' OR (owner_id IS NOT NULL AND order_id IS NOT NULL AND period_start IS NOT NULL
  AND period_end IS NOT NULL AND isfinite(period_start) AND isfinite(period_end) AND period_start<period_end AND provider_checked_at IS NOT NULL)),
 CHECK((lease_id IS NULL AND lease_user IS NULL AND lease_product IS NULL AND lease_started_at IS NULL AND lease_until IS NULL)
  OR (lease_id IS NOT NULL AND lease_user IS NOT NULL AND lease_product IS NOT NULL AND lease_started_at IS NOT NULL AND lease_until>lease_started_at))
);
CREATE INDEX google_play_owner_current ON google_play_billing.purchases(owner_id,period_end)
 WHERE status='verified' AND environment='production';
CREATE TABLE google_play_billing.orders (
 order_id text PRIMARY KEY CHECK(order_id ~ '^GPA\.[A-Za-z0-9.-]{5,128}$'),
 token_hash text NOT NULL REFERENCES google_play_billing.purchases(token_hash) ON DELETE CASCADE,
 owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 environment text NOT NULL CHECK(environment IN ('production','test')),
 first_seen_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
-- May precede a positive receipt. No operation below removes these fences.
CREATE TABLE google_play_billing.order_fences (
 order_id text PRIMARY KEY CHECK(order_id ~ '^GPA\.[A-Za-z0-9.-]{5,128}$'),
 token_hash text NOT NULL CHECK(token_hash ~ '^[0-9a-f]{64}$'),
 reason text NOT NULL CHECK(reason IN ('voided_order','provider_refund','chargeback')),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE google_play_billing.release_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.release_policy FORCE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.test_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.test_accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.verification_rate ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.verification_rate FORCE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.purchases FORCE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.orders FORCE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.order_fences ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.order_fences FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA google_play_billing FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION google_play_billing.catalog_ready_v1()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT COALESCE((SELECT catalog_reviewed_at IS NOT NULL AND catalog_sha256 IS NOT NULL
  AND catalog_sha256=encode(extensions.digest(convert_to(catalog::text,'UTF8'),'sha256'),'hex')
  AND CASE WHEN jsonb_typeof(catalog)='object' THEN (SELECT count(*) FROM jsonb_object_keys(catalog))=3 ELSE false END
  AND catalog#>>'{monthly,productId}'='general_premium_monthly_google'
  AND catalog#>>'{annual,productId}'='general_premium_annual_google'
  AND catalog#>>'{three_day,productId}'='general_pass_3d_google'
  AND catalog#>>'{monthly,basePlanId}' ~ '^[a-z][a-z0-9-]{0,62}$'
  AND catalog#>>'{annual,basePlanId}' ~ '^[a-z][a-z0-9-]{0,62}$'
  AND catalog#>>'{three_day,purchaseOptionId}' ~ '^[a-z][a-z0-9-]{0,62}$'
 FROM google_play_billing.release_policy WHERE singleton),false)
$fn$;
CREATE FUNCTION google_play_billing.entitlement_check_v1(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT p_user_id IS NOT NULL
 AND (SELECT enabled FROM general_content.release_control WHERE singleton) IS TRUE
 AND (SELECT enabled FROM general_billing.release_control WHERE singleton) IS TRUE
 AND (SELECT enabled FROM google_play_billing.release_policy WHERE singleton) IS TRUE
 AND google_play_billing.catalog_ready_v1()
 AND EXISTS(SELECT 1 FROM google_play_billing.purchases p WHERE p.owner_id=p_user_id
  AND p.environment='production' AND p.status='verified' AND p.acknowledged
  AND p.replaced_by_token_hash IS NULL
  AND p.period_start<=statement_timestamp() AND p.period_end>statement_timestamp()
  AND p.provider_checked_at>statement_timestamp()-interval '5 minutes'
  AND p.provider_checked_at<=statement_timestamp()+interval '5 seconds'
  AND NOT EXISTS(SELECT 1 FROM google_play_billing.order_fences f WHERE f.order_id=p.order_id))
$fn$;

-- Only the authenticated server handler may call this dispatcher. The client
-- cannot supply user identity to PostgREST or seed catalogs/release evidence.
CREATE FUNCTION public.vq_google_play_billing_v1(
 p_action text,p_user_id uuid,p_token_hash text DEFAULT NULL,p_product_id text DEFAULT NULL,
 p_lease_id uuid DEFAULT NULL,p_receipt jsonb DEFAULT NULL,p_catalog_hash text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE policy google_play_billing.release_policy%ROWTYPE;
 item google_play_billing.purchases%ROWTYPE; previous google_play_billing.purchases%ROWTYPE;
 old_order google_play_billing.orders%ROWTYPE;
 mode text; allowed boolean; attempts integer; lease uuid; decision text; env text;
 observed timestamptz; starts timestamptz; ends timestamptz; oid text; binding text; linked text;
BEGIN
 IF auth.uid() IS NOT NULL OR p_user_id IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=p_user_id)
 THEN RETURN jsonb_build_object('ok',false,'reason','server_only'); END IF;
 SELECT * INTO STRICT policy FROM google_play_billing.release_policy WHERE singleton;
 mode:=CASE WHEN policy.test_enabled AND EXISTS(SELECT 1 FROM google_play_billing.test_accounts
  WHERE user_id=p_user_id AND approved_at<=statement_timestamp() AND expires_at>statement_timestamp()) THEN 'test' ELSE 'production' END;
 allowed:=google_play_billing.catalog_ready_v1() AND CASE WHEN mode='test' THEN policy.test_enabled ELSE policy.enabled END;
 IF p_action='context' THEN
  RETURN jsonb_build_object('ok',true,'mode',mode,'purchasesEnabled',allowed,
   'active',general_billing.live_general_entitlement_check_v1(p_user_id),
   'catalog',CASE WHEN google_play_billing.catalog_ready_v1() THEN policy.catalog ELSE '{}'::jsonb END,
   'catalogHash',CASE WHEN google_play_billing.catalog_ready_v1() THEN policy.catalog_sha256 ELSE NULL END);
 END IF;
 IF p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$'
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_token_fingerprint'); END IF;
 IF p_action='fail' THEN
  UPDATE google_play_billing.purchases SET lease_id=NULL,lease_user=NULL,lease_product=NULL,
   lease_started_at=NULL,lease_until=NULL WHERE token_hash=p_token_hash AND lease_id=p_lease_id AND lease_user=p_user_id;
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF NOT allowed OR p_catalog_hash IS DISTINCT FROM policy.catalog_sha256
 THEN RETURN jsonb_build_object('ok',false,'reason','native_billing_not_ready'); END IF;
 IF p_product_id IS NULL OR p_product_id NOT IN ('general_premium_monthly_google','general_premium_annual_google','general_pass_3d_google')
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_product'); END IF;
 IF p_action='claim' THEN
  INSERT INTO google_play_billing.verification_rate(user_id,window_start,requests)
   VALUES(p_user_id,date_trunc('minute',clock_timestamp()),1)
   ON CONFLICT(user_id) DO UPDATE SET
    window_start=CASE WHEN verification_rate.window_start<date_trunc('minute',clock_timestamp()) THEN date_trunc('minute',clock_timestamp()) ELSE verification_rate.window_start END,
    requests=CASE WHEN verification_rate.window_start<date_trunc('minute',clock_timestamp()) THEN 1 ELSE verification_rate.requests+1 END
   WHERE verification_rate.window_start<date_trunc('minute',clock_timestamp()) OR verification_rate.requests<10
   RETURNING requests INTO attempts;
  IF attempts IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','verification_rate_limited'); END IF;
  INSERT INTO google_play_billing.purchases(token_hash) VALUES(p_token_hash) ON CONFLICT DO NOTHING;
  SELECT * INTO STRICT item FROM google_play_billing.purchases WHERE token_hash=p_token_hash FOR UPDATE;
  IF item.owner_id IS NOT NULL AND (item.owner_id<>p_user_id OR item.product_id<>p_product_id OR item.environment<>mode)
  THEN RETURN jsonb_build_object('ok',false,'reason','purchase_owner_mismatch'); END IF;
  IF item.lease_until>clock_timestamp() THEN RETURN jsonb_build_object('ok',false,'reason','verification_busy'); END IF;
  lease:=gen_random_uuid();
  UPDATE google_play_billing.purchases SET lease_id=lease,lease_user=p_user_id,lease_product=p_product_id,
   lease_started_at=clock_timestamp(),lease_until=clock_timestamp()+interval '60 seconds' WHERE token_hash=p_token_hash;
  RETURN jsonb_build_object('ok',true,'leaseId',lease);
 END IF;
 SELECT * INTO item FROM google_play_billing.purchases WHERE token_hash=p_token_hash FOR UPDATE;
 IF NOT FOUND OR item.lease_id IS DISTINCT FROM p_lease_id OR item.lease_user IS DISTINCT FROM p_user_id
  OR item.lease_product IS DISTINCT FROM p_product_id OR item.lease_until<=clock_timestamp()
 THEN RETURN jsonb_build_object('ok',false,'reason','verification_lease_expired'); END IF;
 IF p_action='acknowledged' THEN
  IF item.owner_id IS DISTINCT FROM p_user_id OR item.status<>'verified' OR item.environment<>mode
   OR item.replaced_by_token_hash IS NOT NULL OR EXISTS(SELECT 1 FROM google_play_billing.order_fences WHERE order_id=item.order_id)
  THEN RETURN jsonb_build_object('ok',false,'reason','receipt_not_eligible'); END IF;
  UPDATE google_play_billing.purchases SET acknowledged=true,lease_id=NULL,lease_user=NULL,lease_product=NULL,
   lease_started_at=NULL,lease_until=NULL,updated_at=clock_timestamp() WHERE token_hash=p_token_hash;
  RETURN jsonb_build_object('ok',true,'active',google_play_billing.entitlement_check_v1(p_user_id));
 END IF;
 IF p_action<>'commit' OR p_receipt IS NULL OR jsonb_typeof(p_receipt)<>'object'
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_action'); END IF;
 decision:=p_receipt->>'decision';env:=p_receipt->>'environment';oid:=p_receipt->>'orderId';binding:=p_receipt->>'accountBinding';linked:=p_receipt->>'linkedTokenHash';
 IF decision IS NULL OR decision NOT IN ('verified','pending','revoked') OR env IS DISTINCT FROM mode
  OR p_receipt->>'productId' IS DISTINCT FROM p_product_id OR binding IS NULL OR binding !~ '^[0-9a-f]{64}$'
  OR coalesce(length(p_receipt->>'reason'),0) NOT BETWEEN 1 AND 100
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_verified_evidence'); END IF;
 BEGIN observed:=(p_receipt->>'observedAt')::timestamptz;
 EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok',false,'reason','invalid_observation'); END;
 IF observed IS NULL OR NOT isfinite(observed) OR observed<item.lease_started_at-interval '1 second' OR observed>clock_timestamp()+interval '5 seconds'
 THEN RETURN jsonb_build_object('ok',false,'reason','stale_provider_evidence'); END IF;
 IF item.owner_id IS NOT NULL AND (item.owner_id<>p_user_id OR item.account_binding<>binding OR item.environment<>env)
 THEN RETURN jsonb_build_object('ok',false,'reason','purchase_owner_mismatch'); END IF;
 IF decision<>'verified' THEN
  IF decision='revoked' AND p_receipt->>'reason'='pass_refunded' THEN
   IF p_product_id<>'general_pass_3d_google' OR oid IS NULL OR oid !~ '^GPA\.[A-Za-z0-9.-]{5,128}$'
   THEN RETURN jsonb_build_object('ok',false,'reason','invalid_refund_evidence'); END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('vq-google-order:'||oid,0));
   IF EXISTS(SELECT 1 FROM google_play_billing.orders WHERE order_id=oid AND token_hash<>p_token_hash)
    OR EXISTS(SELECT 1 FROM google_play_billing.order_fences WHERE order_id=oid AND token_hash<>p_token_hash)
   THEN RETURN jsonb_build_object('ok',false,'reason','refund_order_mismatch'); END IF;
   INSERT INTO google_play_billing.order_fences(order_id,token_hash,reason)
    VALUES(oid,p_token_hash,'provider_refund') ON CONFLICT DO NOTHING;
  END IF;
  UPDATE google_play_billing.purchases SET status=decision,last_reason=p_receipt->>'reason',provider_checked_at=observed,
   lease_id=NULL,lease_user=NULL,lease_product=NULL,lease_started_at=NULL,lease_until=NULL,updated_at=clock_timestamp()
   WHERE token_hash=p_token_hash;
  RETURN jsonb_build_object('ok',true,'active',false);
 END IF;
 BEGIN starts:=(p_receipt->>'periodStart')::timestamptz;ends:=(p_receipt->>'periodEnd')::timestamptz;
 EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok',false,'reason','invalid_period'); END;
 IF starts IS NULL OR ends IS NULL OR NOT isfinite(starts) OR NOT isfinite(ends) OR starts>clock_timestamp()
  OR ends<=clock_timestamp() OR starts>=ends OR oid IS NULL OR oid !~ '^GPA\.[A-Za-z0-9.-]{5,128}$'
  OR jsonb_typeof(p_receipt->'acknowledged') IS DISTINCT FROM 'boolean' OR jsonb_typeof(p_receipt->'autoRenew') IS DISTINCT FROM 'boolean'
  OR (p_product_id='general_pass_3d_google' AND (ends-starts<>interval '72 hours' OR (p_receipt->>'autoRenew')::boolean))
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_paid_period'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('vq-google-order:'||oid,0));
 IF item.replaced_by_token_hash IS NOT NULL OR EXISTS(SELECT 1 FROM google_play_billing.order_fences WHERE order_id=oid)
 THEN RETURN jsonb_build_object('ok',false,'reason','receipt_suppressed'); END IF;
 IF linked IS NOT NULL THEN
  IF linked !~ '^[0-9a-f]{64}$' OR linked=p_token_hash THEN RETURN jsonb_build_object('ok',false,'reason','invalid_linked_token'); END IF;
  SELECT * INTO previous FROM google_play_billing.purchases WHERE token_hash=linked FOR UPDATE;
  IF FOUND AND previous.owner_id IS NOT NULL AND (previous.owner_id<>p_user_id OR previous.environment<>env)
  THEN RETURN jsonb_build_object('ok',false,'reason','linked_purchase_owner_mismatch'); END IF;
  -- A verified replacement invalidates the preceding token; a late replay
  -- of the old purchase cannot create a second membership.
  IF FOUND THEN UPDATE google_play_billing.purchases SET replaced_by_token_hash=p_token_hash,status='revoked',
   last_reason='replaced_purchase',updated_at=clock_timestamp() WHERE token_hash=linked; END IF;
 END IF;
 SELECT * INTO old_order FROM google_play_billing.orders WHERE order_id=oid;
 IF FOUND AND (old_order.token_hash<>p_token_hash OR old_order.owner_id<>p_user_id OR old_order.environment<>env)
 THEN RETURN jsonb_build_object('ok',false,'reason','order_owner_mismatch'); END IF;
 UPDATE google_play_billing.purchases SET owner_id=p_user_id,product_id=p_product_id,environment=env,account_binding=binding,
  order_id=oid,status='verified',period_start=starts,period_end=ends,auto_renew=(p_receipt->>'autoRenew')::boolean,
  acknowledged=(p_receipt->>'acknowledged')::boolean,provider_checked_at=observed,last_reason=p_receipt->>'reason',updated_at=clock_timestamp()
  WHERE token_hash=p_token_hash;
 INSERT INTO google_play_billing.orders(order_id,token_hash,owner_id,environment) VALUES(oid,p_token_hash,p_user_id,env) ON CONFLICT DO NOTHING;
 RETURN jsonb_build_object('ok',true,'active',false,'durablyCommitted',true);
END $fn$;

-- Trusted reconciliation worker only, after an authenticated RTDN message has
-- been resolved through Google's current purchase/voided-order API. Raw RTDN
-- events are never accepted as positive payment evidence. This function is not
-- reachable from the user-facing context/verify handler.
CREATE FUNCTION public.vq_google_play_fence_order_v1(p_order_id text,p_token_hash text,p_reason text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE existing google_play_billing.orders%ROWTYPE; fence google_play_billing.order_fences%ROWTYPE;
BEGIN
 IF auth.uid() IS NOT NULL OR p_order_id IS NULL OR p_order_id !~ '^GPA\.[A-Za-z0-9.-]{5,128}$'
  OR p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' OR p_reason IS NULL
  OR p_reason NOT IN ('voided_order','provider_refund','chargeback') THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('vq-google-order:'||p_order_id,0));
 SELECT * INTO existing FROM google_play_billing.orders WHERE order_id=p_order_id;
 IF FOUND AND existing.token_hash<>p_token_hash THEN RETURN false; END IF;
 INSERT INTO google_play_billing.order_fences(order_id,token_hash,reason) VALUES(p_order_id,p_token_hash,p_reason) ON CONFLICT DO NOTHING;
 SELECT * INTO STRICT fence FROM google_play_billing.order_fences WHERE order_id=p_order_id;
 IF fence.token_hash<>p_token_hash THEN RETURN false; END IF;
 -- The access predicate consults this fence directly. Do not lock a purchase
 -- row here: verification holds its token row before obtaining this order
 -- lock, and reversing that order could deadlock with a notification worker.
 RETURN true;
END $fn$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA google_play_billing FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text),
 public.vq_google_play_fence_order_v1(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text),
 public.vq_google_play_fence_order_v1(text,text,text) TO service_role;

-- Preserve the CURRENT full Stripe predicate byte for byte in a private
-- function before replacing its public-internal entry point. Keeping the old
-- entry point's OID means all existing question/read/answer callers pick up the
-- union. There are no changes to any Stripe table, receipt, attestation or ACL.
DO $preserve$
DECLARE definition text;
BEGIN
 IF to_regprocedure('general_billing.live_stripe_general_entitlement_check_v1(uuid)') IS NOT NULL
 THEN RAISE EXCEPTION 'Stripe predicate preservation already exists; do not apply twice'; END IF;
 definition:=pg_get_functiondef('general_billing.live_general_entitlement_check_v1(uuid)'::regprocedure);
 IF position('CREATE OR REPLACE FUNCTION general_billing.live_general_entitlement_check_v1(' IN definition)<>1
  OR position('general_billing.live_membership_periods' IN definition)=0
  OR position('general_billing.live_membership_suppressions' IN definition)=0
  OR position('general_billing.live_fulfillment_attestations' IN definition)=0
 THEN RAISE EXCEPTION 'Unexpected Stripe predicate; inspect the current authoritative definition'; END IF;
 EXECUTE replace(definition,'CREATE OR REPLACE FUNCTION general_billing.live_general_entitlement_check_v1(',
  'CREATE OR REPLACE FUNCTION general_billing.live_stripe_general_entitlement_check_v1(');
END $preserve$;
REVOKE ALL ON FUNCTION general_billing.live_stripe_general_entitlement_check_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION general_billing.live_general_entitlement_check_v1(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT general_billing.live_stripe_general_entitlement_check_v1(p_user_id)
     OR google_play_billing.entitlement_check_v1(p_user_id)
$fn$;
REVOKE ALL ON FUNCTION general_billing.live_general_entitlement_check_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION general_billing.live_general_entitlement_check_v1(uuid) TO service_role;
COMMENT ON SCHEMA google_play_billing IS 'Private Google Play receipt ownership and five-minute verified access. Starts disabled; no prices, tester accounts, credentials or release evidence are seeded.';
COMMIT;
