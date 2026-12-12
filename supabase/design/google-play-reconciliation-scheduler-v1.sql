-- REVIEWABLE DELTA. This file is not a deployment or activation record.
-- SUPERSEDED on the current managed project by the Cloud Scheduler OIDC path.
-- Its private-extension prerequisite cannot be satisfied; no job was installed.
-- Prerequisites: reviewed pg_cron and pg_net installations, existing Supabase
-- Vault, and the installed disabled Google Play billing foundation.
-- No extension, credential, catalog, account or entitlement is created here.
BEGIN;

DO $guard$
DECLARE actual text; api_role text;
BEGIN
 IF current_user<>'postgres' THEN
  RAISE EXCEPTION 'Install the private reconciliation job as postgres';
 END IF;
 IF to_regclass('cron.job') IS NULL
  OR to_regprocedure('cron.schedule(text,text,text)') IS NULL
  OR to_regprocedure('cron.alter_job(bigint,text,text,text,text,boolean)') IS NULL
  OR to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NULL
  OR to_regclass('vault.decrypted_secrets') IS NULL THEN
  RAISE EXCEPTION 'Install and review pg_cron, pg_net and Vault before this delta';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM google_play_billing.release_policy
  WHERE singleton AND NOT enabled AND NOT test_enabled AND NOT worker_enabled) THEN
  RAISE EXCEPTION 'Install the scheduler only while all native release switches are off';
 END IF;
 IF EXISTS(SELECT 1 FROM cron.job WHERE jobname='viralquiz-google-play-reconcile') THEN
  RAISE EXCEPTION 'Reconciliation job already exists; review it instead of replacing it';
 END IF;
 FOREACH api_role IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF has_schema_privilege(api_role,'net','USAGE,CREATE') OR has_schema_privilege(api_role,'cron','USAGE,CREATE')
   OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname IN ('net','cron') AND c.relkind IN ('r','p','v','m','f')
     AND has_table_privilege(api_role,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
   OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname IN ('net','cron') AND has_function_privilege(api_role,p.oid,'EXECUTE')) THEN
   RAISE EXCEPTION 'Review scheduler extension ACLs before installing the private job';
  END IF;
 END LOOP;
 SELECT encode(extensions.digest(convert_to(prosrc,'UTF8'),'sha256'),'hex') INTO actual
 FROM pg_proc WHERE oid='public.vq_google_play_worker_v1(text,jsonb)'::regprocedure;
 IF actual IS DISTINCT FROM '84339f340f03d2b8c9db4289a3dc5637bf756f653c29d9aaa2772d6a8f678895' THEN
  RAISE EXCEPTION 'Native worker changed; review this scheduler before applying';
 END IF;
 SELECT encode(extensions.digest(convert_to(prosrc,'UTF8'),'sha256'),'hex') INTO actual
 FROM pg_proc WHERE oid='google_play_billing.catalog_ready_v1()'::regprocedure;
 IF actual IS DISTINCT FROM '1363f3c0ee283431af00b22096ff50e876251af00d08b8863109be3c62c26bbf' THEN
  RAISE EXCEPTION 'Catalog validator changed; review this scheduler before applying';
 END IF;
END $guard$;

CREATE FUNCTION google_play_billing.enqueue_reconciliation_v1()
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE credential_count bigint; service_key text; request_id bigint; api_role text;
BEGIN
 -- An accidental job activation cannot bypass the independent database gate.
 -- Do not require maintenance_ready_v1(): the worker must bootstrap/recover it.
 IF NOT EXISTS(SELECT 1 FROM google_play_billing.release_policy
  WHERE singleton AND worker_enabled) OR NOT google_play_billing.catalog_ready_v1() THEN
  RETURN NULL;
 END IF;

 -- Extension upgrades can restore PUBLIC grants. Refuse to read a credential
 -- or enqueue another request if queue/header or helper access has drifted.
 FOREACH api_role IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF has_table_privilege(api_role,'net.http_request_queue','SELECT')
   OR has_any_column_privilege(api_role,'net.http_request_queue','SELECT')
   OR has_function_privilege(api_role,'google_play_billing.enqueue_reconciliation_v1()','EXECUTE') THEN
   RAISE EXCEPTION 'Google Play reconciliation permissions require review';
  END IF;
 END LOOP;

 BEGIN
  SELECT count(*),min(decrypted_secret) INTO credential_count,service_key
  FROM vault.decrypted_secrets WHERE name='viralquiz_google_play_reconcile_service_key';
 EXCEPTION WHEN OTHERS THEN
  RAISE EXCEPTION 'Google Play reconciliation credential unavailable';
 END;
 IF credential_count<>1 OR service_key IS NULL OR length(service_key)>4096
  OR NOT (service_key ~ '^sb_secret_[A-Za-z0-9_-]{16,255}$'
   OR service_key ~ '^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$') THEN
  RAISE EXCEPTION 'Google Play reconciliation credential unavailable';
 END IF;

 BEGIN
  SELECT net.http_post(
   url:='https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing/reconcile',
   body:='{"action":"run"}'::jsonb,
   params:='{}'::jsonb,
   headers:=jsonb_build_object('Content-Type','application/json',
    'apikey',service_key,'Authorization','Bearer '||service_key),
   timeout_milliseconds:=120000
  ) INTO request_id;
 EXCEPTION WHEN OTHERS THEN
  -- Do not copy an extension error that might include request headers.
  RAISE EXCEPTION 'Google Play reconciliation enqueue failed';
 END;
 RETURN request_id;
END $fn$;
REVOKE ALL ON FUNCTION google_play_billing.enqueue_reconciliation_v1()
 FROM PUBLIC,anon,authenticated,service_role;

DO $schedule$
DECLARE job_id bigint;
BEGIN
 job_id:=cron.schedule('viralquiz-google-play-reconcile','* * * * *',
  'SELECT google_play_billing.enqueue_reconciliation_v1();');
 PERFORM cron.alter_job(job_id,active:=false);
 IF NOT EXISTS(SELECT 1 FROM cron.job WHERE jobid=job_id
  AND jobname='viralquiz-google-play-reconcile' AND schedule='* * * * *'
  AND command='SELECT google_play_billing.enqueue_reconciliation_v1();'
  AND username='postgres' AND active IS FALSE) THEN
  RAISE EXCEPTION 'Reconciliation job did not remain inactive';
 END IF;
END $schedule$;

COMMIT;
