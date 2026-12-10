-- Reviewed production candidate. Owner applies atomically after isolated tests.
-- Uses the already-recorded operator instruction; does not assert paid E2E.
-- Public clients cannot change launch controls, reserve orders, or grant access.
BEGIN;

DO $pre$
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'Database owner only' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(867541,20261210);
 IF NOT EXISTS (SELECT 1 FROM general_billing.launch_authorizations_v1
  WHERE authorization_ref='operator_chat_20261210'
   AND authorization_source='explicit_user_instruction'
   AND authorization_scope='ordinary_premium_production_launch'
   AND authorization_status='authorized_with_live_e2e_deferred' AND revoked_at IS NULL)
 THEN RAISE EXCEPTION 'Existing operator launch authorization required'; END IF;
 IF (SELECT enabled FROM general_content.release_control WHERE singleton) IS DISTINCT FROM true
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton) IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'Ordinary release controls must already be enabled'; END IF;
 IF (SELECT count(*) FROM general_billing.plan_catalog)<>3
 OR (SELECT count(*) FROM general_billing.plan_catalog WHERE currency='AUD' AND grants_adult_access=false AND (
  (plan_id='general_pass_3d' AND amount_minor=299 AND billing_kind='one_time') OR
  (plan_id='general_premium_monthly' AND amount_minor=999 AND billing_kind='recurring') OR
  (plan_id='general_premium_annual' AND amount_minor=7999 AND billing_kind='recurring')) )<>3
 THEN RAISE EXCEPTION 'Unexpected exact consumer plan catalog'; END IF;
 IF EXISTS (SELECT 1 FROM general_billing.live_checkout_reservations)
 OR EXISTS (SELECT 1 FROM general_billing.live_customer_bindings)
 OR EXISTS (SELECT 1 FROM general_billing.live_membership_periods)
 OR EXISTS (SELECT 1 FROM general_billing.live_webhook_receipts)
 THEN RAISE EXCEPTION 'Existing sales require reconciliation before first public launch'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
  WHERE conrelid='general_billing.plan_catalog'::regclass
   AND conname='plan_catalog_canary_only_enabled_check' AND contype='c')
 THEN RAISE EXCEPTION 'Expected first-money catalog constraint missing'; END IF;
 IF pg_catalog.has_table_privilege('anon','general_billing.plan_catalog','UPDATE')
 OR pg_catalog.has_table_privilege('authenticated','general_billing.plan_catalog','UPDATE')
 OR pg_catalog.has_table_privilege('service_role','general_billing.plan_catalog','UPDATE')
 THEN RAISE EXCEPTION 'Only owner may enable consumer plans'; END IF;
END $pre$;

CREATE TABLE general_billing.public_launch_control_v1 (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton=true),
 authorization_ref text NOT NULL REFERENCES general_billing.launch_authorizations_v1(authorization_ref),
 configuration_version text NOT NULL CHECK (configuration_version='public_launch_20261210_v1'),
 checkout_enabled boolean NOT NULL DEFAULT false,
 fulfillment_enabled boolean NOT NULL DEFAULT false,
 portal_enabled boolean NOT NULL DEFAULT false,
 consumer_terms_approved boolean NOT NULL DEFAULT false,
 terms_url text NOT NULL CHECK (terms_url='https://playviralquiz.com/premium-billing-terms.html'),
 privacy_url text NOT NULL CHECK (privacy_url='https://playviralquiz.com/privacy.html'),
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
ALTER TABLE general_billing.public_launch_control_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_billing.public_launch_control_v1 FORCE ROW LEVEL SECURITY;
REVOKE ALL ON general_billing.public_launch_control_v1 FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO general_billing.public_launch_control_v1
 (authorization_ref,configuration_version,checkout_enabled,fulfillment_enabled,portal_enabled,
  consumer_terms_approved,terms_url,privacy_url)
VALUES ('operator_chat_20261210','public_launch_20261210_v1',true,true,true,true,
 'https://playviralquiz.com/premium-billing-terms.html','https://playviralquiz.com/privacy.html');

