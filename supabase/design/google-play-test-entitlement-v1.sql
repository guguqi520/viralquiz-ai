-- REVIEWABLE DELTA for the already deployed disabled Google Play foundation.
-- No tester, approval, receipt, catalog, credential or release activation is seeded.
-- Install through a reviewed migration; do not reapply the original foundation.
BEGIN;

DO $guard$
DECLARE actual text;
BEGIN
 SELECT encode(extensions.digest(convert_to(prosrc,'UTF8'),'sha256'),'hex') INTO actual
 FROM pg_proc WHERE oid='general_billing.live_general_entitlement_check_v1(uuid)'::regprocedure;
 IF actual IS DISTINCT FROM 'edca675d61be2220edab2d67f7713432f7be8257512c2ad506b3939be299a226'
 THEN RAISE EXCEPTION 'Shared membership predicate changed; review the delta before applying'; END IF;
 SELECT encode(extensions.digest(convert_to(prosrc,'UTF8'),'sha256'),'hex') INTO actual
 FROM pg_proc WHERE oid='google_play_billing.entitlement_check_v1(uuid)'::regprocedure;
 IF actual IS DISTINCT FROM 'e6bee27e8bb5ebfe2ee8a56b2da1695e1a7cc123244d7ec90b360bf13e33d9bd'
 THEN RAISE EXCEPTION 'Production native predicate changed; review the delta before applying'; END IF;
 SELECT encode(extensions.digest(convert_to(prosrc,'UTF8'),'sha256'),'hex') INTO actual
 FROM pg_proc WHERE oid='public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text)'::regprocedure;
 IF actual IS DISTINCT FROM '4593f772542eaafca8bd493f6b6106d65f55578cd26cdb4e8076e62a43b4387e'
 THEN RAISE EXCEPTION 'Native billing dispatcher changed; review the delta before applying'; END IF;
END $guard$;

CREATE TABLE google_play_billing.test_access_policy (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false,
 run_id uuid,
 approved_at timestamptz,
 expires_at timestamptz,
 catalog_sha256 text CHECK(catalog_sha256 ~ '^[0-9a-f]{64}$'),
 build_artifact_sha256 text CHECK(build_artifact_sha256 ~ '^[0-9a-f]{64}$'),
 approval_evidence_sha256 text CHECK(approval_evidence_sha256 ~ '^[0-9a-f]{64}$'),
 CHECK(NOT enabled OR (run_id IS NOT NULL AND approved_at IS NOT NULL AND expires_at IS NOT NULL
  AND isfinite(approved_at) AND isfinite(expires_at) AND expires_at>approved_at
  AND expires_at<=approved_at+interval '24 hours' AND catalog_sha256 IS NOT NULL
  AND build_artifact_sha256 IS NOT NULL AND approval_evidence_sha256 IS NOT NULL))
);
INSERT INTO google_play_billing.test_access_policy(singleton) VALUES(true);

CREATE TABLE google_play_billing.test_access_accounts (
 run_id uuid NOT NULL,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 approved_at timestamptz NOT NULL CHECK(isfinite(approved_at)),
 expires_at timestamptz NOT NULL CHECK(isfinite(expires_at) AND expires_at>approved_at
  AND expires_at<=approved_at+interval '24 hours'),
 approval_evidence_sha256 text NOT NULL CHECK(approval_evidence_sha256 ~ '^[0-9a-f]{64}$'),
 revoked_at timestamptz CHECK(revoked_at IS NULL OR isfinite(revoked_at)),
 PRIMARY KEY(run_id,user_id)
);
ALTER TABLE google_play_billing.test_access_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.test_access_policy FORCE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.test_access_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.test_access_accounts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON google_play_billing.test_access_policy,google_play_billing.test_access_accounts
 FROM PUBLIC,anon,authenticated,service_role;

