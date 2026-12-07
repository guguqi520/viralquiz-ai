-- Stage 12: atomic Stripe event receipt + shadow subscription reconciliation.
-- Private database function ONLY. Not callable from public Supabase REST RPC.
-- NO membership grants, NO payments, NO publication.
-- Caller MUST have already validated signature, fetched current Stripe
-- subscription via Stripe API and established a trusted customer mapping.
-- This function cannot independently verify Stripe's signature or freshness.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM premium_private.release_control
    WHERE singleton=true AND enabled=false
  ) THEN
    RAISE EXCEPTION 'Premium release must remain disabled';
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION premium_private.record_verified_subscription_snapshot(
  p_event_id text,
  p_event_type text,
  p_event_created_at timestamptz,
  p_livemode boolean,
  p_customer_id text,
  p_subscription_id text,
  p_price_id text,
  p_status text,
  p_item_period_end timestamptz,
  p_cancel_at_period_end boolean
) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $$
DECLARE
  v_user uuid;
  v_inserted integer;
BEGIN
  -- The database cannot authenticate Stripe events: this function MUST
  -- remain private, usable only via a trusted privileged DB connection.
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Privileged DB connection required' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM premium_private.release_control
    WHERE singleton=true AND enabled=false
  ) THEN
    RAISE EXCEPTION 'Course release must remain disabled';
  END IF;
  IF p_event_id IS NULL OR p_event_id !~ '^evt_[A-Za-z0-9]+$'
     OR p_event_type IS NULL OR length(p_event_type) NOT BETWEEN 1 AND 120
     OR p_event_created_at IS NULL
     OR p_livemode IS NULL OR p_cancel_at_period_end IS NULL
     OR p_customer_id IS NULL OR p_customer_id !~ '^cus_[A-Za-z0-9]+$'
     OR p_subscription_id IS NULL OR p_subscription_id !~ '^sub_[A-Za-z0-9]+$'
     OR p_price_id IS NULL OR p_price_id !~ '^price_[A-Za-z0-9]+$'
     OR p_status IS NULL OR p_status NOT IN (
       'incomplete','incomplete_expired','trialing','active',
       'past_due','canceled','unpaid','paused'
     ) THEN
    RAISE EXCEPTION 'Invalid Stripe identifiers or state' USING ERRCODE='22023';
  END IF;
  -- Require pre-established owner mapping; never trust webhook email/metadata.
  SELECT sc.user_id INTO v_user
    FROM premium_private.stripe_customers sc
    WHERE sc.stripe_customer_id=p_customer_id AND sc.livemode=p_livemode
    FOR UPDATE;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'No verified Stripe customer mapping' USING ERRCODE='42501';
  END IF;
  -- Event insert and subscription snapshot update are one transaction.
  -- Failed update rolls back receipt, allowing safe retries.
  INSERT INTO premium_private.stripe_webhook_receipts
    (stripe_event_id,stripe_event_type,livemode,stripe_created_at,reconciliation_state)
  VALUES
    (p_event_id,p_event_type,p_livemode,p_event_created_at,'pending')
  ON CONFLICT (stripe_event_id) DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  IF v_inserted=0 THEN
    RETURN 'duplicate';
  END IF;
  -- Existing subscription must not silently change owner or Stripe mode.
  IF EXISTS (
    SELECT 1 FROM premium_private.stripe_subscriptions ss
    WHERE ss.stripe_subscription_id=p_subscription_id
      AND (ss.user_id<>v_user OR ss.stripe_customer_id<>p_customer_id
           OR ss.livemode<>p_livemode)
  ) THEN
    RAISE EXCEPTION 'Subscription ownership mismatch' USING ERRCODE='42501';
  END IF;
  INSERT INTO premium_private.stripe_subscriptions
    (stripe_subscription_id,user_id,stripe_customer_id,stripe_price_id,
     stripe_status,livemode,current_period_end,cancel_at_period_end,
     last_reconciled_at)
  VALUES
    (p_subscription_id,v_user,p_customer_id,p_price_id,
     p_status,p_livemode,p_item_period_end,p_cancel_at_period_end,now())
  ON CONFLICT (stripe_subscription_id) DO UPDATE SET
    stripe_price_id=EXCLUDED.stripe_price_id,
    stripe_status=EXCLUDED.stripe_status,
    current_period_end=EXCLUDED.current_period_end,
    cancel_at_period_end=EXCLUDED.cancel_at_period_end,
    last_reconciled_at=now()
  WHERE premium_private.stripe_subscriptions.user_id=EXCLUDED.user_id
    AND premium_private.stripe_subscriptions.stripe_customer_id=EXCLUDED.stripe_customer_id
    AND premium_private.stripe_subscriptions.livemode=EXCLUDED.livemode;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  IF v_inserted<>1 THEN
    RAISE EXCEPTION 'Subscription snapshot write was not applied' USING ERRCODE='42501';
  END IF;

  UPDATE premium_private.stripe_webhook_receipts
    SET reconciliation_state='processed',reconciled_at=now()
    WHERE stripe_event_id=p_event_id;

  RETURN 'recorded_without_entitlement';
END;
$$;

REVOKE ALL ON FUNCTION premium_private.record_verified_subscription_snapshot(
  text,text,timestamptz,boolean,text,text,text,text,timestamptz,boolean
) FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
SELECT 'Private Stripe snapshot writer installed; no membership granted' AS result;
