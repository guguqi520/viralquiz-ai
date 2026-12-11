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
ALTER TABLE auth.users ADD COLUMN email_confirmed_at timestamptz,
 ADD COLUMN is_anonymous boolean NOT NULL DEFAULT false,
 ADD COLUMN banned_until timestamptz, ADD COLUMN deleted_at timestamptz;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
CREATE SCHEMA general_content;
CREATE SCHEMA general_billing;
CREATE TABLE general_content.release_control(singleton boolean PRIMARY KEY,enabled boolean NOT NULL);
CREATE TABLE general_billing.release_control(singleton boolean PRIMARY KEY,enabled boolean NOT NULL);
INSERT INTO general_content.release_control VALUES(true,true);
INSERT INTO general_billing.release_control VALUES(true,true);
INSERT INTO auth.users(id) VALUES('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'),('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'),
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
CREATE TEMP TABLE native_foundation_predicates_before AS
 SELECT oid::regprocedure::text AS signature,prosrc FROM pg_proc
 WHERE oid IN ('google_play_billing.entitlement_check_v1(uuid)'::regprocedure,
  'general_billing.live_stripe_general_entitlement_check_v1(uuid)'::regprocedure,
  'public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text)'::regprocedure);
\ir ../design/google-play-test-entitlement-v1.sql

-- Minimal synthetic content/approval storage for the actual versioned member
-- list/get/answer and localization RPCs. No fixture grant replaces membership.
CREATE TABLE general_content.questions(
 question_id text PRIMARY KEY,question_en text NOT NULL,question_zh text NOT NULL,
 options_en jsonb NOT NULL,options_zh jsonb NOT NULL,correct_index smallint NOT NULL,
 explanation_en text,explanation_zh text,hints_en jsonb,hints_zh jsonb,
 audience text NOT NULL,editorial_status text NOT NULL,is_published boolean NOT NULL DEFAULT false,
 reviewed_at timestamptz,published_at timestamptz
);
CREATE TABLE general_content.editorial_candidates(audience text,question_data jsonb);
CREATE TABLE general_content.daily_accepted_questions_v1(question_id text PRIMARY KEY,category text,tier text);
CREATE TABLE general_content.fixture_content_signoffs(question_id text PRIMARY KEY,content_sha256 text NOT NULL,approved boolean NOT NULL);
CREATE FUNCTION general_content.question_content_sha256_v1(q general_content.questions)
RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $hash$
 SELECT encode(extensions.digest(convert_to(jsonb_build_array(q.question_id,q.question_en,q.question_zh,
  q.options_en,q.options_zh,q.correct_index,q.explanation_en,q.explanation_zh,q.hints_en,q.hints_zh)::text,'UTF8'),'sha256'),'hex')
$hash$;
CREATE FUNCTION general_content.is_current_review_approved_v1(q general_content.questions)
RETURNS boolean LANGUAGE sql STABLE STRICT AS $approved$
 SELECT EXISTS(SELECT 1 FROM general_content.fixture_content_signoffs s WHERE s.question_id=q.question_id
  AND s.approved AND s.content_sha256=general_content.question_content_sha256_v1(q))
$approved$;
\ir ../migrations/20261210214240_daily_question_automation_member_reads_v1.sql
\ir ../design/premium-localization-v1.sql

BEGIN;
CREATE FUNCTION public.assert_true(passed boolean,message text) RETURNS void LANGUAGE plpgsql AS $$
 BEGIN IF passed IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',message; END IF; END