-- Readiness permits an approved account to START a license-test purchase. It
-- does not require a receipt and is never sufficient to read Premium content.
-- The operator's evidence must cover the installed build and actual Play
-- license-tester account; Google does not attest the device's account in context.
CREATE FUNCTION google_play_billing.test_purchase_ready_v1(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT p_user_id IS NOT NULL
 AND (SELECT enabled FROM general_content.release_control WHERE singleton) IS TRUE
 AND (SELECT enabled FROM general_billing.release_control WHERE singleton) IS TRUE
 AND (SELECT test_enabled AND worker_enabled FROM google_play_billing.release_policy WHERE singleton) IS TRUE
 AND google_play_billing.catalog_ready_v1()
 AND google_play_billing.maintenance_ready_v1()
 AND EXISTS(
  SELECT 1
  FROM google_play_billing.test_access_policy t
  JOIN google_play_billing.release_policy r ON r.singleton AND r.catalog_sha256=t.catalog_sha256
  JOIN google_play_billing.test_access_accounts a ON a.run_id=t.run_id AND a.user_id=p_user_id
  JOIN google_play_billing.test_accounts l ON l.user_id=a.user_id
  JOIN auth.users u ON u.id=a.user_id
  WHERE t.singleton AND t.enabled
   AND t.approved_at<=statement_timestamp() AND t.expires_at>statement_timestamp()
   AND a.approved_at<=statement_timestamp() AND a.expires_at>statement_timestamp() AND a.revoked_at IS NULL
   AND l.approved_at<=statement_timestamp() AND l.expires_at>statement_timestamp()
   AND u.email_confirmed_at IS NOT NULL AND u.is_anonymous IS FALSE AND u.deleted_at IS NULL
   AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
 )
$fn$;

-- Test access is an independent, expiring branch. It never changes a receipt's
-- environment, production release policy, Stripe evidence or paid entitlement.
CREATE FUNCTION google_play_billing.test_entitlement_check_v1(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT google_play_billing.test_purchase_ready_v1(p_user_id)
 AND EXISTS(
  SELECT 1 FROM google_play_billing.test_access_policy t
  JOIN google_play_billing.release_policy r ON r.singleton
  JOIN google_play_billing.test_access_accounts a ON a.run_id=t.run_id AND a.user_id=p_user_id
  JOIN google_play_billing.test_accounts l ON l.user_id=a.user_id
  JOIN google_play_billing.purchases p ON p.owner_id=a.user_id AND p.environment='test'
  JOIN google_play_billing.account_bindings b ON b.owner_id=p.owner_id AND b.account_binding=p.account_binding
  JOIN google_play_billing.orders o ON o.order_id=p.order_id AND o.token_hash=p.token_hash
   AND o.owner_id=p.owner_id AND o.environment='test'
  WHERE t.singleton
   AND p.status='verified' AND p.acknowledged AND p.replaced_by_token_hash IS NULL
   AND google_play_billing.envelope_valid_v1(p.token_envelope)
   AND p.period_start<=statement_timestamp() AND p.period_end>statement_timestamp()
   AND p.provider_checked_at>statement_timestamp()-interval '5 minutes'
   AND p.provider_checked_at<=statement_timestamp()+interval '5 seconds'
   AND p.provider_checked_at>=greatest(t.approved_at,a.approved_at,l.approved_at,r.catalog_reviewed_at)
   AND NOT EXISTS(SELECT 1 FROM google_play_billing.order_fences f WHERE f.order_id=p.order_id)
   AND NOT EXISTS(SELECT 1 FROM google_play_billing.token_fences f WHERE f.token_hash=p.token_hash)
 )
$fn$;

CREATE FUNCTION google_play_billing.native_read_access_check_v1(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT google_play_billing.entitlement_check_v1(p_user_id)
     OR google_play_billing.test_entitlement_check_v1(p_user_id)
$fn$;
REVOKE ALL ON FUNCTION google_play_billing.test_purchase_ready_v1(uuid),google_play_billing.test_entitlement_check_v1(uuid),
 google_play_billing.native_read_access_check_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;

-- Narrowly qualify context readiness and post-acknowledgment access. Receipt
-- verification, ownership, environment isolation, leases and storage stay intact.
DO $dispatcher$
DECLARE definition text;
 old_expression constant text := '''active'',google_play_billing.entitlement_check_v1(p_user_id)';
 new_expression constant text := '''active'',google_play_billing.native_read_access_check_v1(p_user_id)';
 old_ready constant text := '''purchasesEnabled'',allowed AND google_play_billing.maintenance_ready_v1()';
 new_ready constant text := '''purchasesEnabled'',allowed AND google_play_billing.maintenance_ready_v1() AND (mode<>''test'' OR google_play_billing.test_purchase_ready_v1(p_user_id))';
BEGIN
 definition:=pg_get_functiondef('public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text)'::regprocedure);
 IF array_length(string_to_array(definition,old_expression),1)<>2
  OR array_length(string_to_array(definition,old_ready),1)<>2
 THEN RAISE EXCEPTION 'Unexpected acknowledgment response; review the delta before applying'; END IF;
 EXECUTE replace(replace(definition,old_expression,new_expression),old_ready,new_ready);
END $dispatcher$;
REVOKE ALL ON FUNCTION public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text) TO service_role;

-- Existing authenticated list/get/answer and localization functions use this
-- entry point. Their content approvals and language checks are unchanged.
CREATE OR REPLACE FUNCTION general_billing.live_general_entitlement_check_v1(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT general_billing.live_stripe_general_entitlement_check_v1(p_user_id)
     OR google_play_billing.entitlement_check_v1(p_user_id)
     OR google_play_billing.test_entitlement_check_v1(p_user_id)
$fn$;
REVOKE ALL ON FUNCTION general_billing.live_general_entitlement_check_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION general_billing.live_general_entitlement_check_v1(uuid) TO service_role;

COMMENT ON TABLE google_play_billing.test_access_policy IS
 'Default OFF. Reviewed Google-license test run and build provenance, at most 24h. Does not enable production purchases.';
COMMENT ON TABLE google_play_billing.test_access_accounts IS
 'No seeded accounts. Explicit UUID/run approval, at most 24h, immediate revocation; a fresh verified Google test receipt is still mandatory.';
COMMIT;
