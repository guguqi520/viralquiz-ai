-- Fix TEST-only receipt ingestion regression discovered after a real
-- Stripe Sandbox AUD 2.99 checkout.session.completed payment.
-- A real Stripe Checkout Session ID is cs_test_<alphanumeric>, not
-- cs_<alphanumeric>. The previous regexp rejected every real TEST Checkout
-- session with SQLSTATE 22023. This migration narrows the accepted Checkout
-- IDs to cs_test_ only and DOES NOT allow cs_live_.
-- Preserve all existing scope, customer FK, idempotency and release gates.
-- No Stripe charge, refund, release or data-row mutation in this migration.
CREATE OR REPLACE FUNCTION general_billing.record_reconciled_test_event(
  p_event_id text,
  p_user_id uuid,
  p_stripe_account_id text,
  p_stripe_customer_id text,
  p_purchase_id text,
  p_plan_id text,
  p_event_type text,
  p_financial_status text,
  p_period_starts_at timestamptz,
  p_period_ends_at timestamptz
) RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $body$
DECLARE
  v_existing general_billing.test_purchase_events%ROWTYPE;
  v_kind text;
  v_recorded_id bigint;
BEGIN
  IF current_user NOT IN ('postgres','service_role') THEN
    RAISE EXCEPTION 'Trusted database owner required' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL OR
     p_event_id !~ '^evt_[A-Za-z0-9]{8,}$' OR
     p_stripe_account_id !~ '^acct_[A-Za-z0-9]+$' OR
     p_stripe_customer_id !~ '^cus_[A-Za-z0-9]+$' OR
     p_purchase_id !~ '^(sub_[A-Za-z0-9]+|cs_test_[A-Za-z0-9]+|pi_[A-Za-z0-9]+) OR
     p_event_type NOT IN (
       'checkout.session.completed', 'checkout.session.async_payment_succeeded',
       'invoice.paid', 'customer.subscription.updated') OR
     p_period_starts_at IS NULL OR p_period_ends_at IS NULL OR
     p_period_starts_at > pg_catalog.now() OR
     p_period_ends_at <= pg_catalog.now() THEN
    RAISE EXCEPTION 'Invalid independently verified TEST event evidence'
      USING ERRCODE = '22023';
  END IF;

  SELECT pc.billing_kind INTO v_kind
  FROM general_billing.plan_catalog AS pc
  WHERE pc.plan_id = p_plan_id AND pc.enabled = false
    AND pc.grants_adult_access = false AND pc.currency = 'AUD';
  IF v_kind IS NULL THEN
    RAISE EXCEPTION 'Unrecognized or enabled plan' USING ERRCODE = '22023';
  END IF;
  IF (v_kind = 'one_time' AND
      (p_plan_id <> 'general_pass_3d' OR p_financial_status <> 'paid' OR
       p_event_type NOT IN ('checkout.session.completed',
                           'checkout.session.async_payment_succeeded') OR
       p_period_ends_at <> p_period_starts_at + interval '3 days'))
     OR (v_kind = 'recurring' AND
      (p_plan_id NOT IN ('general_premium_monthly', 'general_premium_annual') OR
       p_financial_status <> 'active' OR
       p_event_type NOT IN ('invoice.paid', 'customer.subscription.updated'))) THEN
    RAISE EXCEPTION 'Plan and payment state mismatch' USING ERRCODE = '22023';
  END IF;

  -- The composite FK still enforces the preverified user/account/customer.
  -- Conflicting duplicate receipts are rejected instead of silently ignored.
  INSERT INTO general_billing.test_purchase_events
    (provider,event_id,user_id,plan_id,provider_customer_id,
     provider_purchase_id,event_type,financial_status,period_starts_at,
     period_ends_at,stripe_account_id,livemode)
  VALUES
    ('stripe_test',p_event_id,p_user_id,p_plan_id,p_stripe_customer_id,
     p_purchase_id,p_event_type,p_financial_status,p_period_starts_at,
     p_period_ends_at,p_stripe_account_id,false)
  ON CONFLICT (provider,event_id) DO NOTHING
  RETURNING id INTO v_recorded_id;

  IF v_recorded_id IS NOT NULL THEN RETURN 'recorded'; END IF;

  SELECT * INTO v_existing FROM general_billing.test_purchase_events
    WHERE provider='stripe_test' AND event_id=p_event_id;
  IF NOT FOUND OR
     v_existing.user_id IS DISTINCT FROM p_user_id OR
     v_existing.plan_id IS DISTINCT FROM p_plan_id OR
     v_existing.stripe_account_id IS DISTINCT FROM p_stripe_account_id OR
     v_existing.provider_customer_id IS DISTINCT FROM p_stripe_customer_id OR
     v_existing.provider_purchase_id IS DISTINCT FROM p_purchase_id OR
     v_existing.event_type IS DISTINCT FROM p_event_type OR
     v_existing.financial_status IS DISTINCT FROM p_financial_status OR
     v_existing.period_starts_at IS DISTINCT FROM p_period_starts_at OR
     v_existing.period_ends_at IS DISTINCT FROM p_period_ends_at OR
     v_existing.livemode IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Conflicting duplicate Stripe TEST event' USING ERRCODE='23505';
  END IF;
  RETURN 'already_recorded';
