-- REVIEWABLE DELTA for the deployed v4 billing foundation and test-access delta.
-- No policy, approval, account, receipt, catalog, schedule or credential is seeded.
-- Closed test windows deny intake/access while exact existing receipts remain
-- maintainable. Apply before the matching Edge worker; gates remain unchanged.
BEGIN;
DO $guard$
DECLARE actual text;
BEGIN
 SELECT encode(extensions.digest(convert_to(prosrc,'UTF8'),'sha256'),'hex') INTO actual
 FROM pg_proc WHERE oid='public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text)'::regprocedure;
 IF actual IS DISTINCT FROM '3c9804d775314be64f0882f24d7e35a11d153b5865254a78e751c584711b48b9'
 THEN RAISE EXCEPTION 'Billing dispatcher changed; review maintenance delta'; END IF;
 SELECT encode(extensions.digest(convert_to(prosrc,'UTF8'),'sha256'),'hex') INTO actual
 FROM pg_proc WHERE oid='public.vq_google_play_worker_v1(text,jsonb)'::regprocedure;
 IF actual IS DISTINCT FROM '84339f340f03d2b8c9db4289a3dc5637bf756f653c29d9aaa2772d6a8f678895'
 THEN RAISE EXCEPTION 'Worker dispatcher changed; review maintenance delta'; END IF;
 SELECT encode(extensions.digest(convert_to(prosrc,'UTF8'),'sha256'),'hex') INTO actual
 FROM pg_proc WHERE oid='google_play_billing.test_purchase_ready_v1(uuid)'::regprocedure;
 IF actual IS DISTINCT FROM 'f5afd8c49522d3e954015710c7f82c29fd5a93e98b22e67d8328d8f43dcfe3c2'
 THEN RAISE EXCEPTION 'Test readiness changed; review maintenance delta'; END IF;
 SELECT encode(extensions.digest(convert_to(prosrc,'UTF8'),'sha256'),'hex') INTO actual
 FROM pg_proc WHERE oid='google_play_billing.test_entitlement_check_v1(uuid)'::regprocedure;
 IF actual IS DISTINCT FROM '0c93400292983d283b7a79a6943a055ce0f43ad7e42b3ab579bf3fe11fbc7452'
 THEN RAISE EXCEPTION 'Test entitlement changed; review maintenance delta'; END IF;
END $guard$;

-- Pure admission policy, deliberately independent of maintenance health: a
-- delayed notification must not make its own processing permanently unhealthy.
-- Clock time is checked again after token locks, including approval expiry while
-- a provider call or a concurrent verifier was in progress.
CREATE FUNCTION google_play_billing.test_approval_current_v1(p_user_id uuid)
RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT EXISTS(
  SELECT 1 FROM google_play_billing.release_policy r
  JOIN google_play_billing.test_access_policy t ON t.singleton
  JOIN google_play_billing.test_access_accounts a ON a.run_id=t.run_id AND a.user_id=p_user_id
  JOIN google_play_billing.test_accounts l ON l.user_id=a.user_id
  JOIN auth.users u ON u.id=a.user_id
  WHERE r.singleton AND r.test_enabled AND t.enabled
   AND t.approved_at<=clock_timestamp() AND t.expires_at>clock_timestamp()
   AND a.approved_at<=clock_timestamp() AND a.expires_at>clock_timestamp() AND a.revoked_at IS NULL
   AND l.approved_at<=clock_timestamp() AND l.expires_at>clock_timestamp()
   AND u.email_confirmed_at IS NOT NULL AND u.is_anonymous IS FALSE AND u.deleted_at IS NULL
   AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
 )
$fn$;

-- A lease/claim placeholder, account mapping or old linked token is insufficient.
-- Pending and negative receipts remain maintainable after their genuine initial
-- provider observation; later refund fences need not match history.decision.
CREATE FUNCTION google_play_billing.bound_test_receipt_v1(
 p_user_id uuid,p_token_hash text,p_product_id text,p_binding text DEFAULT NULL)
RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT EXISTS(
  SELECT 1 FROM google_play_billing.purchases p
  JOIN google_play_billing.account_bindings b ON b.owner_id=p.owner_id AND b.account_binding=p.account_binding
  WHERE p.owner_id=p_user_id AND p.token_hash=p_token_hash AND p.product_id=p_product_id AND p.environment='test'
   AND (p_binding IS NULL OR p.account_binding=p_binding)
   AND p.status IN ('pending','verified','revoked')
   AND google_play_billing.envelope_valid_v1(p.token_envelope)
   AND p.provider_checked_at IS NOT NULL AND isfinite(p.provider_checked_at)
   AND p.provider_checked_at<=clock_timestamp()+interval '5 seconds'
   AND (p.status<>'verified' OR EXISTS(
    SELECT 1 FROM google_play_billing.orders o WHERE o.order_id=p.order_id
     AND o.token_hash=p.token_hash AND o.owner_id=p.owner_id AND o.environment='test'))
   AND EXISTS(
    SELECT 1 FROM google_play_billing.receipt_history h WHERE h.token_hash=p.token_hash
     AND h.evidence->>'accountBinding'=p.account_binding AND h.evidence->>'productId'=p.product_id
     AND h.evidence->>'environment'='test' AND h.evidence->>'decision' IN ('pending','verified','revoked')
     AND h.evidence->>'observedAt' IS NOT NULL)
 )
