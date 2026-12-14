-- PREPARED ONLY. Separate non-consumable product; policy remains unconfigured
-- and OFF. The existing three-product catalog seal and member predicates stay
-- unchanged. No store product, price, customer, payment or grant is fabricated.
BEGIN;

-- Preserve the currently installed, reviewed membership dispatchers, including
-- test-maintenance changes. Keep the public signatures and their callers stable.
DO $copy$
DECLARE definition text; old_name text; new_name text;
BEGIN
 FOR old_name,new_name IN SELECT * FROM (VALUES
  ('public.vq_google_play_billing_v1','ad_entitlements.membership_billing_delegate_v1'),
  ('public.vq_google_play_worker_v1','ad_entitlements.membership_worker_delegate_v1')) v(a,b) LOOP
  SELECT pg_get_functiondef(p.oid) INTO STRICT definition
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname=split_part(old_name,'.',1) AND p.proname=split_part(old_name,'.',2);
  IF position('CREATE OR REPLACE FUNCTION '||old_name||'(' IN definition)<>1
   THEN RAISE EXCEPTION 'Unexpected billing dispatcher definition'; END IF;
  IF old_name='public.vq_google_play_worker_v1' THEN
   -- Existing closed-test inbox quarantine must recognize both INAPP SKUs.
   definition:=replace(definition,$old$(p_payload->>'productId'='general_pass_3d_google')$old$,
    $new$(p_payload->>'productId' IN ('general_pass_3d_google','general_remove_ads_google'))$new$);
  END IF;
  EXECUTE replace(definition,'CREATE OR REPLACE FUNCTION '||old_name||'(',
   'CREATE OR REPLACE FUNCTION '||new_name||'(');
 END LOOP;
END $copy$;

