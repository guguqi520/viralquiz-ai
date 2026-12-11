-- DISPOSABLE PostgreSQL only, after google_play_reviewer_access_fixture.sql.
-- Execute the actual scheduler delta against simulated cron/net/Vault interfaces.
-- No extension worker, network call, real credential or live database is used.
\set ON_ERROR_STOP on
DO $fixture_guard$
BEGIN
 IF current_database()<>'viralquiz_native_billing_fixture'
  OR EXISTS(SELECT 1 FROM pg_extension WHERE extname IN ('supabase_vault','pg_cron','pg_net'))
  OR to_regclass('cron.job') IS NOT NULL OR to_regclass('vault.decrypted_secrets') IS NOT NULL THEN
  RAISE EXCEPTION 'This fixture requires the disposable native-billing test database';
 END IF;
END $fixture_guard$;

CREATE TEMP TABLE scheduler_preserved_functions_before AS
 SELECT p.oid::regprocedure::text AS signature,pg_get_functiondef(p.oid) AS definition,p.proacl::text AS acl
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname IN ('general_billing','google_play_billing')
  OR (n.nspname='public' AND p.proname LIKE 'vq_%');
CREATE TEMP TABLE scheduler_policy_before AS SELECT * FROM google_play_billing.release_policy;
CREATE SCHEMA cron;
CREATE TABLE cron.job(jobid bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 jobname text UNIQUE,schedule text,command text,username text,active boolean NOT NULL DEFAULT true);
CREATE FUNCTION cron.schedule(job_name text,schedule text,command text) RETURNS bigint
 LANGUAGE plpgsql AS $fn$
DECLARE result bigint;
BEGIN
 INSERT INTO cron.job(jobname,schedule,command,username) VALUES(job_name,schedule,command,current_user)
 ON CONFLICT(jobname) DO UPDATE SET schedule=excluded.schedule,command=excluded.command,active=true
 RETURNING jobid INTO result;
 RETURN result;
END $fn$;
CREATE FUNCTION cron.alter_job(job_id bigint,schedule text DEFAULT NULL,command text DEFAULT NULL,
 database text DEFAULT NULL,username text DEFAULT NULL,active boolean DEFAULT NULL)
 RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN
 UPDATE cron.job j SET active=COALESCE(alter_job.active,j.active) WHERE jobid=job_id;
END $fn$;
INSERT INTO cron.job(jobname,schedule,command,username) VALUES('unrelated-existing-job','0 0 * * *','SELECT 1;','postgres');

CREATE SCHEMA net;
CREATE TABLE net.http_request_queue(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 url text,body jsonb,params jsonb,headers jsonb,timeout_milliseconds integer);
CREATE FUNCTION net.http_post(url text,body jsonb DEFAULT '{}'::jsonb,params jsonb DEFAULT '{}'::jsonb,
 headers jsonb DEFAULT '{"Content-Type":"application/json"}'::jsonb,timeout_milliseconds integer DEFAULT 2000)
 RETURNS bigint LANGUAGE plpgsql AS $fn$
DECLARE result bigint;
BEGIN
 IF current_setting('fixture.network_error',true)='true' THEN
  RAISE EXCEPTION 'Simulated provider failure with headers %',headers;
 END IF;
 INSERT INTO net.http_request_queue(url,body,params,headers,timeout_milliseconds)
 VALUES(url,body,params,headers,timeout_milliseconds) RETURNING id INTO result;
 RETURN result;
END $fn$;
CREATE SCHEMA vault;
CREATE TABLE vault.decrypted_secrets(name text,decrypted_secret text);

-- Simulate the prerequisite's reviewed ACL outcome. These stand-ins do not
-- prove the real extension grants; the live installer checks those separately.
REVOKE ALL ON SCHEMA net,cron FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA net,cron FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA net,cron FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA net,cron FROM PUBLIC,anon,authenticated,service_role;

\ir ../design/google-play-reconciliation-scheduler-v1.sql

