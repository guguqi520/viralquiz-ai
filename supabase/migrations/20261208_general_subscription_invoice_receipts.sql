-- General ONLY recurring TEST invoice ledger. All purchases/entitlements OFF.
-- This is TEST bookkeeping, never an access grant or production charge.
-- Stripe facts MUST first be independently re-read and verified by a signed
-- dedicated TEST webhook worker. No browser/anon/authenticated permissions.
CREATE TABLE general_billing.test_subscription_invoice_receipts (
  invoice_id text PRIMARY KEY CHECK (invoice_id ~ '^in_[A-Za-z0-9]+$'),
  event_id text NOT NULL CHECK (event_id ~ '^evt_[A-Za-z0-9]{8,}$'),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_account_id text NOT NULL DEFAULT 'acct_1Ujciy6Y3OnFo1tH'
    CHECK (stripe_account_id='acct_1Ujciy6Y3OnFo1tH'),
  stripe_customer_id text NOT NULL CHECK (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  stripe_subscription_id text NOT NULL CHECK (stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
  stripe_charge_id text NOT NULL CHECK (stripe_charge_id ~ '^ch_[A-Za-z0-9]+$'),
  plan_id text NOT NULL REFERENCES general_billing.plan_catalog(plan_id)
    CHECK (plan_id IN ('general_premium_monthly','general_premium_annual')),
  amount_minor integer NOT NULL,
  currency text NOT NULL DEFAULT 'AUD' CHECK (currency='AUD'),
  period_starts_at timestamptz NOT NULL,
  period_ends_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  livemode boolean NOT NULL DEFAULT false CHECK (livemode=false),
  CONSTRAINT recurring_price_consistency CHECK (
    (plan_id='general_premium_monthly' AND amount_minor=999 AND
      period_ends_at > period_starts_at + interval '27 days' AND
      period_ends_at < period_starts_at + interval '33 days')
    OR (plan_id='general_premium_annual' AND amount_minor=7999 AND
      period_ends_at > period_starts_at + interval '363 days' AND
      period_ends_at < period_starts_at + interval '368 days')
  ),
  CONSTRAINT unique_paid_subscription_period UNIQUE (
    stripe_account_id,stripe_subscription_id,period_starts_at),
  CONSTRAINT fk_general_invoice_verified_customer
    FOREIGN KEY (user_id,stripe_account_id,stripe_customer_id)
    REFERENCES general_billing.test_customer_bindings
      (user_id,stripe_account_id,stripe_customer_id)
);
ALTER TABLE general_billing.test_subscription_invoice_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON general_billing.test_subscription_invoice_receipts
  FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON general_billing.test_subscription_invoice_receipts
  TO service_role;

CREATE OR REPLACE FUNCTION general_billing.record_verified_test_subscription_invoice(
  p_event_id text,p_invoice_id text,p_user_id uuid,p_customer_id text,
  p_subscription_id text,p_charge_id text,p_plan_id text,p_amount_minor integer,
  p_period_starts_at timestamptz,p_period_ends_at timestamptz
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $body$
DECLARE
  v_existing general_billing.test_subscription_invoice_receipts%ROWTYPE;
  v_id text;
  v_result text;
BEGIN
  IF current_user NOT IN ('postgres','service_role') THEN
    RAISE EXCEPTION 'Restricted Stripe TEST invoicing worker only'
      USING ERRCODE='42501';
  END IF;
  IF p_user_id IS NULL OR p_event_id !~ '^evt_[A-Za-z0-9]{8,}$' OR
     p_invoice_id !~ '^in_[A-Za-z0-9]+$' OR
     p_customer_id !~ '^cus_[A-Za-z0-9]+$' OR
     p_subscription_id !~ '^sub_[A-Za-z0-9]+$' OR
     p_charge_id !~ '^ch_[A-Za-z0-9]+$' OR
     p_period_starts_at IS NULL OR p_period_ends_at IS NULL OR
     p_period_starts_at > pg_catalog.now() OR
     p_period_ends_at <= pg_catalog.now() OR
     (p_plan_id,p_amount_minor) NOT IN (
       ('general_premium_monthly',999),('general_premium_annual',7999)) THEN
    RAISE EXCEPTION 'Invalid independently verified TEST invoice'
      USING ERRCODE='22023';
  END IF;

  -- A TEST customer bound through Stripe API must exist, and an existing
  -- completed general-only Checkout must match this user and PLAN.
  IF NOT EXISTS (
      SELECT 1 FROM general_billing.test_checkout_reservations r
      JOIN general_billing.test_customer_bindings b
        ON b.user_id=r.user_id AND b.stripe_account_id=r.stripe_account_id
      JOIN general_billing.plan_catalog p ON p.plan_id=r.plan_id
      WHERE r.user_id=p_user_id
        AND r.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
        AND r.state='recorded'
        AND r.plan_id=p_plan_id
        AND r.stripe_price_id=CASE p_plan_id
          WHEN 'general_premium_monthly' THEN 'price_1UkMGB6Y3OnFo1tHOvAEd9sB'
          WHEN 'general_premium_annual' THEN 'price_1UkMGD6Y3OnFo1tHq0iZDVBn'
          ELSE '' END
        AND b.stripe_customer_id=p_customer_id
        AND b.livemode=false
        AND b.verified_source='stripe_test_api_independent_lookup'
        AND p.enabled=false AND p.grants_adult_access=false
        AND p.currency='AUD'
    ) OR NOT EXISTS (
      SELECT 1 FROM general_billing.release_control
       WHERE singleton=true AND enabled=false
    ) THEN
    RAISE EXCEPTION 'Unrecognized general TEST subscription/customer/plan'
      USING ERRCODE='42501';
  END IF;

  -- Invoice UNIQUE protects duplicate Stripe Event objects referencing the
  -- same paid invoice, regardless of their distinct event IDs. Keep period
  -- unique per subscription too. All DB writes share one SQL transaction.
  INSERT INTO general_billing.test_subscription_invoice_receipts (
    invoice_id,event_id,user_id,stripe_account_id,stripe_customer_id,
    stripe_subscription_id,stripe_charge_id,plan_id,amount_minor,
    period_starts_at,period_ends_at,livemode
  ) VALUES (
    p_invoice_id,p_event_id,p_user_id,'acct_1Ujciy6Y3OnFo1tH',
    p_customer_id,p_subscription_id,p_charge_id,p_plan_id,p_amount_minor,
    p_period_starts_at,p_period_ends_at,false
  ) ON CONFLICT(invoice_id) DO NOTHING RETURNING invoice_id INTO v_id;

  IF v_id IS NULL THEN
    SELECT * INTO v_existing
      FROM general_billing.test_subscription_invoice_receipts
      WHERE invoice_id=p_invoice_id FOR UPDATE;
    IF NOT FOUND OR
       v_existing.user_id IS DISTINCT FROM p_user_id OR
       v_existing.stripe_customer_id IS DISTINCT FROM p_customer_id OR
       v_existing.stripe_subscription_id IS DISTINCT FROM p_subscription_id OR
       v_existing.stripe_charge_id IS DISTINCT FROM p_charge_id OR
       v_existing.plan_id IS DISTINCT FROM p_plan_id OR
       v_existing.amount_minor IS DISTINCT FROM p_amount_minor OR
       v_existing.period_starts_at IS DISTINCT FROM p_period_starts_at OR
       v_existing.period_ends_at IS DISTINCT FROM p_period_ends_at OR
       v_existing.livemode IS DISTINCT FROM false THEN
      RAISE EXCEPTION 'Conflicting TEST subscription invoice replay'
        USING ERRCODE='23505';
    END IF;
    RETURN 'already_recorded';
  END IF;

  v_result:=general_billing.record_reconciled_test_event(
    p_event_id,p_user_id,'acct_1Ujciy6Y3OnFo1tH',p_customer_id,
    p_subscription_id,p_plan_id,'invoice.paid','active',
    p_period_starts_at,p_period_ends_at
  );
  IF v_result <> 'recorded' THEN
    RAISE EXCEPTION 'TEST invoice event ledger conflict'
      USING ERRCODE='23505';
  END IF;
  RETURN 'recorded';
END;
$body$;

REVOKE ALL ON FUNCTION general_billing.record_verified_test_subscription_invoice(
  text,text,uuid,text,text,text,text,integer,timestamptz,timestamptz)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION general_billing.record_verified_test_subscription_invoice(
  text,text,uuid,text,text,text,text,integer,timestamptz,timestamptz)
  TO service_role;

-- Keep restricted ledger out of the user-facing Data API.
CREATE OR REPLACE FUNCTION public.general_test_record_subscription_invoice(
  p_event_id text,p_invoice_id text,p_user_id uuid,p_customer_id text,
  p_subscription_id text,p_charge_id text,p_plan_id text,p_amount_minor integer,
  p_period_starts_at timestamptz,p_period_ends_at timestamptz
) RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path=''
AS $sql$
  SELECT general_billing.record_verified_test_subscription_invoice(
    p_event_id,p_invoice_id,p_user_id,p_customer_id,
    p_subscription_id,p_charge_id,p_plan_id,p_amount_minor,
    p_period_starts_at,p_period_ends_at
  );
$sql$;
REVOKE ALL ON FUNCTION public.general_test_record_subscription_invoice(
  text,text,uuid,text,text,text,text,integer,timestamptz,timestamptz)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.general_test_record_subscription_invoice(
  text,text,uuid,text,text,text,text,integer,timestamptz,timestamptz)
  TO service_role;
-- No Stripe customer creation, TEST checkout activation, course release or
-- adult access is introduced by these private receipts.
