-- Reviewed candidate for root-approved Supabase apply_migration.
-- Records existing operator authorization; never manufactures payment evidence.
-- No checkout, entitlement, publication, plan or release-gate mutation occurs.
-- No private prompt, personal details or claimed Supabase editor identity stored.
BEGIN;
CREATE TABLE general_billing.launch_authorizations_v1 (
 authorization_ref text PRIMARY KEY
   CHECK (authorization_ref ~ '^[a-z0-9_]{8,100}$'),
 authorization_source text NOT NULL
   CHECK (authorization_source='explicit_user_instruction'),
 authorization_scope text NOT NULL
   CHECK (authorization_scope='ordinary_premium_production_launch'),
 authorization_status text NOT NULL
   CHECK (authorization_status='authorized_with_live_e2e_deferred'),
 deferred_checks jsonb NOT NULL CHECK (deferred_checks = '[
   "no_verified_live_payment_event",
   "paid_member_content_reader_e2e_not_verified",
   "refund_and_expiration_revocation_not_end_to_end_verified"
 ]'::jsonb),
 recorded_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 revoked_at timestamptz CHECK (revoked_at IS NULL OR revoked_at>=recorded_at)
);
ALTER TABLE general_billing.launch_authorizations_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_billing.launch_authorizations_v1 FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE general_billing.launch_authorizations_v1
 FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO general_billing.launch_authorizations_v1 (
 authorization_ref,authorization_source,authorization_scope,
 authorization_status,deferred_checks
) VALUES (
 'operator_chat_20261210','explicit_user_instruction',
 'ordinary_premium_production_launch','authorized_with_live_e2e_deferred',
 '["no_verified_live_payment_event","paid_member_content_reader_e2e_not_verified",
   "refund_and_expiration_revocation_not_end_to_end_verified"]'::jsonb
);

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
  staged_count int;
  signed_stage_count int;
  member_reader_rpc_wired boolean := false;
  problems jsonb := '[]'::jsonb;
  launch_authorization jsonb := NULL;
