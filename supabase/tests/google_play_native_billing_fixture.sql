-- DISPOSABLE PostgreSQL only. Synthetic accounts, receipts, catalog and release
-- evidence. No network calls, genuine credentials, charges or production users.
\set ON_ERROR_STOP on
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
DO $$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE service_role NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
CREATE SCHEMA general_content;
CREATE SCHEMA general_billing;
CREATE TABLE general_content.release_control(singleton boolean PRIMARY KEY,enabled boolean NOT NULL);
CREATE TABLE general_billing.release_control(singleton boolean PRIMARY KEY,enabled boolean NOT NULL);
INSERT INTO general_content.release_control VALUES(true,true);
INSERT INTO general_billing.release_control VALUES(true,true);
INSERT INTO auth.users VALUES('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'),('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'),
 ('cccccccc-cccc-4ccc-cccc-cccccccccccc'),('dddddddd-dddd-4ddd-dddd-dddddddddddd');
-- A synthetic original Stripe predicate. The design preserves its entire body,
-- while actual Stripe receipt invariants continue to have their own fixtures.
CREATE FUNCTION general_billing.live_general_entitlement_check_v1(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 -- Fixture marker references: general_billing.live_membership_periods,
 -- general_billing.live_membership_suppressions,
 -- general_billing.live_fulfillment_attestations.
 SELECT p_user_id='dddddddd-dddd-4ddd-dddd-dddddddddddd'::uuid
 AND (SELECT enabled FROM general_content.release_control WHERE singleton)
 AND (SELECT enabled FROM general_billing.release_control WHERE singleton)
$$;
CREATE TABLE public.stripe_before AS SELECT prosrc FROM pg_proc
 WHERE oid='general_billing.live_general_entitlement_check_v1(uuid)'::regprocedure;
\ir ../design/google-play-native-billing-v1.sql

BEGIN;
CREATE FUNCTION public.assert_true(passed boolean,message text) RETURNS void LANGUAGE plpgsql AS $$
 BEGIN IF passed IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',message; END IF; END
$$;
DO $fixture$
DECLARE u uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; outsider uuid:='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
 tester uuid:='cccccccc-cccc-4ccc-cccc-cccccccccccc'; stripe uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddd';
 token text:=repeat('a',64); test_token text:=repeat('c',64); binding text:=repeat('b',64);
 fixture_catalog jsonb:='{"monthly":{"productId":"general_premium_monthly_google","basePlanId":"monthly-fixture"},"annual":{"productId":"general_premium_annual_google","basePlanId":"annual-fixture"},"three_day":{"productId":"general_pass_3d_google","purchaseOptionId":"pass-fixture"}}';
 seal text; result jsonb; lease uuid; old_lease uuid; receipt jsonb; relation regclass; definition text;
BEGIN
 PERFORM public.assert_true((SELECT prosrc FROM pg_proc WHERE oid='general_billing.live_stripe_general_entitlement_check_v1(uuid)'::regprocedure)=(SELECT prosrc FROM public.stripe_before),'original Stripe predicate preserved byte for byte');
 PERFORM public.assert_true(general_billing.live_general_entitlement_check_v1(stripe),'previous Stripe access remains');
 PERFORM public.assert_true(NOT general_billing.live_general_entitlement_check_v1(u),'native user starts without access');
 PERFORM public.assert_true((SELECT NOT enabled AND NOT test_enabled AND catalog IS NULL FROM google_play_billing.release_policy),'all native release gates start closed');
 FOR relation IN SELECT oid::regclass FROM pg_class WHERE relnamespace='google_play_billing'::regnamespace AND relkind='r' LOOP
  PERFORM public.assert_true((SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid=relation),'private native table forces RLS');
  PERFORM public.assert_true(NOT has_table_privilege('anon',relation,'SELECT,INSERT,UPDATE,DELETE')
   AND NOT has_table_privilege('authenticated',relation,'SELECT,INSERT,UPDATE,DELETE')
   AND NOT has_table_privilege('service_role',relation,'SELECT,INSERT,UPDATE,DELETE'),'no direct table grants');
 END LOOP;
 PERFORM public.assert_true(NOT has_function_privilege('authenticated','public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text)','EXECUTE')
  AND has_function_privilege('service_role','public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text)','EXECUTE'),'only server can invoke billing dispatcher');
 result:=public.vq_google_play_billing_v1('context',u);
 PERFORM public.assert_true(result->>'purchasesEnabled'='false' AND result->>'active'='false','unconfigured context is honestly unavailable');
 -- Activate a synthetic fixture policy only inside this disposable database.
 seal:=encode(extensions.digest(convert_to(fixture_catalog::text,'UTF8'),'sha256'),'hex');
 UPDATE google_play_billing.release_policy SET catalog=fixture_catalog,catalog_sha256=seal,catalog_reviewed_at=clock_timestamp(),
  release_evidence_sha256=repeat('f',64),billing_tests_passed=true,device_tests_passed=true,reconciliation_ready=true,enabled=true;
 result:=public.vq_google_play_billing_v1('context',u);
 PERFORM public.assert_true(result->>'purchasesEnabled'='true','reviewed fixture catalog is enabled');
 result:=public.vq_google_play_billing_v1('context',stripe);
 PERFORM public.assert_true(result->>'active'='true','native purchase context recognizes existing Stripe membership');
 result:=public.vq_google_play_billing_v1('claim',u,token,'general_premium_monthly_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 PERFORM public.assert_true(result->>'ok'='true' AND lease IS NOT NULL,'verification lease obtained');
 PERFORM public.assert_true((SELECT owner_id IS NULL FROM google_play_billing.purchases WHERE token_hash=token),'claim does not prematurely bind ownership');
 receipt:=jsonb_build_object('decision','verified','reason','paid','productId','general_premium_monthly_google',
  'environment','production','observedAt',clock_timestamp(),'periodStart',clock_timestamp()-interval '1 hour',
  'periodEnd',clock_timestamp()+interval '30 days','orderId','GPA.fixture-order-1','accountBinding',binding,'acknowledged',false,'autoRenew',true);
 result:=public.vq_google_play_billing_v1('commit',u,token,'general_premium_monthly_google',lease,receipt,seal);
 PERFORM public.assert_true(result->>'durablyCommitted'='true','paid evidence committed before acknowledgment');
 PERFORM public.assert_true(NOT google_play_billing.entitlement_check_v1(u),'unacknowledged receipt does not grant access');
 result:=public.vq_google_play_billing_v1('acknowledged',u,token,'general_premium_monthly_google',lease,NULL,seal);
 PERFORM public.assert_true(result->>'active'='true' AND general_billing.live_general_entitlement_check_v1(u),'fresh acknowledged receipt reaches shared Premium predicate');
 result:=public.vq_google_play_billing_v1('claim',outsider,token,'general_premium_monthly_google',NULL,NULL,seal);
 PERFORM public.assert_true(result->>'reason'='purchase_owner_mismatch','token cannot transfer to another account');
 PERFORM public.assert_true(NOT general_billing.live_general_entitlement_check_v1(outsider),'other account stays denied');
 UPDATE google_play_billing.purchases SET provider_checked_at=clock_timestamp()-interval '6 minutes' WHERE token_hash=token;
 PERFORM public.assert_true(NOT general_billing.live_general_entitlement_check_v1(u),'stale provider evidence closes access');
 UPDATE google_play_billing.purchases SET provider_checked_at=clock_timestamp(),period_end=clock_timestamp()-interval '1 second' WHERE token_hash=token;
 PERFORM public.assert_true(NOT general_billing.live_general_entitlement_check_v1(u),'expired paid period closes access');
 -- Restore performs another provider observation; replay is deduplicated.
 result:=public.vq_google_play_billing_v1('claim',u,token,'general_premium_monthly_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 receipt:=receipt||jsonb_build_object('observedAt',clock_timestamp(),'acknowledged',true);
 result:=public.vq_google_play_billing_v1('commit',u,token,'general_premium_monthly_google',lease,receipt,seal);
 result:=public.vq_google_play_billing_v1('acknowledged',u,token,'general_premium_monthly_google',lease,NULL,seal);
 PERFORM public.assert_true(result->>'active'='true' AND (SELECT count(*) FROM google_play_billing.orders)=1,'restore is idempotent');
 -- A current negative provider state overrides a previously positive state.
 result:=public.vq_google_play_billing_v1('claim',u,token,'general_premium_monthly_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 result:=public.vq_google_play_billing_v1('commit',u,token,'general_premium_monthly_google',lease,
  receipt||jsonb_build_object('observedAt',clock_timestamp(),'decision','revoked','reason','subscription_not_current'),seal);
 PERFORM public.assert_true(result->>'ok'='true' AND NOT general_billing.live_general_entitlement_check_v1(u),'provider revocation closes the shared read predicate');
 -- A legitimate later renewal may recover; refund fencing is exact-order.
 result:=public.vq_google_play_billing_v1('claim',u,token,'general_premium_monthly_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 receipt:=receipt||jsonb_build_object('observedAt',clock_timestamp(),'orderId','GPA.fixture-order-2','acknowledged',true);
 result:=public.vq_google_play_billing_v1('commit',u,token,'general_premium_monthly_google',lease,receipt,seal);
 result:=public.vq_google_play_billing_v1('acknowledged',u,token,'general_premium_monthly_google',lease,NULL,seal);
 PERFORM public.assert_true(public.vq_google_play_fence_order_v1('GPA.fixture-order-1',token,'voided_order'),'old-order refund persisted');
 PERFORM public.assert_true(general_billing.live_general_entitlement_check_v1(u),'old renewal refund does not suppress unrelated current order');
 PERFORM public.assert_true(public.vq_google_play_fence_order_v1('GPA.fixture-order-2',token,'chargeback'),'current-order chargeback persisted');
 PERFORM public.assert_true(NOT general_billing.live_general_entitlement_check_v1(u),'current order fence immediately closes access');
 result:=public.vq_google_play_billing_v1('claim',u,token,'general_premium_monthly_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 result:=public.vq_google_play_billing_v1('commit',u,token,'general_premium_monthly_google',lease,
  receipt||jsonb_build_object('observedAt',clock_timestamp()),seal);
 PERFORM public.assert_true(result->>'reason'='receipt_suppressed','late positive replay cannot undo refund');
 PERFORM public.vq_google_play_billing_v1('fail',u,token,NULL,lease);
 -- Expired leases cannot complete after another worker took over.
 result:=public.vq_google_play_billing_v1('claim',u,token,'general_premium_monthly_google',NULL,NULL,seal);old_lease:=(result->>'leaseId')::uuid;
 UPDATE google_play_billing.purchases SET lease_started_at=clock_timestamp()-interval '2 minutes',lease_until=clock_timestamp()-interval '1 minute' WHERE token_hash=token;
 result:=public.vq_google_play_billing_v1('claim',u,token,'general_premium_monthly_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 result:=public.vq_google_play_billing_v1('commit',u,token,'general_premium_monthly_google',old_lease,receipt,seal);
 PERFORM public.assert_true(result->>'reason'='verification_lease_expired','stale concurrent worker rejected');
 PERFORM public.vq_google_play_billing_v1('fail',u,token,NULL,lease);
 -- License testers can validate receipts without creating production access.
 UPDATE google_play_billing.release_policy SET test_enabled=true;
 INSERT INTO google_play_billing.test_accounts VALUES(tester,clock_timestamp()-interval '1 minute',clock_timestamp()+interval '1 day');
 result:=public.vq_google_play_billing_v1('context',tester);
 PERFORM public.assert_true(result->>'mode'='test','only explicitly allowlisted user is in test mode');
 result:=public.vq_google_play_billing_v1('claim',tester,test_token,'general_premium_monthly_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 receipt:=receipt||jsonb_build_object('observedAt',clock_timestamp(),'environment','test','orderId','GPA.fixture-test-1');
 result:=public.vq_google_play_billing_v1('commit',tester,test_token,'general_premium_monthly_google',lease,receipt,seal);
 result:=public.vq_google_play_billing_v1('acknowledged',tester,test_token,'general_premium_monthly_google',lease,NULL,seal);
 PERFORM public.assert_true(result->>'ok'='true' AND result->>'active'='false' AND NOT general_billing.live_general_entitlement_check_v1(tester),'test receipt never becomes production membership');
 -- A refunded one-time pass creates an exact-order fence before any replay.
 result:=public.vq_google_play_billing_v1('claim',outsider,repeat('e',64),'general_pass_3d_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 receipt:=jsonb_build_object('decision','verified','reason','paid','productId','general_pass_3d_google',
  'environment','production','observedAt',clock_timestamp(),'periodStart',clock_timestamp()-interval '1 hour',
  'periodEnd',clock_timestamp()+interval '71 hours','orderId','GPA.fixture-pass-1','accountBinding',repeat('e',64),'acknowledged',true,'autoRenew',false);
 -- Use one captured instant so the exact 72-hour invariant is not affected by
 -- separate clock_timestamp calls advancing a few microseconds.
 receipt:=jsonb_set(receipt,'{periodEnd}',to_jsonb((receipt->>'periodStart')::timestamptz+interval '72 hours'));
 result:=public.vq_google_play_billing_v1('commit',outsider,repeat('e',64),'general_pass_3d_google',lease,receipt,seal);
 result:=public.vq_google_play_billing_v1('acknowledged',outsider,repeat('e',64),'general_pass_3d_google',lease,NULL,seal);
 PERFORM public.assert_true(result->>'active'='true','verified pass grants only its 72-hour period');
 result:=public.vq_google_play_billing_v1('claim',outsider,repeat('e',64),'general_pass_3d_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 result:=public.vq_google_play_billing_v1('commit',outsider,repeat('e',64),'general_pass_3d_google',lease,
  receipt||jsonb_build_object('decision','revoked','reason','pass_refunded','observedAt',clock_timestamp()),seal);
 PERFORM public.assert_true(result->>'ok'='true' AND NOT general_billing.live_general_entitlement_check_v1(outsider)
  AND EXISTS(SELECT 1 FROM google_play_billing.order_fences WHERE order_id='GPA.fixture-pass-1'),'provider-confirmed pass refund is permanently fenced');
 UPDATE google_play_billing.release_policy SET catalog=jsonb_set(catalog,'{monthly,basePlanId}','"changed-unreviewed"');
 PERFORM public.assert_true(NOT google_play_billing.catalog_ready_v1(),'catalog drift invalidates its review seal');
 UPDATE google_play_billing.release_policy SET catalog=fixture_catalog;
 PERFORM set_config('request.jwt.claim.sub',u::text,true);
 result:=public.vq_google_play_billing_v1('context',u);
 PERFORM public.assert_true(result->>'reason'='server_only','end-user JWT cannot call privileged dispatcher');
 PERFORM set_config('request.jwt.claim.sub','',true);
 UPDATE google_play_billing.release_policy SET enabled=false;
 PERFORM public.assert_true(general_billing.live_general_entitlement_check_v1(stripe),'native kill switch does not disable prior Stripe access');
 UPDATE general_content.release_control SET enabled=false;
 PERFORM public.assert_true(NOT general_billing.live_general_entitlement_check_v1(stripe),'existing shared publication kill switch retained');
 RAISE NOTICE 'PASS: native private ACL/RLS, empty release, catalog seals, ownership, lease freshness, ack ordering, expiry, revocation, refund fences, replay, test isolation and preserved Stripe predicate';
END $fixture$;
ROLLBACK;
