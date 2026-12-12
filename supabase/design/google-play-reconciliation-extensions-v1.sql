-- REVIEWABLE PREREQUISITE. Not a deployment record.
-- BLOCKED on the current managed Supabase project: owner-granted pg_net PUBLIC
-- ACLs cannot be revoked by postgres. The attempted installation rolled back.
-- Retained for historical/isolated fixture review; use Cloud Scheduler OIDC.
-- Install only the currently absent, reviewed extension versions and close their
-- default API-role access in the same transaction. No schedule/HTTP/secret is used.
BEGIN;
DO $guard$
BEGIN
 IF current_user<>'postgres' OR current_database()<>'postgres' THEN
  RAISE EXCEPTION 'Review this installation for the current database and owner';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_extension WHERE extname IN ('pg_cron','pg_net'))
  OR EXISTS(SELECT 1 FROM pg_namespace WHERE nspname IN ('cron','net')) THEN
  RAISE EXCEPTION 'Scheduler extensions or schemas already exist; review their use and ACLs instead';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_available_extensions WHERE name='pg_cron' AND default_version='1.6.4')
  OR NOT EXISTS(SELECT 1 FROM pg_available_extensions WHERE name='pg_net' AND default_version='0.20.4') THEN
  RAISE EXCEPTION 'Available extension versions changed; review their SQL and grants first';
 END IF;
 IF current_setting('cron.database_name',true) IS DISTINCT FROM current_database()
  OR current_setting('pg_net.database_name',true) IS DISTINCT FROM current_database() THEN
  RAISE EXCEPTION 'Extension background workers target a different database';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM google_play_billing.release_policy
  WHERE singleton AND NOT enabled AND NOT test_enabled AND NOT worker_enabled) THEN
  RAISE EXCEPTION 'Install prerequisites only while all native release switches are off';
 END IF;
END $guard$;

CREATE EXTENSION pg_cron WITH SCHEMA pg_catalog VERSION '1.6.4';
CREATE EXTENSION pg_net WITH SCHEMA extensions VERSION '0.20.4';

-- pg_net >=0.12 grants PUBLIC table/sequence access. Its request queue contains
-- headers, so remove that access before this installation transaction commits.
-- The platform CREATE EXTENSION hook also grants net USAGE to the three API roles.
REVOKE ALL ON SCHEMA net,cron FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA net,cron FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA net,cron FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA net,cron FROM PUBLIC,anon,authenticated,service_role;

-- Preserve the existing platform administrative boundary. Cron commands use its
-- supported functions; do not restore direct postgres writes to cron.job.
GRANT USAGE ON SCHEMA net,cron TO postgres;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA net,cron TO postgres;
GRANT ALL ON ALL TABLES IN SCHEMA net TO postgres;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA net TO postgres;
GRANT SELECT ON cron.job,cron.job_run_details TO postgres;

DO $verify$
DECLARE api_role text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_extension WHERE extname='pg_cron' AND extversion='1.6.4')
  OR NOT EXISTS(SELECT 1 FROM pg_extension WHERE extname='pg_net' AND extversion='0.20.4') THEN
  RAISE EXCEPTION 'Unexpected installed extension versions';
 END IF;
 FOREACH api_role IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF has_schema_privilege(api_role,'net','USAGE,CREATE') OR has_schema_privilege(api_role,'cron','USAGE,CREATE')
   OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname IN ('net','cron') AND c.relkind IN ('r','p','v','m','f')
     AND has_table_privilege(api_role,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
   OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname IN ('net','cron') AND c.relkind IN ('r','p','v','m','f')
     AND has_any_column_privilege(api_role,c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))
   OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname IN ('net','cron') AND c.relkind='S'
     AND has_sequence_privilege(api_role,c.oid,'USAGE,SELECT,UPDATE'))
   OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname IN ('net','cron') AND has_function_privilege(api_role,p.oid,'EXECUTE')) THEN
   RAISE EXCEPTION 'API role still has scheduler extension access';
  END IF;
 END LOOP;
 IF NOT has_schema_privilege('postgres','net','USAGE') OR NOT has_schema_privilege('postgres','cron','USAGE')
  OR NOT has_table_privilege('postgres','net.http_request_queue','INSERT')
  OR NOT has_function_privilege('postgres','net.http_post(text,jsonb,jsonb,jsonb,integer)','EXECUTE')
  OR NOT has_function_privilege('postgres','cron.schedule(text,text,text)','EXECUTE')
  OR NOT has_function_privilege('postgres','cron.alter_job(bigint,text,text,text,text,boolean)','EXECUTE') THEN
  RAISE EXCEPTION 'Administrative scheduler interfaces are unavailable';
 END IF;
 IF (SELECT relrowsecurity FROM pg_class WHERE oid='cron.job'::regclass) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Expected cron.job row policy is absent';
 END IF;
 IF EXISTS(SELECT 1 FROM cron.job) OR EXISTS(SELECT 1 FROM net.http_request_queue) THEN
  RAISE EXCEPTION 'Fresh extensions unexpectedly contain a job or queued request';
 END IF;
END $verify$;
COMMIT;
