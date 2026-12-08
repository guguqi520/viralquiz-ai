-- General-audience-only TEST customer functions for authenticated Edge service.
-- All client roles remain DENIED. Checkout, entitlements and Live payment OFF.
-- Adapt verified existing SECURITY INVOKER functions; do not change business rules.
CREATE OR REPLACE FUNCTION general_billing.reserve_test_customer_create(
  p_user_id uuid, p_account text
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $body$
DECLARE v_reserved integer;
BEGIN
  IF current_user NOT IN ('postgres','service_role') THEN
    RAISE EXCEPTION 'Owner-only reservation' USING ERRCODE='42501';
  END IF;
  IF p_user_id IS NULL OR p_account <> 'acct_1Ujciy6Y3OnFo1tH' THEN
    RAISE EXCEPTION 'Unapproved TEST account or user' USING ERRCODE='22023';
  END IF;
  IF EXISTS (SELECT 1 FROM general_billing.test_customer_bindings
             WHERE user_id=p_user_id AND stripe_account_id=p_account) THEN
    RETURN 'already_bound';
  END IF;
  -- Only the FIRST call can reserve. Failure to contact Stripe leaves a
  -- pending reservation and later calls require manual recovery, NOT retry.
  INSERT INTO general_billing.test_customer_create_reservations(user_id,stripe_account_id)
  VALUES(p_user_id,p_account)
  ON CONFLICT (user_id,stripe_account_id) DO NOTHING;
  GET DIAGNOSTICS v_reserved = ROW_COUNT;
  IF v_reserved=1 THEN RETURN 'reserved'; END IF;
  RETURN 'requires_review';
END;
$body$;

CREATE OR REPLACE FUNCTION general_billing.complete_test_customer_create(
  p_user_id uuid, p_account text, p_customer text
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $body$
DECLARE v_state text;
BEGIN
  IF current_user NOT IN ('postgres','service_role') THEN
    RAISE EXCEPTION 'Owner-only completion' USING ERRCODE='42501';
  END IF;
  IF p_user_id IS NULL OR p_account <> 'acct_1Ujciy6Y3OnFo1tH'
     OR p_customer !~ '^cus_[A-Za-z0-9]+$' THEN
    RAISE EXCEPTION 'Invalid verified TEST binding' USING ERRCODE='22023';
  END IF;
  SELECT state INTO v_state
    FROM general_billing.test_customer_create_reservations
    WHERE user_id=p_user_id AND stripe_account_id=p_account FOR UPDATE;
  IF v_state IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'No pending customer reservation' USING ERRCODE='23514';
  END IF;
  -- This function is a DB constraint only; the trusted worker MUST have
  -- independently retrieved the customer from Stripe TEST API, checked
  -- livemode=false, account ownership and authenticated user metadata.
  INSERT INTO general_billing.test_customer_bindings
     (user_id,stripe_account_id,stripe_customer_id,livemode,verified_at,verified_source)
  VALUES(p_user_id,p_account,p_customer,false,pg_catalog.now(),
         'stripe_test_api_independent_lookup');
  UPDATE general_billing.test_customer_create_reservations SET
    state='completed', completed_at=pg_catalog.now()
    WHERE user_id=p_user_id AND stripe_account_id=p_account;
  RETURN 'completed';
END;
$body$;


-- service_role is solely used within authenticated, allowlisted Edge handlers.
-- The private schema remains unexposed to PostgREST and ungranted to clients.
GRANT USAGE ON SCHEMA general_billing TO service_role;
GRANT SELECT, INSERT, UPDATE ON general_billing.test_customer_create_reservations TO service_role;
GRANT SELECT, INSERT ON general_billing.test_customer_bindings TO service_role;
GRANT EXECUTE ON FUNCTION general_billing.reserve_test_customer_create(uuid,text) TO service_role;
GRANT EXECUTE ON FUNCTION general_billing.complete_test_customer_create(uuid,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.general_test_customer_reserve(p_user_id uuid)
RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $sql$ SELECT general_billing.reserve_test_customer_create(p_user_id, 'acct_1Ujciy6Y3OnFo1tH'); $sql$;
CREATE OR REPLACE FUNCTION public.general_test_customer_lookup(p_user_id uuid)
RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $sql$
 SELECT stripe_customer_id
 FROM general_billing.test_customer_bindings
 WHERE user_id = p_user_id
   AND stripe_account_id = 'acct_1Ujciy6Y3OnFo1tH'
   AND livemode = false
   AND verified_source = 'stripe_test_api_independent_lookup'
 LIMIT 1;
$sql$;
CREATE OR REPLACE FUNCTION public.general_test_customer_complete(p_user_id uuid,p_customer_id text)
RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $sql$ SELECT general_billing.complete_test_customer_create(p_user_id, 'acct_1Ujciy6Y3OnFo1tH', p_customer_id); $sql$;

REVOKE ALL ON FUNCTION public.general_test_customer_reserve(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.general_test_customer_lookup(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.general_test_customer_complete(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.general_test_customer_reserve(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.general_test_customer_lookup(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.general_test_customer_complete(uuid,text) TO service_role;

-- No customer, receipt, Stripe object, subscription, payment or course access is
-- created by this migration. A separate JWT-authenticated, OFF-by-default
-- Edge Function must independently verify Stripe TEST customer ownership.