ALTER TABLE general_billing.plan_catalog DROP CONSTRAINT plan_catalog_canary_only_enabled_check;
ALTER TABLE general_billing.plan_catalog ADD CONSTRAINT plan_catalog_public_exact_enabled_check
 CHECK (enabled IS FALSE OR (enabled IS TRUE AND currency='AUD' AND grants_adult_access IS FALSE AND (
  (plan_id='general_pass_3d' AND amount_minor=299 AND billing_kind='one_time') OR
  (plan_id='general_premium_monthly' AND amount_minor=999 AND billing_kind='recurring') OR
  (plan_id='general_premium_annual' AND amount_minor=7999 AND billing_kind='recurring'))));
UPDATE general_billing.plan_catalog SET enabled=true
 WHERE plan_id IN ('general_pass_3d','general_premium_monthly','general_premium_annual');

-- This table is an idempotent purchase attempt, never payment evidence.
-- One current attempt across all plans prevents concurrent duplicate purchases.
CREATE TABLE general_billing.live_checkout_attempts_v1 (
 attempt_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id),
 plan_id text NOT NULL REFERENCES general_billing.plan_catalog(plan_id),
 stripe_customer_id text CHECK (stripe_customer_id IS NULL OR stripe_customer_id~'^cus_[A-Za-z0-9]+$'),
 stripe_checkout_id text UNIQUE CHECK (stripe_checkout_id IS NULL OR stripe_checkout_id~'^cs_live_[A-Za-z0-9]+$'),
 attempt_state text NOT NULL DEFAULT 'pending' CHECK (attempt_state IN ('pending','completed','expired')),
 created_at timestamptz NOT NULL DEFAULT date_trunc('second',statement_timestamp()),
 expires_at timestamptz NOT NULL,
 closed_at timestamptz,
 FOREIGN KEY (user_id,stripe_customer_id) REFERENCES general_billing.live_customer_bindings(user_id,stripe_customer_id),
 CHECK (isfinite(created_at) AND isfinite(expires_at) AND expires_at=created_at+interval '23 hours'),
 CHECK (stripe_checkout_id IS NULL OR stripe_customer_id IS NOT NULL),
 CHECK ((attempt_state='pending' AND closed_at IS NULL) OR (attempt_state<>'pending' AND closed_at IS NOT NULL))
);
CREATE UNIQUE INDEX live_checkout_one_pending_attempt_v1
 ON general_billing.live_checkout_attempts_v1(user_id) WHERE attempt_state='pending';
ALTER TABLE general_billing.live_checkout_attempts_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_billing.live_checkout_attempts_v1 FORCE ROW LEVEL SECURITY;
REVOKE ALL ON general_billing.live_checkout_attempts_v1 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.vq_live_public_launch_status_v1()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $f$
 SELECT jsonb_build_object(
  'ok',true,'configuration_version',c.configuration_version,
  'authorization_ref',c.authorization_ref,
  'operator_launch_authorized',a.authorization_ref IS NOT NULL,
  'checkout_authorized',coalesce(a.authorization_ref IS NOT NULL AND c.checkout_enabled AND c.fulfillment_enabled
    AND c.consumer_terms_approved AND b.enabled AND g.enabled,false),
  'fulfillment_authorized',coalesce(a.authorization_ref IS NOT NULL AND c.fulfillment_enabled
    AND b.enabled AND g.enabled,false),
  'customer_self_service_authorized',c.portal_enabled,
  'consumer_terms_approved',c.consumer_terms_approved,
  'terms_url',c.terms_url,'privacy_url',c.privacy_url,
  'live_e2e_verified',false)
 FROM general_billing.public_launch_control_v1 c
 LEFT JOIN general_billing.launch_authorizations_v1 a ON a.authorization_ref=c.authorization_ref
  AND a.authorization_source='explicit_user_instruction'
  AND a.authorization_scope='ordinary_premium_production_launch'
  AND a.authorization_status='authorized_with_live_e2e_deferred' AND a.revoked_at IS NULL
 LEFT JOIN general_billing.release_control b ON b.singleton=true
 LEFT JOIN general_content.release_control g ON g.singleton=true
 WHERE c.singleton=true;
$f$;
REVOKE ALL ON FUNCTION public.vq_live_public_launch_status_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_live_public_launch_status_v1() TO service_role;

