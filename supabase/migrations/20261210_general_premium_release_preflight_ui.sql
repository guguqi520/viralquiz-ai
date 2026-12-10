-- Premium WEB LAUNCH READINESS — server-only, read-only snapshot.
-- No publish operation is created by this migration. Launch requires a
-- separately reviewed, fully tested LIVE entitlement and member-read path.
BEGIN;
CREATE FUNCTION public.vq_premium_release_preflight_v1(p_editor_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog
AS $preflight$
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
        count(*) FILTER(WHERE NOT machine_preflight_clear)::int
   INTO machine_ready_count, blocked_count
 FROM general_content.editorial_review_queue_v1;

 SELECT enabled INTO content_gate FROM general_content.release_control
 WHERE singleton=true;
 SELECT enabled INTO billing_gate FROM general_billing.release_control
 WHERE singleton=true;
 SELECT enabled INTO adult_gate FROM premium_private.release_control
 WHERE singleton=true;
 SELECT count(*)::int INTO live_events_count
   FROM general_billing.live_webhook_receipts
 WHERE verified_livemode=true;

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
  'member_reader_verified',false,'live_checkout_verified',false,
  'revocation_test_verified',false,
  'blockers',problems
 );
END $preflight$;
REVOKE ALL ON FUNCTION public.vq_premium_release_preflight_v1(uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vq_premium_release_preflight_v1(uuid)
 TO service_role;
COMMIT;