$$;
DO $fixture$
DECLARE u uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; outsider uuid:='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
 tester uuid:='cccccccc-cccc-4ccc-cccc-cccccccccccc'; stripe uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddd';
 token text:=repeat('a',64); test_token text:=repeat('c',64); binding text:=repeat('b',64);
 fixture_catalog jsonb:='{"monthly":{"productId":"general_premium_monthly_google","basePlanId":"monthly-fixture"},"annual":{"productId":"general_premium_annual_google","basePlanId":"annual-fixture"},"three_day":{"productId":"general_pass_3d_google","purchaseOptionId":"pass-fixture"}}';
 envelope jsonb:='{"keyId":"fixture","nonce":"AAAAAAAAAAAAAAAA","ciphertext":"AAAAAAAAAAAAAAAAAAAAAAAA"}';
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
  release_evidence_sha256=repeat('f',64),billing_tests_passed=true,device_tests_passed=true,reconciliation_ready=true,worker_enabled=true,enabled=true;
 UPDATE google_play_billing.reconciliation_state SET last_completed_at=clock_timestamp(),cursor_until=clock_timestamp();
 PERFORM public.vq_google_play_billing_v1('bind',u,NULL,NULL,NULL,jsonb_build_object('accountBinding',binding));
 PERFORM public.vq_google_play_billing_v1('bind',outsider,NULL,NULL,NULL,jsonb_build_object('accountBinding',repeat('e',64)));
 PERFORM public.vq_google_play_billing_v1('bind',tester,NULL,NULL,NULL,jsonb_build_object('accountBinding',repeat('c',64)));
 result:=public.vq_google_play_billing_v1('context',u);
 PERFORM public.assert_true(result->>'purchasesEnabled'='true','reviewed fixture catalog is enabled');
 result:=public.vq_google_play_billing_v1('context',stripe);
 PERFORM public.assert_true(result->>'active'='true','native purchase context recognizes existing Stripe membership');
 result:=public.vq_google_play_billing_v1('claim',u,token,'general_premium_monthly_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 PERFORM public.assert_true(result->>'ok'='true' AND lease IS NOT NULL,'verification lease obtained');
 PERFORM public.assert_true((SELECT owner_id IS NULL FROM google_play_billing.purchases WHERE token_hash=token),'claim does not prematurely bind ownership');
 receipt:=jsonb_build_object('decision','verified','reason','paid','productId','general_premium_monthly_google',
  'environment','production','observedAt',clock_timestamp(),'periodStart',clock_timestamp()-interval '1 hour',
  'periodEnd',clock_timestamp()+interval '30 days','orderId','GPA.fixture-order-1','accountBinding',binding,'acknowledged',false,'autoRenew',true,'tokenEnvelope',envelope);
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
 receipt:=receipt||jsonb_build_object('observedAt',clock_timestamp(),'environment','test','orderId','GPA.fixture-test-1','accountBinding',repeat('c',64));
 result:=public.vq_google_play_billing_v1('commit',tester,test_token,'general_premium_monthly_google',lease,receipt,seal);
 result:=public.vq_google_play_billing_v1('acknowledged',tester,test_token,'general_premium_monthly_google',lease,NULL,seal);
 PERFORM public.assert_true(result->>'ok'='true' AND result->>'active'='false' AND NOT general_billing.live_general_entitlement_check_v1(tester),'test receipt never becomes production membership');
 -- A refunded one-time pass creates an exact-order fence before any replay.
 result:=public.vq_google_play_billing_v1('claim',outsider,repeat('e',64),'general_pass_3d_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 receipt:=jsonb_build_object('decision','verified','reason','paid','productId','general_pass_3d_google',
  'environment','production','observedAt',clock_timestamp(),'periodStart',clock_timestamp()-interval '1 hour',
  'periodEnd',clock_timestamp()+interval '71 hours','orderId','GPA.fixture-pass-1','accountBinding',repeat('e',64),'acknowledged',true,'autoRenew',false,'tokenEnvelope',envelope);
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

DO $worker_fixture$
DECLARE u uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; outsider uuid:='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
 binding text:=repeat('b',64); seal text; envelope jsonb:='{"keyId":"fixture","nonce":"AAAAAAAAAAAAAAAA","ciphertext":"AAAAAAAAAAAAAAAAAAAAAAAA"}';
 result jsonb; old_result jsonb; receipt jsonb; payload jsonb; lease uuid; old_lease uuid; original_start timestamptz;
 original_end timestamptz; original_confirmed timestamptz; old_cursor timestamptz; caught boolean;
 sub text:='projects/fixture-project/subscriptions/play-events';
BEGIN
 UPDATE general_content.release_control SET enabled=true;
 UPDATE google_play_billing.release_policy SET enabled=true,worker_enabled=true;
 UPDATE google_play_billing.reconciliation_state SET last_completed_at=clock_timestamp(),cursor_until=clock_timestamp()-interval '1 minute';
 SELECT catalog_sha256 INTO seal FROM google_play_billing.release_policy;
 result:=public.vq_google_play_worker_v1('resolve',jsonb_build_object('accountBinding',binding,'tokenHash',repeat('2',64),'productId','general_premium_monthly_google','mode','production'));
 PERFORM public.assert_true(result->>'userId'=u::text,'background owner resolution uses the server-created binding map');
 result:=public.vq_google_play_worker_v1('resolve',jsonb_build_object('accountBinding',repeat('f',64),'tokenHash',repeat('2',64),'productId','general_premium_monthly_google','mode','production'));
 PERFORM public.assert_true(result->>'reason'='account_not_approved','unknown binding cannot invent a receipt owner');
 PERFORM public.assert_true(NOT has_function_privilege('authenticated','public.vq_google_play_worker_v1(text,jsonb)','EXECUTE')
  AND NOT has_function_privilege('anon','public.vq_google_play_worker_v1(text,jsonb)','EXECUTE')
  AND has_function_privilege('service_role','public.vq_google_play_worker_v1(text,jsonb)','EXECUTE'),'worker RPC is server only');
 -- Google can replace a token that has never appeared in this ledger.
 result:=public.vq_google_play_billing_v1('worker_claim',u,repeat('2',64),'general_premium_monthly_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 receipt:=jsonb_build_object('decision','verified','reason','paid','productId','general_premium_monthly_google',
  'environment','production','observedAt',clock_timestamp(),'periodStart',clock_timestamp()-interval '1 hour',
  'periodEnd',clock_timestamp()+interval '30 days','orderId','GPA.worker-linked-new','accountBinding',binding,
  'acknowledged',true,'autoRenew',true,'tokenEnvelope',envelope,'linkedTokenHash',repeat('3',64));
 result:=public.vq_google_play_billing_v1('worker_commit',u,repeat('2',64),'general_premium_monthly_google',lease,receipt,seal);
 PERFORM public.assert_true(result->>'ok'='true' AND EXISTS(SELECT 1 FROM google_play_billing.token_fences WHERE token_hash=repeat('3',64))
  AND NOT EXISTS(SELECT 1 FROM google_play_billing.purchases WHERE token_hash=repeat('3',64)),'unknown predecessor gets a permanent replacement tombstone');
 result:=public.vq_google_play_billing_v1('worker_acknowledged',u,repeat('2',64),'general_premium_monthly_google',lease,NULL,seal);
 PERFORM public.assert_true(result->>'active'='true','replacement grants only new current verified receipt');
 result:=public.vq_google_play_billing_v1('worker_claim',u,repeat('3',64),'general_premium_monthly_google',NULL,NULL,seal);
 PERFORM public.assert_true(result->>'reason'='receipt_suppressed','unknown old token cannot later replay as a new purchase');
 -- A predecessor lease obtained before replacement cannot commit afterwards.
 result:=public.vq_google_play_billing_v1('worker_claim',u,repeat('4',64),'general_premium_monthly_google',NULL,NULL,seal);old_lease:=(result->>'leaseId')::uuid;
 result:=public.vq_google_play_billing_v1('worker_claim',u,repeat('5',64),'general_premium_monthly_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 result:=public.vq_google_play_billing_v1('worker_commit',u,repeat('5',64),'general_premium_monthly_google',lease,
  receipt||jsonb_build_object('orderId','GPA.worker-second-new','linkedTokenHash',repeat('4',64),'acknowledged',false,'observedAt',clock_timestamp()),seal);
 PERFORM public.assert_true(result->>'ok'='true','replacement committed despite predecessor not yet verified');
 result:=public.vq_google_play_billing_v1('worker_commit',u,repeat('4',64),'general_premium_monthly_google',old_lease,
  receipt-'linkedTokenHash'||jsonb_build_object('orderId','GPA.worker-late-old','observedAt',clock_timestamp()),seal);
 PERFORM public.assert_true(result->>'reason'='receipt_suppressed','old in-flight lease cannot undo a replacement');
 PERFORM public.vq_google_play_billing_v1('fail',u,repeat('5',64),NULL,lease);
 -- Transport IDs are idempotent, conflicting bodies never overwrite evidence.
 payload:=jsonb_build_object('subscription',sub,'id','1001','digest',repeat('1',64),'kind','subscription','eventAt',clock_timestamp(),'envelope',envelope);
 result:=public.vq_google_play_worker_v1('enqueue',payload);
 old_result:=public.vq_google_play_worker_v1('enqueue',payload);
 PERFORM public.assert_true(result->>'durablyCommitted'='true' AND old_result->>'ok'='true'
  AND (SELECT count(*) FROM google_play_billing.notifications WHERE message_id='1001')=1,'PubSub redelivery is idempotent');
 result:=public.vq_google_play_worker_v1('enqueue',payload||jsonb_build_object('digest',repeat('9',64)));
 PERFORM public.assert_true(result->>'reason'='notification_conflict'
  AND (SELECT digest=repeat('1',64) FROM google_play_billing.notifications WHERE message_id='1001'),'conflicting delivery cannot overwrite queued evidence');
 result:=public.vq_google_play_worker_v1('notification_claim');lease:=(result#>>'{notification,leaseId}')::uuid;
 PERFORM public.assert_true(lease IS NOT NULL,'inbox lease obtained');
 old_result:=public.vq_google_play_worker_v1('notification_claim');
 PERFORM public.assert_true(old_result->'notification'='null'::jsonb,'concurrent worker cannot acquire an active inbox lease');
 old_lease:=lease;UPDATE google_play_billing.notifications SET lease_until=clock_timestamp()-interval '1 second' WHERE message_id='1001';
 result:=public.vq_google_play_worker_v1('notification_claim');lease:=(result#>>'{notification,leaseId}')::uuid;
 result:=public.vq_google_play_worker_v1('notification_done',jsonb_build_object('subscription',sub,'id','1001','leaseId',old_lease));
 PERFORM public.assert_true(result->>'reason'='notification_lease_expired','stale worker cannot mark new leased delivery done');
 result:=public.vq_google_play_worker_v1('notification_fail',jsonb_build_object('subscription',sub,'id','1001','leaseId',lease));
 PERFORM public.assert_true(result->>'ok'='true' AND (SELECT next_attempt_at>clock_timestamp() AND status='queued' AND lease_id IS NULL FROM google_play_billing.notifications WHERE message_id='1001'),'failed notification preserves payload and backs off');
 UPDATE google_play_billing.notifications SET next_attempt_at=clock_timestamp()-interval '1 second',received_at=clock_timestamp()-interval '6 minutes' WHERE message_id='1001';
 PERFORM public.assert_true(NOT google_play_billing.maintenance_ready_v1() AND NOT google_play_billing.entitlement_check_v1(u),'overdue event backlog fails native access closed');
 result:=public.vq_google_play_worker_v1('notification_claim');lease:=(result#>>'{notification,leaseId}')::uuid;
 result:=public.vq_google_play_worker_v1('notification_done',jsonb_build_object('subscription',sub,'id','1001','leaseId',lease));
 PERFORM public.assert_true(result->>'ok'='true' AND google_play_billing.maintenance_ready_v1(),'resolved inbox restores maintenance health');
 PERFORM public.vq_google_play_worker_v1('enqueue',payload||jsonb_build_object('id','1002','kind','test'));
 PERFORM public.vq_google_play_worker_v1('enqueue',payload||jsonb_build_object('id','1003','kind','manual_refund'));
 PERFORM public.assert_true((SELECT status='done' FROM google_play_billing.notifications WHERE message_id='1002')
  AND (SELECT status='manual_review' FROM google_play_billing.notifications WHERE message_id='1003'),'transport test and pending refund review do not become payment authority');
 -- Cursor advances only when the whole final page is fenced in the same txn.
 SELECT cursor_until INTO old_cursor FROM google_play_billing.reconciliation_state;
 result:=public.vq_google_play_worker_v1('scan_claim');lease:=(result->>'leaseId')::uuid;
 old_result:=public.vq_google_play_worker_v1('scan_claim');
 PERFORM public.assert_true(old_result->>'reason'='scan_busy','voided scan has one active cursor lease');
 payload:=jsonb_build_object('leaseId',lease,'entries',jsonb_build_array(jsonb_build_object('orderId','GPA.worker-refund-first',
  'tokenHash',repeat('7',64),'voidedAt',clock_timestamp()-interval '1 day','reason','voided_order','providerReason',1,'providerSource',0)),
  'nextPageToken','page-two-fixture');
 result:=public.vq_google_play_worker_v1('scan_page',payload);
 PERFORM public.assert_true(result->>'complete'='false' AND EXISTS(SELECT 1 FROM google_play_billing.order_fences WHERE order_id='GPA.worker-refund-first')
  AND (SELECT cursor_until=old_cursor AND page_token='page-two-fixture' FROM google_play_billing.reconciliation_state),'first page fences refund-first order without prematurely advancing watermark');
 result:=public.vq_google_play_worker_v1('scan_claim');lease:=(result->>'leaseId')::uuid;
 caught:=false;
 BEGIN
  PERFORM public.vq_google_play_worker_v1('scan_page',jsonb_build_object('leaseId',lease,'entries',jsonb_build_array(
   jsonb_build_object('orderId','GPA.worker-atomic-a','tokenHash',repeat('8',64),'voidedAt',clock_timestamp(),'reason','voided_order','providerReason',1,'providerSource',0),
   jsonb_build_object('orderId','GPA.worker-refund-first','tokenHash',repeat('9',64),'voidedAt',clock_timestamp(),'reason','voided_order','providerReason',1,'providerSource',0))));
 EXCEPTION WHEN OTHERS THEN caught:=true; END;
 PERFORM public.assert_true(caught AND NOT EXISTS(SELECT 1 FROM google_play_billing.order_fences WHERE order_id='GPA.worker-atomic-a')
  AND (SELECT cursor_until=old_cursor AND page_token='page-two-fixture' FROM google_play_billing.reconciliation_state),'invalid later record rolls back whole page and cursor');
 result:=public.vq_google_play_worker_v1('scan_page',jsonb_build_object('leaseId',lease,'entries','[]'::jsonb,'nextPageToken','page-two-fixture'));
 PERFORM public.assert_true(result->>'reason'='invalid_voided_page','repeating provider page token cannot loop or advance cursor');
 result:=public.vq_google_play_worker_v1('scan_page',jsonb_build_object('leaseId',lease,'entries',jsonb_build_array(
  jsonb_build_object('orderId','GPA.worker-linked-new','tokenHash',repeat('2',64),'voidedAt',clock_timestamp(),'reason','chargeback','providerReason',7,'providerSource',2))));
 PERFORM public.assert_true(result->>'complete'='true' AND (SELECT cursor_until>old_cursor AND page_token IS NULL FROM google_play_billing.reconciliation_state)
  AND NOT google_play_billing.entitlement_check_v1(u),'completed page atomically advances cursor and fences current refund');
 old_result:=public.vq_google_play_worker_v1('scan_page',jsonb_build_object('leaseId',lease,'entries','[]'::jsonb));
 PERFORM public.assert_true(old_result->>'reason'='scan_lease_expired','old page cannot replay after completion');
 UPDATE google_play_billing.reconciliation_state SET cursor_until=clock_timestamp()-interval '31 days';
 result:=public.vq_google_play_worker_v1('scan_claim');
 PERFORM public.assert_true(result->>'reason'='voided_history_gap' AND (SELECT blocked FROM google_play_billing.reconciliation_state)
  AND NOT google_play_billing.maintenance_ready_v1(),'retention gap requires explicit recovery instead of skipped refunds');
 UPDATE google_play_billing.reconciliation_state SET blocked=false,cursor_until=clock_timestamp()-interval '1 minute',last_completed_at=clock_timestamp(),scan_start=NULL,scan_end=NULL,page_token=NULL,lease_id=NULL,lease_until=NULL;
 -- Simulate an original paid pass after its real 72h period has elapsed. These
 -- direct seed writes are isolated fixtures, not any application grant path.
 original_start:=clock_timestamp()-interval '73 hours';original_end:=original_start+interval '72 hours';
 INSERT INTO google_play_billing.purchases(token_hash,owner_id,product_id,environment,account_binding,order_id,status,period_start,period_end,acknowledged,provider_checked_at,token_envelope,next_check_at)
  VALUES(repeat('1',64),u,'general_pass_3d_google','production',binding,'GPA.worker-original-pass','verified',original_start,original_end,true,clock_timestamp(),envelope,clock_timestamp()-interval '1 second');
 INSERT INTO google_play_billing.orders(order_id,token_hash,owner_id,environment) VALUES('GPA.worker-original-pass',repeat('1',64),u,'production');
 receipt:=jsonb_build_object('orderId','GPA.worker-original-pass','periodStart',original_start,'periodEnd',original_end,'environment','production','accountBinding',binding,'consumed',false,'observedAt',clock_timestamp());
 INSERT INTO google_play_billing.receipt_history(token_hash,evidence) VALUES(repeat('1',64),receipt);
 result:=public.vq_google_play_worker_v1('due');
 PERFORM public.assert_true(EXISTS(SELECT 1 FROM jsonb_array_elements(result->'purchases') p WHERE p->>'tokenHash'=repeat('1',64)),'expired original pass is selected for bounded cleanup');
 PERFORM public.vq_google_play_worker_v1('receipt_failed',jsonb_build_object('tokenHash',repeat('1',64)));
 PERFORM public.assert_true((SELECT check_failures=1 AND next_check_at>clock_timestamp() FROM google_play_billing.purchases WHERE token_hash=repeat('1',64)),'failed receipt refresh backs off without changing payment evidence');
 result:=public.vq_google_play_billing_v1('context',u);
 PERFORM public.assert_true(result->>'passRepurchasePending'='true','expired unconsumed pass reports repurchase cleanup pending');
 result:=public.vq_google_play_billing_v1('worker_claim',u,repeat('1',64),'general_pass_3d_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 result:=public.vq_google_play_billing_v1('worker_consume_intent',u,repeat('1',64),'general_pass_3d_google',lease,receipt||jsonb_build_object('consumed',true,'observedAt',clock_timestamp()),seal);
 PERFORM public.assert_true(result->>'reason'='unrequested_consumption','already-consumed receipt cannot invent a missing durable intent');
 result:=public.vq_google_play_billing_v1('worker_consume_intent',u,repeat('1',64),'general_pass_3d_google',lease,receipt||jsonb_build_object('orderId','GPA.worker-wrong-order','observedAt',clock_timestamp()),seal);
 PERFORM public.assert_true(result->>'reason'='consumption_not_eligible','consumption must match original order and period');
 result:=public.vq_google_play_billing_v1('worker_commit',u,repeat('1',64),'general_pass_3d_google',lease,
  receipt||jsonb_build_object('decision','verified','productId','general_pass_3d_google','reason','paid','acknowledged',true,'autoRenew',false,
   'tokenEnvelope',envelope,'periodStart',original_start+interval '72 hours','periodEnd',original_end+interval '72 hours','observedAt',clock_timestamp()),seal);
 PERFORM public.assert_true(result->>'reason'='pass_period_changed','historical pass replay cannot reset its 72-hour entitlement');
 result:=public.vq_google_play_billing_v1('worker_consume_intent',u,repeat('1',64),'general_pass_3d_google',lease,receipt||jsonb_build_object('observedAt',clock_timestamp()),seal);
 PERFORM public.assert_true(result->>'durablyCommitted'='true' AND (SELECT confirmed_at IS NULL FROM google_play_billing.pass_consumptions WHERE token_hash=repeat('1',64)),'durable consumption intent precedes provider side effect');
 PERFORM public.vq_google_play_billing_v1('fail',u,repeat('1',64),NULL,lease);
 result:=public.vq_google_play_billing_v1('worker_claim',u,repeat('1',64),'general_pass_3d_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 receipt:=receipt||jsonb_build_object('consumed',true,'observedAt',clock_timestamp());
 result:=public.vq_google_play_billing_v1('worker_consume_intent',u,repeat('1',64),'general_pass_3d_google',lease,receipt,seal);
 PERFORM public.assert_true(result->>'ok'='true','lost consume response resumes existing durable intent');
 result:=public.vq_google_play_billing_v1('worker_consume_complete',u,repeat('1',64),'general_pass_3d_google',lease,receipt||jsonb_build_object('observedAt',clock_timestamp()),seal);
 PERFORM public.assert_true(result->>'consumed'='true' AND result->>'active'='false'
  AND (SELECT period_start=original_start AND period_end=original_end AND order_id='GPA.worker-original-pass' AND next_check_at IS NULL FROM google_play_billing.purchases WHERE token_hash=repeat('1',64))
  AND EXISTS(SELECT 1 FROM google_play_billing.receipt_history WHERE token_hash=repeat('1',64)),'confirmed consumption preserves original receipt/time history and cannot grant a new period');
 result:=public.vq_google_play_billing_v1('context',u);
 PERFORM public.assert_true(result->>'passRepurchasePending'='false','confirmed consumption clears repurchase cleanup status');
 UPDATE google_play_billing.release_policy SET enabled=false;
 result:=public.vq_google_play_worker_v1('context');
 PERFORM public.assert_true(result->>'workerEnabled'='true','reconciliation remains available while new purchases are disabled');
 PERFORM set_config('request.jwt.claim.sub',u::text,true);
 result:=public.vq_google_play_worker_v1('context');
 PERFORM public.assert_true(result->>'reason'='server_only','end-user JWT cannot invoke maintenance RPC');
 PERFORM set_config('request.jwt.claim.sub','',true);
 RAISE NOTICE 'PASS: replacement tombstones, leased RTDN inbox, refund-first fences, atomic voided pagination, history-gap closure, expiration-only consumption and response-loss recovery';
END $worker_fixture$;

-- Actual protected reader RPCs; all identities/observations/content are synthetic.
CREATE FUNCTION public.assert_google_test_denied(p_user uuid,why text)
RETURNS void LANGUAGE plpgsql AS $fn$
DECLARE result jsonb;
BEGIN
 PERFORM public.assert_true(NOT google_play_billing.test_entitlement_check_v1(p_user),why||': test predicate closed');
 result:=public.vq_general_premium_question_read_v1(p_user,'gq-license-fixture-0001');
 PERFORM public.assert_true(result->>'ok'='false' AND NOT result ? 'question',why||': protected question withheld');
 result:=public.vq_general_premium_answer_check_v1(p_user,'gq-license-fixture-0001',1);
 PERFORM public.assert_true(result->>'ok'='false' AND NOT result ? 'correct_index',why||': protected answer withheld');
END $fn$;

DO $test_access_fixture$
DECLARE tester uuid:='cccccccc-cccc-4ccc-cccc-cccccccccccc'; outsider uuid:='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
 stripe uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddd'; run uuid:='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
 token text:=repeat('a1',32); binding text:=repeat('c',64); seal text; result jsonb; receipt jsonb; lease uuid;
 envelope jsonb:='{"keyId":"fixture","nonce":"AAAAAAAAAAAAAAAA","ciphertext":"AAAAAAAAAAAAAAAAAAAAAAAA"}';
 starts timestamptz:=statement_timestamp()-interval '1 minute'; original_observed timestamptz; original_end timestamptz;
 caught boolean; before_body text; production_body text; dispatcher_body text;
BEGIN
 SELECT prosrc INTO before_body FROM native_foundation_predicates_before
  WHERE signature='general_billing.live_stripe_general_entitlement_check_v1(uuid)';
 SELECT prosrc INTO production_body FROM native_foundation_predicates_before
  WHERE signature='google_play_billing.entitlement_check_v1(uuid)';
 SELECT prosrc INTO dispatcher_body FROM native_foundation_predicates_before
  WHERE signature LIKE '%vq_google_play_billing_v1(%';
 PERFORM public.assert_true(before_body=(SELECT prosrc FROM pg_proc WHERE oid='general_billing.live_stripe_general_entitlement_check_v1(uuid)'::regprocedure)
  AND production_body=(SELECT prosrc FROM pg_proc WHERE oid='google_play_billing.entitlement_check_v1(uuid)'::regprocedure),'test delta preserves Stripe and production native predicate bytes');
 PERFORM public.assert_true((SELECT prosrc FROM pg_proc WHERE oid='public.vq_google_play_billing_v1(text,uuid,text,text,uuid,jsonb,text)'::regprocedure)=
  replace(replace(dispatcher_body,'''active'',google_play_billing.entitlement_check_v1(p_user_id)',
   '''active'',google_play_billing.native_read_access_check_v1(p_user_id)'),
   '''purchasesEnabled'',allowed AND google_play_billing.maintenance_ready_v1()',
   '''purchasesEnabled'',allowed AND google_play_billing.maintenance_ready_v1() AND (mode<>''test'' OR google_play_billing.test_purchase_ready_v1(p_user_id))'),
  'only readiness and post-ack response change in the receipt dispatcher');
 PERFORM public.assert_true((SELECT NOT enabled AND run_id IS NULL AND catalog_sha256 IS NULL FROM google_play_billing.test_access_policy)
  AND NOT EXISTS(SELECT 1 FROM google_play_billing.test_access_accounts),'test access starts off with no approvals');
 PERFORM public.assert_true(NOT has_function_privilege('authenticated','google_play_billing.test_entitlement_check_v1(uuid)','EXECUTE')
  AND NOT has_function_privilege('service_role','google_play_billing.test_purchase_ready_v1(uuid)','EXECUTE'),'private test functions do not expose a new grant RPC');
 UPDATE general_content.release_control SET enabled=true;
 UPDATE general_billing.release_control SET enabled=true;
 UPDATE google_play_billing.release_policy SET enabled=false,test_enabled=true,worker_enabled=true;
 UPDATE google_play_billing.reconciliation_state SET blocked=false,cursor_until=clock_timestamp()-interval '1 minute',last_completed_at=clock_timestamp();
 UPDATE google_play_billing.purchases SET status='revoked' WHERE owner_id=tester;
 UPDATE auth.users SET email_confirmed_at=statement_timestamp()-interval '1 day',is_anonymous=false,deleted_at=NULL,banned_until=NULL
  WHERE id IN (tester,outsider);
 SELECT catalog_sha256 INTO seal FROM google_play_billing.release_policy;
 INSERT INTO general_content.questions VALUES('gq-license-fixture-0001','Which fixture option is second?','哪个测试选项排在第二？',
  '["Alpha","Beta","Gamma","Delta"]','["甲","乙","丙","丁"]',1,'Beta is second.','乙排在第二。',
  '["Read the given order.","Start counting at one.","Select the second item."]',
  '["阅读给出的顺序。","从一开始数。","选择第二个项目。"]','general','approved',true,clock_timestamp(),clock_timestamp());
 INSERT INTO general_content.fixture_content_signoffs SELECT question_id,general_content.question_content_sha256_v1(q),true
  FROM general_content.questions q WHERE question_id='gq-license-fixture-0001';
 result:=public.vq_google_play_billing_v1('context',tester);
 PERFORM public.assert_true(result->>'mode'='test' AND result->>'purchasesEnabled'='false' AND result->>'active'='false',
  'legacy license allowlist alone enables neither new purchase context nor access');
 PERFORM public.assert_google_test_denied(tester,'missing new test run');
 UPDATE google_play_billing.test_access_policy SET enabled=true,run_id=run,approved_at=starts,expires_at=starts+interval '2 hours',
  catalog_sha256=seal,build_artifact_sha256=repeat('1',64),approval_evidence_sha256=repeat('2',64);
 PERFORM public.assert_google_test_denied(tester,'global run alone is insufficient');
 INSERT INTO google_play_billing.test_access_accounts VALUES(run,tester,starts,starts+interval '1 hour',repeat('3',64),NULL);
 result:=public.vq_google_play_billing_v1('context',tester);
 PERFORM public.assert_true(result->>'mode'='test' AND result->>'purchasesEnabled'='true' AND result->>'active'='false'
  AND (SELECT NOT enabled FROM google_play_billing.release_policy),'approved tester may start a license purchase while production gate stays closed');
 result:=public.vq_google_play_billing_v1('context',outsider);
 PERFORM public.assert_true(result->>'mode'='production' AND result->>'purchasesEnabled'='false','ordinary user cannot use test-run purchase readiness');
 PERFORM public.assert_google_test_denied(tester,'approval without Google receipt');
 caught:=false;
 BEGIN UPDATE google_play_billing.test_access_policy SET expires_at=approved_at+interval '25 hours';
 EXCEPTION WHEN check_violation THEN caught:=true; END;
 PERFORM public.assert_true(caught,'global approval cannot exceed 24 hours');
 caught:=false;
 BEGIN UPDATE google_play_billing.test_access_accounts SET expires_at=approved_at+interval '25 hours' WHERE user_id=tester;
 EXCEPTION WHEN check_violation THEN caught:=true; END;
 PERFORM public.assert_true(caught,'account approval cannot exceed 24 hours');

 result:=public.vq_google_play_billing_v1('claim',tester,token,'general_premium_monthly_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 receipt:=jsonb_build_object('decision','pending','reason','payment_pending','productId','general_premium_monthly_google',
  'environment','test','accountBinding',binding,'observedAt',clock_timestamp(),'tokenEnvelope',envelope);
 result:=public.vq_google_play_billing_v1('commit',tester,token,'general_premium_monthly_google',lease,receipt,seal);
 PERFORM public.assert_true(result->>'ok'='true','pending test receipt can be stored without a grant');
 PERFORM public.assert_google_test_denied(tester,'pending license payment');
 result:=public.vq_google_play_billing_v1('claim',tester,token,'general_premium_monthly_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 receipt:=receipt||jsonb_build_object('decision','verified','reason','paid','periodStart',clock_timestamp()-interval '1 minute',
  'periodEnd',clock_timestamp()+interval '5 minutes','orderId','GPA.license-fixture-order-1','observedAt',clock_timestamp(),'acknowledged',false,'autoRenew',true);
 result:=public.vq_google_play_billing_v1('commit',tester,token,'general_premium_monthly_google',lease,receipt,seal);
 PERFORM public.assert_true(result->>'durablyCommitted'='true','provider-verified test receipt is durable');
 PERFORM public.assert_google_test_denied(tester,'unacknowledged license purchase');
 result:=public.vq_google_play_billing_v1('acknowledged',tester,token,'general_premium_monthly_google',lease,NULL,seal);
 PERFORM public.assert_true(result->>'active'='true' AND google_play_billing.test_entitlement_check_v1(tester)
  AND NOT google_play_billing.entitlement_check_v1(tester),'only isolated test branch opens after durable acknowledgment');
 result:=public.vq_general_premium_question_index_v1(tester,5);
 PERFORM public.assert_true(result->>'ok'='true' AND result->>'count'='1','real protected index accepts verified license tester');
 result:=public.vq_general_premium_localized_action_v1(tester,'get','en','gq-license-fixture-0001');
 PERFORM public.assert_true(result->>'ok'='true' AND result#>>'{question,question}'='Which fixture option is second?'
  AND NOT result->'question' ? 'correct_index','real localized reader opens content without exposing answers');
 result:=public.vq_general_premium_localized_action_v1(tester,'answer','en','gq-license-fixture-0001',1);
 PERFORM public.assert_true(result->>'ok'='true' AND result->>'is_correct'='true','real protected answer RPC accepts verified license tester');
 result:=public.vq_general_premium_localized_action_v1(tester,'get','fr','gq-license-fixture-0001');
 PERFORM public.assert_true(result->>'reason'='language_content_unavailable','test membership cannot bypass translation approval');
 PERFORM public.assert_google_test_denied(outsider,'receipt belongs to another auth UUID');
 UPDATE general_content.fixture_content_signoffs SET approved=false;
 result:=public.vq_general_premium_question_read_v1(tester,'gq-license-fixture-0001');
 PERFORM public.assert_true(result->>'reason'='content_not_available','test membership cannot bypass editorial approval');
 UPDATE general_content.fixture_content_signoffs SET approved=true;
 SELECT provider_checked_at,period_end INTO original_observed,original_end FROM google_play_billing.purchases WHERE token_hash=token;

 UPDATE google_play_billing.test_access_accounts SET expires_at=statement_timestamp()-interval '1 second' WHERE user_id=tester;
 PERFORM public.assert_google_test_denied(tester,'account approval expiry');
 result:=public.vq_google_play_billing_v1('context',tester);
 PERFORM public.assert_true(result->>'purchasesEnabled'='false','expired approval also closes new purchase context');
 UPDATE google_play_billing.test_access_accounts SET expires_at=starts+interval '1 hour' WHERE user_id=tester;
 UPDATE google_play_billing.test_access_policy SET expires_at=statement_timestamp()-interval '1 second';
 PERFORM public.assert_google_test_denied(tester,'run approval expiry');
 UPDATE google_play_billing.test_access_policy SET expires_at=starts+interval '2 hours';
 UPDATE google_play_billing.test_access_accounts SET revoked_at=clock_timestamp() WHERE user_id=tester;
 PERFORM public.assert_google_test_denied(tester,'explicit test-account revocation');
 UPDATE google_play_billing.test_access_accounts SET revoked_at=NULL WHERE user_id=tester;
 UPDATE google_play_billing.test_access_policy SET run_id='ffffffff-ffff-4fff-8fff-ffffffffffff';
 PERFORM public.assert_google_test_denied(tester,'new run cannot reuse old account approval');
 UPDATE google_play_billing.test_access_policy SET run_id=run,catalog_sha256=repeat('f',64);
 PERFORM public.assert_google_test_denied(tester,'catalog approval mismatch');
 UPDATE google_play_billing.test_access_policy SET catalog_sha256=seal,enabled=false;
 PERFORM public.assert_google_test_denied(tester,'test-access kill switch');
 UPDATE google_play_billing.test_access_policy SET enabled=true;
 UPDATE google_play_billing.test_accounts SET expires_at=statement_timestamp()-interval '1 second' WHERE user_id=tester;
 PERFORM public.assert_google_test_denied(tester,'license allowlist expiry');
 UPDATE google_play_billing.test_accounts SET expires_at=clock_timestamp()+interval '1 hour' WHERE user_id=tester;

 UPDATE auth.users SET email_confirmed_at=NULL WHERE id=tester;
 PERFORM public.assert_google_test_denied(tester,'unconfirmed auth identity');
 UPDATE auth.users SET email_confirmed_at=starts,is_anonymous=true WHERE id=tester;
 PERFORM public.assert_google_test_denied(tester,'anonymous auth identity');
 UPDATE auth.users SET is_anonymous=false,banned_until=clock_timestamp()+interval '1 hour' WHERE id=tester;
 PERFORM public.assert_google_test_denied(tester,'banned auth identity');
 UPDATE auth.users SET banned_until=NULL,deleted_at=clock_timestamp() WHERE id=tester;
 PERFORM public.assert_google_test_denied(tester,'soft-deleted auth identity');
 UPDATE auth.users SET deleted_at=NULL WHERE id=tester;
 UPDATE google_play_billing.purchases SET provider_checked_at=statement_timestamp()-interval '6 minutes' WHERE token_hash=token;
 PERFORM public.assert_google_test_denied(tester,'stale provider observation');
 UPDATE google_play_billing.purchases SET provider_checked_at=starts-interval '1 second' WHERE token_hash=token;
 PERFORM public.assert_google_test_denied(tester,'receipt predates the reviewed test approval');
 UPDATE google_play_billing.purchases SET provider_checked_at=original_observed,period_end=statement_timestamp()-interval '1 second' WHERE token_hash=token;
 PERFORM public.assert_google_test_denied(tester,'Google test period expired');
 UPDATE google_play_billing.purchases SET period_end=original_end,environment='production' WHERE token_hash=token;
 PERFORM public.assert_google_test_denied(tester,'production receipt cannot masquerade as license evidence');
 UPDATE google_play_billing.purchases SET environment='test' WHERE token_hash=token;
 DELETE FROM google_play_billing.account_bindings WHERE owner_id=tester;
 PERFORM public.assert_google_test_denied(tester,'missing server account binding');
 PERFORM public.vq_google_play_billing_v1('bind',tester,NULL,NULL,NULL,jsonb_build_object('accountBinding',binding));
 UPDATE google_play_billing.release_policy SET worker_enabled=false;
 PERFORM public.assert_google_test_denied(tester,'maintenance worker disabled');
 UPDATE google_play_billing.release_policy SET worker_enabled=true,test_enabled=false;
 PERFORM public.assert_google_test_denied(tester,'license billing mode disabled');
 UPDATE google_play_billing.release_policy SET test_enabled=true;
 UPDATE google_play_billing.reconciliation_state SET last_completed_at=statement_timestamp()-interval '6 minutes';
 PERFORM public.assert_google_test_denied(tester,'refund reconciliation stale');
 UPDATE google_play_billing.reconciliation_state SET last_completed_at=clock_timestamp();
 UPDATE general_content.release_control SET enabled=false;
 PERFORM public.assert_google_test_denied(tester,'shared publication gate closed');
 UPDATE general_content.release_control SET enabled=true;
 UPDATE general_billing.release_control SET enabled=false;
 PERFORM public.assert_google_test_denied(tester,'shared billing gate closed');
 UPDATE general_billing.release_control SET enabled=true;
 PERFORM public.assert_true(google_play_billing.test_entitlement_check_v1(tester),'valid independent test conditions can recover after temporary denial');

 result:=public.vq_google_play_billing_v1('worker_claim',tester,token,'general_premium_monthly_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 result:=public.vq_google_play_billing_v1('worker_commit',tester,token,'general_premium_monthly_google',lease,
  receipt||jsonb_build_object('decision','revoked','reason','subscription_not_current','observedAt',clock_timestamp()),seal);
 PERFORM public.assert_true(result->>'ok'='true','provider revocation stored');
 PERFORM public.assert_google_test_denied(tester,'provider revoked license subscription');
 result:=public.vq_google_play_billing_v1('worker_claim',tester,token,'general_premium_monthly_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 receipt:=receipt||jsonb_build_object('acknowledged',true,'observedAt',clock_timestamp());
 PERFORM public.vq_google_play_billing_v1('worker_commit',tester,token,'general_premium_monthly_google',lease,receipt,seal);
 PERFORM public.vq_google_play_billing_v1('worker_acknowledged',tester,token,'general_premium_monthly_google',lease,NULL,seal);
 PERFORM public.assert_true(google_play_billing.test_entitlement_check_v1(tester),'fresh valid provider restoration reopens only approved test access');
 PERFORM public.vq_google_play_fence_order_v1('GPA.license-fixture-order-1',token,'chargeback');
 PERFORM public.assert_google_test_denied(tester,'exact-order refund fence');
 result:=public.vq_google_play_billing_v1('worker_claim',tester,token,'general_premium_monthly_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 receipt:=receipt||jsonb_build_object('orderId','GPA.license-fixture-order-2','observedAt',clock_timestamp());
 PERFORM public.vq_google_play_billing_v1('worker_commit',tester,token,'general_premium_monthly_google',lease,receipt,seal);
 PERFORM public.vq_google_play_billing_v1('worker_acknowledged',tester,token,'general_premium_monthly_google',lease,NULL,seal);
 PERFORM public.assert_true(google_play_billing.test_entitlement_check_v1(tester),'different current provider renewal is distinct from refunded old order');
 INSERT INTO google_play_billing.token_fences(token_hash,replaced_by_token_hash,owner_id,environment)
  VALUES(token,repeat('a2',32),tester,'test');
 PERFORM public.assert_google_test_denied(tester,'replaced license token tombstone');
 PERFORM public.assert_true(NOT google_play_billing.entitlement_check_v1(tester)
  AND (SELECT NOT enabled FROM google_play_billing.release_policy)
  AND general_billing.live_general_entitlement_check_v1(stripe),'test lifecycle never enables production or disables existing Stripe membership');
 PERFORM public.assert_true(before_body=(SELECT prosrc FROM pg_proc WHERE oid='general_billing.live_stripe_general_entitlement_check_v1(uuid)'::regprocedure)
  AND production_body=(SELECT prosrc FROM pg_proc WHERE oid='google_play_billing.entitlement_check_v1(uuid)'::regprocedure),'production and Stripe definitions remain byte-identical after test lifecycle');
 RAISE NOTICE 'PASS: default-off 24h test approval, UUID/auth binding, actual protected list/get/answer, acknowledgment, expiry, revocation/refund/replacement, and unchanged production/Stripe predicates';
END $test_access_fixture$;
ROLLBACK;
