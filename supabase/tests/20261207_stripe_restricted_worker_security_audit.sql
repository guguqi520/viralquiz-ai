-- ViralQuiz Premium Stage 24: READ-ONLY Stripe TEST worker permission audit.
-- Run in Sydney Supabase SQL Editor as administrator, after Stage 23.
-- No passwords, role changes, DDL, customer IDs, health data, or payments.
-- All values are booleans or aggregate counts, not private records.

WITH
worker AS (
  SELECT oid, rolcanlogin, rolsuper, rolcreaterole, rolcreatedb,
         rolreplication, rolinherit
  FROM pg_catalog.pg_roles
  WHERE rolname = 'vq_stripe_test_worker'
),
allowed_private_functions AS (
  SELECT x::oid AS oid FROM unnest(ARRAY[
    to_regprocedure('premium_private.test_bind_customer(uuid,text)'),
    to_regprocedure('premium_private.test_record_snapshot(text,text,timestamptz,text,text,text,timestamptz,boolean)'),
    to_regprocedure('premium_private.test_customer_lookup(uuid)'),
    to_regprocedure('premium_private.test_worker_readiness()')
  ]) AS x WHERE x IS NOT NULL
),
private_tables AS (
  SELECT c.oid FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='premium_private' AND c.relkind IN ('r','p','v','m','f')
),
private_routines AS (
  SELECT p.oid, p.prosecdef,
         pg_catalog.pg_get_userbyid(p.proowner) AS owner_name
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='premium_private'
),
unexpected_table_privileges AS (
  SELECT count(*) AS amount FROM private_tables t
  WHERE pg_catalog.has_table_privilege(
    'vq_stripe_test_worker', t.oid,
    'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER'
  )
),
unexpected_function_privileges AS (
  SELECT count(*) AS amount FROM private_routines f
  WHERE pg_catalog.has_function_privilege(
      'vq_stripe_test_worker', f.oid, 'EXECUTE'
    ) AND NOT EXISTS (
      SELECT 1 FROM allowed_private_functions a WHERE a.oid=f.oid
    )
),
wrapper_integrity AS (
  SELECT count(*) FILTER (WHERE p.prosecdef
    AND pg_catalog.pg_get_userbyid(p.proowner)='postgres') AS good,
    count(*) AS total
  FROM pg_catalog.pg_proc p
  WHERE p.oid IN (
    to_regprocedure('premium_private.test_bind_customer(uuid,text)'),
    to_regprocedure('premium_private.test_record_snapshot(text,text,timestamptz,text,text,text,timestamptz,boolean)'),
    to_regprocedure('premium_private.test_customer_lookup(uuid)'),
    to_regprocedure('premium_private.test_worker_readiness()'),
    to_regprocedure('premium_private.bind_verified_stripe_customer(uuid,text,boolean)'),
    to_regprocedure('premium_private.record_verified_subscription_snapshot(text,text,timestamptz,boolean,text,text,text,text,timestamptz,boolean)')
  )
),
role_memberships AS (
  SELECT count(*) AS amount FROM pg_catalog.pg_auth_members m
  JOIN worker w ON m.member=w.oid
),
release_flag AS (
  SELECT enabled FROM premium_private.release_control WHERE singleton=true
)
SELECT
  EXISTS(SELECT 1 FROM worker) AS role_exists,
  coalesce((SELECT NOT rolcanlogin AND NOT rolsuper AND NOT rolcreaterole
     AND NOT rolcreatedb AND NOT rolreplication AND NOT rolinherit
     FROM worker),false) AS restricted_role_flags_ok,
  coalesce(pg_catalog.has_schema_privilege(
    'vq_stripe_test_worker','premium_private','USAGE'),false)
     AS worker_schema_usage,
  (SELECT amount FROM unexpected_table_privileges)
     AS direct_private_table_privileges,
  (SELECT amount FROM unexpected_function_privileges)
     AS unapproved_private_function_execute,
  (SELECT amount FROM role_memberships) AS worker_role_memberships,
  (SELECT good=6 AND total=6 FROM wrapper_integrity)
     AS six_function_owners_and_definers_ok,
  coalesce(pg_catalog.has_function_privilege(
    'vq_stripe_test_worker',
    'premium_private.test_worker_readiness()','EXECUTE'),false)
     AS readiness_callable,
  coalesce(pg_catalog.has_function_privilege(
    'vq_stripe_test_worker',
    'premium_private.bind_verified_stripe_customer(uuid,text,boolean)',
    'EXECUTE'),false) AS generic_binder_callable,
  coalesce(pg_catalog.has_function_privilege(
    'vq_stripe_test_worker',
    'premium_private.record_verified_subscription_snapshot(text,text,timestamptz,boolean,text,text,text,text,timestamptz,boolean)',
    'EXECUTE'),false) AS generic_snapshot_callable,
  coalesce((SELECT enabled FROM release_flag),true) AS course_release_enabled;

-- Expected: true, true, true, 0, 0, 0, true, true, false, false, false.
-- Do not enable LOGIN or set worker credentials if any field differs.
-- Note: metadata privilege checks are NOT a substitute for runtime tests
-- proving server-side authorization and transaction behavior.
