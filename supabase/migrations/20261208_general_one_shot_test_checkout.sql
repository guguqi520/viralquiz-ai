-- ViralQuiz ordinary Premium: ONE-SHOT Stripe TEST Checkout reservation.
-- Neither this migration nor its RPCs create a Stripe Session or grant access.
-- Browser roles have no access; trusted Edge service_role is the only caller.
CREATE TABLE general_billing.test_checkout_reservations (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_account_id text NOT NULL DEFAULT 'acct_1Ujciy6Y3OnFo1tH'
    CHECK (stripe_account_id='acct_1Ujciy6Y3OnFo1tH'),
  plan_id text NOT NULL REFERENCES general_billing.plan_catalog(plan_id),
  stripe_price_id text NOT NULL,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','recorded')),
  stripe_session_id text UNIQUE,
  reserved_at timestamptz NOT NULL DEFAULT now(),
  recorded_at timestamptz,
  PRIMARY KEY (user_id,stripe_account_id),
  CONSTRAINT exact_general_test_price CHECK (
    (plan_id='general_pass_3d' AND stripe_price_id='price_1UkMG96Y3OnFo1tH4LEWPqpE') OR
    (plan_id='general_premium_monthly' AND stripe_price_id='price_1UkMGB6Y3OnFo1tHOvAEd9sB') OR
    (plan_id='general_premium_annual' AND stripe_price_id='price_1UkMGD6Y3OnFo1tHq0iZDVBn')
  ),
  CONSTRAINT checkout_state_consistent CHECK (
    (state='pending' AND stripe_session_id IS NULL AND recorded_at IS NULL) OR
    (state='recorded' AND stripe_session_id ~ '^cs_test_[A-Za-z0-9]+$' AND recorded_at IS NOT NULL)
  )
);
ALTER TABLE general_billing.test_checkout_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON general_billing.test_checkout_reservations FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON general_billing.test_checkout_reservations TO service_role;

CREATE OR REPLACE FUNCTION general_billing.reserve_one_test_checkout(
  p_user_id uuid,p_account text,p_plan_id text,p_price_id text
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $body$
DECLARE v_count integer;
BEGIN
  IF current_user NOT IN ('postgres','service_role') THEN
    RAISE EXCEPTION 'Trusted backend required' USING ERRCODE='42501';
  END IF;
  IF p_user_id IS NULL OR p_account <> 'acct_1Ujciy6Y3OnFo1tH'
     OR (p_plan_id,p_price_id) NOT IN (
       ('general_pass_3d','price_1UkMG96Y3OnFo1tH4LEWPqpE'),
       ('general_premium_monthly','price_1UkMGB6Y3OnFo1tHOvAEd9sB'),
       ('general_premium_annual','price_1UkMGD6Y3OnFo1tHq0iZDVBn'))
    THEN RAISE EXCEPTION 'Invalid test Checkout plan'
      USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS (
       SELECT 1 FROM general_billing.test_customer_bindings
       WHERE user_id=p_user_id AND stripe_account_id=p_account
       AND livemode=false AND verified_source='stripe_test_api_independent_lookup'
     ) OR EXISTS (
       SELECT 1 FROM general_billing.test_purchase_events WHERE user_id=p_user_id
     ) OR NOT EXISTS (
       SELECT 1 FROM general_billing.plan_catalog
       WHERE plan_id=p_plan_id AND enabled=false AND grants_adult_access=false
     ) OR NOT EXISTS (
       SELECT 1 FROM general_billing.release_control
       WHERE singleton=true AND enabled=false
     )
    THEN RAISE EXCEPTION 'Unverified or released test environment'
      USING ERRCODE='42501';
  END IF;
  -- No reset or automatic retry. Any failure after this insert leaves a
  -- durable reservation; a privileged operator must reconcile manually.
  INSERT INTO general_billing.test_checkout_reservations(
    user_id,stripe_account_id,plan_id,stripe_price_id)
  VALUES(p_user_id,p_account,p_plan_id,p_price_id)
  ON CONFLICT(user_id,stripe_account_id) DO NOTHING;
  GET DIAGNOSTICS v_count=ROW_COUNT;
  IF v_count=1 THEN RETURN 'reserved'; END IF;
  RETURN 'requires_review';
END;
$body$;

CREATE OR REPLACE FUNCTION general_billing.complete_one_test_checkout(
  p_user_id uuid,p_account text,p_session_id text
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $body$
DECLARE v_row general_billing.test_checkout_reservations%ROWTYPE;
BEGIN
  IF current_user NOT IN ('postgres','service_role') THEN
    RAISE EXCEPTION 'Trusted backend required' USING ERRCODE='42501';
  END IF;
  IF p_account <> 'acct_1Ujciy6Y3OnFo1tH' OR
     p_session_id !~ '^cs_test_[A-Za-z0-9]+$' THEN
    RAISE EXCEPTION 'Invalid test session identifier' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_row FROM general_billing.test_checkout_reservations
  WHERE user_id=p_user_id AND stripe_account_id=p_account FOR UPDATE;
  IF NOT FOUND OR v_row.state <> 'pending' OR v_row.stripe_session_id IS NOT NULL THEN
    RAISE EXCEPTION 'No pending reservation for test session' USING ERRCODE='23514';
  END IF;
  UPDATE general_billing.test_checkout_reservations SET
    state='recorded',stripe_session_id=p_session_id,recorded_at=pg_catalog.now()
  WHERE user_id=p_user_id AND stripe_account_id=p_account;
  RETURN 'recorded';
END;
$body$;

REVOKE ALL ON FUNCTION general_billing.reserve_one_test_checkout(uuid,text,text,text)
  FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION general_billing.complete_one_test_checkout(uuid,text,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION general_billing.reserve_one_test_checkout(uuid,text,text,text)
  TO service_role;
GRANT EXECUTE ON FUNCTION general_billing.complete_one_test_checkout(uuid,text,text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.general_test_checkout_reserve(
  p_user_id uuid,p_plan_id text,p_price_id text
) RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path=''
AS $sql$
 SELECT general_billing.reserve_one_test_checkout(
   p_user_id,'acct_1Ujciy6Y3OnFo1tH',p_plan_id,p_price_id);
$sql$;
CREATE OR REPLACE FUNCTION public.general_test_checkout_complete(
  p_user_id uuid,p_session_id text
) RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path=''
AS $sql$
 SELECT general_billing.complete_one_test_checkout(
   p_user_id,'acct_1Ujciy6Y3OnFo1tH',p_session_id);
$sql$;
REVOKE ALL ON FUNCTION public.general_test_checkout_reserve(uuid,text,text)
  FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.general_test_checkout_complete(uuid,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.general_test_checkout_reserve(uuid,text,text)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.general_test_checkout_complete(uuid,text)
  TO service_role;

-- Note: this database reservation is NOT a paid receipt or entitlement.
-- Still require server-side Stripe TEST price verification + authenticated
-- allowlisted user + separate feature flag prior to any Session creation.
