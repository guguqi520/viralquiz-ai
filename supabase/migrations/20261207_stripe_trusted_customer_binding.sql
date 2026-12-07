-- Stage 14: trusted, immutable Stripe customer-to-user binding.
-- This is a PRIVATE ADMIN function, NOT a public RPC or a Checkout endpoint.
-- A caller must first authenticate the Supabase account server-side and retrieve
-- the Stripe customer server-side. Never accept user_id from a browser.
-- No live Checkout, payments, entitlement grants, or age-verification changes.
BEGIN;
DO $$
BEGIN
 IF NOT EXISTS (
   SELECT 1 FROM premium_private.release_control
   WHERE singleton=true AND enabled=false
 ) THEN RAISE EXCEPTION 'Paid content release must remain OFF'; END IF;
END $$;

CREATE OR REPLACE FUNCTION premium_private.bind_verified_stripe_customer(
  p_user_id uuid,
  p_stripe_customer_id text,
  p_livemode boolean
) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $$
DECLARE
  existing premium_private.stripe_customers%ROWTYPE;
  matching_user boolean;
BEGIN
  -- Not sufficient by itself to authenticate a request: only the
  -- administrator's trusted DB connection may call this private function.
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Trusted DB administrator required' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM premium_private.release_control
    WHERE singleton=true AND enabled=false
  ) THEN RAISE EXCEPTION 'Course release must remain OFF' USING ERRCODE='42501'; END IF;

  IF p_user_id IS NULL OR p_stripe_customer_id IS NULL
      OR p_stripe_customer_id !~ '^cus_[A-Za-z0-9]+$'
      OR p_livemode IS NULL THEN
    RAISE EXCEPTION 'Invalid verified mapping inputs' USING ERRCODE='22023';
  END IF;

  -- Lock the user so two concurrent initial binds cannot silently override.
  SELECT EXISTS(SELECT 1 FROM auth.users WHERE id=p_user_id)
    INTO matching_user;
  IF NOT matching_user THEN
    RAISE EXCEPTION 'Supabase user does not exist' USING ERRCODE='22023';
  END IF;
  PERFORM 1 FROM auth.users WHERE id=p_user_id FOR UPDATE;

  SELECT * INTO existing
  FROM premium_private.stripe_customers WHERE user_id=p_user_id FOR UPDATE;

  IF FOUND THEN
    IF existing.stripe_customer_id=p_stripe_customer_id
       AND existing.livemode=p_livemode THEN
      RETURN 'already_bound';
    END IF;
    RAISE EXCEPTION 'User already linked to another Stripe customer or mode'
      USING ERRCODE='23505';
  END IF;

  INSERT INTO premium_private.stripe_customers
    (user_id,stripe_customer_id,livemode)
  VALUES (p_user_id,p_stripe_customer_id,p_livemode);

  RETURN 'bound_without_membership';
END;
$$;

-- No REST/browser-facing execute permissions. PostgreSQL function grants
-- are PUBLIC by default unless revoked explicitly.
REVOKE ALL ON FUNCTION premium_private.bind_verified_stripe_customer(
  uuid,text,boolean
) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SCHEMA premium_private FROM PUBLIC,anon,authenticated;
COMMIT;
SELECT 'Trusted Stripe customer binder installed; no membership granted' AS result;