BEGIN;
CREATE FUNCTION public.assert_scheduler_true(passed boolean,message text) RETURNS void LANGUAGE plpgsql AS $fn$
 BEGIN IF passed IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',message; END IF; END
$fn$;
DO $scheduler_fixture$
DECLARE result bigint; caught boolean; request net.http_request_queue%ROWTYPE; failure text;
 modern_key text:='sb_secret_disposable_scheduler_fixture_only';
 legacy_key text:='eyJfixture.payload.signature';
 fixture_catalog jsonb:='{"monthly":{"productId":"general_premium_monthly_google","basePlanId":"monthly-fixture"},"annual":{"productId":"general_premium_annual_google","basePlanId":"annual-fixture"},"three_day":{"productId":"general_pass_3d_google","purchaseOptionId":"pass-fixture"}}'::jsonb;
BEGIN
 PERFORM public.assert_scheduler_true((SELECT count(*)=1 FROM cron.job
  WHERE jobname='viralquiz-google-play-reconcile' AND schedule='* * * * *'
   AND command='SELECT google_play_billing.enqueue_reconciliation_v1();'
   AND username='postgres' AND active IS FALSE),'new job is inactive with an exact minute schedule and credential-free command');
 PERFORM public.assert_scheduler_true((SELECT active AND command='SELECT 1;' AND schedule='0 0 * * *'
  FROM cron.job WHERE jobname='unrelated-existing-job'),'unrelated scheduler job is untouched');
 PERFORM public.assert_scheduler_true((SELECT to_jsonb(p)=to_jsonb(b)
  FROM google_play_billing.release_policy p CROSS JOIN scheduler_policy_before b),'installation does not change release policy');
 PERFORM public.assert_scheduler_true(NOT EXISTS(SELECT 1 FROM vault.decrypted_secrets)
  AND NOT EXISTS(SELECT 1 FROM net.http_request_queue),'installation neither creates credentials nor queues HTTP');
 PERFORM public.assert_scheduler_true((SELECT r.rolname='postgres' AND p.prosecdef
  AND p.proconfig=ARRAY['search_path=pg_catalog'] FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner
  WHERE p.oid='google_play_billing.enqueue_reconciliation_v1()'::regprocedure),'private helper has the expected owner and fixed search path');
 PERFORM public.assert_scheduler_true(NOT has_function_privilege('anon','google_play_billing.enqueue_reconciliation_v1()','EXECUTE')
  AND NOT has_function_privilege('authenticated','google_play_billing.enqueue_reconciliation_v1()','EXECUTE')
  AND NOT has_function_privilege('service_role','google_play_billing.enqueue_reconciliation_v1()','EXECUTE'),
  'no client or API server role can invoke the owner-only enqueue helper');

 result:=google_play_billing.enqueue_reconciliation_v1();
 PERFORM public.assert_scheduler_true(result IS NULL AND NOT EXISTS(SELECT 1 FROM net.http_request_queue),'closed worker gate skips missing credentials and HTTP');
 UPDATE google_play_billing.release_policy SET worker_enabled=true;
 result:=google_play_billing.enqueue_reconciliation_v1();
 PERFORM public.assert_scheduler_true(result IS NULL AND NOT EXISTS(SELECT 1 FROM net.http_request_queue),'unsealed catalog skips missing credentials and HTTP');
 UPDATE google_play_billing.release_policy SET catalog=fixture_catalog,
  catalog_sha256=encode(extensions.digest(convert_to(fixture_catalog::text,'UTF8'),'sha256'),'hex'),catalog_reviewed_at=statement_timestamp();
 PERFORM public.assert_scheduler_true(google_play_billing.catalog_ready_v1(),'synthetic catalog is ready');
 GRANT SELECT ON net.http_request_queue TO authenticated;
 caught:=false;
 BEGIN
  PERFORM google_play_billing.enqueue_reconciliation_v1();
 EXCEPTION WHEN OTHERS THEN caught:=SQLERRM='Google Play reconciliation permissions require review'; END;
 PERFORM public.assert_scheduler_true(caught AND NOT EXISTS(SELECT 1 FROM net.http_request_queue)
  AND NOT EXISTS(SELECT 1 FROM vault.decrypted_secrets),'queue ACL drift fails before a missing credential is read or HTTP is queued');
 REVOKE SELECT ON net.http_request_queue FROM authenticated;
 GRANT SELECT(headers) ON net.http_request_queue TO anon;
 caught:=false;
 BEGIN
  PERFORM google_play_billing.enqueue_reconciliation_v1();
 EXCEPTION WHEN OTHERS THEN caught:=SQLERRM='Google Play reconciliation permissions require review'; END;
 PERFORM public.assert_scheduler_true(caught AND NOT EXISTS(SELECT 1 FROM net.http_request_queue),'column-only header grants also fail closed');
 REVOKE SELECT(headers) ON net.http_request_queue FROM anon;
 GRANT EXECUTE ON FUNCTION google_play_billing.enqueue_reconciliation_v1() TO service_role;
 caught:=false;
 BEGIN
  PERFORM google_play_billing.enqueue_reconciliation_v1();
 EXCEPTION WHEN OTHERS THEN caught:=SQLERRM='Google Play reconciliation permissions require review'; END;
 PERFORM public.assert_scheduler_true(caught AND NOT EXISTS(SELECT 1 FROM net.http_request_queue),'helper ACL drift also fails before reading credentials');
 REVOKE EXECUTE ON FUNCTION google_play_billing.enqueue_reconciliation_v1() FROM service_role;
 caught:=false;
 BEGIN
  PERFORM google_play_billing.enqueue_reconciliation_v1();
 EXCEPTION WHEN OTHERS THEN caught:=SQLERRM='Google Play reconciliation credential unavailable'; END;
 PERFORM public.assert_scheduler_true(caught AND NOT EXISTS(SELECT 1 FROM net.http_request_queue),'missing Vault credential fails closed without HTTP');

 INSERT INTO vault.decrypted_secrets VALUES('viralquiz_google_play_reconcile_service_key','sb_publishable_fixture');
 caught:=false;
 BEGIN
  PERFORM google_play_billing.enqueue_reconciliation_v1();
 EXCEPTION WHEN OTHERS THEN caught:=SQLERRM='Google Play reconciliation credential unavailable'; END;
 PERFORM public.assert_scheduler_true(caught AND NOT EXISTS(SELECT 1 FROM net.http_request_queue),'public keys cannot authenticate reconciliation');

 UPDATE vault.decrypted_secrets SET decrypted_secret=modern_key;
 INSERT INTO vault.decrypted_secrets SELECT * FROM vault.decrypted_secrets;
 caught:=false;
 BEGIN
  PERFORM google_play_billing.enqueue_reconciliation_v1();
 EXCEPTION WHEN OTHERS THEN caught:=SQLERRM='Google Play reconciliation credential unavailable'; END;
 PERFORM public.assert_scheduler_true(caught AND NOT EXISTS(SELECT 1 FROM net.http_request_queue),'ambiguous credential names fail closed');
 DELETE FROM vault.decrypted_secrets;
 INSERT INTO vault.decrypted_secrets VALUES('viralquiz_google_play_reconcile_service_key',modern_key);
 result:=google_play_billing.enqueue_reconciliation_v1();
 SELECT * INTO STRICT request FROM net.http_request_queue WHERE id=result;
 PERFORM public.assert_scheduler_true(request.url='https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing/reconcile'
  AND request.body='{"action":"run"}'::jsonb AND request.params='{}'::jsonb
  AND request.headers=jsonb_build_object('Content-Type','application/json','apikey',modern_key,'Authorization','Bearer '||modern_key)
  AND request.timeout_milliseconds=120000,'only the fixed authenticated worker request is queued');
 PERFORM public.assert_scheduler_true((SELECT NOT enabled AND NOT test_enabled FROM google_play_billing.release_policy),
  'maintenance enqueue does not open purchases or test access');

 UPDATE vault.decrypted_secrets SET decrypted_secret=legacy_key;
 result:=google_play_billing.enqueue_reconciliation_v1();
 PERFORM public.assert_scheduler_true((SELECT headers->>'apikey'=legacy_key AND headers->>'Authorization'='Bearer '||legacy_key
  FROM net.http_request_queue WHERE id=result),'existing legacy server credentials use the same dual-header contract');
 PERFORM set_config('fixture.network_error','true',true);
 caught:=false;
 BEGIN
  PERFORM google_play_billing.enqueue_reconciliation_v1();
 EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS failure=MESSAGE_TEXT;
  caught:=failure='Google Play reconciliation enqueue failed' AND position(legacy_key IN failure)=0;
 END;
 PERFORM public.assert_scheduler_true(caught AND (SELECT count(*)=2 FROM net.http_request_queue),'extension failures do not expose headers or credential values');
 PERFORM set_config('fixture.network_error','false',true);
 UPDATE google_play_billing.release_policy SET worker_enabled=false;
 result:=google_play_billing.enqueue_reconciliation_v1();
 PERFORM public.assert_scheduler_true(result IS NULL AND (SELECT count(*)=2 FROM net.http_request_queue),'closing the worker gate stops subsequent requests');

 PERFORM public.assert_scheduler_true(NOT EXISTS(
  SELECT 1 FROM scheduler_preserved_functions_before b LEFT JOIN pg_proc p ON p.oid=to_regprocedure(b.signature)
  WHERE p.oid IS NULL OR pg_get_functiondef(p.oid) IS DISTINCT FROM b.definition OR p.proacl::text IS DISTINCT FROM b.acl),
  'all existing Stripe, native, test, reviewer and reader definitions and ACLs remain unchanged');
 RAISE NOTICE 'PASS: inactive minute scheduler, closed-gate no-op, private ACL, fixed dual-header request, Vault ambiguity and sanitized failures';
