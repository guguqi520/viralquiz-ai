-- DISPOSABLE PostgreSQL only. Compose the complete native/license fixture once,
-- then verify the independent complimentary reviewer delta with synthetic users.
\set ON_ERROR_STOP on
\ir google_play_native_billing_fixture.sql

CREATE TEMP TABLE reviewer_preserved_functions_before AS
 SELECT p.oid::regprocedure::text AS signature,pg_get_functiondef(p.oid) AS definition,p.proacl::text AS acl
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname IN ('general_billing','google_play_billing')
  OR (n.nspname='public' AND p.proname LIKE 'vq_%');
\ir ../design/google-play-reviewer-access-v1.sql

BEGIN;
CREATE FUNCTION public.assert_review_true(passed boolean,message text) RETURNS void LANGUAGE plpgsql AS $fn$
 BEGIN IF passed IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',message; END IF; END
$fn$;
CREATE FUNCTION public.assert_play_review_denied(p_user uuid,why text)
RETURNS void LANGUAGE plpgsql AS $fn$
DECLARE result jsonb;
BEGIN
 PERFORM public.assert_review_true(NOT general_billing.play_reviewer_entitlement_check_v1(p_user),why||': reviewer predicate closed');
 result:=public.vq_general_premium_localized_action_v1(p_user,'get','en','gq-reviewer-fixture-0001');
 PERFORM public.assert_review_true(result->>'ok'='false' AND NOT result ? 'question',why||': question withheld');
 result:=public.vq_general_premium_localized_action_v1(p_user,'answer','en','gq-reviewer-fixture-0001',1);
 PERFORM public.assert_review_true(result->>'ok'='false' AND NOT result ? 'correct_index',why||': answer withheld');
END $fn$;

DO $reviewer_fixture$
DECLARE reviewer uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; outsider uuid:='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
 stripe uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddd'; result jsonb; relation regclass;
 starts timestamptz:=statement_timestamp()-interval '2 days'; ends timestamptz:=statement_timestamp()+interval '28 days';
 caught boolean; original_title text:='Which reviewer fixture option is second?';
