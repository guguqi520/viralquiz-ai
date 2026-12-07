-- ViralQuiz Premium: private subscription reconciliation foundation (NOT activation).
-- Apply manually only to Sydney project trfnodkchvztuomvvtkm.
-- No payments, checkout sessions, grants, subscription mutations, or publishing.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM premium_private.release_control
    WHERE singleton = true AND enabled = false
  ) THEN
    RAISE EXCEPTION 'Refusing billing schema installation: private course release is not explicitly off';
  END IF;
END
$$;

-- Preserve a strict correspondence between the verified Supabase account
-- and Stripe customer. Populate only after independent server authorization.
CREATE TABLE IF NOT EXISTS premium_private.stripe_customers (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_customer_id text NOT NULL UNIQUE
    CHECK (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  livemode boolean NOT NULL DEFAULT false,
  linked_at timestamptz NOT NULL DEFAULT now()
);

-- Shadow records for verified server-side Stripe reconciliation.
-- Intentionally not linked to the existing premium_private.memberships table:
-- payment is not proof of age, editorial approval, or paid course eligibility.
CREATE TABLE IF NOT EXISTS premium_private.stripe_subscriptions (
  stripe_subscription_id text PRIMARY KEY
    CHECK (stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_customer_id text NOT NULL
    CHECK (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  stripe_price_id text NOT NULL
    CHECK (stripe_price_id ~ '^price_[A-Za-z0-9]+$'),
  stripe_status text NOT NULL
    CHECK (stripe_status IN (
      'incomplete','incomplete_expired','trialing','active',
      'past_due','canceled','unpaid','paused'
    )),
  livemode boolean NOT NULL,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  last_reconciled_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscription_matches_customer
    FOREIGN KEY (user_id) REFERENCES premium_private.stripe_customers(user_id)
);
CREATE INDEX IF NOT EXISTS stripe_subscriptions_user_idx
  ON premium_private.stripe_subscriptions (user_id);
CREATE INDEX IF NOT EXISTS stripe_subscriptions_customer_idx
  ON premium_private.stripe_subscriptions (stripe_customer_id);

-- A minimal, immutable event receipt for Stripe idempotency. Do not persist
-- customer emails, payment details, full event JSON, or signing secrets here.
-- A receipt is NOT a record of granting or fulfilling a subscription.
CREATE TABLE IF NOT EXISTS premium_private.stripe_webhook_receipts (
  stripe_event_id text PRIMARY KEY
    CHECK (stripe_event_id ~ '^evt_[A-Za-z0-9]+$'),
  stripe_event_type text NOT NULL CHECK (length(stripe_event_type) BETWEEN 1 AND 120),
  livemode boolean NOT NULL,
  stripe_created_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  reconciliation_state text NOT NULL DEFAULT 'pending'
    CHECK (reconciliation_state IN ('pending','processed','ignored','failed')),
  reconciled_at timestamptz
);
CREATE INDEX IF NOT EXISTS stripe_webhook_pending_idx
  ON premium_private.stripe_webhook_receipts (received_at)
  WHERE reconciliation_state = 'pending';

ALTER TABLE premium_private.stripe_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE premium_private.stripe_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE premium_private.stripe_webhook_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE premium_private.stripe_customers FORCE ROW LEVEL SECURITY;
ALTER TABLE premium_private.stripe_subscriptions FORCE ROW LEVEL SECURITY;
ALTER TABLE premium_private.stripe_webhook_receipts FORCE ROW LEVEL SECURITY;

REVOKE ALL ON premium_private.stripe_customers FROM PUBLIC, anon, authenticated;
REVOKE ALL ON premium_private.stripe_subscriptions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON premium_private.stripe_webhook_receipts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SCHEMA premium_private FROM PUBLIC, anon, authenticated;

-- No new public functions, no membership entitlements, no release flip.
COMMIT;
SELECT 'Private Stripe billing ledger installed; no access granted' AS result;