END $scheduler_fixture$;
ROLLBACK;

-- The one-time real-ID catalog registration is safe with native release gates
-- closed. It must not alter the independent complimentary reviewer policy.
CREATE TEMP TABLE catalog_policy_before AS SELECT to_jsonb(p) AS policy FROM google_play_billing.release_policy p;
CREATE TEMP TABLE catalog_reviewer_before AS SELECT to_jsonb(p) AS policy FROM general_billing.play_review_access_policy p;
\ir ../design/google-play-reviewed-catalog-v1.sql
DO $catalog_fixture$
BEGIN
 IF NOT google_play_billing.catalog_ready_v1()
  OR (SELECT to_jsonb(p)-ARRAY['catalog','catalog_sha256','catalog_reviewed_at'] FROM google_play_billing.release_policy p)
   IS DISTINCT FROM (SELECT policy-ARRAY['catalog','catalog_sha256','catalog_reviewed_at'] FROM catalog_policy_before)
  OR (SELECT to_jsonb(p) FROM general_billing.play_review_access_policy p)
   IS DISTINCT FROM (SELECT policy FROM catalog_reviewer_before)
  OR google_play_billing.test_purchase_ready_v1('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'::uuid)
  OR google_play_billing.entitlement_check_v1('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'::uuid)
  OR EXISTS(SELECT 1 FROM google_play_billing.purchases)
  OR EXISTS(SELECT 1 FROM google_play_billing.test_accounts)
  OR EXISTS(SELECT 1 FROM google_play_billing.test_access_accounts)
  OR EXISTS(SELECT 1 FROM net.http_request_queue)
  OR EXISTS(SELECT 1 FROM cron.job WHERE jobname='viralquiz-google-play-reconcile' AND active) THEN
  RAISE EXCEPTION 'Reviewed catalog registration changed access, job or payment state';
 END IF;
 RAISE NOTICE 'PASS: reviewed catalog sealed, native gates and account/receipt state closed, reviewer policy unchanged';
END $catalog_fixture$;
