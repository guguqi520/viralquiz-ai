-- General-audience 3-day Stripe TEST receipt identity check.
-- Read-only service role RPC for refund/dispute reconciliation.
-- Does not grant access, create payments, or change LIVE/18+ configuration.
CREATE OR REPLACE FUNCTION public.general_test_paid_pass_receipt_matches(
  p_user_id uuid, p_session_id text, p_customer_id text
) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $sql$
  SELECT EXISTS (
    SELECT 1
    FROM general_billing.test_purchase_events e
    JOIN general_billing.test_checkout_reservations r
      ON r.user_id=e.user_id AND r.stripe_account_id=e.stripe_account_id
     AND r.stripe_session_id=e.provider_purchase_id
    JOIN general_billing.test_customer_bindings b
      ON b.user_id=e.user_id AND b.stripe_account_id=e.stripe_account_id
     AND b.stripe_customer_id=e.provider_customer_id
    WHERE e.user_id=p_user_id
      AND e.provider_purchase_id=p_session_id
      AND e.provider_customer_id=p_customer_id
      AND e.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
      AND e.provider='stripe_test' AND e.plan_id='general_pass_3d'
      AND e.event_type='checkout.session.completed'
      AND e.financial_status='paid' AND e.livemode=false
      AND e.period_ends_at=e.period_starts_at+interval '3 days'
      AND r.plan_id='general_pass_3d' AND r.state='recorded'
      AND b.livemode=false
      AND b.verified_source='stripe_test_api_independent_lookup'
      AND (SELECT enabled FROM general_billing.release_control WHERE singleton=true)=false
  );
$sql$;
REVOKE ALL ON FUNCTION public.general_test_paid_pass_receipt_matches(uuid,text,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.general_test_paid_pass_receipt_matches(uuid,text,text)
  TO service_role;
