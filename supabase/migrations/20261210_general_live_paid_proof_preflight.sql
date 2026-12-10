-- Tighten LIVE launch preflight to require a *fulfilled paid* Stripe event.
-- This migration cannot activate prices, take a payment, or publish content.
DO $preflight_closed$
BEGIN
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true)
      IS DISTINCT FROM false
    OR (SELECT enabled FROM general_billing.release_control WHERE singleton=true)
      IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'Refuse audit update while public release is enabled'; END IF;
END
$preflight_closed$;

CREATE OR REPLACE FUNCTION public.vq_premium_release_preflight_v1(p_editor_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  total_count int;
  approved_count int;
  published_count int;
  signed_count int;
  machine_ready_count int;
  blocked_count int;
  adult_gate boolean;
  content_gate boolean;
  billing_gate boolean;
  live_events_count int;
  problems jsonb := '[]'::jsonb;
BEGIN
 IF p_editor_user_id IS NULL OR NOT EXISTS(
  SELECT 1 FROM auth.users
   WHERE id=p_editor_user_id
   AND email_confirmed_at IS NOT NULL
   AND raw_app_meta_data @> '{"premium_editor":true}'::jsonb
 ) THEN RAISE EXCEPTION 'Editor account not authorized'; END IF;

 SELECT count(*)::int,
   (count(*) FILTER(WHERE editorial_status='approved'))::int,
   (count(*) FILTER(WHERE is_published))::int
 INTO total_count,approved_count,published_count
 FROM general_content.questions;

 SELECT count(*)::int INTO signed_count FROM general_content.editorial_signoffs;
 SELECT count(*) FILTER(WHERE machine_preflight_clear)::int,
        count(*) FILTER(WHERE NOT machine_preflight_clear AND editorial_status='pending_review')::int
   INTO machine_ready_count, blocked_count
 FROM general_content.editorial_review_queue_v1;

 SELECT enabled INTO content_gate FROM general_content.release_control
 WHERE singleton=true;
 SELECT enabled INTO billing_gate FROM general_billing.release_control
 WHERE singleton=true;
 adult_gate := false;
 -- Only a paid, attested and durably fulfilled receipt proves a live payment.
 -- Signed delivery of customer.created, invoice.payment_failed or an
 -- unfinished payment must NEVER count as launch acceptance.
 SELECT count(DISTINCT e.stripe_event_id)::int INTO live_events_count
 FROM general_billing.live_webhook_receipts e
 JOIN general_billing.live_membership_periods p
   ON p.user_id=e.subject_user_id
  AND p.payment_verified IS TRUE AND p.access_eligible IS TRUE
  AND (
    (e.event_type='invoice.paid'
      AND p.stripe_invoice_id=e.provider_object_id)
    OR
    (e.event_type IN ('checkout.session.completed',
                     'checkout.session.async_payment_succeeded')
      AND p.stripe_checkout_id=e.provider_object_id)
  )
 JOIN general_billing.live_fulfillment_attestations a
   ON a.stripe_event_id=e.stripe_event_id
  AND a.kind='paid'
  AND a.user_id=p.user_id
  AND a.stripe_customer_id=p.stripe_customer_id
  AND a.evidence_sha256=e.evidence_sha256
  AND a.stripe_invoice_id IS NOT DISTINCT FROM p.stripe_invoice_id
  AND a.stripe_checkout_id IS NOT DISTINCT FROM p.stripe_checkout_id
 WHERE e.verified_livemode IS TRUE
   AND e.processing_state='verified';

 IF approved_count < 1000 OR signed_count < 1000 OR total_count < 1000 THEN
   problems:=problems || jsonb_build_array('approved_private_less_than_1000');
 END IF;
 IF published_count>0 THEN
   problems:=problems || jsonb_build_array('existing_public_content_requires_reconciliation');
 END IF;
 IF content_gate IS DISTINCT FROM true THEN
   problems:=problems || jsonb_build_array('content_release_control_disabled');
 END IF;
 IF billing_gate IS DISTINCT FROM true THEN
   problems:=problems || jsonb_build_array('live_billing_entitlements_disabled');
 END IF;
 IF adult_gate IS DISTINCT FROM false THEN
   problems:=problems || jsonb_build_array('adult_content_isolation_not_confirmed');
 END IF;
 IF live_events_count=0 THEN
   problems:=problems || jsonb_build_array('no_verified_live_payment_event');
 END IF;
 -- These last prerequisites have no independently verified server evidence in
 -- current production. Never infer from a browser flag or SQL row count.
 problems:=problems || jsonb_build_array(
   'stripe_live_prices_and_webhook_not_independently_verified',
   'paid_member_content_reader_still_hard_denied',
   'refund_and_expiration_revocation_not_end_to_end_verified',
   'separate_production_launch_authorization_not_recorded'
 );
 RETURN jsonb_build_object(
  'ok',true,'mode','read_only_release_preflight',
  'can_publish',false,'publication_executed',false,
  'private_total',total_count,'approved',approved_count,
  'signoffs',signed_count,'published',published_count,
  'machine_ready',machine_ready_count,'blocked',blocked_count,
  'ordinary_content_release_enabled',content_gate,
  'ordinary_billing_release_enabled',billing_gate,
  'adult_release_enabled',adult_gate,
  'verified_live_events',live_events_count,
  'verified_live_payment_events',live_events_count,
  'member_reader_verified',false,'live_checkout_verified',false,
  'revocation_test_verified',false,
  'blockers',problems
 );
END $function$;

REVOKE ALL ON FUNCTION public.vq_premium_release_preflight_v1(uuid)
 FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vq_premium_release_preflight_v1(uuid)
 TO service_role;