END;
$body$;

 OR
     p_event_type NOT IN (
       'checkout.session.completed', 'checkout.session.async_payment_succeeded',
       'invoice.paid', 'customer.subscription.updated') OR
     p_period_starts_at IS NULL OR p_period_ends_at IS NULL OR
     p_period_starts_at > pg_catalog.now() OR
     p_period_ends_at <= pg_catalog.now() THEN
    RAISE EXCEPTION 'Invalid independently verified TEST event evidence'
      USING ERRCODE = '22023';
  END IF;

  SELECT pc.billing_kind INTO v_kind
  FROM general_billing.plan_catalog AS pc
  WHERE pc.plan_id = p_plan_id AND pc.enabled = false
    AND pc.grants_adult_access = false AND pc.currency = 'AUD';
  IF v_kind IS NULL THEN
    RAISE EXCEPTION 'Unrecognized or enabled plan' USING ERRCODE = '22023';
  END IF;
  IF (v_kind = 'one_time' AND
      (p_plan_id <> 'general_pass_3d' OR p_financial_status <> 'paid' OR
       p_event_type NOT IN ('checkout.session.completed',
                           'checkout.session.async_payment_succeeded') OR
       p_period_ends_at <> p_period_starts_at + interval '3 days'))
     OR (v_kind = 'recurring' AND
      (p_plan_id NOT IN ('general_premium_monthly', 'general_premium_annual') OR
       p_financial_status <> 'active' OR
       p_event_type NOT IN ('invoice.paid', 'customer.subscription.updated'))) THEN
    RAISE EXCEPTION 'Plan and payment state mismatch' USING ERRCODE = '22023';
  END IF;

  -- The composite FK still enforces the preverified user/account/customer.
  -- Conflicting duplicate receipts are rejected instead of silently ignored.
  INSERT INTO general_billing.test_purchase_events
    (provider,event_id,user_id,plan_id,provider_customer_id,
     provider_purchase_id,event_type,financial_status,period_starts_at,
     period_ends_at,stripe_account_id,livemode)
  VALUES
    ('stripe_test',p_event_id,p_user_id,p_plan_id,p_stripe_customer_id,
     p_purchase_id,p_event_type,p_financial_status,p_period_starts_at,
     p_period_ends_at,p_stripe_account_id,false)
  ON CONFLICT (provider,event_id) DO NOTHING
  RETURNING id INTO v_recorded_id;

  IF v_recorded_id IS NOT NULL THEN RETURN 'recorded'; END IF;

  SELECT * INTO v_existing FROM general_billing.test_purchase_events
    WHERE provider='stripe_test' AND event_id=p_event_id;
  IF NOT FOUND OR
     v_existing.user_id IS DISTINCT FROM p_user_id OR
     v_existing.plan_id IS DISTINCT FROM p_plan_id OR
     v_existing.stripe_account_id IS DISTINCT FROM p_stripe_account_id OR
     v_existing.provider_customer_id IS DISTINCT FROM p_stripe_customer_id OR
     v_existing.provider_purchase_id IS DISTINCT FROM p_purchase_id OR
     v_existing.event_type IS DISTINCT FROM p_event_type OR
     v_existing.financial_status IS DISTINCT FROM p_financial_status OR
     v_existing.period_starts_at IS DISTINCT FROM p_period_starts_at OR
     v_existing.period_ends_at IS DISTINCT FROM p_period_ends_at OR
     v_existing.livemode IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Conflicting duplicate Stripe TEST event' USING ERRCODE='23505';
  END IF;
  RETURN 'already_recorded';
END;
$body$;


-- Preserve restricted SECURITY INVOKER worker role privileges.
REVOKE ALL ON FUNCTION general_billing.record_reconciled_test_event(
  text,uuid,text,text,text,text,text,text,timestamptz,timestamptz
) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION general_billing.record_reconciled_test_event(
  text,uuid,text,text,text,text,text,text,timestamptz,timestamptz
) TO service_role;
