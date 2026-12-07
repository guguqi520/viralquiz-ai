-- ViralQuiz Premium Stage 44: restricted TEST financial exception receipt writer.
-- Installation-only database function. No Webhook calls this function yet.
-- Requires an independently verified Stripe TEST signature, fresh Stripe
-- financial state and trusted customer mapping in a future handler.
-- This function CANNOT verify signatures or fresh Stripe API state itself.
BEGIN;

DO $vq44_install$
BEGIN
 IF current_user <> 'postgres' THEN
   RAISE EXCEPTION 'Trusted database owner required';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM premium_private.release_control
                WHERE singleton=true AND enabled=false) THEN
   RAISE EXCEPTION 'Premium release must remain OFF';
 END IF;
 IF NOT EXISTS (
   SELECT 1 FROM pg_catalog.pg_roles
   WHERE rolname='vq_stripe_test_worker'
 ) THEN
   RAISE EXCEPTION 'Expected restricted worker is missing';
 END IF;
END;
$vq44_install$;

CREATE OR REPLACE FUNCTION premium_private.test_record_exception_review(
 p_event_id text,
 p_event_type text,
 p_event_created_at timestamptz,
 p_customer_id text,
 p_subscription_id text DEFAULT NULL
) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $vq44_writer$
DECLARE
 v_kind text;
 v_existing record;
 v_receipt_rows integer;
BEGIN
 IF session_user <> 'vq_stripe_test_worker'
    OR current_user <> 'postgres' THEN
   RAISE EXCEPTION 'Restricted TEST worker required' USING ERRCODE='42501';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM premium_private.release_control
                WHERE singleton=true AND enabled=false) THEN
   RAISE EXCEPTION 'Premium release must be disabled' USING ERRCODE='42501';
 END IF;
 IF p_event_id IS NULL OR p_event_id !~ '^evt_[A-Za-z0-9]+$'
    OR p_event_created_at IS NULL
    OR p_customer_id IS NULL OR p_customer_id !~ '^cus_[A-Za-z0-9]+$'
    OR (p_subscription_id IS NOT NULL AND
        p_subscription_id !~ '^sub_[A-Za-z0-9]+$') THEN
   RAISE EXCEPTION 'Invalid TEST event identifiers' USING ERRCODE='22023';
 END IF;
 v_kind := CASE
  WHEN p_event_type='invoice.payment_failed' THEN 'invoice_payment_failed'
  WHEN p_event_type='invoice.finalization_failed' THEN 'invoice_finalization_failed'
  WHEN p_event_type IN ('invoice.marked_uncollectible','invoice.voided')
    THEN 'invoice_uncollectible_or_void'
  WHEN p_event_type IN ('charge.refunded','refund.created','refund.updated')
    THEN 'refund'
  WHEN p_event_type IN ('charge.dispute.created',
                        'charge.dispute.updated','charge.dispute.closed')
    THEN 'dispute'
  ELSE NULL
 END;
 IF v_kind IS NULL THEN
   RAISE EXCEPTION 'Unsupported financial exception type' USING ERRCODE='22023';
 END IF;
 -- The authenticated Stripe object must already have been independently
 -- reconciled to the existing immutable TEST Customer mapping.
 PERFORM 1 FROM premium_private.stripe_customers
  WHERE stripe_customer_id=p_customer_id AND livemode=false
  FOR UPDATE;
 IF NOT FOUND THEN
   RAISE EXCEPTION 'Unknown trusted TEST Customer' USING ERRCODE='42501';
 END IF;
 IF p_subscription_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM premium_private.stripe_subscriptions
  WHERE stripe_subscription_id=p_subscription_id
    AND stripe_customer_id=p_customer_id AND livemode=false
 ) THEN
   RAISE EXCEPTION 'Unverified TEST subscription ownership'
    USING ERRCODE='42501';
 END IF;
 -- Event ID uniqueness is shared with the primary subscription ledger.
 -- The insert and pending review row are one atomic function statement.
 INSERT INTO premium_private.stripe_webhook_receipts
  (stripe_event_id,stripe_event_type,livemode,stripe_created_at,
   reconciliation_state)
 VALUES (p_event_id,p_event_type,false,p_event_created_at,'pending')
 ON CONFLICT (stripe_event_id) DO NOTHING;
 GET DIAGNOSTICS v_receipt_rows=ROW_COUNT;
 IF v_receipt_rows=0 THEN
   SELECT stripe_event_type,livemode,stripe_created_at,
          reconciliation_state INTO v_existing
   FROM premium_private.stripe_webhook_receipts
   WHERE stripe_event_id=p_event_id;
   IF NOT FOUND OR v_existing.stripe_event_type IS DISTINCT FROM p_event_type
      OR v_existing.livemode IS DISTINCT FROM false
      OR v_existing.stripe_created_at IS DISTINCT FROM p_event_created_at THEN
     RAISE EXCEPTION 'Conflicting Stripe event identity'
       USING ERRCODE='42501';
   END IF;
   IF NOT EXISTS (
      SELECT 1 FROM premium_private.stripe_test_exception_reviews
      WHERE stripe_event_id=p_event_id AND event_type=p_event_type
        AND customer_id=p_customer_id
        AND subscription_id IS NOT DISTINCT FROM p_subscription_id
   ) THEN
     RAISE EXCEPTION 'Receipt exists without matching exception review'
       USING ERRCODE='42501';
   END IF;
   RETURN 'duplicate_pending_review';
 END IF;

 INSERT INTO premium_private.stripe_test_exception_reviews
  (stripe_event_id,event_type,event_kind,livemode,stripe_created_at,
   customer_id,subscription_id,review_state)
 VALUES (p_event_id,p_event_type,v_kind,false,p_event_created_at,
         p_customer_id,p_subscription_id,'pending_review');

 -- This means DURABLY QUEUED, NOT FINANCIALLY RESOLVED.
 -- HTTP behavior for an eventual handler requires separate review.
 RETURN 'recorded_pending_review';
END;
$vq44_writer$;

REVOKE ALL ON FUNCTION premium_private.test_record_exception_review(
 text,text,timestamptz,text,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION premium_private.test_record_exception_review(
 text,text,timestamptz,text,text) TO vq_stripe_test_worker;
-- No table permission is granted. No member entitlements are touched.
COMMIT;

SELECT
 pg_catalog.has_function_privilege(
  'vq_stripe_test_worker',
  'premium_private.test_record_exception_review(text,text,timestamptz,text,text)',
  'EXECUTE') AS worker_writer_allowed,
 pg_catalog.has_function_privilege(
  'authenticated',
  'premium_private.test_record_exception_review(text,text,timestamptz,text,text)',
  'EXECUTE') AS public_writer_allowed,
 pg_catalog.has_table_privilege(
  'vq_stripe_test_worker',
  'premium_private.stripe_test_exception_reviews','INSERT') AS worker_table_insert,
 (SELECT count(*) FROM premium_private.stripe_test_exception_reviews)
   AS exception_reviews,
 (SELECT enabled FROM premium_private.release_control WHERE singleton=true)
   AS course_release_enabled;
-- Expected true,false,false,0,false.