CREATE FUNCTION ad_entitlements.remove_ads_billing_v1(
 p_action text,p_user_id uuid,p_token_hash text DEFAULT NULL,p_product_id text DEFAULT NULL,
 p_lease_id uuid DEFAULT NULL,p_receipt jsonb DEFAULT NULL,p_catalog_hash text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE policy ad_entitlements.remove_ads_policy%ROWTYPE; current_purchase ad_entitlements.remove_ads_purchases%ROWTYPE;
 context jsonb; mode text; action text; worker boolean; allowed boolean; binding text; lease uuid; attempts integer;
 decision text; observed timestamptz; purchased timestamptz; oid text; now_time timestamptz:=clock_timestamp();
BEGIN
 IF auth.uid() IS NOT NULL OR p_user_id IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=p_user_id)
 THEN RETURN jsonb_build_object('ok',false,'reason','server_only'); END IF;
 worker:=left(p_action,7)='worker_';action:=CASE WHEN worker THEN substring(p_action from 8) ELSE p_action END;
 IF p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$'
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_token_fingerprint'); END IF;
 IF action='fail' THEN
  UPDATE ad_entitlements.remove_ads_purchases SET lease_id=NULL,lease_started_at=NULL,lease_until=NULL,
   next_check_at=clock_timestamp()+interval '2 minutes'
  WHERE token_hash=p_token_hash AND user_id=p_user_id AND lease_id=p_lease_id;
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF p_product_id IS DISTINCT FROM 'general_remove_ads_google'
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_product'); END IF;
 SELECT * INTO STRICT policy FROM ad_entitlements.remove_ads_policy WHERE singleton;
 context:=ad_entitlements.membership_billing_delegate_v1('context',p_user_id);
 mode:=context->>'mode';
 IF worker THEN
  SELECT environment INTO mode FROM ad_entitlements.remove_ads_purchases WHERE token_hash=p_token_hash AND user_id=p_user_id;
  mode:=coalesce(mode,p_receipt->>'environment');
 END IF;
 allowed:=ad_entitlements.remove_ads_catalog_v1() IS NOT NULL
  AND p_catalog_hash IS NOT DISTINCT FROM policy.catalog_sha256
  AND (SELECT worker_enabled FROM google_play_billing.release_policy WHERE singleton)
  AND mode IN ('production','test');
 IF worker THEN
  -- Closed checkout never stops maintenance of an admitted receipt. New test
  -- intake still requires the exact approved run/account and server test flag.
  allowed:=allowed AND (
   EXISTS(SELECT 1 FROM ad_entitlements.remove_ads_purchases p WHERE p.token_hash=p_token_hash AND p.user_id=p_user_id
    AND p.environment=mode AND p.token_envelope IS NOT NULL) OR
   (mode='test' AND policy.test_enabled AND p_receipt->>'testModeEnabled'='true' AND google_play_billing.test_purchase_ready_v1(p_user_id)) OR
   (mode='production' AND policy.production_enabled AND context->>'mode'='production' AND context->>'purchasesEnabled'='true'));
 ELSE
  allowed:=allowed AND context->>'purchasesEnabled'='true'
   AND CASE mode WHEN 'test' THEN policy.test_enabled ELSE policy.production_enabled END;
 END IF;
 IF NOT coalesce(allowed,false) THEN RETURN jsonb_build_object('ok',false,'reason','native_billing_not_ready'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('vq-google-token:'||p_token_hash,0));
 IF EXISTS(SELECT 1 FROM google_play_billing.purchases WHERE token_hash=p_token_hash)
 THEN RETURN jsonb_build_object('ok',false,'reason','purchase_owner_mismatch'); END IF;
 IF action='claim' THEN
  IF NOT worker THEN
   INSERT INTO google_play_billing.verification_rate(user_id,window_start,requests)
    VALUES(p_user_id,date_trunc('minute',clock_timestamp()),1)
   ON CONFLICT(user_id) DO UPDATE SET
    window_start=CASE WHEN verification_rate.window_start<date_trunc('minute',clock_timestamp()) THEN date_trunc('minute',clock_timestamp()) ELSE verification_rate.window_start END,
    requests=CASE WHEN verification_rate.window_start<date_trunc('minute',clock_timestamp()) THEN 1 ELSE verification_rate.requests+1 END
   WHERE verification_rate.window_start<date_trunc('minute',clock_timestamp()) OR verification_rate.requests<10
   RETURNING requests INTO attempts;
   IF attempts IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','verification_rate_limited'); END IF;
  END IF;
  SELECT account_binding INTO binding FROM google_play_billing.account_bindings WHERE owner_id=p_user_id ORDER BY created_at LIMIT 1;
  IF binding IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','account_binding_required'); END IF;
  INSERT INTO ad_entitlements.remove_ads_purchases(token_hash,user_id,environment,account_binding)
   VALUES(p_token_hash,p_user_id,mode,binding) ON CONFLICT DO NOTHING;
  SELECT * INTO STRICT current_purchase FROM ad_entitlements.remove_ads_purchases WHERE token_hash=p_token_hash FOR UPDATE;
  IF current_purchase.user_id<>p_user_id OR current_purchase.environment<>mode OR current_purchase.account_binding<>binding
   THEN RETURN jsonb_build_object('ok',false,'reason','purchase_owner_mismatch'); END IF;
  IF current_purchase.lease_until>clock_timestamp() THEN RETURN jsonb_build_object('ok',false,'reason','verification_busy'); END IF;
  lease:=gen_random_uuid();
  UPDATE ad_entitlements.remove_ads_purchases SET lease_id=lease,lease_started_at=clock_timestamp(),lease_until=clock_timestamp()+interval '60 seconds'
   WHERE token_hash=p_token_hash;
  RETURN jsonb_build_object('ok',true,'leaseId',lease);
 END IF;
 SELECT * INTO current_purchase FROM ad_entitlements.remove_ads_purchases WHERE token_hash=p_token_hash FOR UPDATE;
 IF NOT FOUND OR current_purchase.user_id<>p_user_id OR current_purchase.environment<>mode
  OR current_purchase.lease_id IS DISTINCT FROM p_lease_id OR current_purchase.lease_until<=clock_timestamp()
 THEN RETURN jsonb_build_object('ok',false,'reason','verification_lease_expired'); END IF;
 IF action='acknowledged' THEN
  IF current_purchase.status<>'verified'
   OR EXISTS(SELECT 1 FROM google_play_billing.order_fences WHERE order_id=current_purchase.order_id)
   OR EXISTS(SELECT 1 FROM ad_entitlements.google_revocations WHERE order_id=current_purchase.order_id)
   THEN RETURN jsonb_build_object('ok',false,'reason','receipt_not_eligible'); END IF;
  UPDATE ad_entitlements.remove_ads_purchases SET acknowledged=true,lease_id=NULL,lease_started_at=NULL,lease_until=NULL
   WHERE token_hash=p_token_hash;
  PERFORM ad_entitlements.refresh_sources_v1(p_user_id,mode);
  RETURN jsonb_build_object('ok',true,'isAdFree',true,'active',general_billing.live_general_entitlement_check_v1(p_user_id));
 END IF;
 IF action<>'commit' OR jsonb_typeof(p_receipt) IS DISTINCT FROM 'object'
  THEN RETURN jsonb_build_object('ok',false,'reason','invalid_action'); END IF;
 decision:=p_receipt->>'decision';oid:=p_receipt->>'orderId';
 IF decision IS NULL OR decision NOT IN ('pending','verified','revoked')
  OR p_receipt->>'environment' IS DISTINCT FROM mode OR p_receipt->>'productId' IS DISTINCT FROM p_product_id
  OR p_receipt->>'accountBinding' IS DISTINCT FROM current_purchase.account_binding
  OR NOT google_play_billing.envelope_valid_v1(p_receipt->'tokenEnvelope')
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_verified_evidence'); END IF;
 BEGIN observed:=(p_receipt->>'observedAt')::timestamptz;purchased:=(p_receipt->>'periodStart')::timestamptz;
 EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('ok',false,'reason','invalid_observation'); END;
 IF observed IS NULL OR NOT isfinite(observed) OR observed<current_purchase.lease_started_at-interval '1 second'
  OR observed>clock_timestamp()+interval '5 seconds'
 THEN RETURN jsonb_build_object('ok',false,'reason','stale_provider_evidence'); END IF;
 IF oid IS NOT NULL THEN
  IF oid !~ '^GPA\.[A-Za-z0-9.-]{5,128}$' THEN RETURN jsonb_build_object('ok',false,'reason','invalid_order'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('vq-google-order:'||oid,0));
  IF EXISTS(SELECT 1 FROM google_play_billing.orders WHERE order_id=oid)
   OR EXISTS(SELECT 1 FROM ad_entitlements.remove_ads_purchases WHERE order_id=oid AND token_hash<>p_token_hash)
   OR (current_purchase.order_id IS NOT NULL AND current_purchase.order_id<>oid)
  THEN RETURN jsonb_build_object('ok',false,'reason','order_owner_mismatch'); END IF;
 END IF;
 IF decision='verified' THEN
  IF oid IS NULL OR purchased IS NULL OR NOT isfinite(purchased) OR purchased>clock_timestamp()
   OR p_receipt->>'reason'<>'paid' OR p_receipt ? 'periodEnd' OR p_receipt->>'autoRenew' IS DISTINCT FROM 'false'
   OR jsonb_typeof(p_receipt->'acknowledged') IS DISTINCT FROM 'boolean'
   OR (current_purchase.purchased_at IS NOT NULL AND current_purchase.purchased_at<>purchased)
   THEN RETURN jsonb_build_object('ok',false,'reason','invalid_paid_purchase'); END IF;
  IF EXISTS(SELECT 1 FROM google_play_billing.order_fences WHERE order_id=oid)
   OR EXISTS(SELECT 1 FROM ad_entitlements.google_revocations WHERE order_id=oid)
   OR current_purchase.status='revoked'
   THEN RETURN jsonb_build_object('ok',false,'reason','receipt_suppressed'); END IF;
 ELSIF decision='revoked' THEN
  IF p_receipt->>'reason' NOT IN ('purchase_refunded','payment_cancelled')
   THEN RETURN jsonb_build_object('ok',false,'reason','invalid_revocation'); END IF;
  oid:=coalesce(oid,current_purchase.order_id);
  IF oid IS NOT NULL THEN
   INSERT INTO ad_entitlements.google_revocations(order_id,token_hash) VALUES(oid,p_token_hash) ON CONFLICT DO NOTHING;
  END IF;
 END IF;
 UPDATE ad_entitlements.remove_ads_purchases SET status=decision,order_id=coalesce(oid,order_id),
  purchased_at=coalesce(purchased,purchased_at),token_envelope=p_receipt->'tokenEnvelope',provider_checked_at=observed,
  acknowledged=CASE WHEN decision='verified' THEN (p_receipt->>'acknowledged')::boolean ELSE acknowledged END,
  last_reason=p_receipt->>'reason',next_check_at=CASE WHEN decision='revoked' THEN NULL ELSE clock_timestamp()+interval '2 minutes' END,
  lease_id=CASE WHEN decision='verified' THEN lease_id END,
  lease_started_at=CASE WHEN decision='verified' THEN lease_started_at END,
  lease_until=CASE WHEN decision='verified' THEN lease_until END
 WHERE token_hash=p_token_hash;
 INSERT INTO ad_entitlements.remove_ads_history(token_hash,evidence) VALUES(p_token_hash,p_receipt-'tokenEnvelope');
 RETURN jsonb_build_object('ok',true,'active',false,'durablyCommitted',true);
