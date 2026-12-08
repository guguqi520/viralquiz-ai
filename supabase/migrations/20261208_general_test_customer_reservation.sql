-- Separate general-audience Stripe TEST customer creation reservation.
-- Additive, private and OFF: no Checkout, no access grants, no customer created.
CREATE TABLE general_billing.test_customer_create_reservations (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_account_id text NOT NULL CHECK (stripe_account_id ~ '^acct_[A-Za-z0-9]+$'),
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','completed','needs_review')),
  reserved_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  PRIMARY KEY (user_id,stripe_account_id),
  CONSTRAINT completed_requires_timestamp CHECK
    ((state = 'completed' AND completed_at IS NOT NULL)
      OR (state <> 'completed' AND completed_at IS NULL))
);
ALTER TABLE general_billing.test_customer_create_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON general_billing.test_customer_create_reservations FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION general_billing.reserve_test_customer_create(
  p_user_id uuid, p_account text
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $body$
DECLARE v_reserved integer;
BEGIN
  IF current_user <> 'postgres' THEN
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
  IF current_user <> 'postgres' THEN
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

REVOKE ALL ON FUNCTION general_billing.reserve_test_customer_create(uuid,text)
FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION general_billing.complete_test_customer_create(uuid,text,text)
FROM PUBLIC,anon,authenticated,service_role;
-- The functions remain owner-only until a separately audited server worker exists.
