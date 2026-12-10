-- Correct private admin display: already approved rows are not pending QA failures.
-- No question content, signatures, member billing or release switches change.
BEGIN;
DO $guard$
BEGIN
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM false
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton=true) IS DISTINCT FROM false
 OR (SELECT enabled FROM premium_private.release_control WHERE singleton=true) IS DISTINCT FROM false THEN
  RAISE EXCEPTION 'Cannot change private QA counting with release enabled';
 END IF;
END $guard$;
CREATE OR REPLACE FUNCTION public.vq_premium_editor_gateway_v1(
 p_editor_user_id uuid,
 p_action text,
 p_payload jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=pg_catalog
AS $gateway$
DECLARE
 filters text;
 page_limit integer;
 page_offset integer;
 stats jsonb;
 results jsonb;
 item_count integer;
 selected general_content.questions%ROWTYPE;
 expected_hash text;
 notes text;
 current_hash text;
BEGIN
 IF p_editor_user_id IS NULL OR NOT EXISTS (
   SELECT 1 FROM auth.users u
    WHERE u.id=p_editor_user_id AND u.email_confirmed_at IS NOT NULL
      AND u.raw_app_meta_data @> '{"premium_editor":true}'::jsonb
 ) THEN
   RAISE EXCEPTION 'Editor account not authorized';
 END IF;
 IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN
   RAISE EXCEPTION 'Invalid editor request payload';
 END IF;
 IF p_action IN ('status','list') THEN
   -- Only private normal Premium queue, never premium_private adult content.
   SELECT jsonb_build_object(
      'total',count(*),
      'machine_ready',count(*) FILTER(WHERE machine_preflight_clear),
      'blocked',count(*) FILTER(WHERE NOT machine_preflight_clear AND editorial_status='pending_review'),
      'approved',count(*) FILTER(WHERE editorial_status='approved'),
      'published',count(*) FILTER(WHERE editorial_status='approved'
                                      AND EXISTS(
                                        SELECT 1 FROM general_content.questions q
                                        WHERE q.question_id=v.question_id AND q.is_published)),
      'signed', (SELECT count(*) FROM general_content.editorial_signoffs)
   ) INTO stats FROM general_content.editorial_review_queue_v1 v;
   IF p_action='status' THEN
     RETURN jsonb_build_object('ok',true,'stats',stats,
       'published_by_this_action',false,'adult_access',false);
   END IF;
   filters:=COALESCE(p_payload->>'filter','ready');
   IF filters NOT IN ('ready','blocked','all','approved','rejected') THEN
     RAISE EXCEPTION 'Invalid editor filter';
   END IF;
   IF p_payload->>'limit' IS NOT NULL AND
       (jsonb_typeof(p_payload->'limit')<>'number' OR
        (p_payload->>'limit') !~ '^[0-9]{1,2}$') THEN
       RAISE EXCEPTION 'Invalid page size';
   END IF;
   IF p_payload->>'offset' IS NOT NULL AND
       (jsonb_typeof(p_payload->'offset')<>'number' OR
        (p_payload->>'offset') !~ '^[0-9]{1,5}$') THEN
       RAISE EXCEPTION 'Invalid offset';
   END IF;
   page_limit:=COALESCE((p_payload->>'limit')::integer,20);
   page_offset:=COALESCE((p_payload->>'offset')::integer,0);
   IF page_limit NOT BETWEEN 1 AND 50 OR page_offset NOT BETWEEN 0 AND 10000
   THEN RAISE EXCEPTION 'Page boundaries out of range'; END IF;
   SELECT coalesce(jsonb_agg(t.item ORDER BY t.batch_id,t.ordinal),'[]'::jsonb)
    INTO results
   FROM (
     SELECT v.batch_id,v.ordinal,
       jsonb_build_object(
         'question_id',q.question_id,
         'batch_id',v.batch_id,'ordinal',v.ordinal,
         'snapshot_sha256',v.current_snapshot_sha256,
         'machine_ready',v.machine_preflight_clear,
         'duplicate_warning',v.editorial_duplicate_warning,
         'status',q.editorial_status,
         'category',c.question_data->>'category',
         'difficulty',c.question_data->>'difficulty',
         'question_en',q.question_en,'question_zh',q.question_zh,
         'options_en',q.options_en,'options_zh',q.options_zh,
         'correct_index',q.correct_index,
         'explanation_en',q.explanation_en,'explanation_zh',q.explanation_zh,
         'hints_en',q.hints_en,'hints_zh',q.hints_zh,
         'sources',q.source_urls
       ) AS item
     FROM general_content.editorial_review_queue_v1 v
     JOIN general_content.questions q ON q.question_id=v.question_id
     JOIN general_content.editorial_candidates c
       ON c.batch_id=v.batch_id AND c.ordinal=v.ordinal
     WHERE
       (filters='all' OR
        (filters='ready' AND v.machine_preflight_clear) OR
        (filters='blocked' AND NOT v.machine_preflight_clear
            AND q.editorial_status='pending_review') OR
        (filters='approved' AND q.editorial_status='approved') OR
        (filters='rejected' AND q.editorial_status='rejected'))
     ORDER BY v.batch_id,v.ordinal
     LIMIT page_limit OFFSET page_offset
   ) AS t;
   RETURN jsonb_build_object('ok',true,'stats',stats,'filter',filters,
     'limit',page_limit,'offset',page_offset,'items',results,
     'adult_access',false);
 ELSIF p_action='approve' THEN
   IF (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM false
   OR (SELECT enabled FROM general_billing.release_control WHERE singleton=true) IS DISTINCT FROM false
   OR (SELECT enabled FROM premium_private.release_control WHERE singleton=true) IS DISTINCT FROM false
   THEN RAISE EXCEPTION 'Editorial approvals blocked after release'; END IF;
   IF jsonb_typeof(p_payload->'reviews') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Individual reviewer decisions required';
   END IF;
   -- Existing trusted private function re-verifies all five actual checks,
   -- notes, current content digest, candidate integrity, duplicates and role.
   item_count:=general_content.record_verified_editorial_approvals_batch_v1(
      p_editor_user_id,p_payload->'reviews');
   RETURN jsonb_build_object('ok',true,'approved',item_count,
      'published',false,'adult_access',false);
 ELSIF p_action='reject' THEN
   IF (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM false
   OR (SELECT enabled FROM general_billing.release_control WHERE singleton=true) IS DISTINCT FROM false
   OR (SELECT enabled FROM premium_private.release_control WHERE singleton=true) IS DISTINCT FROM false
   THEN RAISE EXCEPTION 'Editorial rejection unavailable after release'; END IF;
   notes:=p_payload->>'review_notes';
   expected_hash:=p_payload->>'snapshot_sha256';
   IF notes IS NULL OR length(btrim(notes)) NOT BETWEEN 20 AND 2000
      OR expected_hash IS NULL OR expected_hash !~ '^[a-f0-9]{64}$'
   THEN RAISE EXCEPTION 'A valid snapshot and substantive review reason are required'; END IF;
   SELECT * INTO selected FROM general_content.questions
     WHERE question_id=p_payload->>'question_id' FOR UPDATE;
   IF NOT FOUND OR selected.audience<>'general' OR
      selected.editorial_status<>'pending_review' OR selected.is_published
   THEN RAISE EXCEPTION 'Question is no longer pending'; END IF;
   current_hash:=general_content.question_content_sha256_v1(selected);
   IF current_hash IS DISTINCT FROM expected_hash THEN
      RAISE EXCEPTION 'Question changed since editor read';
   END IF;
   INSERT INTO general_content.editorial_rejections_v1(
      question_id,question_snapshot_sha256,reviewer_auth_user_id,reason)
     VALUES(selected.question_id,current_hash,p_editor_user_id,notes);
   UPDATE general_content.questions
      SET editorial_status='rejected'
      WHERE question_id=selected.question_id;
   RETURN jsonb_build_object('ok',true,'rejected',1,'published',false);
 ELSE
   RAISE EXCEPTION 'Unknown editor action';
 END IF;
END
$gateway$;

CREATE OR REPLACE FUNCTION public.vq_premium_release_preflight_v1(p_editor_user_id uuid)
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
        count(*) FILTER(WHERE NOT machine_preflight_clear AND editorial_status='pending_review')::int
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
REVOKE ALL ON FUNCTION public.vq_premium_editor_gateway_v1(uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vq_premium_editor_gateway_v1(uuid,text,jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.vq_premium_release_preflight_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vq_premium_release_preflight_v1(uuid) TO service_role;
COMMIT;
