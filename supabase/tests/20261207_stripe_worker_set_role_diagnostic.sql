-- Stage 25 diagnostic: why SET LOCAL ROLE was refused.
-- Read-only, no role grants or privilege changes.
SELECT
  current_user AS executing_role,
  session_user AS session_role,
  pg_catalog.pg_has_role(
    session_user, 'vq_stripe_test_worker', 'SET'
  ) AS may_set_worker_role,
  (SELECT rolcanlogin FROM pg_catalog.pg_roles
   WHERE rolname='vq_stripe_test_worker') AS worker_can_login,
  (SELECT enabled FROM premium_private.release_control
   WHERE singleton=true) AS course_release_enabled;
-- In Supabase SQL Editor it is expected that may_set_worker_role can
-- be FALSE, because postgres is not a real superuser and no role membership
-- was granted. Do not grant membership merely to make a test pass.
-- This diagnostic DOES NOT execute the 13 runtime denial tests.