-- Called inside the reservation/grant transaction. Share locks prevent an
-- operator revocation or pause from racing between authorization and grant.
CREATE FUNCTION general_billing.assert_public_launch_authorized_v1(p_action text)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $f$
DECLARE c general_billing.public_launch_control_v1%rowtype;
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'Owner only' USING ERRCODE='42501'; END IF;
 IF p_action NOT IN ('checkout','fulfillment') OR p_action IS NULL
 THEN RAISE EXCEPTION 'Unsupported launch action' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(867541,20261210);
 SELECT * INTO c FROM general_billing.public_launch_control_v1 WHERE singleton=true FOR SHARE;
 IF NOT FOUND OR (p_action='checkout' AND (NOT c.checkout_enabled OR NOT c.fulfillment_enabled OR NOT c.consumer_terms_approved))
  OR (p_action='fulfillment' AND NOT c.fulfillment_enabled)
 THEN RAISE EXCEPTION 'Public launch action paused' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM general_billing.launch_authorizations_v1 a
 WHERE a.authorization_ref=c.authorization_ref AND a.authorization_source='explicit_user_instruction'
  AND a.authorization_scope='ordinary_premium_production_launch'
  AND a.authorization_status='authorized_with_live_e2e_deferred' AND a.revoked_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Operator launch authorization absent or revoked' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM general_billing.release_control WHERE singleton AND enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Billing release paused' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM general_content.release_control WHERE singleton AND enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Content release paused' USING ERRCODE='42501'; END IF;
