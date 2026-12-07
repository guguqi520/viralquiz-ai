-- ViralQuiz Premium Stage 26: ACTUAL restricted worker connection test.
-- Run with psql ONLY, authenticated directly as vq_stripe_test_worker,
-- not as postgres in Supabase SQL Editor and not via SET ROLE.
-- No Customer creation, no payments, no grants, no private records returned.
-- BEGIN/ROLLBACK ensure this connection test leaves no changes.
\set ON_ERROR_STOP on
BEGIN;

-- Fail before any test unless the actual DB login uses the intended role.
DO $vq_session$
BEGIN
 IF session_user <> 'vq_stripe_test_worker' OR
    current_user <> 'vq_stripe_test_worker' THEN
   RAISE EXCEPTION 'Must connect as the restricted TEST worker; no SET ROLE';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles
                WHERE rolname='vq_stripe_test_worker'
                  AND rolcanlogin=true AND rolsuper=false
                  AND rolcreatedb=false AND rolcreaterole=false) THEN
   RAISE EXCEPTION 'Restricted TEST worker login flags invalid';
 END IF;
END;
$vq_session$;

-- This is the only intentionally allowed, no-data server readiness RPC.
DO $vq_ready$
BEGIN
 IF premium_private.test_worker_readiness() IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'Restricted worker readiness did not pass';
 END IF;
END;
$vq_ready$;

DO $vq_denials$
DECLARE
 test record;
 passed integer := 0;
BEGIN
 FOR test IN
 SELECT * FROM (VALUES
   ('Private Stripe customers', 'SELECT 1 FROM premium_private.stripe_customers LIMIT 0'),
   ('Private Stripe subscriptions', 'SELECT 1 FROM premium_private.stripe_subscriptions LIMIT 0'),
   ('Private Stripe webhook receipts', 'SELECT 1 FROM premium_private.stripe_webhook_receipts LIMIT 0'),
   ('Private member entitlements', 'SELECT 1 FROM premium_private.memberships LIMIT 0'),
   ('Private progress', 'SELECT 1 FROM premium_private.learning_progress LIMIT 0'),
   ('Private questions', 'SELECT 1 FROM premium_private.questions LIMIT 0'),
   ('Private age eligibility', 'SELECT 1 FROM premium_private.age_eligibility LIMIT 0'),
   ('Auth users', 'SELECT 1 FROM auth.users LIMIT 0'),
   ('Membership updates', 'UPDATE premium_private.memberships SET status=status WHERE false'),
   ('Premium release updates', 'UPDATE premium_private.release_control SET enabled=enabled WHERE false'),
   ('Stripe subscription updates', 'UPDATE premium_private.stripe_subscriptions SET stripe_status=stripe_status WHERE false'),
   ('Generic customer binder', 'SELECT premium_private.bind_verified_stripe_customer(NULL::uuid,NULL::text,NULL::boolean)'),
   ('Generic snapshot writer', 'SELECT premium_private.record_verified_subscription_snapshot(NULL::text,NULL::text,NULL::timestamptz,NULL::boolean,NULL::text,NULL::text,NULL::text,NULL::text,NULL::timestamptz,NULL::boolean)')
 ) AS probes(description,statement)
 LOOP
   BEGIN
     EXECUTE test.statement;
     RAISE EXCEPTION 'SECURITY FAIL: % unexpectedly allowed',test.description;
   EXCEPTION WHEN insufficient_privilege THEN
     passed := passed+1;
     RAISE NOTICE 'PASS: % denied',test.description;
   END;
 END LOOP;
 IF passed <> 13 THEN
   RAISE EXCEPTION 'SECURITY FAIL: expected 13 denials; obtained %', passed;
 END IF;
END;
$vq_denials$;

ROLLBACK;
SELECT 'PASS: worker connected, 13 denied operations, changes rolled back' AS result;