$fn$;
REVOKE ALL ON FUNCTION google_play_billing.test_approval_current_v1(uuid),
 google_play_billing.bound_test_receipt_v1(uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;

-- Original encrypted inbox and message identity are retained. Review is not
-- successful processing, and the new field contains no raw token or credential.
ALTER TABLE google_play_billing.notifications ADD COLUMN review_evidence jsonb
 CHECK(review_evidence IS NULL OR (status='manual_review' AND kind IN ('subscription','one_time')
  AND jsonb_typeof(review_evidence)='object' AND review_evidence->>'reason'='test_intake_closed'
  AND review_evidence->>'environment'='test'));

DO $billing_patch$
DECLARE definition text; old_piece text; new_piece text;
BEGIN
 definition:=pg_get_functiondef('public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text)'::regprocedure);
 old_piece:=$old$  mode:=coalesce(env,mode);
 END IF;
 allowed:=google_play_billing.catalog_ready_v1() AND CASE WHEN worker THEN policy.worker_enabled AND (mode='production' OR test_allowed)
  ELSE policy.worker_enabled AND CASE WHEN mode='test' THEN test_allowed ELSE policy.enabled END END;$old$;
 new_piece:=$new$  IF env IS NOT NULL AND p_receipt ? 'environment' AND p_receipt->>'environment' IS DISTINCT FROM env
  THEN RETURN jsonb_build_object('ok',false,'reason','purchase_environment_mismatch'); END IF;
  mode:=coalesce(env,p_receipt->>'environment',mode);
 END IF;
 allowed:=google_play_billing.catalog_ready_v1() AND CASE WHEN worker THEN policy.worker_enabled AND
  (mode='production' OR (mode='test' AND (
   google_play_billing.bound_test_receipt_v1(p_user_id,p_token_hash,p_product_id)
   OR (p_receipt->'testModeEnabled' IS NOT DISTINCT FROM 'true'::jsonb AND google_play_billing.test_approval_current_v1(p_user_id)
    AND policy.catalog_sha256=(SELECT catalog_sha256 FROM google_play_billing.test_access_policy WHERE singleton)))))
  ELSE policy.worker_enabled AND CASE WHEN mode='test'
   THEN test_allowed AND google_play_billing.test_purchase_ready_v1(p_user_id) ELSE policy.enabled END END;$new$;
 IF array_length(string_to_array(definition,old_piece),1)<>2 THEN RAISE EXCEPTION 'Unexpected billing admission body'; END IF;
 definition:=replace(definition,old_piece,new_piece);
 old_piece:=$old$ IF action='claim' THEN
  IF EXISTS(SELECT 1 FROM google_play_billing.token_fences WHERE token_hash=p_token_hash)$old$;
 new_piece:=$new$ -- Recheck the hard deadline after waiting for the token lock. Only an
 -- already provider-bound receipt may continue maintenance after it closes.
 IF mode='test' AND NOT (worker AND google_play_billing.bound_test_receipt_v1(p_user_id,p_token_hash,p_product_id))
  AND NOT google_play_billing.test_approval_current_v1(p_user_id)
 THEN RETURN jsonb_build_object('ok',false,'reason','test_intake_closed'); END IF;
 IF action='claim' THEN
  IF EXISTS(SELECT 1 FROM google_play_billing.token_fences WHERE token_hash=p_token_hash)$new$;
 IF array_length(string_to_array(definition,old_piece),1)<>2 THEN RAISE EXCEPTION 'Unexpected billing token-lock body'; END IF;
 EXECUTE replace(definition,old_piece,new_piece);
END $billing_patch$;

DO $worker_patch$
DECLARE definition text; old_piece text; new_piece text;
BEGIN
 definition:=pg_get_functiondef('public.vq_google_play_worker_v1(text,jsonb)'::regprocedure);
 old_piece:=$old$ IF p_action='resolve' THEN
  mode:=p_payload->>'mode';token:=p_payload->>'tokenHash';
  IF p_payload->>'accountBinding' IS NULL OR p_payload->>'accountBinding' !~ '^[0-9a-f]{64}$'
   OR token IS NULL OR token !~ '^[0-9a-f]{64}$' OR mode IS NULL OR mode NOT IN ('production','test')
   OR p_payload->>'productId' IS NULL OR p_payload->>'productId' NOT IN ('general_premium_monthly_google','general_premium_annual_google','general_pass_3d_google')
  THEN RETURN jsonb_build_object('ok',false,'reason','invalid_account_resolution'); END IF;
  SELECT owner_id INTO resolved_user FROM google_play_billing.account_bindings WHERE account_binding=p_payload->>'accountBinding';
  IF resolved_user IS NULL OR (mode='test' AND (NOT policy.test_enabled OR NOT EXISTS(SELECT 1 FROM google_play_billing.test_accounts t
   WHERE t.user_id=resolved_user AND t.approved_at<=clock_timestamp() AND t.expires_at>clock_timestamp())))
  THEN RETURN jsonb_build_object('ok',false,'reason','account_not_approved'); END IF;
  SELECT * INTO purchase FROM google_play_billing.purchases WHERE token_hash=token;
  IF FOUND AND purchase.owner_id IS NOT NULL AND (purchase.owner_id<>resolved_user OR purchase.product_id<>p_payload->>'productId' OR purchase.environment<>mode)
  THEN RETURN jsonb_build_object('ok',false,'reason','purchase_owner_mismatch'); END IF;
  RETURN jsonb_build_object('ok',true,'userId',resolved_user);
 END IF;$old$;
 new_piece:=$new$ IF p_action IN ('resolve','resolve_prior') THEN
  mode:=p_payload->>'mode';token:=p_payload->>'tokenHash';
  IF p_payload->>'accountBinding' IS NULL OR p_payload->>'accountBinding' !~ '^[0-9a-f]{64}$'
   OR token IS NULL OR token !~ '^[0-9a-f]{64}$' OR mode IS NULL OR mode NOT IN ('production','test')
   OR p_payload->>'productId' IS NULL OR p_payload->>'productId' NOT IN ('general_premium_monthly_google','general_premium_annual_google','general_pass_3d_google')
   OR (mode='test' AND jsonb_typeof(p_payload->'testModeEnabled') IS DISTINCT FROM 'boolean')
   OR (p_action='resolve_prior' AND (p_payload->>'currentTokenHash' IS NULL
    OR p_payload->>'currentTokenHash' !~ '^[0-9a-f]{64}$' OR p_payload->>'currentTokenHash'=token))
  THEN RETURN jsonb_build_object('ok',false,'reason','invalid_account_resolution'); END IF;
  SELECT owner_id INTO resolved_user FROM google_play_billing.account_bindings WHERE account_binding=p_payload->>'accountBinding';
  SELECT * INTO purchase FROM google_play_billing.purchases WHERE token_hash=token;
  IF FOUND AND purchase.owner_id IS NOT NULL AND (purchase.owner_id IS DISTINCT FROM resolved_user
   OR purchase.product_id IS DISTINCT FROM p_payload->>'productId' OR purchase.environment IS DISTINCT FROM mode
   OR purchase.account_binding IS DISTINCT FROM p_payload->>'accountBinding')
  THEN RETURN jsonb_build_object('ok',false,'reason','purchase_owner_mismatch'); END IF;
  IF mode='test' THEN
   -- Prior-token lookup cannot admit the new token: it is anchored to the
   -- current token's own durable receipt, or still-current new-intake approval.
   IF google_play_billing.bound_test_receipt_v1(resolved_user,
    CASE WHEN p_action='resolve_prior' THEN p_payload->>'currentTokenHash' ELSE token END,
    p_payload->>'productId',p_payload->>'accountBinding') THEN
    RETURN jsonb_build_object('ok',true,'userId',resolved_user,'maintenance',true,
     'envelope',CASE WHEN p_action='resolve' THEN purchase.token_envelope END);
   END IF;
   IF p_payload->'testModeEnabled'<>'true'::jsonb OR NOT google_play_billing.test_approval_current_v1(resolved_user)
   THEN RETURN jsonb_build_object('ok',false,'reason','test_intake_closed'); END IF;
   IF policy.catalog_sha256 IS DISTINCT FROM (SELECT catalog_sha256 FROM google_play_billing.test_access_policy WHERE singleton)
   THEN RETURN jsonb_build_object('ok',false,'reason','native_billing_not_ready'); END IF;
  ELSIF resolved_user IS NULL THEN
   RETURN jsonb_build_object('ok',false,'reason','account_not_approved');
  END IF;
  RETURN jsonb_build_object('ok',true,'userId',resolved_user,'maintenance',false);
 END IF;$new$;
 IF array_length(string_to_array(definition,old_piece),1)<>2 THEN RAISE EXCEPTION 'Unexpected worker resolution body'; END IF;
 definition:=replace(definition,old_piece,new_piece);

 old_piece:=$old$ IF p_action IN ('notification_done','notification_fail') THEN$old$;
 new_piece:=$new$ IF p_action='notification_review' THEN
  BEGIN lease:=(p_payload->>'leaseId')::uuid;instant:=(p_payload->>'observedAt')::timestamptz;
  EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok',false,'reason','invalid_notification_review'); END;
  token:=p_payload->>'tokenHash';
  IF p_payload->>'mode' IS DISTINCT FROM 'test' OR token IS NULL OR token !~ '^[0-9a-f]{64}$'
   OR instant IS NULL OR NOT isfinite(instant) OR instant>clock_timestamp()+interval '5 seconds'
   OR jsonb_typeof(p_payload->'testModeEnabled') IS DISTINCT FROM 'boolean'
  THEN RETURN jsonb_build_object('ok',false,'reason','invalid_notification_review'); END IF;
  SELECT n.* INTO notification FROM google_play_billing.notifications n
   WHERE n.subscription=p_payload->>'subscription' AND n.message_id=p_payload->>'id' FOR UPDATE;
  IF NOT FOUND OR notification.status<>'processing' OR notification.kind NOT IN ('subscription','one_time')
   OR lease IS NULL OR notification.lease_id IS DISTINCT FROM lease OR notification.lease_until<=clock_timestamp()
   OR instant<notification.lease_until-interval '2 minutes 1 second'
   OR (notification.kind='one_time') IS DISTINCT FROM (p_payload->>'productId'='general_pass_3d_google')
  THEN RETURN jsonb_build_object('ok',false,'reason','invalid_notification_review_lease'); END IF;
  -- Serialize with a concurrent first receipt commit. If that commit won, the
  -- exact receipt must be maintained next time, not moved into review.
  PERFORM pg_advisory_xact_lock(hashtextextended('vq-google-token:'||token,0));
  IF notification.lease_until<=clock_timestamp()
  THEN RETURN jsonb_build_object('ok',false,'reason','invalid_notification_review_lease'); END IF;
  result:=public.vq_google_play_worker_v1('resolve',p_payload);
  IF result->>'reason' IS DISTINCT FROM 'test_intake_closed'
  THEN RETURN jsonb_build_object('ok',false,'reason','notification_review_not_eligible'); END IF;
  UPDATE google_play_billing.notifications n SET status='manual_review',finished_at=NULL,lease_id=NULL,lease_until=NULL,
   review_evidence=jsonb_build_object('reason','test_intake_closed','environment','test','tokenHash',token,
    'productId',p_payload->>'productId','accountBinding',p_payload->>'accountBinding',
    'providerObservedAt',instant,'classifiedAt',clock_timestamp())
   WHERE n.subscription=notification.subscription AND n.message_id=notification.message_id;
  RETURN jsonb_build_object('ok',true,'status','manual_review');
 END IF;
 IF p_action IN ('notification_done','notification_fail') THEN$new$;
 IF array_length(string_to_array(definition,old_piece),1)<>2 THEN RAISE EXCEPTION 'Unexpected notification completion body'; END IF;
 definition:=replace(definition,old_piece,new_piece);

 old_piece:=$old$'mode',p.environment,'envelope',p.token_envelope,'periodEnd',p.period_end,'acknowledged',p.acknowledged$old$;
 new_piece:=$new$'mode',p.environment,'maintenance',p.environment='test','envelope',p.token_envelope,'periodEnd',p.period_end,'acknowledged',p.acknowledged$new$;
 IF array_length(string_to_array(definition,old_piece),1)<>2 THEN RAISE EXCEPTION 'Unexpected due receipt output'; END IF;
 definition:=replace(definition,old_piece,new_piece);
 old_piece:=$old$   AND (q.environment='production' OR (policy.test_enabled AND EXISTS(SELECT 1 FROM google_play_billing.test_accounts t
    WHERE t.user_id=q.owner_id AND t.approved_at<=clock_timestamp() AND t.expires_at>clock_timestamp())))$old$;
 new_piece:=$new$   AND (q.environment='production' OR google_play_billing.bound_test_receipt_v1(q.owner_id,q.token_hash,q.product_id))$new$;
 IF array_length(string_to_array(definition,old_piece),1)<>2 THEN RAISE EXCEPTION 'Unexpected due test admission body'; END IF;
 EXECUTE replace(definition,old_piece,new_piece);
END $worker_patch$;
-- CREATE OR REPLACE retains the existing RPC ACLs. Explicitly preserve the
-- server-only boundary; helpers are not callable by any API role.
REVOKE ALL ON FUNCTION public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text),
 public.vq_google_play_worker_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text),
 public.vq_google_play_worker_v1(text,jsonb) TO service_role;
COMMENT ON COLUMN google_play_billing.notifications.review_evidence IS
 'Server-validated closed-test intake awaiting review, never successful processing or entitlement. Encrypted original inbox retained.';
COMMIT;