END $f$;
REVOKE ALL ON FUNCTION general_billing.assert_public_launch_authorized_v1(text)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.vq_live_public_checkout_control_v1(
 p_user_id uuid,p_plan_id text,p_action text DEFAULT 'begin',p_attempt_id uuid DEFAULT NULL,
 p_customer_id text DEFAULT NULL,p_checkout_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $f$
DECLARE
 a general_billing.live_checkout_attempts_v1%rowtype;
 v_price text; v_amount integer; v_kind text; v_customer text; v_created timestamptz;
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'Server role only' USING ERRCODE='42501'; END IF;
 IF p_user_id IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=p_user_id AND email_confirmed_at IS NOT NULL)
 THEN RETURN jsonb_build_object('ok',false,'reason','verified_user_required'); END IF;
 IF p_action IS NULL OR p_action NOT IN ('begin','bind_customer','save','expire')
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_action'); END IF;
 PERFORM general_billing.assert_public_launch_authorized_v1('checkout');
 SELECT amount_minor,billing_kind INTO v_amount,v_kind FROM general_billing.plan_catalog
 WHERE plan_id=p_plan_id AND enabled AND currency='AUD' AND NOT grants_adult_access FOR SHARE;
 v_price:=CASE p_plan_id
  WHEN 'general_pass_3d' THEN 'price_1Ukjbl6Y3OnFo1tHua6zVpMY'
  WHEN 'general_premium_monthly' THEN 'price_1Ukjbn6Y3OnFo1tHtILgD77t'
  WHEN 'general_premium_annual' THEN 'price_1Ukjbp6Y3OnFo1tHLn93KS8w' END;
 IF NOT FOUND OR v_price IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','plan_not_available'); END IF;
 SELECT stripe_customer_id INTO v_customer FROM general_billing.live_customer_bindings WHERE user_id=p_user_id;

 IF p_action='begin' THEN
  IF general_billing.live_general_entitlement_check_v1(p_user_id)
  THEN RETURN jsonb_build_object('ok',false,'reason','existing_membership'); END IF;
  SELECT * INTO a FROM general_billing.live_checkout_attempts_v1
   WHERE user_id=p_user_id AND attempt_state='pending' FOR UPDATE;
  IF FOUND AND a.stripe_checkout_id IS NOT NULL AND (
   EXISTS(SELECT 1 FROM general_billing.live_membership_periods p
    JOIN general_billing.live_checkout_reservations r ON r.stripe_checkout_id=a.stripe_checkout_id
    WHERE p.user_id=a.user_id AND p.stripe_customer_id=a.stripe_customer_id
     AND p.payment_verified AND r.user_id=a.user_id AND r.stripe_customer_id=a.stripe_customer_id
     AND (p.stripe_checkout_id=r.stripe_checkout_id OR p.stripe_subscription_id=r.stripe_subscription_id))
   OR EXISTS(SELECT 1 FROM general_billing.live_membership_suppressions s
    JOIN general_billing.live_checkout_reservations r ON r.stripe_checkout_id=a.stripe_checkout_id
    WHERE s.user_id=a.user_id AND s.stripe_customer_id=a.stripe_customer_id
     AND r.user_id=a.user_id AND r.stripe_customer_id=a.stripe_customer_id
     AND (s.stripe_checkout_id=r.stripe_checkout_id OR s.stripe_subscription_id=r.stripe_subscription_id)))
  THEN
   UPDATE general_billing.live_checkout_attempts_v1 SET attempt_state='completed',closed_at=statement_timestamp()
    WHERE attempt_id=a.attempt_id;
   a:=NULL;
  END IF;
  IF a.attempt_id IS NOT NULL AND a.plan_id<>p_plan_id
  THEN RETURN jsonb_build_object('ok',false,'reason','pending_checkout','pending_plan_id',a.plan_id); END IF;
  IF a.attempt_id IS NULL THEN
   v_created:=date_trunc('second',statement_timestamp());
   INSERT INTO general_billing.live_checkout_attempts_v1(user_id,plan_id,stripe_customer_id,created_at,expires_at)
   VALUES(p_user_id,p_plan_id,v_customer,v_created,v_created+interval '23 hours') RETURNING * INTO a;
  END IF;
 ELSE
  SELECT * INTO a FROM general_billing.live_checkout_attempts_v1
   WHERE attempt_id=p_attempt_id AND user_id=p_user_id AND plan_id=p_plan_id AND attempt_state='pending' FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','attempt_not_found'); END IF;
  IF p_action='bind_customer' THEN
   IF p_customer_id IS NULL OR p_customer_id!~'^cus_[A-Za-z0-9]+$'
   THEN RETURN jsonb_build_object('ok',false,'reason','invalid_provider_reference'); END IF;
   IF (v_customer IS NOT NULL AND v_customer<>p_customer_id)
   OR (a.stripe_customer_id IS NOT NULL AND a.stripe_customer_id<>p_customer_id)
   OR EXISTS(SELECT 1 FROM general_billing.live_customer_bindings WHERE stripe_customer_id=p_customer_id AND user_id<>p_user_id)
   THEN RAISE EXCEPTION 'Customer ownership mismatch' USING ERRCODE='23505'; END IF;
   INSERT INTO general_billing.live_customer_bindings(user_id,stripe_customer_id,stripe_account_id,provider_verified)
   VALUES(p_user_id,p_customer_id,'acct_1Ujciy6Y3OnFo1tH',false) ON CONFLICT(user_id) DO NOTHING;
   UPDATE general_billing.live_checkout_attempts_v1 SET stripe_customer_id=p_customer_id
    WHERE attempt_id=a.attempt_id RETURNING * INTO a;
  ELSIF p_action='save' THEN
   IF p_customer_id IS NULL OR p_customer_id IS DISTINCT FROM a.stripe_customer_id
   OR p_customer_id IS DISTINCT FROM v_customer
   OR p_checkout_id IS NULL OR p_checkout_id!~'^cs_live_[A-Za-z0-9]+$'
   THEN RETURN jsonb_build_object('ok',false,'reason','invalid_provider_reference'); END IF;
   IF a.stripe_checkout_id IS NOT NULL AND a.stripe_checkout_id<>p_checkout_id
   THEN RAISE EXCEPTION 'Immutable checkout attempt mismatch' USING ERRCODE='23505'; END IF;
   INSERT INTO general_billing.live_checkout_reservations
    (user_id,plan_id,stripe_customer_id,stripe_price_id,stripe_checkout_id,created_at)
   VALUES(p_user_id,p_plan_id,p_customer_id,v_price,p_checkout_id,a.created_at)
   ON CONFLICT(stripe_checkout_id) DO NOTHING;
   IF NOT EXISTS(SELECT 1 FROM general_billing.live_checkout_reservations
    WHERE stripe_checkout_id=p_checkout_id AND user_id=p_user_id AND stripe_customer_id=p_customer_id
     AND plan_id=p_plan_id AND stripe_price_id=v_price)
   THEN RAISE EXCEPTION 'Checkout reservation owner mismatch' USING ERRCODE='23505'; END IF;
   UPDATE general_billing.live_checkout_attempts_v1 SET stripe_checkout_id=p_checkout_id
    WHERE attempt_id=a.attempt_id RETURNING * INTO a;
  ELSE
   -- Edge must verify current Stripe status=expired. A lost response with no
   -- saved ID requires complete provider enumeration for this exact nonce,
   -- no match, and passage of the persisted Stripe expiration deadline.
   IF p_checkout_id IS DISTINCT FROM a.stripe_checkout_id
    OR (a.stripe_checkout_id IS NULL AND a.expires_at>statement_timestamp())
   THEN RETURN jsonb_build_object('ok',false,'reason','checkout_not_expired'); END IF;
   IF EXISTS(SELECT 1 FROM general_billing.live_membership_periods p
    WHERE p.user_id=p_user_id AND p.stripe_customer_id=a.stripe_customer_id AND p.payment_verified
     AND (p.stripe_checkout_id=a.stripe_checkout_id OR p.stripe_subscription_id IN (
      SELECT r.stripe_subscription_id FROM general_billing.live_checkout_reservations r
       WHERE r.stripe_checkout_id=a.stripe_checkout_id AND r.user_id=p_user_id)))
   THEN RETURN jsonb_build_object('ok',false,'reason','payment_processing'); END IF;
   UPDATE general_billing.live_checkout_attempts_v1 SET attempt_state='expired',closed_at=statement_timestamp()
    WHERE attempt_id=a.attempt_id RETURNING * INTO a;
  END IF;
 END IF;
 RETURN jsonb_build_object('ok',true,'attempt_id',a.attempt_id,'plan_id',a.plan_id,
  'reserved',p_action='save' AND a.stripe_checkout_id IS NOT NULL,
  'attempt_state',a.attempt_state,'created_at',a.created_at,'expires_at',a.expires_at,
  'bound_customer_id',a.stripe_customer_id,'checkout_id',a.stripe_checkout_id,
  'price_id',v_price,'amount_minor',v_amount,'currency','AUD','billing_kind',v_kind,'adult_access',false);
