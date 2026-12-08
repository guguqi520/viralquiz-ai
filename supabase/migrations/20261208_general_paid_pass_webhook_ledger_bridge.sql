-- General-only TEST 3-day pass webhook ledger bridge.
-- Preserves ordinary and historical adult release switches OFF.
-- Only the Supabase service_role can call these SECURITY INVOKER RPCs.
-- This migration DOES NOT activate a Stripe destination, sell a pass,
-- grant premium or adult access, or create any customer/payment.
CREATE OR REPLACE FUNCTION public.general_test_bound_user_for_customer(
  p_customer_id text
) RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path=''
AS $sql$
  SELECT b.user_id FROM general_billing.test_customer_bindings b
   WHERE b.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
     AND b.stripe_customer_id=p_customer_id
     AND b.livemode=false
     AND b.verified_source='stripe_test_api_independent_lookup'
   LIMIT 1;
$sql$;
REVOKE ALL ON FUNCTION public.general_test_bound_user_for_customer(text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.general_test_bound_user_for_customer(text)
 TO service_role;

CREATE OR REPLACE FUNCTION public.general_test_paid_pass_reservation_matches(
 p_user_id uuid,p_session_id text
) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path=''
AS $sql$
 SELECT EXISTS(
   SELECT 1 FROM general_billing.test_checkout_reservations r
   WHERE r.user_id=p_user_id
     AND r.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
     AND r.plan_id='general_pass_3d'
     AND r.stripe_price_id='price_1UkMG96Y3OnFo1tH4LEWPqpE'
     AND r.state='recorded' AND r.stripe_session_id=p_session_id
 );
$sql$;
REVOKE ALL ON FUNCTION public.general_test_paid_pass_reservation_matches(uuid,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.general_test_paid_pass_reservation_matches(uuid,text)
 TO service_role;

-- Adapt the audited owner-only writer to allow the privileged service caller.
-- Keep original idempotency, exact duplicate comparison, general-only plan
-- gate, and TEST-only ledger storage. No SECURITY DEFINER is introduced.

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
     p_purchase_id !~ '^(sub_|cs_|pi_)[A-Za-z0-9]+$' OR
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

GRANT SELECT ON general_billing.plan_catalog TO service_role;
GRANT SELECT ON general_billing.release_control TO service_role;
GRANT USAGE ON SEQUENCE general_billing.test_purchase_events_id_seq TO service_role;
GRANT SELECT,INSERT ON general_billing.test_purchase_events TO service_role;
GRANT USAGE ON SCHEMA general_billing TO service_role;
REVOKE ALL ON FUNCTION general_billing.record_reconciled_test_event(
  text,uuid,text,text,text,text,text,text,timestamptz,timestamptz
) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION general_billing.record_reconciled_test_event(
  text,uuid,text,text,text,text,text,text,timestamptz,timestamptz
) TO service_role;

CREATE OR REPLACE FUNCTION public.general_test_record_verified_paid_pass(
 p_event_id text,p_user_id uuid,p_customer_id text,p_session_id text,
 p_period_starts_at timestamptz,p_period_ends_at timestamptz
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $body$
DECLARE v_valid boolean;
BEGIN
 IF current_user NOT IN ('postgres','service_role') THEN
   RAISE EXCEPTION 'Restricted Stripe TEST worker only' USING ERRCODE='42501';
 END IF;
 IF p_user_id IS NULL OR p_event_id !~ '^evt_[A-Za-z0-9]{8,}$'
    OR p_customer_id !~ '^cus_[A-Za-z0-9]+$'
    OR p_session_id !~ '^cs_test_[A-Za-z0-9]+$'
    OR p_period_starts_at IS NULL OR p_period_ends_at IS NULL OR
       p_period_ends_at <> p_period_starts_at + interval '3 days' THEN
   RAISE EXCEPTION 'Invalid paid-pass receipt arguments' USING ERRCODE='22023';
 END IF;

 SELECT EXISTS (
   SELECT 1 FROM general_billing.test_checkout_reservations r
   JOIN general_billing.test_customer_bindings b
     ON b.user_id=r.user_id AND b.stripe_account_id=r.stripe_account_id
   WHERE r.user_id=p_user_id
     AND r.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
     AND r.plan_id='general_pass_3d'
     AND r.stripe_price_id='price_1UkMG96Y3OnFo1tH4LEWPqpE'
     AND r.state='recorded' AND r.stripe_session_id=p_session_id
     AND b.stripe_customer_id=p_customer_id AND b.livemode=false
     AND b.verified_source='stripe_test_api_independent_lookup'
     AND (SELECT enabled FROM general_billing.release_control WHERE singleton)=false
 ) INTO v_valid;
 IF v_valid IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'No verified general-only TEST Checkout reservation'
     USING ERRCODE='42501';
 END IF;
 RETURN general_billing.record_reconciled_test_event(
   p_event_id,p_user_id,'acct_1Ujciy6Y3OnFo1tH',p_customer_id,
   p_session_id,'general_pass_3d','checkout.session.completed','paid',
   p_period_starts_at,p_period_ends_at);
END;
$body$;
REVOKE ALL ON FUNCTION public.general_test_record_verified_paid_pass(
 text,uuid,text,text,timestamptz,timestamptz
) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.general_test_record_verified_paid_pass(
 text,uuid,text,text,timestamptz,timestamptz
) TO service_role;

-- No change to general_billing.release_control or premium_private.
