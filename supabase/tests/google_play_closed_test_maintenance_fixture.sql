-- DISPOSABLE PostgreSQL only, after google_play_reviewer_access_fixture.sql.
-- Synthetic identities/provider observations; no network, live users or charges.
\set ON_ERROR_STOP on
CREATE TEMP TABLE closed_test_preserved AS
 SELECT p.oid::regprocedure::text AS signature,pg_get_functiondef(p.oid) AS definition,p.proacl::text AS acl
 FROM pg_proc p WHERE p.oid IN (
 'google_play_billing.entitlement_check_v1(uuid)'::regprocedure,
 'google_play_billing.test_purchase_ready_v1(uuid)'::regprocedure,
 'google_play_billing.test_entitlement_check_v1(uuid)'::regprocedure,
 'google_play_billing.maintenance_ready_v1()'::regprocedure,
 'general_billing.live_stripe_general_entitlement_check_v1(uuid)'::regprocedure,
 'general_billing.live_general_entitlement_check_v1(uuid)'::regprocedure);
CREATE TEMP TABLE closed_test_policy_before AS SELECT to_jsonb(r) AS policy FROM google_play_billing.release_policy r;
\ir ../design/google-play-closed-test-maintenance-v1.sql
BEGIN;
CREATE FUNCTION public.assert_closed_test(passed boolean,message text) RETURNS void LANGUAGE plpgsql AS $fn$
 BEGIN IF passed IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',message; END IF; END
$fn$;
DO $fixture$
DECLARE u uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'; other_user uuid:='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
 run uuid:='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'; binding text:=repeat('b',64); token text:=repeat('1',64);
 unknown_token text:=repeat('2',64); placeholder text:=repeat('3',64); pass_token text:=repeat('4',64);
 fixture_catalog jsonb:='{"monthly":{"productId":"general_premium_monthly_google","basePlanId":"monthly-fixture"},"annual":{"productId":"general_premium_annual_google","basePlanId":"annual-fixture"},"three_day":{"productId":"general_pass_3d_google","purchaseOptionId":"pass-fixture"}}';
 product text:='general_premium_monthly_google'; seal text; result jsonb; receipt jsonb; payload jsonb; review jsonb;
 envelope jsonb:='{"keyId":"fixture","nonce":"AAAAAAAAAAAAAAAA","ciphertext":"AAAAAAAAAAAAAAAAAAAAAAAA"}';
 lease uuid; notification_lease uuid; starts timestamptz:=clock_timestamp()-interval '1 minute';
 original_start timestamptz:=clock_timestamp()-interval '73 hours'; original_end timestamptz:=original_start+interval '72 hours';
 test_env boolean; scenario integer; before_receipt_count bigint;