BEGIN
 PERFORM public.assert_review_true(NOT EXISTS(
  SELECT 1 FROM reviewer_preserved_functions_before b LEFT JOIN pg_proc p ON p.oid=to_regprocedure(b.signature)
  WHERE b.signature<>'general_billing.live_general_entitlement_check_v1(uuid)'
   AND (p.oid IS NULL OR pg_get_functiondef(p.oid) IS DISTINCT FROM b.definition OR p.proacl::text IS DISTINCT FROM b.acl)),
  'all existing Stripe, production/test Google, reader and dispatcher definitions and ACLs remain unchanged');
 PERFORM public.assert_review_true((SELECT proacl::text FROM pg_proc
  WHERE oid='general_billing.live_general_entitlement_check_v1(uuid)'::regprocedure)=
  (SELECT acl FROM reviewer_preserved_functions_before WHERE signature='general_billing.live_general_entitlement_check_v1(uuid)'),
  'shared membership ACL stays server-only');
 PERFORM public.assert_review_true((SELECT NOT enabled AND approved_at IS NULL AND expires_at IS NULL
  FROM general_billing.play_review_access_policy) AND NOT EXISTS(SELECT 1 FROM general_billing.play_review_accounts),
  'reviewer delta starts disabled with no approval or account');
 FOR relation IN SELECT unnest(ARRAY['general_billing.play_review_access_policy'::regclass,'general_billing.play_review_accounts'::regclass]) LOOP
  PERFORM public.assert_review_true((SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid=relation),
   'reviewer private table forces RLS');
  PERFORM public.assert_review_true(NOT has_table_privilege('anon',relation,'SELECT,INSERT,UPDATE,DELETE')
   AND NOT has_table_privilege('authenticated',relation,'SELECT,INSERT,UPDATE,DELETE')
   AND NOT has_table_privilege('service_role',relation,'SELECT,INSERT,UPDATE,DELETE'),'no client/server-role direct reviewer-table access');
 END LOOP;
 PERFORM public.assert_review_true(NOT has_function_privilege('anon','general_billing.play_reviewer_entitlement_check_v1(uuid)','EXECUTE')
  AND NOT has_function_privilege('authenticated','general_billing.play_reviewer_entitlement_check_v1(uuid)','EXECUTE')
  AND NOT has_function_privilege('service_role','general_billing.play_reviewer_entitlement_check_v1(uuid)','EXECUTE'),
  'new reviewer helper is private, not a user grant RPC');
 PERFORM public.assert_review_true(general_billing.live_general_entitlement_check_v1(stripe),'existing Stripe member remains active');
 PERFORM public.assert_play_review_denied(reviewer,'default-off policy');
 caught:=false;
 BEGIN UPDATE general_billing.play_review_access_policy SET enabled=true;
 EXCEPTION WHEN check_violation THEN caught:=true; END;
 PERFORM public.assert_review_true(caught,'enabling requires explicit global window and approval evidence');

 UPDATE general_billing.play_review_access_policy SET enabled=true,approved_at=starts,expires_at=ends,
  approval_evidence_sha256=repeat('a',64);
 PERFORM public.assert_play_review_denied(reviewer,'global policy without exact UUID approval');
 INSERT INTO general_billing.play_review_accounts(user_id,approved_at,expires_at,approval_evidence_sha256)
  VALUES(reviewer,starts,ends,repeat('b',64));
 PERFORM public.assert_play_review_denied(reviewer,'approved UUID still requires confirmed Auth user');
 UPDATE auth.users SET email_confirmed_at=statement_timestamp()-interval '7 days' WHERE id IN (reviewer,outsider);
 PERFORM public.assert_review_true(general_billing.play_reviewer_entitlement_check_v1(reviewer)
  AND general_billing.live_general_entitlement_check_v1(reviewer),'reviewer approval remains valid beyond 24 hours');
 PERFORM public.assert_play_review_denied(outsider,'another confirmed Auth user');
 PERFORM public.assert_play_review_denied(NULL,'missing identity');
 PERFORM public.assert_play_review_denied('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','nonexistent identity');

 INSERT INTO general_content.questions VALUES('gq-reviewer-fixture-0001',original_title,'哪个审核测试选项排在第二？',
  '["Alpha","Beta","Gamma","Delta"]','["甲","乙","丙","丁"]',1,'Beta is second.','乙排在第二。',
  '["Read the given order.","Start counting at one.","Select the second item."]',
  '["阅读给出的顺序。","从一开始数。","选择第二个项目。"]','general','approved',true,clock_timestamp(),clock_timestamp());
 INSERT INTO general_content.fixture_content_signoffs SELECT question_id,general_content.question_content_sha256_v1(q),true
  FROM general_content.questions q WHERE question_id='gq-reviewer-fixture-0001';
 result:=public.vq_general_premium_localized_action_v1(reviewer,'list','en');
 PERFORM public.assert_review_true(result->>'ok'='true' AND result->>'count'='1','actual protected index admits complimentary reviewer');
 result:=public.vq_general_premium_localized_action_v1(reviewer,'get','en','gq-reviewer-fixture-0001');
 PERFORM public.assert_review_true(result->>'ok'='true' AND result#>>'{question,question}'=original_title
  AND NOT result->'question' ? 'correct_index','actual protected reader exposes the approved question without its answer');
 result:=public.vq_general_premium_localized_action_v1(reviewer,'answer','en','gq-reviewer-fixture-0001',1);
 PERFORM public.assert_review_true(result->>'ok'='true' AND result->>'is_correct'='true','actual answer checker works for approved reviewer');
 result:=public.vq_general_premium_localized_action_v1(reviewer,'get','zh-CN','gq-reviewer-fixture-0001');
 PERFORM public.assert_review_true(result->>'ok'='true' AND result#>>'{question,locale}'='zh-CN','existing approved language path remains available');
 result:=public.vq_general_premium_localized_action_v1(reviewer,'get','fr','gq-reviewer-fixture-0001');
 PERFORM public.assert_review_true(result->>'reason'='language_content_unavailable','reviewer cannot bypass missing translation approval');

 result:=public.vq_google_play_billing_v1('context',reviewer);
 PERFORM public.assert_review_true(result->>'active'='true' AND result->>'purchasesEnabled'='false'
  AND result->>'mode'='production','reviewer appears active without gaining a purchase gate or test identity');
 PERFORM public.assert_review_true(NOT google_play_billing.entitlement_check_v1(reviewer)
  AND NOT google_play_billing.test_entitlement_check_v1(reviewer)
  AND NOT google_play_billing.native_read_access_check_v1(reviewer),'complimentary access is neither a production nor license payment entitlement');
 result:=public.vq_google_play_billing_v1('claim',reviewer,repeat('c',64),'general_premium_monthly_google');
 PERFORM public.assert_review_true(result->>'reason'='native_billing_not_ready','reviewer approval cannot open native receipt processing');
 PERFORM public.assert_review_true((SELECT NOT enabled AND NOT test_enabled AND NOT worker_enabled AND catalog IS NULL
  FROM google_play_billing.release_policy) AND NOT EXISTS(SELECT 1 FROM google_play_billing.purchases)
  AND NOT EXISTS(SELECT 1 FROM google_play_billing.orders),'no catalog, payment switch, receipt or order is fabricated');

 UPDATE general_content.questions SET is_published=false WHERE question_id='gq-reviewer-fixture-0001';
 result:=public.vq_general_premium_localized_action_v1(reviewer,'get','en','gq-reviewer-fixture-0001');
 PERFORM public.assert_review_true(result->>'reason'='content_not_available','unpublished question stays unavailable');
 UPDATE general_content.questions SET is_published=true,editorial_status='draft' WHERE question_id='gq-reviewer-fixture-0001';
 result:=public.vq_general_premium_localized_action_v1(reviewer,'answer','en','gq-reviewer-fixture-0001',1);
 PERFORM public.assert_review_true(result->>'reason'='content_not_available','draft answer stays unavailable');
 UPDATE general_content.questions SET editorial_status='approved',audience='adult' WHERE question_id='gq-reviewer-fixture-0001';
 result:=public.vq_general_premium_localized_action_v1(reviewer,'get','en','gq-reviewer-fixture-0001');
 PERFORM public.assert_review_true(result->>'reason'='content_not_available','reviewer has no adult-content access');
 UPDATE general_content.questions SET audience='general',question_en=original_title||' Changed.' WHERE question_id='gq-reviewer-fixture-0001';
 result:=public.vq_general_premium_localized_action_v1(reviewer,'get','en','gq-reviewer-fixture-0001');
 PERFORM public.assert_review_true(result->>'reason'='content_not_available','changed content cannot reuse an old review signature');
 UPDATE general_content.questions SET question_en=original_title WHERE question_id='gq-reviewer-fixture-0001';
 UPDATE general_content.fixture_content_signoffs SET approved=false WHERE question_id='gq-reviewer-fixture-0001';
 result:=public.vq_general_premium_localized_action_v1(reviewer,'get','en','gq-reviewer-fixture-0001');
 PERFORM public.assert_review_true(result->>'reason'='content_not_available','withdrawn editorial approval stays unavailable');
 UPDATE general_content.fixture_content_signoffs SET approved=true WHERE question_id='gq-reviewer-fixture-0001';

 UPDATE general_billing.play_review_access_policy SET enabled=false;
 PERFORM public.assert_play_review_denied(reviewer,'global reviewer kill switch');
 PERFORM public.assert_review_true(general_billing.live_general_entitlement_check_v1(stripe),'reviewer kill switch does not close Stripe');
 UPDATE general_billing.play_review_access_policy SET enabled=true,expires_at=statement_timestamp()-interval '1 second';
 PERFORM public.assert_play_review_denied(reviewer,'global reviewer approval expired');
 UPDATE general_billing.play_review_access_policy SET expires_at=ends,approved_at=statement_timestamp()+interval '1 hour';
 PERFORM public.assert_play_review_denied(reviewer,'global approval not yet valid');
 UPDATE general_billing.play_review_access_policy SET approved_at=starts;
 UPDATE general_billing.play_review_accounts SET expires_at=statement_timestamp()-interval '1 second' WHERE user_id=reviewer;
 PERFORM public.assert_play_review_denied(reviewer,'UUID approval expired');
 UPDATE general_billing.play_review_accounts SET expires_at=ends,approved_at=statement_timestamp()+interval '1 hour' WHERE user_id=reviewer;
 PERFORM public.assert_play_review_denied(reviewer,'UUID approval not yet valid');
 UPDATE general_billing.play_review_accounts SET approved_at=starts,revoked_at=statement_timestamp()+interval '1 day' WHERE user_id=reviewer;
 PERFORM public.assert_play_review_denied(reviewer,'explicit revocation denies immediately even if its timestamp is future');
 UPDATE general_billing.play_review_accounts SET revoked_at=NULL WHERE user_id=reviewer;

 caught:=false;
 BEGIN UPDATE general_billing.play_review_access_policy SET expires_at=approved_at+interval '91 days';
 EXCEPTION WHEN check_violation THEN caught:=true; END;
 PERFORM public.assert_review_true(caught,'global approval cannot exceed 90 days');
 caught:=false;
 BEGIN UPDATE general_billing.play_review_accounts SET expires_at=approved_at+interval '91 days' WHERE user_id=reviewer;
 EXCEPTION WHEN check_violation THEN caught:=true; END;
 PERFORM public.assert_review_true(caught,'UUID approval cannot exceed 90 days');
 caught:=false;
 BEGIN UPDATE general_billing.play_review_access_policy SET expires_at='infinity'::timestamptz;
 EXCEPTION WHEN check_violation THEN caught:=true; END;
 PERFORM public.assert_review_true(caught,'global approval cannot be infinite');
 caught:=false;
 BEGIN UPDATE general_billing.play_review_accounts SET expires_at='infinity'::timestamptz WHERE user_id=reviewer;
 EXCEPTION WHEN check_violation THEN caught:=true; END;
 PERFORM public.assert_review_true(caught,'UUID approval cannot be infinite');
 caught:=false;
 BEGIN UPDATE general_billing.play_review_accounts SET purpose='administrator' WHERE user_id=reviewer;
 EXCEPTION WHEN check_violation THEN caught:=true; END;
 PERFORM public.assert_review_true(caught,'approval purpose is fixed to app review');
 caught:=false;
 BEGIN UPDATE general_billing.play_review_accounts SET package_name='other.package' WHERE user_id=reviewer;
 EXCEPTION WHEN check_violation THEN caught:=true; END;
 PERFORM public.assert_review_true(caught,'reviewed package is fixed');

 UPDATE auth.users SET is_anonymous=true WHERE id=reviewer;
 PERFORM public.assert_play_review_denied(reviewer,'anonymous Auth user');
 UPDATE auth.users SET is_anonymous=false,email_confirmed_at=NULL WHERE id=reviewer;
 PERFORM public.assert_play_review_denied(reviewer,'unconfirmed Auth user');
 UPDATE auth.users SET email_confirmed_at=statement_timestamp()-interval '7 days',banned_until=statement_timestamp()+interval '1 hour' WHERE id=reviewer;
 PERFORM public.assert_play_review_denied(reviewer,'banned Auth user');
 UPDATE auth.users SET banned_until=NULL,deleted_at=statement_timestamp() WHERE id=reviewer;
 PERFORM public.assert_play_review_denied(reviewer,'soft-deleted Auth user');
 UPDATE auth.users SET deleted_at=NULL WHERE id=reviewer;
 UPDATE general_content.release_control SET enabled=false;
 PERFORM public.assert_play_review_denied(reviewer,'content release closed');
 UPDATE general_content.release_control SET enabled=true;
 UPDATE general_billing.release_control SET enabled=false;
 PERFORM public.assert_play_review_denied(reviewer,'shared billing release closed');
 UPDATE general_billing.release_control SET enabled=true;
 PERFORM public.assert_review_true(general_billing.play_reviewer_entitlement_check_v1(reviewer),'restored approved state works without a receipt');

 PERFORM set_config('request.jwt.claim.sub',reviewer::text,true);
 result:=public.vq_general_premium_localized_action_v1(reviewer,'get','en','gq-reviewer-fixture-0001');
 PERFORM public.assert_review_true(result->>'reason'='server_only','an end-user JWT cannot call the server-only localized RPC directly');
 PERFORM set_config('request.jwt.claim.sub','',true);
 DELETE FROM auth.users WHERE id=reviewer;
 PERFORM public.assert_review_true(NOT EXISTS(SELECT 1 FROM general_billing.play_review_accounts WHERE user_id=reviewer),
  'Auth account deletion cascades to its reviewer approval');
 PERFORM public.assert_play_review_denied(reviewer,'deleted UUID cannot keep complimentary access');
 PERFORM public.assert_review_true(general_billing.live_general_entitlement_check_v1(stripe),'Stripe member still works after reviewer deletion');
 PERFORM public.assert_review_true(NOT EXISTS(
  SELECT 1 FROM reviewer_preserved_functions_before b LEFT JOIN pg_proc p ON p.oid=to_regprocedure(b.signature)
  WHERE b.signature<>'general_billing.live_general_entitlement_check_v1(uuid)'
   AND (p.oid IS NULL OR pg_get_functiondef(p.oid) IS DISTINCT FROM b.definition OR p.proacl::text IS DISTINCT FROM b.acl)),
  'all prior Stripe, Google, license-test and content function definitions and ACLs stay unchanged');
 RAISE NOTICE 'PASS: default-OFF complimentary reviewer access, 90-day approval boundaries, exact confirmed UUID, unchanged payment branches, published-content and locale gates';
END $reviewer_fixture$;
ROLLBACK;
