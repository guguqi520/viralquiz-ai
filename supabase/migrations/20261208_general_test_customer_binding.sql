-- ViralQuiz general billing: TEST customer binding, no live charges or entitlement grants.
-- Additive migration for the existing general_billing private schema.
-- No new authenticated/anon grants or SECURITY DEFINER entrypoints.

CREATE TABLE general_billing.test_customer_bindings (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_account_id text NOT NULL CHECK (stripe_account_id ~ '^acct_[A-Za-z0-9]+$'),
  stripe_customer_id text NOT NULL CHECK (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  livemode boolean NOT NULL DEFAULT false CHECK (livemode = false),
  verified_at timestamptz NOT NULL,
  verified_source text NOT NULL CHECK (verified_source = 'stripe_test_api_independent_lookup'),
  PRIMARY KEY (user_id, stripe_account_id),
  CONSTRAINT uq_general_test_customer_account UNIQUE (stripe_account_id, stripe_customer_id),
  CONSTRAINT uq_general_test_customer_identity UNIQUE
    (user_id, stripe_account_id, stripe_customer_id)
);
ALTER TABLE general_billing.test_customer_bindings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON general_billing.test_customer_bindings FROM PUBLIC, anon, authenticated;

-- Attach each ledger event to the same verified user, Stripe account and
-- Stripe customer, preventing accidental binding to a different customer.
-- No existing event rows are expected. Review counts before installing.
ALTER TABLE general_billing.test_purchase_events
  ADD COLUMN stripe_account_id text NOT NULL,
  ADD COLUMN livemode boolean NOT NULL DEFAULT false CHECK (livemode = false),
  ADD CONSTRAINT fk_general_event_verified_test_customer
    FOREIGN KEY (user_id, stripe_account_id, provider_customer_id)
    REFERENCES general_billing.test_customer_bindings
      (user_id, stripe_account_id, stripe_customer_id);

-- Existing UNIQUE(provider,event_id) still provides idempotency.
-- The binding is NOT payment evidence: incoming events must still be signed,
-- independently reconciled against Stripe TEST API and durably committed
-- before returning HTTP 200. Release switches remain disabled.
