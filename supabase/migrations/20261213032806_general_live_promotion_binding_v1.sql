-- Deployment candidate only. Does not enable Checkout, fulfillment or promotions.
-- Apply after the existing public-launch ledger in an owner-controlled rollout.
BEGIN;
DO $pre$
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'Database owner required' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(867541,20261210);
 IF to_regclass('general_billing.live_checkout_attempts_v1') IS NULL
 OR to_regclass('general_billing.live_checkout_reservations') IS NULL
 THEN RAISE EXCEPTION 'Existing checkout ledger required'; END IF;
END $pre$;

CREATE TABLE general_billing.live_promotion_control_v1 (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton=true),
 enabled boolean NOT NULL DEFAULT false,
 installed_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
INSERT INTO general_billing.live_promotion_control_v1(singleton) VALUES(true);
ALTER TABLE general_billing.live_promotion_control_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_billing.live_promotion_control_v1 FORCE ROW LEVEL SECURITY;
REVOKE ALL ON general_billing.live_promotion_control_v1 FROM PUBLIC,anon,authenticated,service_role;

-- A NULL selection explicitly freezes full-price Checkout. It is not an
-- invitation to attach a different code on a retry or in a concurrent request.
CREATE TABLE general_billing.live_checkout_promotions_v1 (
 attempt_id uuid PRIMARY KEY REFERENCES general_billing.live_checkout_attempts_v1(attempt_id),
 selection jsonb,
 recorded_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 create_token uuid,
 create_started_at timestamptz,
 rejected_at timestamptz,
 CHECK(selection IS NULL OR jsonb_typeof(selection)='object'),
 CHECK((create_token IS NULL AND create_started_at IS NULL AND rejected_at IS NULL)
  OR (selection IS NOT NULL AND create_token IS NOT NULL AND create_started_at IS NOT NULL))
);
ALTER TABLE general_billing.live_checkout_promotions_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_billing.live_checkout_promotions_v1 FORCE ROW LEVEL SECURITY;
REVOKE ALL ON general_billing.live_checkout_promotions_v1 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.vq_live_checkout_promotion_v1(
 p_action text,p_user_id uuid DEFAULT NULL,p_plan_id text DEFAULT NULL,
 p_attempt_id uuid DEFAULT NULL,p_customer_id text DEFAULT NULL,p_selection jsonb DEFAULT NULL,
 p_create_token uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $f$
DECLARE
 a general_billing.live_checkout_attempts_v1%rowtype;
 c general_billing.live_promotion_control_v1%rowtype;
 prior general_billing.live_checkout_promotions_v1%rowtype;
 gross integer;
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'Server role only' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(867541,20261210);
 SELECT * INTO c FROM general_billing.live_promotion_control_v1 WHERE singleton FOR SHARE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','promotion_code_unavailable'); END IF;
 IF p_action='status' THEN RETURN jsonb_build_object('ok',true,'enabled',c.enabled); END IF;
 IF p_action NOT IN ('reserve','read','claim','reject') OR p_action IS NULL
 THEN RETURN jsonb_build_object('ok',false,'reason','promotion_code_unavailable'); END IF;
 PERFORM general_billing.assert_public_launch_authorized_v1('checkout');
 SELECT * INTO a FROM general_billing.live_checkout_attempts_v1
 WHERE attempt_id=p_attempt_id AND user_id=p_user_id AND plan_id=p_plan_id
  AND stripe_customer_id=p_customer_id AND attempt_state='pending' FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','promotion_code_conflict'); END IF;
 SELECT * INTO prior FROM general_billing.live_checkout_promotions_v1 WHERE attempt_id=a.attempt_id;
 IF p_action='read' THEN
  RETURN jsonb_build_object('ok',true,'bound',FOUND,'selection',prior.selection);
 END IF;
 IF p_action IN ('claim','reject') THEN
  IF NOT FOUND OR prior.selection IS NULL OR a.stripe_checkout_id IS NOT NULL OR p_create_token IS NULL
  THEN RETURN jsonb_build_object('ok',false,'reason','promotion_code_conflict'); END IF;
  IF p_action='claim' THEN
   IF NOT c.enabled THEN RETURN jsonb_build_object('ok',false,'reason','promotion_code_unavailable'); END IF;
   IF prior.create_token IS NOT NULL
   THEN RETURN jsonb_build_object('ok',false,'reason','promotion_code_pending'); END IF;
   -- A non-transferable creation claim prevents a second Edge request from
   -- racing a definite rejection against an accepted but unsaved Checkout.
   -- Unknown results are never released or re-leased; recovery reads Stripe.
   UPDATE general_billing.live_checkout_promotions_v1
    SET create_token=p_create_token,create_started_at=statement_timestamp() WHERE attempt_id=a.attempt_id;
   RETURN jsonb_build_object('ok',true,'claimed',true);
  END IF;
  IF prior.create_token IS DISTINCT FROM p_create_token OR prior.rejected_at IS NOT NULL
  THEN RETURN jsonb_build_object('ok',false,'reason','promotion_code_conflict'); END IF;
  -- Only the sole creator may record an explicit provider validation rejection
  -- after proving no session for this attempt exists. No payment is revoked.
  UPDATE general_billing.live_checkout_promotions_v1 SET rejected_at=statement_timestamp() WHERE attempt_id=a.attempt_id;
  UPDATE general_billing.live_checkout_attempts_v1
   SET attempt_state='expired',closed_at=statement_timestamp() WHERE attempt_id=a.attempt_id;
  RETURN jsonb_build_object('ok',true,'released',true);
 END IF;
 IF FOUND THEN
  IF prior.selection IS DISTINCT FROM p_selection
  THEN RETURN jsonb_build_object('ok',false,'reason','promotion_code_conflict'); END IF;
  RETURN jsonb_build_object('ok',true,'bound',true,'selection',prior.selection);
 END IF;
 IF p_selection IS NOT NULL THEN
  IF NOT c.enabled THEN RETURN jsonb_build_object('ok',false,'reason','promotion_code_unavailable'); END IF;
  -- An old, possibly interrupted request may already have reached Stripe.
  IF a.stripe_checkout_id IS NOT NULL OR a.created_at<c.installed_at
  THEN RETURN jsonb_build_object('ok',false,'reason','promotion_code_conflict'); END IF;
  SELECT amount_minor INTO gross FROM general_billing.plan_catalog WHERE plan_id=p_plan_id;
  IF NOT coalesce(jsonb_typeof(p_selection)='object'
   AND p_selection-ARRAY['version','promotion_id','coupon_id','code_fingerprint','gross','kind','value','duration','duration_months']='{}'::jsonb
   AND p_selection->'version'='1'::jsonb
   AND p_selection->>'promotion_id'~'^promo_[A-Za-z0-9]+$'
   AND p_selection->>'coupon_id'~'^[A-Za-z0-9_-]{1,128}$'
   AND p_selection->>'code_fingerprint'~'^[0-9a-f]{64}$'
   AND p_selection->'gross'=to_jsonb(gross)
   AND jsonb_typeof(p_selection->'value')='number'
   AND ((p_selection->>'kind'='amount' AND (p_selection->>'value')::numeric>0
     AND gross-(p_selection->>'value')::numeric>=50 AND (p_selection->>'value')::numeric=trunc((p_selection->>'value')::numeric))
    OR (p_selection->>'kind'='percent' AND (p_selection->>'value')::numeric>0 AND (p_selection->>'value')::numeric<100
     AND floor(gross*(p_selection->>'value')::numeric/100)>=1
     AND gross-ceil(gross*(p_selection->>'value')::numeric/100)>=50))
   AND ((p_selection->>'duration' IN ('once','forever') AND p_selection->'duration_months'='null'::jsonb)
    OR (p_selection->>'duration'='repeating' AND jsonb_typeof(p_selection->'duration_months')='number'
     AND (p_selection->>'duration_months')::numeric>0
     AND (p_selection->>'duration_months')::numeric=trunc((p_selection->>'duration_months')::numeric))),false)
  THEN RETURN jsonb_build_object('ok',false,'reason','promotion_code_invalid'); END IF;
 END IF;
 INSERT INTO general_billing.live_checkout_promotions_v1(attempt_id,selection) VALUES(a.attempt_id,p_selection);
 RETURN jsonb_build_object('ok',true,'bound',true,'selection',p_selection);
END $f$;
REVOKE ALL ON FUNCTION public.vq_live_checkout_promotion_v1(text,uuid,text,uuid,text,jsonb,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_live_checkout_promotion_v1(text,uuid,text,uuid,text,jsonb,uuid) TO service_role;

-- Historical verification continues when new promotions are paused. The
-- existing fulfillment authorization remains independently required to grant.
CREATE FUNCTION public.vq_live_promotion_lookup_v1(p_customer text,p_checkout text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $f$
 SELECT jsonb_build_object('ok',true,'user_id',r.user_id,'customer_id',r.stripe_customer_id,
  'checkout_id',r.stripe_checkout_id,'plan_id',r.plan_id,'price_id',r.stripe_price_id,'selection',p.selection)
 FROM general_billing.live_checkout_reservations r
 JOIN general_billing.live_checkout_attempts_v1 a ON a.stripe_checkout_id=r.stripe_checkout_id
  AND a.user_id=r.user_id AND a.stripe_customer_id=r.stripe_customer_id AND a.plan_id=r.plan_id
 JOIN general_billing.live_checkout_promotions_v1 p ON p.attempt_id=a.attempt_id
 WHERE r.stripe_customer_id=p_customer AND r.stripe_checkout_id=p_checkout;
$f$;
REVOKE ALL ON FUNCTION public.vq_live_promotion_lookup_v1(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_live_promotion_lookup_v1(text,text) TO service_role;
COMMIT;