END $f$;
REVOKE ALL ON FUNCTION public.vq_live_public_checkout_control_v1(uuid,text,text,uuid,text,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_live_public_checkout_control_v1(uuid,text,text,uuid,text,text) TO service_role;

-- Original financial evidence checks remain unchanged. Only these wrappers
-- may invoke them from the service role, under durable launch authorization.
CREATE FUNCTION public.vq_live_public_fulfill_3day_v1(
 p_event_id text,p_event_created timestamptz,p_user_id uuid,p_customer text,
 p_checkout text,p_period_start timestamptz,p_event_type text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $f$
BEGIN
 PERFORM general_billing.assert_public_launch_authorized_v1('fulfillment');
 RETURN public.vq_live_fulfill_3day_v2(p_event_id,p_event_created,p_user_id,p_customer,p_checkout,p_period_start,p_event_type);
END $f$;
CREATE FUNCTION public.vq_live_public_fulfill_subscription_v1(
 p_event_id text,p_event_created timestamptz,p_user_id uuid,p_customer text,p_checkout text,
 p_subscription text,p_invoice text,p_plan text,p_price text,p_period_start timestamptz,p_period_end timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $f$
BEGIN
 PERFORM general_billing.assert_public_launch_authorized_v1('fulfillment');
 RETURN public.vq_live_fulfill_subscription_v1(p_event_id,p_event_created,p_user_id,p_customer,p_checkout,
  p_subscription,p_invoice,p_plan,p_price,p_period_start,p_period_end);
END $f$;
REVOKE ALL ON FUNCTION public.vq_live_public_fulfill_3day_v1(text,timestamptz,uuid,text,text,timestamptz,text)
 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.vq_live_public_fulfill_subscription_v1(text,timestamptz,uuid,text,text,text,text,text,text,timestamptz,timestamptz)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_live_public_fulfill_3day_v1(text,timestamptz,uuid,text,text,timestamptz,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.vq_live_public_fulfill_subscription_v1(text,timestamptz,uuid,text,text,text,text,text,text,timestamptz,timestamptz) TO service_role;
DO $retire$
DECLARE f record;
BEGIN
 FOR f IN SELECT p.oid::regprocedure AS signature FROM pg_catalog.pg_proc p
 JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname IN ('vq_live_checkout_control_v1',
  'vq_live_fulfill_3day_v1','vq_live_fulfill_3day_v2','vq_live_fulfill_subscription_v1')
 LOOP EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated,service_role',f.signature); END LOOP;
END $retire$;
COMMIT;