END $fn$;

CREATE OR REPLACE FUNCTION public.vq_google_play_billing_v1(
 p_action text,p_user_id uuid,p_token_hash text DEFAULT NULL,p_product_id text DEFAULT NULL,
 p_lease_id uuid DEFAULT NULL,p_receipt jsonb DEFAULT NULL,p_catalog_hash text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE result jsonb; catalog jsonb; policy ad_entitlements.remove_ads_policy%ROWTYPE; owns_removal boolean:=false;
BEGIN
 IF p_product_id='general_remove_ads_google' OR (p_action='fail' AND EXISTS(
  SELECT 1 FROM ad_entitlements.remove_ads_purchases WHERE token_hash=p_token_hash)) THEN
  RETURN ad_entitlements.remove_ads_billing_v1(p_action,p_user_id,p_token_hash,p_product_id,p_lease_id,p_receipt,p_catalog_hash);
 END IF;
 result:=ad_entitlements.membership_billing_delegate_v1(p_action,p_user_id,p_token_hash,p_product_id,p_lease_id,p_receipt,p_catalog_hash);
 IF p_action='context' AND result->>'ok'='true' THEN
  BEGIN
   PERFORM ad_entitlements.refresh_sources_v1(p_user_id,result->>'mode');
   SELECT EXISTS(SELECT 1 FROM ad_entitlements.permanent_sources s
    WHERE s.user_id=p_user_id AND s.environment=result->>'mode' AND NOT ad_entitlements.source_revoked_v1(s)) INTO owns_removal;
   catalog:=ad_entitlements.remove_ads_catalog_v1();
   SELECT * INTO STRICT policy FROM ad_entitlements.remove_ads_policy WHERE singleton;
   result:=result||jsonb_build_object('removeAdsPurchasesEnabled',NOT owns_removal AND catalog IS NOT NULL
    AND result->>'purchasesEnabled'='true'
    AND CASE WHEN result->>'mode'='test' THEN policy.test_enabled ELSE policy.production_enabled END,
    'removeAdsOwned',owns_removal);
   IF catalog IS NOT NULL THEN
    -- Private restore metadata is consumed by Edge only. Owned permanent
    -- benefits never advertise the fourth product in the client catalog.
    result:=result||jsonb_build_object('removeAdsCatalogHash',policy.catalog_sha256);
    IF owns_removal THEN
     result:=result||jsonb_build_object('removeAdsRestoreCatalog',catalog);
    ELSE
     result:=result||jsonb_build_object('catalog',(result->'catalog')||jsonb_build_object('remove_ads',catalog));
    END IF;
   END IF;
  EXCEPTION WHEN OTHERS THEN
   -- A benefit lookup outage must not reopen this product or break the
   -- existing membership products. Never return an uncertain purchase gate.
   RETURN result||jsonb_build_object('removeAdsPurchasesEnabled',false);
  END;
 END IF;
 RETURN result;
END $fn$;

CREATE OR REPLACE FUNCTION public.vq_google_play_worker_v1(p_action text,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE result jsonb; catalog jsonb; extra jsonb; owner uuid; item ad_entitlements.remove_ads_purchases%ROWTYPE; mode text;
BEGIN
 IF auth.uid() IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','server_only'); END IF;
 IF p_action='resolve' AND p_payload->>'productId'='general_remove_ads_google' THEN
  mode:=p_payload->>'mode';
  SELECT owner_id INTO owner FROM google_play_billing.account_bindings WHERE account_binding=p_payload->>'accountBinding';
  IF owner IS NULL OR mode NOT IN ('production','test') THEN RETURN jsonb_build_object('ok',false,'reason','owner_unresolved'); END IF;
  SELECT * INTO item FROM ad_entitlements.remove_ads_purchases WHERE token_hash=p_payload->>'tokenHash';
  IF FOUND AND (item.user_id<>owner OR item.environment<>mode OR item.account_binding<>p_payload->>'accountBinding')
   THEN RETURN jsonb_build_object('ok',false,'reason','purchase_owner_mismatch'); END IF;
  IF mode='test' AND NOT (FOUND AND item.token_envelope IS NOT NULL)
   AND NOT (p_payload->>'testModeEnabled'='true' AND google_play_billing.test_purchase_ready_v1(owner))
   THEN RETURN jsonb_build_object('ok',false,'reason','test_intake_closed'); END IF;
  RETURN jsonb_build_object('ok',true,'userId',owner)||CASE WHEN mode='test' AND item.token_envelope IS NOT NULL
   THEN jsonb_build_object('maintenance',true,'envelope',item.token_envelope) ELSE '{}'::jsonb END;
 END IF;
 IF p_action='receipt_failed' AND EXISTS(SELECT 1 FROM ad_entitlements.remove_ads_purchases WHERE token_hash=p_payload->>'tokenHash') THEN
  UPDATE ad_entitlements.remove_ads_purchases SET next_check_at=clock_timestamp()+interval '2 minutes',
   lease_id=NULL,lease_started_at=NULL,lease_until=NULL WHERE token_hash=p_payload->>'tokenHash';
  RETURN jsonb_build_object('ok',true);
 END IF;
 result:=ad_entitlements.membership_worker_delegate_v1(p_action,p_payload);
 IF result->>'ok' IS DISTINCT FROM 'true' THEN RETURN result; END IF;
 catalog:=ad_entitlements.remove_ads_catalog_v1();
 IF p_action='context' AND catalog IS NOT NULL THEN
  RETURN result||jsonb_build_object('catalog',(result->'catalog')||jsonb_build_object('remove_ads',catalog),
   'removeAdsCatalogHash',(SELECT catalog_sha256 FROM ad_entitlements.remove_ads_policy WHERE singleton));
 END IF;
 IF p_action='due' AND catalog IS NOT NULL THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('userId',p.user_id,'tokenHash',p.token_hash,'productId','general_remove_ads_google',
   'mode',p.environment,'envelope',p.token_envelope,'maintenance',p.environment='test')),'[]'::jsonb) INTO extra
  FROM (SELECT * FROM ad_entitlements.remove_ads_purchases
   WHERE next_check_at<=clock_timestamp() AND (lease_until IS NULL OR lease_until<=clock_timestamp()) AND token_envelope IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM google_play_billing.order_fences f WHERE f.order_id=remove_ads_purchases.order_id)
    AND NOT EXISTS(SELECT 1 FROM ad_entitlements.google_revocations r WHERE r.order_id=remove_ads_purchases.order_id)
   ORDER BY next_check_at,token_hash LIMIT greatest(0,4-jsonb_array_length(result->'purchases'))) p;
  RETURN result||jsonb_build_object('purchases',(result->'purchases')||extra);
 END IF;
 RETURN result;
