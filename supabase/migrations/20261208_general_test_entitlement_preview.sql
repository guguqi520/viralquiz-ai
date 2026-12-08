-- ViralQuiz general-audience Stripe TEST access PREVIEW only.
-- No real membership grants, no LIVE payment, no adult dependencies.
-- Payments must be verified by independent Stripe TEST signed webhook workers.
-- These records are NOT sufficient to release courses or charge customers.

CREATE TABLE general_billing.test_pass_suppressions (
  event_id text PRIMARY KEY CHECK (event_id ~ '^evt_[A-Za-z0-9]{8,}$'),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_account_id text NOT NULL DEFAULT 'acct_1Ujciy6Y3OnFo1tH'
    CHECK (stripe_account_id = 'acct_1Ujciy6Y3OnFo1tH'),
  stripe_customer_id text NOT NULL CHECK (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  stripe_session_id text NOT NULL CHECK (stripe_session_id ~ '^cs_test_[A-Za-z0-9]+$'),
  stripe_charge_id text NOT NULL CHECK (stripe_charge_id ~ '^ch_[A-Za-z0-9]+$'),
  source_type text NOT NULL CHECK (source_type IN ('charge_refunded','charge_disputed')),
  verified_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  livemode boolean NOT NULL DEFAULT false CHECK (livemode = false),
  CONSTRAINT fk_general_pass_suppression_verified_customer
    FOREIGN KEY (user_id,stripe_account_id,stripe_customer_id)
    REFERENCES general_billing.test_customer_bindings
      (user_id,stripe_account_id,stripe_customer_id),
  CONSTRAINT fk_general_pass_suppression_checkout
    FOREIGN KEY (stripe_session_id)
    REFERENCES general_billing.test_checkout_reservations(stripe_session_id)
);
CREATE INDEX idx_general_test_pass_suppression_user_session
  ON general_billing.test_pass_suppressions(user_id,stripe_session_id);
ALTER TABLE general_billing.test_pass_suppressions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON general_billing.test_pass_suppressions FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON general_billing.test_pass_suppressions TO service_role;

-- Only a separately signature-verifying, independently reconciling Stripe TEST
-- worker may call this method, after re-reading the Charge and its Session.
-- The table does not attempt to infer Stripe Charge identity from client input.
CREATE OR REPLACE FUNCTION general_billing.record_verified_test_pass_suppression(
  p_event_id text,p_user_id uuid,p_customer_id text,
  p_session_id text,p_charge_id text,p_source_type text
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $body$
DECLARE
  v_id text;
  v_old general_billing.test_pass_suppressions%ROWTYPE;
BEGIN
  IF current_user NOT IN ('postgres','service_role') THEN
    RAISE EXCEPTION 'Restricted Stripe TEST pass exception worker only'
      USING ERRCODE='42501';
  END IF;
  IF p_user_id IS NULL OR p_event_id !~ '^evt_[A-Za-z0-9]{8,}$' OR
     p_customer_id !~ '^cus_[A-Za-z0-9]+$' OR
     p_session_id !~ '^cs_test_[A-Za-z0-9]+$' OR
     p_charge_id !~ '^ch_[A-Za-z0-9]+$' OR
     p_source_type NOT IN ('charge_refunded','charge_disputed') THEN
    RAISE EXCEPTION 'Invalid verified general TEST pass exception'
      USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS(
    SELECT 1 FROM general_billing.test_purchase_events e
    JOIN general_billing.test_checkout_reservations r
      ON r.user_id=e.user_id
     AND r.stripe_account_id=e.stripe_account_id
     AND r.stripe_session_id=e.provider_purchase_id
    WHERE e.user_id=p_user_id
      AND e.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
      AND e.provider_customer_id=p_customer_id
      AND e.provider_purchase_id=p_session_id
      AND e.provider='stripe_test'
      AND e.event_type='checkout.session.completed'
      AND e.financial_status='paid'
      AND e.plan_id='general_pass_3d'
      AND e.livemode=false
      AND r.state='recorded'
      AND r.plan_id='general_pass_3d'
  ) THEN
    RAISE EXCEPTION 'No verified prior TEST general pass receipt'
      USING ERRCODE='42501';
  END IF;

  INSERT INTO general_billing.test_pass_suppressions (
    event_id,user_id,stripe_account_id,stripe_customer_id,
    stripe_session_id,stripe_charge_id,source_type,livemode
  ) VALUES (
    p_event_id,p_user_id,'acct_1Ujciy6Y3OnFo1tH',p_customer_id,
    p_session_id,p_charge_id,p_source_type,false
  ) ON CONFLICT(event_id) DO NOTHING RETURNING event_id INTO v_id;

  IF v_id IS NOT NULL THEN RETURN 'recorded'; END IF;

  SELECT * INTO v_old FROM general_billing.test_pass_suppressions
  WHERE event_id=p_event_id FOR UPDATE;
  IF NOT FOUND OR
     v_old.user_id IS DISTINCT FROM p_user_id OR
     v_old.stripe_customer_id IS DISTINCT FROM p_customer_id OR
     v_old.stripe_session_id IS DISTINCT FROM p_session_id OR
     v_old.stripe_charge_id IS DISTINCT FROM p_charge_id OR
     v_old.source_type IS DISTINCT FROM p_source_type OR
     v_old.livemode IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Conflicting TEST pass exception event'
      USING ERRCODE='23505';
  END IF;
  RETURN 'already_recorded';
END;
$body$;
REVOKE ALL ON FUNCTION general_billing.record_verified_test_pass_suppression(
  text,uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION general_billing.record_verified_test_pass_suppression(
  text,uuid,text,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.general_test_record_pass_suppression(
  p_event_id text,p_user_id uuid,p_customer_id text,
  p_session_id text,p_charge_id text,p_source_type text
) RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path=''
AS $sql$
  SELECT general_billing.record_verified_test_pass_suppression(
    p_event_id,p_user_id,p_customer_id,p_session_id,p_charge_id,p_source_type
  );
$sql$;
REVOKE ALL ON FUNCTION public.general_test_record_pass_suppression(
  text,uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.general_test_record_pass_suppression(
  text,uuid,text,text,text,text) TO service_role;

-- Preview from server-verified, private TEST ledgers only; no client-side
-- payment redirects, JWT user_metadata, or historical adult course records.
-- All "candidate" values below are billing diagnostics, not authorization.
CREATE OR REPLACE FUNCTION general_billing.test_member_preview(p_user_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $sql$
  WITH
  safely_disabled AS (
    SELECT EXISTS(
      SELECT 1 FROM general_billing.release_control
      WHERE singleton=true AND enabled=false
    ) AS valid
  ),
  pass_rows AS (
    SELECT e.plan_id,e.period_starts_at,e.period_ends_at
    FROM general_billing.test_purchase_events e
    JOIN general_billing.test_checkout_reservations r
      ON r.user_id=e.user_id
     AND r.stripe_account_id=e.stripe_account_id
     AND r.stripe_session_id=e.provider_purchase_id
    JOIN general_billing.test_customer_bindings b
      ON b.user_id=e.user_id
     AND b.stripe_account_id=e.stripe_account_id
     AND b.stripe_customer_id=e.provider_customer_id
    JOIN general_billing.plan_catalog p ON p.plan_id=e.plan_id
    WHERE e.user_id=p_user_id
      AND e.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
      AND e.provider='stripe_test'
      AND e.plan_id='general_pass_3d'
      AND e.event_type='checkout.session.completed'
      AND e.financial_status='paid'
      AND e.livemode=false
      AND e.period_starts_at <= pg_catalog.now()
      AND e.period_ends_at > pg_catalog.now()
      AND e.period_ends_at=e.period_starts_at+interval '3 days'
      AND r.state='recorded'
      AND r.plan_id=e.plan_id
      AND b.livemode=false
      AND b.verified_source='stripe_test_api_independent_lookup'
      AND p.enabled=false AND p.grants_adult_access=false
      AND (SELECT valid FROM safely_disabled)
      AND NOT EXISTS (
        SELECT 1 FROM general_billing.test_pass_suppressions s
        WHERE s.user_id=e.user_id
          AND s.stripe_session_id=e.provider_purchase_id
          AND s.livemode=false
      )
  ),
  recurring_rows AS (
    SELECT i.plan_id,i.period_starts_at,i.period_ends_at
    FROM general_billing.test_subscription_invoice_receipts i
    JOIN general_billing.test_purchase_events e
      ON e.event_id=i.event_id
     AND e.user_id=i.user_id
     AND e.stripe_account_id=i.stripe_account_id
     AND e.provider_customer_id=i.stripe_customer_id
     AND e.provider_purchase_id=i.stripe_subscription_id
    JOIN general_billing.test_checkout_reservations r
      ON r.user_id=i.user_id AND r.stripe_account_id=i.stripe_account_id
    JOIN general_billing.test_customer_bindings b
      ON b.user_id=i.user_id
     AND b.stripe_account_id=i.stripe_account_id
     AND b.stripe_customer_id=i.stripe_customer_id
    JOIN general_billing.plan_catalog p ON p.plan_id=i.plan_id
    WHERE i.user_id=p_user_id
      AND i.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
      AND i.livemode=false AND e.livemode=false
      AND e.provider='stripe_test'
      AND e.event_type='invoice.paid'
      AND e.financial_status='active'
      AND i.period_starts_at<=pg_catalog.now()
      AND i.period_ends_at>pg_catalog.now()
      AND e.period_starts_at=i.period_starts_at
      AND e.period_ends_at=i.period_ends_at
      AND r.state='recorded'
      AND r.plan_id=i.plan_id
      AND b.livemode=false
      AND b.verified_source='stripe_test_api_independent_lookup'
      AND i.plan_id IN ('general_premium_monthly','general_premium_annual')
      AND p.enabled=false AND p.grants_adult_access=false
      AND (SELECT valid FROM safely_disabled)
      AND NOT EXISTS (
        SELECT 1 FROM general_billing.test_membership_suppressions s
        WHERE s.user_id=i.user_id
          AND s.stripe_subscription_id=i.stripe_subscription_id
          AND s.livemode=false
      )
  ),
  evidence AS (
    SELECT plan_id,period_starts_at,period_ends_at FROM pass_rows
    UNION ALL
    SELECT plan_id,period_starts_at,period_ends_at FROM recurring_rows
  ),
  selected AS (
    SELECT plan_id,period_ends_at
    FROM evidence ORDER BY period_ends_at DESC LIMIT 1
  )
  SELECT pg_catalog.jsonb_build_object(
    'environment','stripe_test',
    'billing_test_candidate',EXISTS(SELECT 1 FROM selected),
    'plan_id',(SELECT plan_id FROM selected),
    'expires_at',(SELECT period_ends_at FROM selected),
    'membership_access_allowed',false,
    'adult_access_allowed',false,
    'release_enabled',false,
    'paid_receipt_source','private_verified_test_ledger_only'
  );
$sql$;
REVOKE ALL ON FUNCTION general_billing.test_member_preview(uuid)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION general_billing.test_member_preview(uuid)
  TO service_role;

CREATE OR REPLACE FUNCTION public.general_test_member_preview(p_user_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $sql$
  SELECT general_billing.test_member_preview(p_user_id);
$sql$;
REVOKE ALL ON FUNCTION public.general_test_member_preview(uuid)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.general_test_member_preview(uuid)
  TO service_role;

-- NEVER set general_billing.release_control.enabled or
-- premium_private.release_control.enabled in this migration.
-- No user-facing course policies, Stripe payment creation or age content.