BEGIN
 IF p_editor_user_id IS NULL OR NOT EXISTS(
  SELECT 1 FROM auth.users
   WHERE id=p_editor_user_id
   AND email_confirmed_at IS NOT NULL
   AND raw_app_meta_data @> '{"premium_editor":true}'::jsonb
 ) THEN RAISE EXCEPTION 'Editor account not authorized'; END IF;

 -- Owner authorization was already given in chat. This private audit record
 -- is not a payment receipt, an editor signoff, or permission to bypass access.
 SELECT jsonb_build_object(
   'reference',a.authorization_ref,'status',a.authorization_status,
   'source',a.authorization_source,'recorded_at',a.recorded_at,
   'deferred_checks',a.deferred_checks
 ) INTO launch_authorization
 FROM general_billing.launch_authorizations_v1 a
 WHERE a.authorization_ref='operator_chat_20261210'
   AND a.authorization_status='authorized_with_live_e2e_deferred'
   AND a.authorization_source='explicit_user_instruction'
   AND a.authorization_scope='ordinary_premium_production_launch'
   AND a.revoked_at IS NULL;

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

 -- Recheck the existing signed private release batch on EVERY preflight,
 -- not only once when staging was first created. This must remain read-only.
 SELECT count(*)::int INTO staged_count
 FROM general_content.premium_release_staging_v1;
 SELECT count(*)::int INTO signed_stage_count
 FROM general_content.premium_release_staging_v1 st
 JOIN general_content.questions q USING(question_id)
 JOIN general_content.editorial_signoffs s USING(question_id)
 JOIN general_content.editorial_review_queue_v1 rq USING(question_id)
 WHERE q.audience='general' AND q.editorial_status='approved'
  AND ((q.is_published=false AND q.published_at IS NULL) OR (q.is_published=true AND q.published_at IS NOT NULL))
  AND q.reviewed_at IS NOT NULL
  AND st.snapshot_sha256=s.question_snapshot_sha256
  AND st.snapshot_sha256=rq.current_snapshot_sha256
  AND st.reviewer_auth_user_id=s.reviewer_auth_user_id
  AND st.signed_at=s.approved_at
  AND s.approval_source='authenticated_editor'
  AND s.fact_check='PASS' AND s.translation_check='PASS'
  AND s.answer_check='PASS' AND s.source_check='PASS'
  AND s.play_value_check='PASS'
  AND rq.independent_answer_verified IS TRUE
  AND rq.editorial_duplicate_warning IS FALSE;

 IF staged_count < 1000 OR staged_count<>approved_count
    OR signed_stage_count<>staged_count THEN
   problems:=problems || jsonb_build_array('signed_private_staging_snapshot_mismatch');
 END IF;

 IF approved_count < 1000 OR signed_count < 1000 OR total_count < 1000 THEN
   problems:=problems || jsonb_build_array('approved_private_less_than_1000');
 END IF;
 IF published_count>0 AND (published_count<>staged_count OR signed_stage_count<>staged_count) THEN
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

 -- Check the actual private RPC's security boundary in Postgres, not an Edge
 -- source filename, static deployment claim, or browser-provided metadata.
 -- This verifies wiring only; NOT actual paid-user delivery or launch approval.
 SELECT EXISTS (
   SELECT 1
   FROM pg_catalog.pg_proc proc
   JOIN pg_catalog.pg_namespace ns ON ns.oid=proc.pronamespace
   WHERE ns.nspname='public'
    AND proc.proname='vq_general_premium_question_read_v1'
    AND proc.prosecdef IS TRUE
    AND pg_catalog.has_function_privilege('service_role',proc.oid,'EXECUTE')
    AND NOT pg_catalog.has_function_privilege('anon',proc.oid,'EXECUTE')
    AND NOT pg_catalog.has_function_privilege('authenticated',proc.oid,'EXECUTE')
    AND pg_catalog.strpos(pg_catalog.pg_get_functiondef(proc.oid),
       'general_billing.live_general_entitlement_check_v1')>0
    AND pg_catalog.strpos(pg_catalog.lower(pg_catalog.pg_get_functiondef(proc.oid)),
       'is_published is true')>0
 ) INTO member_reader_rpc_wired;

 -- These last prerequisites have no independently verified server evidence in
 -- current production. Never infer from a browser flag or SQL row count.
 problems:=problems || jsonb_build_array(
   'stripe_live_prices_and_webhook_not_independently_verified',
   'refund_and_expiration_revocation_not_end_to_end_verified'
 );
 IF launch_authorization IS NULL THEN
   problems:=problems || jsonb_build_array(
     'separate_production_launch_authorization_not_recorded');
 END IF;
 -- Code-level wiring can be verified, but a paid, nonrevoked real user still
 -- has not demonstrated E2E reading until a separately witnessed LIVE test.
 IF member_reader_rpc_wired THEN
   problems:=problems || jsonb_build_array('paid_member_content_reader_e2e_not_verified');
 ELSE
   problems:=problems || jsonb_build_array('member_reader_rpc_not_verifiably_wired');
 END IF;
 RETURN jsonb_build_object(
  'ok',true,'mode','read_only_release_preflight',
  'can_publish',false,'publication_executed',false,
  'operator_launch_authorized',launch_authorization IS NOT NULL,
  'launch_authorization',launch_authorization,
  'private_total',total_count,'approved',approved_count,
  'private_staged_count',staged_count,
  'private_staged_signed_verified',signed_stage_count,
  'private_staging_integrity_ok',(staged_count>=1000 AND staged_count=approved_count AND signed_stage_count=staged_count),
  'signoffs',signed_count,'published',published_count,
  'machine_ready',machine_ready_count,'blocked',blocked_count,
  'release_blocker_count',jsonb_array_length(problems),
  'ordinary_content_release_enabled',content_gate,
  'ordinary_billing_release_enabled',billing_gate,
  'adult_release_enabled',adult_gate,
  'verified_live_events',live_events_count,
  'verified_live_payment_events',live_events_count,
  'member_reader_rpc_wired',member_reader_rpc_wired,
  'member_reader_verified',false,'live_checkout_verified',false,
  'revocation_test_verified',false,
  'blockers',problems
 );
END $function$
;
REVOKE ALL ON FUNCTION public.vq_premium_release_preflight_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_premium_release_preflight_v1(uuid) TO service_role;

COMMIT;