END $fn$;

CREATE FUNCTION public.vq_ad_google_revoke_v1(p_order_id text,p_token_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
BEGIN
 IF auth.uid() IS NOT NULL OR p_order_id IS NULL OR p_order_id !~ '^GPA\.[A-Za-z0-9.-]{5,128}$'
  OR p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$'
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_revocation'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('vq-google-order:'||p_order_id,0));
 IF EXISTS(SELECT 1 FROM google_play_billing.orders WHERE order_id=p_order_id AND token_hash<>p_token_hash)
  OR EXISTS(SELECT 1 FROM ad_entitlements.remove_ads_purchases WHERE order_id=p_order_id AND token_hash<>p_token_hash)
  OR EXISTS(SELECT 1 FROM ad_entitlements.google_revocations WHERE order_id=p_order_id AND token_hash<>p_token_hash)
 THEN RETURN jsonb_build_object('ok',false,'reason','order_owner_mismatch'); END IF;
 INSERT INTO ad_entitlements.google_revocations(order_id,token_hash) VALUES(p_order_id,p_token_hash) ON CONFLICT DO NOTHING;
 RETURN jsonb_build_object('ok',true);
END $fn$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ad_entitlements FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text),
 public.vq_google_play_worker_v1(text,jsonb),public.vq_ad_google_revoke_v1(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text),
 public.vq_google_play_worker_v1(text,jsonb),public.vq_ad_google_revoke_v1(text,text) TO service_role;
COMMIT;
