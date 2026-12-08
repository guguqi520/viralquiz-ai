-- ViralQuiz general-only Stripe TEST billing preview: read-only release audit.
-- Execute in the Sydney Supabase SQL Editor as a trusted owner.
-- Returns counts and gate booleans only; no user IDs, Stripe object IDs,
-- PII, payment creation, entitlement changes, or privileged writes.
-- The preview is diagnostic only; one valid candidate is NOT a release grant.
WITH receipt_owners AS (
  SELECT DISTINCT user_id
  FROM general_billing.test_purchase_events
  WHERE provider = 'stripe_test'
    AND stripe_account_id = 'acct_1Ujciy6Y3OnFo1tH'
    AND livemode = false
), previews AS (
  SELECT general_billing.test_member_preview(user_id) AS result
  FROM receipt_owners
), aggregate_preview AS (
  SELECT
    count(*) AS evaluated_users,
    count(*) FILTER (
      WHERE result->>'billing_test_candidate' = 'true'
    ) AS valid_test_candidates,
    count(*) FILTER (
      WHERE result->>'membership_access_allowed' = 'true'
    ) AS unauthorized_general_grants,
    count(*) FILTER (
      WHERE result->>'adult_access_allowed' = 'true'
    ) AS unauthorized_adult_grants,
    count(*) FILTER (
      WHERE result->>'environment' IS DISTINCT FROM 'stripe_test'
         OR result->>'release_enabled' IS DISTINCT FROM 'false'
         OR result->>'paid_receipt_source' IS DISTINCT FROM 'private_verified_test_ledger_only'
         OR result->>'membership_access_allowed' IS DISTINCT FROM 'false'
         OR result->>'adult_access_allowed' IS DISTINCT FROM 'false'
         OR result->>'billing_test_candidate' NOT IN ('true','false')
         OR result->>'billing_test_candidate' IS NULL
         OR (result->>'billing_test_candidate' = 'true'
             AND (result->>'plan_id' NOT IN (
               'general_pass_3d','general_premium_monthly','general_premium_annual')
               OR result->>'plan_id' IS NULL
               OR result->>'expires_at' IS NULL))
         OR result IS NULL
    ) AS invalid_preview_contracts
  FROM previews
)
SELECT
  a.evaluated_users,
  a.valid_test_candidates,
  a.unauthorized_general_grants,
  a.unauthorized_adult_grants,
  a.invalid_preview_contracts,
  (SELECT count(*) FROM general_billing.test_purchase_events
    WHERE livemode=false AND provider='stripe_test') AS test_purchase_events,
  (SELECT count(*) FROM general_billing.test_subscription_invoice_receipts
    WHERE livemode=false) AS test_recurring_invoices,
  (SELECT count(*) FROM general_billing.test_checkout_reservations)
    AS checkout_reservations,
  (SELECT count(*) FROM general_billing.test_pass_suppressions)
    AS pass_suppression_events,
  (SELECT count(*) FROM general_billing.test_membership_suppressions)
    AS subscription_suppression_events,
  (SELECT enabled FROM general_billing.release_control WHERE singleton=true)
    AS general_release_enabled,
  (SELECT enabled FROM premium_private.release_control WHERE singleton=true)
    AS premium_release_enabled,
  (
    a.unauthorized_general_grants=0
    AND a.unauthorized_adult_grants=0
    AND a.invalid_preview_contracts=0
    AND (SELECT enabled FROM general_billing.release_control WHERE singleton=true)=false
    AND (SELECT enabled FROM premium_private.release_control WHERE singleton=true)=false
  ) AS sandbox_remains_fail_closed
FROM aggregate_preview a;
