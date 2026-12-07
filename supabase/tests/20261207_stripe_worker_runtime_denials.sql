-- ViralQuiz Premium Stage 25: deny-by-default runtime permissions test.
-- Sydney SQL Editor, trusted administrator only, after Stage 24 PASS.
-- Uses SET LOCAL ROLE inside a transaction. The worker remains NOLOGIN.
-- Everything runs under a rollback; there are no customer/answer exports.
-- This checks DENIALS only, not actual pooled login or positive test writes.
BEGIN;

-- Guard against running this in a project with the paid content released.
DO $audit_precheck$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Use the authorized postgres SQL Editor session';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM premium_private.release_control
    WHERE singleton=true AND enabled=false
  ) THEN
    RAISE EXCEPTION 'Paid course release must be OFF';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
    WHERE rolname='vq_stripe_test_worker' AND rolcanlogin=false
  ) THEN
    RAISE EXCEPTION 'TEST worker must remain NOLOGIN';
  END IF;
END;
$audit_precheck$;

SET LOCAL ROLE vq_stripe_test_worker;

DO $runtime_denials$
DECLARE
  test record;
BEGIN
  IF current_user <> 'vq_stripe_test_worker'
     OR session_user <> 'postgres' THEN
    RAISE EXCEPTION 'Role simulation context is not as expected';
  END IF;

  -- Statements may be parsed and authorized, but never return private data.
  -- WHERE false / LIMIT 0 make the read/write checks zero-row operations.
  FOR test IN
    SELECT *
    FROM (VALUES
      ('Read private Stripe customers',
       'SELECT 1 FROM premium_private.stripe_customers LIMIT 0'),
      ('Read private Stripe subscriptions',
       'SELECT 1 FROM premium_private.stripe_subscriptions LIMIT 0'),
      ('Read Stripe webhook receipts',
       'SELECT 1 FROM premium_private.stripe_webhook_receipts LIMIT 0'),
      ('Read paid memberships',
       'SELECT 1 FROM premium_private.memberships LIMIT 0'),
      ('Read private learning progress',
       'SELECT 1 FROM premium_private.learning_progress LIMIT 0'),
      ('Read private premium questions',
       'SELECT 1 FROM premium_private.questions LIMIT 0'),
      ('Read age eligibility',
       'SELECT 1 FROM premium_private.age_eligibility LIMIT 0'),
      ('Read Supabase Auth users',
       'SELECT 1 FROM auth.users LIMIT 0'),
      ('Write private membership',
       'UPDATE premium_private.memberships SET status=status WHERE false'),
      ('Write premium release flag',
       'UPDATE premium_private.release_control SET enabled=enabled WHERE false'),
      ('Write Stripe subscription record',
       'UPDATE premium_private.stripe_subscriptions SET stripe_status=stripe_status WHERE false'),
      ('Invoke generic customer binder',
       'SELECT premium_private.bind_verified_stripe_customer(NULL::uuid,NULL::text,NULL::boolean)'),
      ('Invoke generic snapshot writer',
       'SELECT premium_private.record_verified_subscription_snapshot(NULL::text,NULL::text,NULL::timestamptz,NULL::boolean,NULL::text,NULL::text,NULL::text,NULL::text,NULL::timestamptz,NULL::boolean)')
    ) AS denied(description,statement)
  LOOP
    BEGIN
      EXECUTE test.statement;
      RAISE EXCEPTION 'SECURITY FAIL: % unexpectedly permitted',test.description;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % rejected (42501)',test.description;
    END;
  END LOOP;
END;
$runtime_denials$;

-- Local role switch automatically ends with the transaction.
ROLLBACK;

-- This final statement executes only if all 13 denial tests succeeded.
SELECT
  'PASS: 13 prohibited operations rejected; transaction rolled back' AS result;
