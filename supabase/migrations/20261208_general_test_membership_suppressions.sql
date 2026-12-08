-- General-only TEST recurring membership suppression audit.
-- Append-only cancellation, failed renewal, refund and dispute evidence.
-- This is NOT an entitlement system: effective member/adult access is false.
CREATE TABLE general_billing.test_membership_suppressions (
  event_id text PRIMARY KEY CHECK (event_id ~ '^evt_[A-Za-z0-9]{8,}$'),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_account_id text NOT NULL DEFAULT 'acct_1Ujciy6Y3OnFo1tH'
    CHECK (stripe_account_id = 'acct_1Ujciy6Y3OnFo1tH'),
  stripe_customer_id text NOT NULL CHECK (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  stripe_subscription_id text NOT NULL CHECK (stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
  source_type text NOT NULL CHECK (source_type IN
    ('subscription_cancelled','invoice_payment_failed',
     'charge_refunded','charge_disputed')),
  source_object_id text NOT NULL,
  verified_at timestamptz NOT NULL DEFAULT now(),
  livemode boolean NOT NULL DEFAULT false CHECK (livemode=false),
  CONSTRAINT suppression_source_format CHECK (
    (source_type='subscription_cancelled' AND
      source_object_id=stripe_subscription_id) OR
    (source_type='invoice_payment_failed' AND
      source_object_id ~ '^in_[A-Za-z0-9]+$') OR
    (source_type IN ('charge_refunded','charge_disputed') AND
      source_object_id ~ '^ch_[A-Za-z0-9]+$')
  ),
  CONSTRAINT fk_suppression_verified_general_customer
    FOREIGN KEY (user_id,stripe_account_id,stripe_customer_id)
    REFERENCES general_billing.test_customer_bindings
      (user_id,stripe_account_id,stripe_customer_id)
);
CREATE INDEX idx_general_test_suppressed_subscription
  ON general_billing.test_membership_suppressions(stripe_subscription_id,verified_at DESC);
ALTER TABLE general_billing.test_membership_suppressions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON general_billing.test_membership_suppressions
  FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON general_billing.test_membership_suppressions TO service_role;

CREATE OR REPLACE FUNCTION general_billing.record_verified_test_suppression(
  p_event_id text,p_user_id uuid,p_customer_id text,p_subscription_id text,
  p_source_type text,p_source_object_id text
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $body$
DECLARE
  v_inserted text;
  v_existing general_billing.test_membership_suppressions%ROWTYPE;
BEGIN
  IF current_user NOT IN ('postgres','service_role') THEN
    RAISE EXCEPTION 'Private Stripe TEST suppression worker only' USING ERRCODE='42501';
  END IF;
  IF p_user_id IS NULL OR p_event_id !~ '^evt_[A-Za-z0-9]{8,}$' OR
     p_customer_id !~ '^cus_[A-Za-z0-9]+$' OR
     p_subscription_id !~ '^sub_[A-Za-z0-9]+$' OR
     p_source_type NOT IN ('subscription_cancelled','invoice_payment_failed',
                           'charge_refunded','charge_disputed') OR
     p_source_object_id IS NULL THEN
    RAISE EXCEPTION 'Invalid independently verified TEST suppression'
      USING ERRCODE='22023';
  END IF;

  -- A negative fact must be about a previously paid general-only TEST
  -- subscription. The worker must independently re-fetch current Stripe
  -- subscription, payment failure, refund or dispute evidence BEFORE calling.
  IF NOT EXISTS (
    SELECT 1 FROM general_billing.test_subscription_invoice_receipts i
    JOIN general_billing.test_customer_bindings b
      ON b.user_id=i.user_id AND b.stripe_account_id=i.stripe_account_id
     AND b.stripe_customer_id=i.stripe_customer_id
    WHERE i.user_id=p_user_id
      AND i.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
      AND i.stripe_customer_id=p_customer_id
      AND i.stripe_subscription_id=p_subscription_id
      AND i.livemode=false
      AND b.livemode=false
  ) OR (
    p_source_type IN ('charge_refunded','charge_disputed') AND NOT EXISTS (
      SELECT 1 FROM general_billing.test_subscription_invoice_receipts i
       WHERE i.user_id=p_user_id AND i.stripe_subscription_id=p_subscription_id
         AND i.stripe_charge_id=p_source_object_id
    )
  ) OR (
    p_source_type='subscription_cancelled' AND
     p_source_object_id IS DISTINCT FROM p_subscription_id
  ) OR (
    p_source_type='invoice_payment_failed' AND
     p_source_object_id !~ '^in_[A-Za-z0-9]+$'
  ) THEN
    RAISE EXCEPTION 'No verified paid subscription or charge identity'
      USING ERRCODE='42501';
  END IF;

  INSERT INTO general_billing.test_membership_suppressions
    (event_id,user_id,stripe_account_id,stripe_customer_id,
     stripe_subscription_id,source_type,source_object_id,livemode)
  VALUES
    (p_event_id,p_user_id,'acct_1Ujciy6Y3OnFo1tH',p_customer_id,
     p_subscription_id,p_source_type,p_source_object_id,false)
  ON CONFLICT(event_id) DO NOTHING RETURNING event_id INTO v_inserted;

  IF v_inserted IS NOT NULL THEN RETURN 'recorded'; END IF;

  SELECT * INTO v_existing FROM general_billing.test_membership_suppressions
  WHERE event_id=p_event_id FOR UPDATE;
  IF NOT FOUND OR v_existing.user_id IS DISTINCT FROM p_user_id OR
     v_existing.stripe_customer_id IS DISTINCT FROM p_customer_id OR
     v_existing.stripe_subscription_id IS DISTINCT FROM p_subscription_id OR
     v_existing.source_type IS DISTINCT FROM p_source_type OR
     v_existing.source_object_id IS DISTINCT FROM p_source_object_id OR
     v_existing.livemode IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Conflicting suppressed TEST Stripe event' USING ERRCODE='23505';
  END IF;
  RETURN 'already_recorded';
END;
$body$;
REVOKE ALL ON FUNCTION general_billing.record_verified_test_suppression(
 text,uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION general_billing.record_verified_test_suppression(
 text,uuid,text,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.general_test_record_membership_suppression(
 p_event_id text,p_user_id uuid,p_customer_id text,p_subscription_id text,
 p_source_type text,p_source_object_id text
) RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path=''
AS $sql$
 SELECT general_billing.record_verified_test_suppression(
  p_event_id,p_user_id,p_customer_id,p_subscription_id,
  p_source_type,p_source_object_id);
$sql$;
REVOKE ALL ON FUNCTION public.general_test_record_membership_suppression(
 text,uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.general_test_record_membership_suppression(
 text,uuid,text,text,text,text) TO service_role;

-- Read-only invoice audit. The candidate flag is NEVER authorization, and
-- both effective access flags are hard false until a separately audited
-- general-only membership release implementation is installed.
CREATE VIEW general_billing.test_recurring_membership_audit
WITH (security_invoker=true) AS
SELECT DISTINCT ON (i.user_id,i.stripe_subscription_id)
  i.user_id,i.stripe_subscription_id,i.plan_id,i.period_ends_at,
  (i.period_starts_at <= pg_catalog.now() AND
   i.period_ends_at > pg_catalog.now() AND
   NOT EXISTS (
    SELECT 1 FROM general_billing.test_membership_suppressions s
    WHERE s.user_id=i.user_id
      AND s.stripe_subscription_id=i.stripe_subscription_id
   )
  ) AS billing_test_candidate,
  false AS membership_access_allowed,
  false AS adult_access_allowed
FROM general_billing.test_subscription_invoice_receipts i
ORDER BY i.user_id,i.stripe_subscription_id,i.period_starts_at DESC;
REVOKE ALL ON general_billing.test_recurring_membership_audit
  FROM PUBLIC,anon,authenticated;
GRANT SELECT ON general_billing.test_recurring_membership_audit TO service_role;

-- No webhook is enabled, and no ordinary or adult Premium access is granted.
