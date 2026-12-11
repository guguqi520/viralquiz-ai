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
 worker_enabled boolean NOT NULL DEFAULT false,
 catalog jsonb,
 catalog_sha256 text CHECK(catalog_sha256 ~ '^[0-9a-f]{64}$'),
 catalog_reviewed_at timestamptz,
 release_evidence_sha256 text CHECK(release_evidence_sha256 ~ '^[0-9a-f]{64}$'),
 billing_tests_passed boolean NOT NULL DEFAULT false,
 device_tests_passed boolean NOT NULL DEFAULT false,
 reconciliation_ready boolean NOT NULL DEFAULT false,
 CHECK(NOT enabled OR (catalog_sha256 IS NOT NULL AND catalog_reviewed_at IS NOT NULL
  AND release_evidence_sha256 IS NOT NULL AND billing_tests_passed AND device_tests_passed AND reconciliation_ready AND worker_enabled))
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
 token_envelope jsonb,
 next_check_at timestamptz,
 check_failures integer NOT NULL DEFAULT 0 CHECK(check_failures BETWEEN 0 AND 30),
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
-- A predecessor may not have reached the ledger when Google replaces it.
-- Tombstones therefore have no FK to the predecessor or its owner account.
CREATE TABLE google_play_billing.token_fences (
 token_hash text PRIMARY KEY CHECK(token_hash ~ '^[0-9a-f]{64}$'),
 replaced_by_token_hash text NOT NULL CHECK(replaced_by_token_hash ~ '^[0-9a-f]{64}$' AND replaced_by_token_hash<>token_hash),
 owner_id uuid NOT NULL,
 environment text NOT NULL CHECK(environment IN ('production','test')),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE google_play_billing.account_bindings (
 account_binding text PRIMARY KEY CHECK(account_binding ~ '^[0-9a-f]{64}$'),
 owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE google_play_billing.receipt_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 token_hash text NOT NULL REFERENCES google_play_billing.purchases(token_hash) ON DELETE CASCADE,
 evidence jsonb NOT NULL CHECK(jsonb_typeof(evidence)='object' AND NOT evidence ? 'tokenEnvelope'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE google_play_billing.pass_consumptions (
 token_hash text PRIMARY KEY REFERENCES google_play_billing.purchases(token_hash) ON DELETE CASCADE,
 intent_id uuid NOT NULL DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 order_id text NOT NULL,
 period_start timestamptz NOT NULL,
 period_end timestamptz NOT NULL CHECK(period_end-period_start=interval '72 hours'),
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 confirmed_at timestamptz,
 provider_checked_at timestamptz NOT NULL
);
CREATE TABLE google_play_billing.notifications (
 subscription text NOT NULL,
 message_id text NOT NULL CHECK(message_id ~ '^[0-9]{1,64}$'),
 digest text NOT NULL CHECK(digest ~ '^[0-9a-f]{64}$'),
 kind text NOT NULL CHECK(kind IN ('test','subscription','one_time','voided','manual_refund')),
 event_at timestamptz NOT NULL,
 envelope jsonb NOT NULL,
 status text NOT NULL CHECK(status IN ('queued','processing','done','manual_review')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 1000000),
 received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 next_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 lease_id uuid,
 lease_until timestamptz,
 finished_at timestamptz,
 PRIMARY KEY(subscription,message_id),
 CHECK((lease_id IS NULL)=(lease_until IS NULL))
);
CREATE INDEX google_play_notifications_due ON google_play_billing.notifications(next_attempt_at)
 WHERE status IN ('queued','processing');
CREATE TABLE google_play_billing.reconciliation_state (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 cursor_until timestamptz,
 scan_start timestamptz,
 scan_end timestamptz,
 page_token text,
 page_count integer NOT NULL DEFAULT 0 CHECK(page_count BETWEEN 0 AND 1000),
 last_completed_at timestamptz,
 blocked boolean NOT NULL DEFAULT false,
 lease_id uuid,
 lease_until timestamptz,
 last_error text,
 CHECK((lease_id IS NULL)=(lease_until IS NULL))
);
INSERT INTO google_play_billing.reconciliation_state(singleton) VALUES(true);
CREATE TABLE google_play_billing.voided_history (
 order_id text PRIMARY KEY,
 token_hash text NOT NULL CHECK(token_hash ~ '^[0-9a-f]{64}$'),
 voided_at timestamptz NOT NULL,
 provider_reason integer NOT NULL CHECK(provider_reason BETWEEN 0 AND 8),
 provider_source integer NOT NULL CHECK(provider_source BETWEEN 0 AND 2),
 quantity integer CHECK(quantity>0),
 first_seen_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 last_seen_at timestamptz NOT NULL DEFAULT clock_timestamp()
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
ALTER TABLE google_play_billing.token_fences ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.token_fences FORCE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.account_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.account_bindings FORCE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.receipt_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.receipt_history FORCE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.pass_consumptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.pass_consumptions FORCE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.notifications FORCE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.reconciliation_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.reconciliation_state FORCE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.voided_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_play_billing.voided_history FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA google_play_billing FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA google_play_billing FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION google_play_billing.envelope_valid_v1(v jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $fn$
 SELECT COALESCE(jsonb_typeof(v)='object' AND octet_length(v::text)<96000
  AND v->>'keyId' ~ '^[A-Za-z0-9._-]{1,64}$'
  AND v->>'nonce' ~ '^[A-Za-z0-9+/]{16}$'
  AND v->>'ciphertext' ~ '^[A-Za-z0-9+/]+={0,2}$'
  AND length(v->>'ciphertext') BETWEEN 24 AND 90000,false)
$fn$;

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
CREATE FUNCTION google_play_billing.maintenance_ready_v1()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT EXISTS(SELECT 1 FROM google_play_billing.reconciliation_state WHERE singleton
  AND NOT blocked AND last_completed_at>statement_timestamp()-interval '5 minutes'
  AND cursor_until>statement_timestamp()-interval '5 minutes')
 AND NOT EXISTS(SELECT 1 FROM google_play_billing.notifications
  WHERE status IN ('queued','processing') AND received_at<statement_timestamp()-interval '5 minutes')
$fn$;
CREATE FUNCTION google_play_billing.entitlement_check_v1(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT p_user_id IS NOT NULL
 AND (SELECT enabled FROM general_content.release_control WHERE singleton) IS TRUE
 AND (SELECT enabled FROM general_billing.release_control WHERE singleton) IS TRUE
 AND (SELECT enabled FROM google_play_billing.release_policy WHERE singleton) IS TRUE
 AND google_play_billing.catalog_ready_v1()
 AND google_play_billing.maintenance_ready_v1()
 AND EXISTS(SELECT 1 FROM google_play_billing.purchases p WHERE p.owner_id=p_user_id
  AND p.environment='production' AND p.status='verified' AND p.acknowledged
  AND p.replaced_by_token_hash IS NULL
  AND NOT EXISTS(SELECT 1 FROM google_play_billing.token_fences f WHERE f.token_hash=p.token_hash)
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
 old_order google_play_billing.orders%ROWTYPE; tombstone google_play_billing.token_fences%ROWTYPE;
 intent google_play_billing.pass_consumptions%ROWTYPE;
 mode text; allowed boolean; test_allowed boolean; attempts integer; lease uuid; decision text; env text;
 action text; worker boolean; lock_key text;
 observed timestamptz; starts timestamptz; ends timestamptz; oid text; binding text; linked text;
BEGIN
 IF auth.uid() IS NOT NULL OR p_user_id IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=p_user_id)
 THEN RETURN jsonb_build_object('ok',false,'reason','server_only'); END IF;
 SELECT * INTO STRICT policy FROM google_play_billing.release_policy WHERE singleton;
 worker:=left(p_action,7)='worker_';action:=CASE WHEN worker THEN substring(p_action from 8) ELSE p_action END;
 test_allowed:=policy.test_enabled AND EXISTS(SELECT 1 FROM google_play_billing.test_accounts
  WHERE user_id=p_user_id AND approved_at<=statement_timestamp() AND expires_at>statement_timestamp());
 mode:=CASE WHEN test_allowed THEN 'test' ELSE 'production' END;
 IF worker THEN
  SELECT environment INTO env FROM google_play_billing.purchases WHERE token_hash=p_token_hash AND owner_id=p_user_id;
  mode:=coalesce(env,mode);
 END IF;
 allowed:=google_play_billing.catalog_ready_v1() AND CASE WHEN worker THEN policy.worker_enabled AND (mode='production' OR test_allowed)
  ELSE policy.worker_enabled AND CASE WHEN mode='test' THEN test_allowed ELSE policy.enabled END END;
 IF action='context' AND NOT worker THEN
  RETURN jsonb_build_object('ok',true,'mode',mode,'purchasesEnabled',allowed AND google_play_billing.maintenance_ready_v1(),
   'active',general_billing.live_general_entitlement_check_v1(p_user_id),
   'passRepurchasePending',EXISTS(SELECT 1 FROM google_play_billing.purchases p WHERE p.owner_id=p_user_id
    AND p.product_id='general_pass_3d_google' AND p.environment=mode AND p.acknowledged
    AND p.period_end<=statement_timestamp() AND p.last_reason NOT IN ('pass_refunded','payment_cancelled')
    AND NOT EXISTS(SELECT 1 FROM google_play_billing.order_fences f WHERE f.order_id=p.order_id)
    AND NOT EXISTS(SELECT 1 FROM google_play_billing.pass_consumptions c WHERE c.token_hash=p.token_hash AND c.confirmed_at IS NOT NULL)),
   'catalog',CASE WHEN google_play_billing.catalog_ready_v1() THEN policy.catalog ELSE '{}'::jsonb END,
   'catalogHash',CASE WHEN google_play_billing.catalog_ready_v1() THEN policy.catalog_sha256 ELSE NULL END);
 END IF;
 IF action='bind' AND NOT worker THEN
  binding:=p_receipt->>'accountBinding';
  IF binding IS NULL OR binding !~ '^[0-9a-f]{64}$' THEN RETURN jsonb_build_object('ok',false,'reason','invalid_account_binding'); END IF;
  INSERT INTO google_play_billing.account_bindings(account_binding,owner_id) VALUES(binding,p_user_id) ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('ok',EXISTS(SELECT 1 FROM google_play_billing.account_bindings WHERE account_binding=binding AND owner_id=p_user_id));
 END IF;
 IF p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$'
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_token_fingerprint'); END IF;
 IF action='fail' AND NOT worker THEN
  UPDATE google_play_billing.purchases SET lease_id=NULL,lease_user=NULL,lease_product=NULL,
   lease_started_at=NULL,lease_until=NULL WHERE token_hash=p_token_hash AND lease_id=p_lease_id AND lease_user=p_user_id;
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF NOT allowed OR p_catalog_hash IS DISTINCT FROM policy.catalog_sha256
 THEN RETURN jsonb_build_object('ok',false,'reason','native_billing_not_ready'); END IF;
 IF p_product_id IS NULL OR p_product_id NOT IN ('general_premium_monthly_google','general_premium_annual_google','general_pass_3d_google')
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_product'); END IF;
 linked:=CASE WHEN action='commit' THEN p_receipt->>'linkedTokenHash' END;
 IF linked IS NOT NULL AND (linked !~ '^[0-9a-f]{64}$' OR linked=p_token_hash)
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_linked_token'); END IF;
 -- Serialize both the current token and a possibly absent predecessor, in a
 -- total order before row locks. This prevents cross-replacement deadlocks and
 -- stops a predecessor being bound concurrently to a different account.
 FOR lock_key IN SELECT x FROM unnest(ARRAY[p_token_hash,linked]) x WHERE x IS NOT NULL ORDER BY x LOOP
  PERFORM pg_advisory_xact_lock(hashtextextended('vq-google-token:'||lock_key,0));
 END LOOP;
 IF action='claim' THEN
  IF EXISTS(SELECT 1 FROM google_play_billing.token_fences WHERE token_hash=p_token_hash)
  THEN RETURN jsonb_build_object('ok',false,'reason','receipt_suppressed'); END IF;
  IF NOT worker THEN
   INSERT INTO google_play_billing.verification_rate(user_id,window_start,requests)
    VALUES(p_user_id,date_trunc('minute',clock_timestamp()),1)
    ON CONFLICT(user_id) DO UPDATE SET
     window_start=CASE WHEN verification_rate.window_start<date_trunc('minute',clock_timestamp()) THEN date_trunc('minute',clock_timestamp()) ELSE verification_rate.window_start END,
     requests=CASE WHEN verification_rate.window_start<date_trunc('minute',clock_timestamp()) THEN 1 ELSE verification_rate.requests+1 END
    WHERE verification_rate.window_start<date_trunc('minute',clock_timestamp()) OR verification_rate.requests<10
    RETURNING requests INTO attempts;
   IF attempts IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','verification_rate_limited'); END IF;
  END IF;
  INSERT INTO google_play_billing.purchases(token_hash) VALUES(p_token_hash) ON CONFLICT DO NOTHING;
  SELECT * INTO STRICT item FROM google_play_billing.purchases WHERE token_hash=p_token_hash FOR UPDATE;
  IF item.owner_id IS NOT NULL AND (item.owner_id<>p_user_id OR item.product_id<>p_product_id OR item.environment<>mode)
  THEN RETURN jsonb_build_object('ok',false,'reason','purchase_owner_mismatch'); END IF;
  IF item.replaced_by_token_hash IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','receipt_suppressed'); END IF;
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
 IF EXISTS(SELECT 1 FROM google_play_billing.token_fences WHERE token_hash=p_token_hash)
 THEN RETURN jsonb_build_object('ok',false,'reason','receipt_suppressed'); END IF;
 IF action='acknowledged' THEN
  IF item.owner_id IS DISTINCT FROM p_user_id OR item.status<>'verified' OR item.environment<>mode
   OR item.replaced_by_token_hash IS NOT NULL OR EXISTS(SELECT 1 FROM google_play_billing.order_fences WHERE order_id=item.order_id)
  THEN RETURN jsonb_build_object('ok',false,'reason','receipt_not_eligible'); END IF;
  UPDATE google_play_billing.purchases SET acknowledged=true,lease_id=NULL,lease_user=NULL,lease_product=NULL,
   lease_started_at=NULL,lease_until=NULL,updated_at=clock_timestamp() WHERE token_hash=p_token_hash;
  RETURN jsonb_build_object('ok',true,'active',google_play_billing.entitlement_check_v1(p_user_id));
 END IF;
 IF worker AND action IN ('consume_intent','consume_complete') THEN
  BEGIN observed:=(p_receipt->>'observedAt')::timestamptz;starts:=(p_receipt->>'periodStart')::timestamptz;ends:=(p_receipt->>'periodEnd')::timestamptz;
  EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok',false,'reason','invalid_consumption_evidence'); END;
  IF p_product_id<>'general_pass_3d_google' OR item.owner_id IS DISTINCT FROM p_user_id OR NOT item.acknowledged
   OR item.period_start IS NULL OR item.period_end IS NULL OR item.period_end>clock_timestamp()
   OR ends-starts<>interval '72 hours' OR starts IS DISTINCT FROM item.period_start OR ends IS DISTINCT FROM item.period_end
   OR p_receipt->>'orderId' IS DISTINCT FROM item.order_id OR p_receipt->>'environment' IS DISTINCT FROM item.environment
   OR p_receipt->>'accountBinding' IS DISTINCT FROM item.account_binding
   OR jsonb_typeof(p_receipt->'consumed') IS DISTINCT FROM 'boolean'
   OR observed IS NULL OR NOT isfinite(observed) OR observed<item.lease_started_at-interval '1 second' OR observed>clock_timestamp()+interval '5 seconds'
   OR EXISTS(SELECT 1 FROM google_play_billing.order_fences WHERE order_id=item.order_id)
  THEN RETURN jsonb_build_object('ok',false,'reason','consumption_not_eligible'); END IF;
  SELECT * INTO intent FROM google_play_billing.pass_consumptions WHERE token_hash=p_token_hash;
  IF FOUND AND (intent.owner_id<>p_user_id OR intent.order_id<>item.order_id OR intent.period_start<>starts OR intent.period_end<>ends)
  THEN RETURN jsonb_build_object('ok',false,'reason','consumption_history_mismatch'); END IF;
  IF action='consume_intent' THEN
   IF NOT FOUND AND (p_receipt->>'consumed')::boolean
   THEN RETURN jsonb_build_object('ok',false,'reason','unrequested_consumption'); END IF;
   INSERT INTO google_play_billing.pass_consumptions(token_hash,owner_id,order_id,period_start,period_end,provider_checked_at)
    VALUES(p_token_hash,p_user_id,item.order_id,starts,ends,observed) ON CONFLICT DO NOTHING;
   RETURN jsonb_build_object('ok',true,'durablyCommitted',true);
  END IF;
  IF NOT FOUND OR NOT (p_receipt->>'consumed')::boolean
  THEN RETURN jsonb_build_object('ok',false,'reason','consumption_not_confirmed'); END IF;
  UPDATE google_play_billing.pass_consumptions SET confirmed_at=coalesce(confirmed_at,clock_timestamp()),provider_checked_at=observed WHERE token_hash=p_token_hash;
  UPDATE google_play_billing.purchases SET next_check_at=NULL,check_failures=0,lease_id=NULL,lease_user=NULL,lease_product=NULL,
   lease_started_at=NULL,lease_until=NULL,updated_at=clock_timestamp() WHERE token_hash=p_token_hash;
  -- Original status, order and 72-hour interval are retained as history.
  RETURN jsonb_build_object('ok',true,'active',false,'consumed',true);
 END IF;
 IF action<>'commit' OR p_receipt IS NULL OR jsonb_typeof(p_receipt)<>'object'
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_action'); END IF;
 decision:=p_receipt->>'decision';env:=p_receipt->>'environment';oid:=p_receipt->>'orderId';binding:=p_receipt->>'accountBinding';
 IF decision IS NULL OR decision NOT IN ('verified','pending','revoked') OR env IS DISTINCT FROM mode
  OR p_receipt->>'productId' IS DISTINCT FROM p_product_id OR binding IS NULL OR binding !~ '^[0-9a-f]{64}$'
  OR NOT google_play_billing.envelope_valid_v1(p_receipt->'tokenEnvelope')
  OR NOT EXISTS(SELECT 1 FROM google_play_billing.account_bindings WHERE account_binding=binding AND owner_id=p_user_id)
  OR coalesce(length(p_receipt->>'reason'),0) NOT BETWEEN 1 AND 100
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_verified_evidence'); END IF;
 BEGIN observed:=(p_receipt->>'observedAt')::timestamptz;
 EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok',false,'reason','invalid_observation'); END;
 IF observed IS NULL OR NOT isfinite(observed) OR observed<item.lease_started_at-interval '1 second' OR observed>clock_timestamp()+interval '5 seconds'
 THEN RETURN jsonb_build_object('ok',false,'reason','stale_provider_evidence'); END IF;
 IF item.owner_id IS NOT NULL AND (item.owner_id<>p_user_id OR item.account_binding<>binding OR item.environment<>env)
 THEN RETURN jsonb_build_object('ok',false,'reason','purchase_owner_mismatch'); END IF;
 IF decision<>'verified' THEN
  IF decision='revoked' AND p_product_id='general_pass_3d_google'
   AND (p_receipt->>'reason'='pass_refunded' OR (p_receipt->>'reason'='payment_cancelled' AND oid IS NOT NULL)) THEN
   IF oid IS NULL OR oid !~ '^GPA\.[A-Za-z0-9.-]{5,128}$'
   THEN RETURN jsonb_build_object('ok',false,'reason','invalid_refund_evidence'); END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('vq-google-order:'||oid,0));
   IF EXISTS(SELECT 1 FROM google_play_billing.orders WHERE order_id=oid AND token_hash<>p_token_hash)
    OR EXISTS(SELECT 1 FROM google_play_billing.order_fences WHERE order_id=oid AND token_hash<>p_token_hash)
   THEN RETURN jsonb_build_object('ok',false,'reason','refund_order_mismatch'); END IF;
   INSERT INTO google_play_billing.order_fences(order_id,token_hash,reason) VALUES(oid,p_token_hash,'provider_refund') ON CONFLICT DO NOTHING;
  END IF;
  UPDATE google_play_billing.purchases SET owner_id=p_user_id,product_id=p_product_id,environment=env,account_binding=binding,
   token_envelope=p_receipt->'tokenEnvelope',status=decision,last_reason=p_receipt->>'reason',provider_checked_at=observed,
   next_check_at=CASE WHEN decision='pending' THEN clock_timestamp()+interval '1 minute'
    WHEN p_product_id='general_pass_3d_google' AND p_receipt->>'reason'='period_expired' AND item.period_end IS NOT NULL
     THEN clock_timestamp()+interval '1 minute'
    WHEN p_product_id<>'general_pass_3d_google' AND item.period_end>clock_timestamp()-interval '7 days' THEN clock_timestamp()+interval '15 minutes' END,
   check_failures=0,lease_id=NULL,lease_user=NULL,lease_product=NULL,lease_started_at=NULL,lease_until=NULL,updated_at=clock_timestamp()
   WHERE token_hash=p_token_hash;
  INSERT INTO google_play_billing.receipt_history(token_hash,evidence) VALUES(p_token_hash,p_receipt-'tokenEnvelope');
  RETURN jsonb_build_object('ok',true,'active',false);
 END IF;
 BEGIN starts:=(p_receipt->>'periodStart')::timestamptz;ends:=(p_receipt->>'periodEnd')::timestamptz;
 EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok',false,'reason','invalid_period'); END;
 IF starts IS NULL OR ends IS NULL OR NOT isfinite(starts) OR NOT isfinite(ends) OR starts>clock_timestamp()
  OR ends<=clock_timestamp() OR starts>=ends OR oid IS NULL OR oid !~ '^GPA\.[A-Za-z0-9.-]{5,128}$'
  OR jsonb_typeof(p_receipt->'acknowledged') IS DISTINCT FROM 'boolean' OR jsonb_typeof(p_receipt->'autoRenew') IS DISTINCT FROM 'boolean'
  OR (p_product_id='general_pass_3d_google' AND (ends-starts<>interval '72 hours' OR (p_receipt->>'autoRenew')::boolean))
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_paid_period'); END IF;
 IF p_product_id='general_pass_3d_google' AND item.period_start IS NOT NULL
  AND (item.period_start<>starts OR item.period_end<>ends OR item.order_id<>oid)
 THEN RETURN jsonb_build_object('ok',false,'reason','pass_period_changed'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('vq-google-order:'||oid,0));
 IF item.replaced_by_token_hash IS NOT NULL OR EXISTS(SELECT 1 FROM google_play_billing.order_fences WHERE order_id=oid)
 THEN RETURN jsonb_build_object('ok',false,'reason','receipt_suppressed'); END IF;
 SELECT * INTO old_order FROM google_play_billing.orders WHERE order_id=oid;
 IF FOUND AND (old_order.token_hash<>p_token_hash OR old_order.owner_id<>p_user_id OR old_order.environment<>env)
 THEN RETURN jsonb_build_object('ok',false,'reason','order_owner_mismatch'); END IF;
 IF linked IS NOT NULL THEN
  SELECT * INTO previous FROM google_play_billing.purchases WHERE token_hash=linked;
  IF FOUND AND previous.owner_id IS NOT NULL AND (previous.owner_id<>p_user_id OR previous.environment<>env)
  THEN RETURN jsonb_build_object('ok',false,'reason','linked_purchase_owner_mismatch'); END IF;
  SELECT * INTO tombstone FROM google_play_billing.token_fences WHERE token_hash=linked;
  IF FOUND AND (tombstone.owner_id<>p_user_id OR tombstone.environment<>env OR tombstone.replaced_by_token_hash<>p_token_hash)
  THEN RETURN jsonb_build_object('ok',false,'reason','linked_purchase_conflict'); END IF;
  INSERT INTO google_play_billing.token_fences(token_hash,replaced_by_token_hash,owner_id,environment)
   VALUES(linked,p_token_hash,p_user_id,env) ON CONFLICT DO NOTHING;
 END IF;
 UPDATE google_play_billing.purchases SET owner_id=p_user_id,product_id=p_product_id,environment=env,account_binding=binding,
  token_envelope=p_receipt->'tokenEnvelope',order_id=oid,status='verified',period_start=starts,period_end=ends,auto_renew=(p_receipt->>'autoRenew')::boolean,
  acknowledged=(p_receipt->>'acknowledged')::boolean,provider_checked_at=observed,last_reason=p_receipt->>'reason',
  next_check_at=least(ends,clock_timestamp()+interval '2 minutes'),check_failures=0,updated_at=clock_timestamp()
  WHERE token_hash=p_token_hash;
 INSERT INTO google_play_billing.orders(order_id,token_hash,owner_id,environment) VALUES(oid,p_token_hash,p_user_id,env) ON CONFLICT DO NOTHING;
 INSERT INTO google_play_billing.receipt_history(token_hash,evidence) VALUES(p_token_hash,p_receipt-'tokenEnvelope');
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

-- OIDC-validated inbox and leased scheduler. Only the Edge service credential
-- can call this RPC; neither authenticated players nor anon can reach it.
CREATE FUNCTION public.vq_google_play_worker_v1(p_action text,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE policy google_play_billing.release_policy%ROWTYPE;
 notification google_play_billing.notifications%ROWTYPE; scan google_play_billing.reconciliation_state%ROWTYPE;
 purchase google_play_billing.purchases%ROWTYPE; event jsonb; result jsonb;
 resolved_user uuid; lease uuid; message_digest text; topic_subscription text; pubsub_id text; mode text; token text; oid text;
 instant timestamptz; starts timestamptz; ends timestamptz; next_page text; attempts integer;
BEGIN
 IF auth.uid() IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','server_only'); END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR octet_length(p_payload::text)>262144
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_worker_request'); END IF;
 SELECT * INTO STRICT policy FROM google_play_billing.release_policy WHERE singleton;
 IF p_action='context' THEN RETURN jsonb_build_object('ok',true,'workerEnabled',policy.worker_enabled,
  'catalog',CASE WHEN google_play_billing.catalog_ready_v1() THEN policy.catalog ELSE '{}'::jsonb END,
  'catalogHash',policy.catalog_sha256,'healthy',google_play_billing.maintenance_ready_v1()); END IF;
 IF p_action='enqueue' THEN
  topic_subscription:=p_payload->>'subscription';pubsub_id:=p_payload->>'id';message_digest:=p_payload->>'digest';
  BEGIN instant:=(p_payload->>'eventAt')::timestamptz;EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok',false,'reason','invalid_event_time'); END;
  IF topic_subscription IS NULL OR topic_subscription !~ '^projects/[a-z0-9-]{4,63}/subscriptions/[A-Za-z][A-Za-z0-9._~+%-]{2,254}$'
   OR pubsub_id IS NULL OR pubsub_id !~ '^[0-9]{1,64}$' OR message_digest IS NULL OR message_digest !~ '^[0-9a-f]{64}$'
   OR p_payload->>'kind' IS NULL OR p_payload->>'kind' NOT IN ('test','subscription','one_time','voided','manual_refund')
   OR instant IS NULL OR NOT isfinite(instant) OR instant>clock_timestamp()+interval '5 minutes'
   OR NOT google_play_billing.envelope_valid_v1(p_payload->'envelope')
  THEN RETURN jsonb_build_object('ok',false,'reason','invalid_notification'); END IF;
  INSERT INTO google_play_billing.notifications(subscription,message_id,digest,kind,event_at,envelope,status,finished_at)
   VALUES(topic_subscription,pubsub_id,message_digest,p_payload->>'kind',instant,p_payload->'envelope',
    CASE WHEN p_payload->>'kind'='test' THEN 'done' WHEN p_payload->>'kind'='manual_refund' THEN 'manual_review' ELSE 'queued' END,
    CASE WHEN p_payload->>'kind'='test' THEN clock_timestamp() END)
   ON CONFLICT DO NOTHING;
  SELECT n.* INTO STRICT notification FROM google_play_billing.notifications n WHERE n.subscription=topic_subscription AND n.message_id=pubsub_id;
  IF notification.digest<>message_digest THEN RETURN jsonb_build_object('ok',false,'reason','notification_conflict'); END IF;
  RETURN jsonb_build_object('ok',true,'durablyCommitted',true);
 END IF;
 IF NOT policy.worker_enabled OR NOT google_play_billing.catalog_ready_v1()
 THEN RETURN jsonb_build_object('ok',false,'reason','reconciliation_not_ready'); END IF;
 IF p_action='resolve' THEN
  mode:=p_payload->>'mode';token:=p_payload->>'tokenHash';
  IF p_payload->>'accountBinding' IS NULL OR p_payload->>'accountBinding' !~ '^[0-9a-f]{64}$'
   OR token IS NULL OR token !~ '^[0-9a-f]{64}$' OR mode IS NULL OR mode NOT IN ('production','test')
   OR p_payload->>'productId' IS NULL OR p_payload->>'productId' NOT IN ('general_premium_monthly_google','general_premium_annual_google','general_pass_3d_google')
  THEN RETURN jsonb_build_object('ok',false,'reason','invalid_account_resolution'); END IF;
  SELECT owner_id INTO resolved_user FROM google_play_billing.account_bindings WHERE account_binding=p_payload->>'accountBinding';
  IF resolved_user IS NULL OR (mode='test' AND (NOT policy.test_enabled OR NOT EXISTS(SELECT 1 FROM google_play_billing.test_accounts t
   WHERE t.user_id=resolved_user AND t.approved_at<=clock_timestamp() AND t.expires_at>clock_timestamp())))
  THEN RETURN jsonb_build_object('ok',false,'reason','account_not_approved'); END IF;
  SELECT * INTO purchase FROM google_play_billing.purchases WHERE token_hash=token;
  IF FOUND AND purchase.owner_id IS NOT NULL AND (purchase.owner_id<>resolved_user OR purchase.product_id<>p_payload->>'productId' OR purchase.environment<>mode)
  THEN RETURN jsonb_build_object('ok',false,'reason','purchase_owner_mismatch'); END IF;
  RETURN jsonb_build_object('ok',true,'userId',resolved_user);
 END IF;
 IF p_action='order_fenced' THEN
  RETURN jsonb_build_object('ok',true,'fenced',EXISTS(SELECT 1 FROM google_play_billing.order_fences f
   WHERE f.order_id=p_payload->>'orderId' AND f.token_hash=p_payload->>'tokenHash'));
 END IF;
 IF p_action='notification_claim' THEN
  SELECT n.* INTO notification FROM google_play_billing.notifications n
   WHERE n.status IN ('queued','processing') AND n.next_attempt_at<=clock_timestamp()
    AND (n.lease_until IS NULL OR n.lease_until<=clock_timestamp())
   ORDER BY n.next_attempt_at,n.received_at,n.subscription,n.message_id FOR UPDATE SKIP LOCKED LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',true,'notification',NULL); END IF;
  lease:=gen_random_uuid();
  UPDATE google_play_billing.notifications n SET status='processing',attempts=least(n.attempts+1,1000000),lease_id=lease,
   lease_until=clock_timestamp()+interval '2 minutes'
   WHERE n.subscription=notification.subscription AND n.message_id=notification.message_id;
  RETURN jsonb_build_object('ok',true,'notification',jsonb_build_object('subscription',notification.subscription,
   'id',notification.message_id,'digest',notification.digest,'envelope',notification.envelope,'leaseId',lease));
 END IF;
 IF p_action IN ('notification_done','notification_fail') THEN
  BEGIN lease:=(p_payload->>'leaseId')::uuid;EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok',false,'reason','invalid_notification_lease'); END;
  SELECT n.* INTO notification FROM google_play_billing.notifications n WHERE n.subscription=p_payload->>'subscription' AND n.message_id=p_payload->>'id' FOR UPDATE;
  IF NOT FOUND OR lease IS NULL OR notification.lease_id IS DISTINCT FROM lease OR notification.lease_until<=clock_timestamp()
  THEN RETURN jsonb_build_object('ok',false,'reason','notification_lease_expired'); END IF;
  UPDATE google_play_billing.notifications n SET status=CASE WHEN p_action='notification_done' THEN 'done' ELSE 'queued' END,
   lease_id=NULL,lease_until=NULL,finished_at=CASE WHEN p_action='notification_done' THEN clock_timestamp() END,
   next_attempt_at=clock_timestamp()+make_interval(secs=>least(300,30*power(2,least(notification.attempts,4)))::integer)
   WHERE n.subscription=notification.subscription AND n.message_id=notification.message_id;
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF p_action='due' THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('userId',p.owner_id,'tokenHash',p.token_hash,'productId',p.product_id,
   'mode',p.environment,'envelope',p.token_envelope,'periodEnd',p.period_end,'acknowledged',p.acknowledged)),'[]'::jsonb) INTO result
  FROM (SELECT q.* FROM google_play_billing.purchases q WHERE q.owner_id IS NOT NULL AND q.token_envelope IS NOT NULL
   AND q.next_check_at<=clock_timestamp() AND (q.lease_until IS NULL OR q.lease_until<=clock_timestamp())
   AND q.replaced_by_token_hash IS NULL
   AND NOT EXISTS(SELECT 1 FROM google_play_billing.token_fences f WHERE f.token_hash=q.token_hash)
   AND NOT EXISTS(SELECT 1 FROM google_play_billing.pass_consumptions c WHERE c.token_hash=q.token_hash AND c.confirmed_at IS NOT NULL)
   AND (q.environment='production' OR (policy.test_enabled AND EXISTS(SELECT 1 FROM google_play_billing.test_accounts t
    WHERE t.user_id=q.owner_id AND t.approved_at<=clock_timestamp() AND t.expires_at>clock_timestamp())))
   ORDER BY q.next_check_at,q.token_hash LIMIT 4) p;
  RETURN jsonb_build_object('ok',true,'purchases',result);
 END IF;
 IF p_action='receipt_failed' THEN
  token:=p_payload->>'tokenHash';
  UPDATE google_play_billing.purchases p SET check_failures=least(check_failures+1,30),
   next_check_at=clock_timestamp()+make_interval(secs=>least(300,30*power(2,least(check_failures,4)))::integer)
   WHERE token_hash=token AND owner_id IS NOT NULL AND (lease_until IS NULL OR lease_until<=clock_timestamp());
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF p_action='scan_claim' THEN
  SELECT * INTO STRICT scan FROM google_play_billing.reconciliation_state WHERE singleton FOR UPDATE;
  IF scan.blocked THEN RETURN jsonb_build_object('ok',false,'reason','voided_history_gap'); END IF;
  IF scan.lease_until>clock_timestamp() THEN RETURN jsonb_build_object('ok',false,'reason','scan_busy'); END IF;
  -- A gap beyond Google's available retention cannot be repaired by quietly
  -- moving the cursor forward. It requires an operator-reviewed recovery.
  IF scan.cursor_until<clock_timestamp()-interval '30 days'+interval '5 minutes'
   OR (scan.scan_start IS NOT NULL AND scan.page_token IS NULL AND scan.scan_start<clock_timestamp()-interval '30 days') THEN
   UPDATE google_play_billing.reconciliation_state SET blocked=true,last_error='voided_history_gap' WHERE singleton;
   RETURN jsonb_build_object('ok',false,'reason','voided_history_gap');
  END IF;
  starts:=coalesce(scan.scan_start,scan.cursor_until-interval '1 minute',clock_timestamp()-interval '30 days'+interval '5 minutes');
  ends:=coalesce(scan.scan_end,clock_timestamp()-interval '30 seconds');lease:=gen_random_uuid();
  UPDATE google_play_billing.reconciliation_state SET scan_start=starts,scan_end=ends,
   lease_id=lease,lease_until=clock_timestamp()+interval '2 minutes' WHERE singleton;
  RETURN jsonb_build_object('ok',true,'leaseId',lease,'start',starts,'end',ends,'pageToken',scan.page_token);
 END IF;
 IF p_action IN ('scan_page','scan_fail') THEN
  BEGIN lease:=(p_payload->>'leaseId')::uuid;EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok',false,'reason','invalid_scan_lease'); END;
  SELECT * INTO STRICT scan FROM google_play_billing.reconciliation_state WHERE singleton FOR UPDATE;
  IF lease IS NULL OR scan.lease_id IS DISTINCT FROM lease OR scan.lease_until<=clock_timestamp()
  THEN RETURN jsonb_build_object('ok',false,'reason','scan_lease_expired'); END IF;
  IF p_action='scan_fail' THEN
   UPDATE google_play_billing.reconciliation_state SET lease_id=NULL,lease_until=NULL,last_error='provider_or_page_unavailable' WHERE singleton;
   RETURN jsonb_build_object('ok',true);
  END IF;
  next_page:=p_payload->>'nextPageToken';
  IF jsonb_typeof(p_payload->'entries') IS DISTINCT FROM 'array' OR jsonb_array_length(p_payload->'entries')>100
   OR (next_page IS NOT NULL AND (length(next_page) NOT BETWEEN 1 AND 8192 OR next_page !~ '^[!-~]+$' OR next_page=scan.page_token))
  THEN RETURN jsonb_build_object('ok',false,'reason','invalid_voided_page'); END IF;
  IF scan.page_count>=1000 THEN
   UPDATE google_play_billing.reconciliation_state SET blocked=true,last_error='voided_page_limit',lease_id=NULL,lease_until=NULL WHERE singleton;
   RETURN jsonb_build_object('ok',false,'reason','voided_page_limit');
  END IF;
  -- Any invalid entry raises: all fences and cursor changes in this page roll
  -- back together. Sort exact orders to keep concurrent refund locks ordered.
  FOR event IN SELECT v FROM jsonb_array_elements(p_payload->'entries') v ORDER BY v->>'orderId' LOOP
   oid:=event->>'orderId';token:=event->>'tokenHash';instant:=(event->>'voidedAt')::timestamptz;
   IF oid IS NULL OR oid !~ '^GPA\.[A-Za-z0-9.-]{5,128}$' OR token IS NULL OR token !~ '^[0-9a-f]{64}$'
    OR instant IS NULL OR NOT isfinite(instant) OR instant>clock_timestamp()+interval '5 minutes'
    OR event->>'reason' IS NULL OR event->>'reason' NOT IN ('voided_order','chargeback')
    OR jsonb_typeof(event->'providerReason') IS DISTINCT FROM 'number' OR (event->>'providerReason')::integer NOT BETWEEN 0 AND 8
    OR jsonb_typeof(event->'providerSource') IS DISTINCT FROM 'number' OR (event->>'providerSource')::integer NOT BETWEEN 0 AND 2
    OR (event ? 'quantity' AND ((event->>'quantity')::integer<1 OR jsonb_typeof(event->'quantity') IS DISTINCT FROM 'number'))
   THEN RAISE EXCEPTION 'Invalid voided evidence'; END IF;
   IF NOT public.vq_google_play_fence_order_v1(oid,token,event->>'reason') THEN RAISE EXCEPTION 'Voided order binding conflict'; END IF;
   IF EXISTS(SELECT 1 FROM google_play_billing.voided_history WHERE order_id=oid AND token_hash<>token)
   THEN RAISE EXCEPTION 'Voided evidence binding conflict'; END IF;
   INSERT INTO google_play_billing.voided_history(order_id,token_hash,voided_at,provider_reason,provider_source,quantity)
    VALUES(oid,token,instant,(event->>'providerReason')::integer,(event->>'providerSource')::integer,(event->>'quantity')::integer)
    ON CONFLICT(order_id) DO UPDATE SET last_seen_at=clock_timestamp();
  END LOOP;
  IF next_page IS NULL THEN
   UPDATE google_play_billing.reconciliation_state SET cursor_until=scan.scan_end,last_completed_at=clock_timestamp(),
    scan_start=NULL,scan_end=NULL,page_token=NULL,page_count=0,lease_id=NULL,lease_until=NULL,last_error=NULL WHERE singleton;
  ELSE
   UPDATE google_play_billing.reconciliation_state SET page_token=next_page,page_count=page_count+1,
    lease_id=NULL,lease_until=NULL,last_error=NULL WHERE singleton;
  END IF;
  RETURN jsonb_build_object('ok',true,'complete',next_page IS NULL);
 END IF;
 RETURN jsonb_build_object('ok',false,'reason','invalid_worker_action');
END $fn$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA google_play_billing FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text),
 public.vq_google_play_fence_order_v1(text,text,text), public.vq_google_play_worker_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text),
 public.vq_google_play_fence_order_v1(text,text,text), public.vq_google_play_worker_v1(text,jsonb) TO service_role;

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
