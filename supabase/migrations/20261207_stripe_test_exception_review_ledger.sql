-- ViralQuiz Premium Stage 43: private TEST financial-exception review ledger.
-- Schema foundation ONLY. No Stripe API, Webhook event subscription,
-- automatic reconciliation, member grants, or live billing changes.
-- Install manually in the Sydney project as the trusted SQL Editor admin.
BEGIN;

DO $vq43_guard$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Trusted Sydney database owner required';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM premium_private.release_control
    WHERE singleton=true AND enabled=false
  ) THEN
    RAISE EXCEPTION 'Premium release must remain OFF';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
    WHERE rolname='vq_stripe_test_worker'
  ) THEN
    RAISE EXCEPTION 'Expected test worker is missing';
  END IF;
END;
$vq43_guard$;

-- A review queue, NOT the primary subscription or event receipt tables.
-- Only signed, independently verified TEST events may eventually be inserted
-- by a future reviewed server writer. No writer is installed in this stage.
CREATE TABLE IF NOT EXISTS premium_private.stripe_test_exception_reviews (
  stripe_event_id text PRIMARY KEY
    CHECK (stripe_event_id ~ '^evt_[A-Za-z0-9]+$'),
  event_type text NOT NULL CHECK (event_type IN (
    'invoice.payment_failed',
    'invoice.finalization_failed',
    'invoice.marked_uncollectible',
    'invoice.voided',
    'charge.refunded',
    'refund.created',
    'refund.updated',
    'charge.dispute.created',
    'charge.dispute.updated',
    'charge.dispute.closed'
  )),
  event_kind text NOT NULL CHECK (event_kind IN (
    'invoice_payment_failed',
    'invoice_finalization_failed',
    'invoice_uncollectible_or_void',
    'refund','dispute'
  )),
  livemode boolean NOT NULL DEFAULT false CHECK (livemode=false),
  stripe_created_at timestamptz NOT NULL,
  customer_id text CHECK (
    customer_id IS NULL OR customer_id ~ '^cus_[A-Za-z0-9]+$'
  ),
  subscription_id text CHECK (
    subscription_id IS NULL OR subscription_id ~ '^sub_[A-Za-z0-9]+$'
  ),
  review_state text NOT NULL DEFAULT 'pending_review'
    CHECK (review_state IN (
      'pending_review','needs_reconciliation','resolved','ignored'
    )),
  retry_count integer NOT NULL DEFAULT 0 CHECK (retry_count BETWEEN 0 AND 20),
  next_review_at timestamptz,
  last_failure_code text CHECK (
    last_failure_code IS NULL OR (
      length(last_failure_code) BETWEEN 1 AND 48
      AND last_failure_code ~ '^[A-Z0-9_]+$'
    )
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CHECK (
    (review_state IN ('resolved','ignored') AND resolved_at IS NOT NULL)
    OR (review_state IN ('pending_review','needs_reconciliation')
        AND resolved_at IS NULL)
  )
);

-- No arbitrary webhook JSON, PII, card numbers, Stripe API key or secrets.
CREATE INDEX IF NOT EXISTS stripe_test_exception_review_state_idx
  ON premium_private.stripe_test_exception_reviews
  (review_state, next_review_at, created_at);

ALTER TABLE premium_private.stripe_test_exception_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE premium_private.stripe_test_exception_reviews FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE premium_private.stripe_test_exception_reviews
  FROM PUBLIC, anon, authenticated, service_role, vq_stripe_test_worker;
-- Crucial: NO function/grant to the worker and NO client-facing RPC.
-- A future server writer must verify signature, TEST environment,
-- ownership and current Stripe state; then record receipt + review atomically.

COMMIT;

SELECT
  pg_catalog.has_table_privilege(
    'vq_stripe_test_worker',
    'premium_private.stripe_test_exception_reviews','SELECT'
  ) AS worker_can_read,
  pg_catalog.has_table_privilege(
    'vq_stripe_test_worker',
    'premium_private.stripe_test_exception_reviews','INSERT'
  ) AS worker_can_insert,
  pg_catalog.has_table_privilege(
    'authenticated',
    'premium_private.stripe_test_exception_reviews','SELECT'
  ) AS user_can_read,
  pg_catalog.has_table_privilege(
    'service_role',
    'premium_private.stripe_test_exception_reviews','INSERT'
  ) AS service_role_can_insert,
  (SELECT COUNT(*) FROM premium_private.stripe_test_exception_reviews)
    AS exception_reviews,
  (SELECT enabled FROM premium_private.release_control
   WHERE singleton=true) AS course_release_enabled;
-- Expected false,false,false,false,0,false.