BEGIN
 PERFORM public.assert_closed_test(NOT EXISTS(SELECT 1 FROM closed_test_preserved b
  JOIN pg_proc p ON p.oid=to_regprocedure(b.signature)
  WHERE pg_get_functiondef(p.oid) IS DISTINCT FROM b.definition OR p.proacl::text IS DISTINCT FROM b.acl),
  'all content, Stripe, production/test entitlement and maintenance predicates/ACLs preserved');
 PERFORM public.assert_closed_test((SELECT to_jsonb(r) FROM google_play_billing.release_policy r)=
  (SELECT policy FROM closed_test_policy_before),'delta never activates a release gate');
 PERFORM public.assert_closed_test(NOT EXISTS(SELECT 1 FROM google_play_billing.purchases)
  AND NOT EXISTS(SELECT 1 FROM google_play_billing.test_accounts)
  AND NOT EXISTS(SELECT 1 FROM google_play_billing.test_access_accounts)
  AND (SELECT NOT enabled AND run_id IS NULL FROM google_play_billing.test_access_policy),'delta seeds no receipts or approvals');
 PERFORM public.assert_closed_test(NOT has_function_privilege('anon','google_play_billing.bound_test_receipt_v1(uuid,text,text,text)','EXECUTE')
  AND NOT has_function_privilege('authenticated','google_play_billing.test_approval_current_v1(uuid)','EXECUTE')
  AND NOT has_function_privilege('service_role','google_play_billing.bound_test_receipt_v1(uuid,text,text,text)','EXECUTE')
  AND has_function_privilege('service_role','public.vq_google_play_worker_v1(text,jsonb)','EXECUTE'),
  'helpers remain private and worker RPC server-only');
 PERFORM public.assert_closed_test(NOT has_table_privilege('authenticated','google_play_billing.notifications','SELECT,UPDATE')
  AND NOT has_table_privilege('service_role','google_play_billing.notifications','SELECT,UPDATE'),'review evidence has no direct API grants');
 UPDATE auth.users SET email_confirmed_at=clock_timestamp()-interval '1 day' WHERE id IN (u,other_user);
 seal:=encode(extensions.digest(convert_to(fixture_catalog::text,'UTF8'),'sha256'),'hex');
 UPDATE google_play_billing.release_policy SET catalog=fixture_catalog,catalog_sha256=seal,catalog_reviewed_at=starts,
  worker_enabled=true,test_enabled=true;
 UPDATE google_play_billing.reconciliation_state SET cursor_until=clock_timestamp()-interval '30 seconds',last_completed_at=clock_timestamp();
 UPDATE google_play_billing.test_access_policy SET enabled=true,run_id=run,approved_at=starts,expires_at=starts+interval '2 hours',
  catalog_sha256=seal,build_artifact_sha256=repeat('a',64),approval_evidence_sha256=repeat('c',64);
 INSERT INTO google_play_billing.test_accounts VALUES(u,starts,starts+interval '2 hours');
 INSERT INTO google_play_billing.test_access_accounts VALUES(run,u,starts,starts+interval '2 hours',repeat('d',64),NULL);
 PERFORM public.vq_google_play_billing_v1('bind',u,NULL,NULL,NULL,jsonb_build_object('accountBinding',binding));
 payload:=jsonb_build_object('accountBinding',binding,'tokenHash',token,'productId',product,'mode','test','testModeEnabled',true);
 result:=public.vq_google_play_worker_v1('resolve',payload);
 PERFORM public.assert_closed_test(result->>'ok'='true' AND result->>'maintenance'='false','new intake requires current explicit test approval');
 result:=public.vq_google_play_billing_v1('worker_claim',u,token,product,NULL,'{"environment":"test","testModeEnabled":true}',seal);
 lease:=(result->>'leaseId')::uuid;
 PERFORM public.assert_closed_test(lease IS NOT NULL AND NOT google_play_billing.bound_test_receipt_v1(u,token,product),'claim is not durable provider evidence');
 receipt:=jsonb_build_object('decision','verified','reason','paid','environment','test','productId',product,
  'accountBinding',binding,'tokenEnvelope',envelope,'orderId','GPA.closed-original',
  'periodStart',starts,'periodEnd',clock_timestamp()+interval '1 hour','observedAt',clock_timestamp(),
  'acknowledged',true,'autoRenew',true,'testModeEnabled',true);
 result:=public.vq_google_play_billing_v1('worker_commit',u,token,product,lease,receipt,seal);
 PERFORM public.assert_closed_test(result->>'ok'='true','real pipeline commits synthetic provider-bound receipt');
 result:=public.vq_google_play_billing_v1('worker_acknowledged',u,token,product,lease,NULL,seal);
 PERFORM public.assert_closed_test(result->>'active'='true' AND google_play_billing.bound_test_receipt_v1(u,token,product,binding),'acknowledged approved test is initially active');
 INSERT INTO google_play_billing.purchases(token_hash) VALUES(placeholder);
 -- Each closure is tested independently. The environment-only case does not
 -- change SQL content policy; Node tests cover the user handler's environment.
 FOR scenario IN 0..6 LOOP
  UPDATE google_play_billing.release_policy SET test_enabled=true;
  UPDATE google_play_billing.test_access_policy SET enabled=true,expires_at=starts+interval '2 hours';
  UPDATE google_play_billing.test_access_accounts SET revoked_at=NULL,expires_at=starts+interval '2 hours';
  UPDATE google_play_billing.test_accounts SET expires_at=starts+interval '2 hours';
  test_env:=scenario<>0;
  IF scenario=1 THEN UPDATE google_play_billing.release_policy SET test_enabled=false;
  ELSIF scenario=2 THEN UPDATE google_play_billing.test_access_policy SET enabled=false;
  ELSIF scenario=3 THEN UPDATE google_play_billing.test_access_policy SET expires_at=clock_timestamp()-interval '1 second';
  ELSIF scenario=4 THEN UPDATE google_play_billing.test_access_accounts SET expires_at=clock_timestamp()-interval '1 second';
  ELSIF scenario=5 THEN UPDATE google_play_billing.test_access_accounts SET revoked_at=clock_timestamp();
  ELSIF scenario=6 THEN UPDATE google_play_billing.test_accounts SET expires_at=clock_timestamp()-interval '1 second'; END IF;
  payload:=payload||jsonb_build_object('testModeEnabled',test_env);
  result:=public.vq_google_play_worker_v1('resolve',payload);
  PERFORM public.assert_closed_test(result->>'ok'='true' AND result->>'maintenance'='true' AND result->'envelope'=envelope,'exact receipt remains maintainable after closure '||scenario);
  result:=public.vq_google_play_worker_v1('resolve',payload||jsonb_build_object('tokenHash',unknown_token));
  PERFORM public.assert_closed_test(result->>'reason'='test_intake_closed','unknown token is not admitted after closure '||scenario);
  result:=public.vq_google_play_worker_v1('resolve',payload||jsonb_build_object('tokenHash',placeholder));
  PERFORM public.assert_closed_test(result->>'reason'='test_intake_closed','claim placeholder is not a maintenance receipt '||scenario);
  result:=public.vq_google_play_worker_v1('resolve_prior',payload||jsonb_build_object('tokenHash',token,'currentTokenHash',unknown_token));
  PERFORM public.assert_closed_test(result->>'reason'='test_intake_closed','unknown resubscription cannot borrow predecessor exemption '||scenario);
  result:=public.vq_google_play_worker_v1('resolve_prior',payload||jsonb_build_object('tokenHash',unknown_token,'currentTokenHash',token));
  PERFORM public.assert_closed_test(result->>'ok'='true','known current receipt can recover lost acknowledgment '||scenario);
  result:=public.vq_google_play_billing_v1('worker_claim',u,unknown_token,product,NULL,jsonb_build_object('environment','test','testModeEnabled',test_env),seal);
  PERFORM public.assert_closed_test(result->>'ok'='false' AND NOT EXISTS(SELECT 1 FROM google_play_billing.purchases WHERE token_hash=unknown_token),'closed first claim never creates a receipt '||scenario);
  UPDATE google_play_billing.purchases SET next_check_at=clock_timestamp()-interval '1 second' WHERE token_hash=token;
  result:=public.vq_google_play_worker_v1('due');
  PERFORM public.assert_closed_test(EXISTS(SELECT 1 FROM jsonb_array_elements(result->'purchases') p WHERE p->>'tokenHash'=token AND p->>'maintenance'='true'),'due retains exact closed receipt '||scenario);
  result:=public.vq_google_play_billing_v1('worker_claim',u,token,product,NULL,jsonb_build_object('environment','test','testModeEnabled',test_env),seal);lease:=(result->>'leaseId')::uuid;
  PERFORM public.assert_closed_test(lease IS NOT NULL,'closed receipt obtains normal exclusive lease '||scenario);
  receipt:=receipt||jsonb_build_object('orderId','GPA.closed-renew-'||scenario,'observedAt',clock_timestamp(),'testModeEnabled',test_env);
  result:=public.vq_google_play_billing_v1('worker_commit',u,token,product,lease,receipt,seal);
  PERFORM public.assert_closed_test(result->>'ok'='true','provider renewal persists through closed gate '||scenario);
  result:=public.vq_google_play_billing_v1('worker_acknowledged',u,token,product,lease,NULL,seal);
  IF scenario<>0 THEN
   PERFORM public.assert_closed_test(result->>'active'='false' AND NOT google_play_billing.test_entitlement_check_v1(u)
    AND NOT general_billing.live_general_entitlement_check_v1(u),'renewal never reopens expired/revoked test access '||scenario);
   result:=public.vq_google_play_billing_v1('context',u);
   PERFORM public.assert_closed_test(result->>'purchasesEnabled'='false','fresh user context stays closed '||scenario);
  END IF;
 END LOOP;
 result:=public.vq_google_play_worker_v1('resolve',payload||jsonb_build_object('productId','general_premium_annual_google'));
 PERFORM public.assert_closed_test(result->>'reason'='purchase_owner_mismatch','known receipt cannot change product');
 result:=public.vq_google_play_worker_v1('resolve',payload||jsonb_build_object('mode','production'));
 PERFORM public.assert_closed_test(result->>'reason'='purchase_owner_mismatch','known test receipt cannot become production');
 result:=public.vq_google_play_worker_v1('resolve',payload||jsonb_build_object('accountBinding',repeat('e',64)));
 PERFORM public.assert_closed_test(result->>'reason'='purchase_owner_mismatch','unknown binding cannot take known receipt');
 PERFORM public.assert_closed_test(NOT google_play_billing.bound_test_receipt_v1(other_user,token,product),'different owner never matches');
 result:=public.vq_google_play_billing_v1('worker_claim',u,unknown_token,product,NULL,'{"environment":"test"}',seal);
 PERFORM public.assert_closed_test(result->>'ok'='false','missing environment approval cannot exploit SQL NULL');
 -- A claimed but uncommitted first purchase cannot race an account revocation.
 UPDATE google_play_billing.test_accounts SET expires_at=starts+interval '2 hours';
 result:=public.vq_google_play_billing_v1('worker_claim',u,unknown_token,product,NULL,'{"environment":"test","testModeEnabled":true}',seal);lease:=(result->>'leaseId')::uuid;
 PERFORM public.assert_closed_test(lease IS NOT NULL,'open worker first claim starts');
 UPDATE google_play_billing.test_access_accounts SET revoked_at=clock_timestamp();
 result:=public.vq_google_play_billing_v1('worker_commit',u,unknown_token,product,lease,receipt||jsonb_build_object('orderId','GPA.closed-race','observedAt',clock_timestamp(),'testModeEnabled',true),seal);
 PERFORM public.assert_closed_test(result->>'ok'='false' AND (SELECT owner_id IS NULL FROM google_play_billing.purchases WHERE token_hash=unknown_token),'revocation during provider request denies first commit');
 PERFORM public.vq_google_play_billing_v1('fail',u,unknown_token,NULL,lease);
 -- The same hard deadline applies to an authenticated user action.
 UPDATE google_play_billing.test_access_accounts SET revoked_at=NULL;
 result:=public.vq_google_play_billing_v1('claim',u,unknown_token,product,NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 PERFORM public.assert_closed_test(lease IS NOT NULL,'open authenticated first claim starts');
 UPDATE google_play_billing.test_access_policy SET enabled=false;
 result:=public.vq_google_play_billing_v1('commit',u,unknown_token,product,lease,receipt||jsonb_build_object('orderId','GPA.closed-user-race','observedAt',clock_timestamp()),seal);
 PERFORM public.assert_closed_test(result->>'ok'='false' AND (SELECT owner_id IS NULL FROM google_play_billing.purchases WHERE token_hash=unknown_token),'run closure during user provider request denies first commit');
 PERFORM public.vq_google_play_billing_v1('fail',u,unknown_token,NULL,lease);
 -- Real provider negative state remains writable after closure.
 result:=public.vq_google_play_billing_v1('worker_claim',u,token,product,NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 result:=public.vq_google_play_billing_v1('worker_commit',u,token,product,lease,receipt||jsonb_build_object('decision','revoked','reason','subscription_not_current','observedAt',clock_timestamp(),'testModeEnabled',false),seal);
 PERFORM public.assert_closed_test(result->>'ok'='true' AND (SELECT status='revoked' FROM google_play_billing.purchases WHERE token_hash=token),'expiry/revocation observation persists with access closed');
 PERFORM public.vq_google_play_fence_order_v1('GPA.closed-renew-6',token,'chargeback');
 PERFORM public.assert_closed_test(google_play_billing.bound_test_receipt_v1(u,token,product) AND NOT google_play_billing.test_entitlement_check_v1(u),'negative history/fences preserve maintenance identity but never access');
 -- Unknown closed test notification is reviewable, never fake-done. The RPC
 -- also rechecks a concurrent admission or a reopened window before isolation.
 PERFORM public.vq_google_play_worker_v1('enqueue',jsonb_build_object('subscription','projects/fixture-project/subscriptions/play-events','id','7001','digest',repeat('a',64),'kind','subscription','eventAt',clock_timestamp(),'envelope',envelope));
 UPDATE google_play_billing.notifications SET received_at=clock_timestamp()-interval '6 minutes' WHERE message_id='7001';
 result:=public.vq_google_play_worker_v1('notification_claim');notification_lease:=(result#>>'{notification,leaseId}')::uuid;
 review:=jsonb_build_object('subscription','projects/fixture-project/subscriptions/play-events','id','7001','leaseId',notification_lease,'observedAt',clock_timestamp(),
  'mode','test','testModeEnabled',false,'accountBinding',binding,'tokenHash',unknown_token,'productId',product);
 result:=public.vq_google_play_worker_v1('notification_review',review||jsonb_build_object('leaseId',gen_random_uuid()));
 PERFORM public.assert_closed_test(result->>'ok'='false','stale notification lease cannot isolate work');
 result:=public.vq_google_play_worker_v1('notification_review',review||jsonb_build_object('mode','production'));
 PERFORM public.assert_closed_test(result->>'ok'='false','production notice cannot be isolated as closed test');
 result:=public.vq_google_play_worker_v1('notification_review',review||jsonb_build_object('tokenHash',token));
 PERFORM public.assert_closed_test(result->>'reason'='notification_review_not_eligible','concurrently durable current receipt must be maintained, not isolated');
 UPDATE google_play_billing.test_access_policy SET enabled=true;
 result:=public.vq_google_play_worker_v1('resolve',review||jsonb_build_object('testModeEnabled',true));
 PERFORM public.assert_closed_test(result->>'ok'='true' AND NOT google_play_billing.maintenance_ready_v1(),'valid test admission does not self-lock on its own old notification');
 result:=public.vq_google_play_worker_v1('notification_review',review||jsonb_build_object('testModeEnabled',true));
 PERFORM public.assert_closed_test(result->>'reason'='notification_review_not_eligible','health failure alone never causes quarantine');
 UPDATE google_play_billing.test_access_policy SET enabled=false;
 SELECT count(*) INTO before_receipt_count FROM google_play_billing.receipt_history;
 result:=public.vq_google_play_worker_v1('notification_review',review);
 PERFORM public.assert_closed_test(result->>'status'='manual_review' AND (SELECT status='manual_review' AND finished_at IS NULL
  AND lease_id IS NULL AND review_evidence->>'reason'='test_intake_closed' FROM google_play_billing.notifications WHERE message_id='7001'),
  'closed unadmitted notification retains explicit review evidence and encrypted original');
 PERFORM public.assert_closed_test((SELECT count(*) FROM google_play_billing.receipt_history)=before_receipt_count
  AND google_play_billing.maintenance_ready_v1(),'quarantine invents no receipt and stops automatic test retry backlog');
 PERFORM public.vq_google_play_worker_v1('enqueue',jsonb_build_object('subscription','projects/fixture-project/subscriptions/play-events','id','7002','digest',repeat('b',64),'kind','subscription','eventAt',clock_timestamp(),'envelope',envelope));
 UPDATE google_play_billing.notifications SET received_at=clock_timestamp()-interval '6 minutes' WHERE message_id='7002';
 PERFORM public.assert_closed_test(NOT google_play_billing.maintenance_ready_v1(),'other unresolved notifications still fail shared health');
 -- Synthetic historical pass: 73 real fixture hours since original provider
 -- completion, not an entitlement extension or a new paid period.
 INSERT INTO google_play_billing.purchases(token_hash,owner_id,product_id,environment,account_binding,order_id,status,period_start,period_end,acknowledged,provider_checked_at,token_envelope,next_check_at)
  VALUES(pass_token,u,'general_pass_3d_google','test',binding,'GPA.closed-pass','verified',original_start,original_end,true,original_start,envelope,clock_timestamp()-interval '1 second');
 INSERT INTO google_play_billing.orders VALUES('GPA.closed-pass',pass_token,u,'test',clock_timestamp());
 INSERT INTO google_play_billing.receipt_history(token_hash,evidence) VALUES(pass_token,jsonb_build_object('decision','verified','productId','general_pass_3d_google','accountBinding',binding,'environment','test','observedAt',original_start));
 UPDATE google_play_billing.release_policy SET test_enabled=false;
 UPDATE google_play_billing.test_accounts SET expires_at=clock_timestamp()-interval '1 second';
 result:=public.vq_google_play_billing_v1('worker_claim',u,pass_token,'general_pass_3d_google',NULL,NULL,seal);lease:=(result->>'leaseId')::uuid;
 PERFORM public.assert_closed_test(lease IS NOT NULL,'expired pass lease works after complete test shutdown');
 receipt:=jsonb_build_object('orderId','GPA.closed-pass','periodStart',original_start,'periodEnd',original_end,
  'environment','test','accountBinding',binding,'consumed',false,'observedAt',clock_timestamp());
 result:=public.vq_google_play_billing_v1('worker_consume_intent',u,pass_token,'general_pass_3d_google',lease,receipt,seal);
 PERFORM public.assert_closed_test(result->>'durablyCommitted'='true','closed test pass stores normal durable consumption intent');
 result:=public.vq_google_play_billing_v1('worker_consume_complete',u,pass_token,'general_pass_3d_google',lease,receipt||jsonb_build_object('consumed',true,'observedAt',clock_timestamp()),seal);
 PERFORM public.assert_closed_test(result->>'consumed'='true' AND result->>'active'='false'
  AND (SELECT period_start=original_start AND period_end=original_end AND next_check_at IS NULL FROM google_play_billing.purchases WHERE token_hash=pass_token),'consumption completes without rewriting original 72-hour period or granting access');
 UPDATE google_play_billing.release_policy SET worker_enabled=false;
 result:=public.vq_google_play_worker_v1('resolve',payload);
 PERFORM public.assert_closed_test(result->>'reason'='reconciliation_not_ready','maintenance still obeys worker kill switch');
 PERFORM public.assert_closed_test((SELECT NOT enabled AND NOT billing_tests_passed AND NOT device_tests_passed AND NOT reconciliation_ready FROM google_play_billing.release_policy),'fixture never needs production approval');
 RAISE NOTICE 'PASS: closed-test exact receipt maintenance, all intake deadlines, owner/environment/placeholder isolation, review lease/races, health and 72h consumption';
END $fixture$;
ROLLBACK;

