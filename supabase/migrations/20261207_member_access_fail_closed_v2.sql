-- ViralQuiz Premium fast-track: fail-closed member access status v2.
-- Install only in the existing Sydney project after verifying schema.
-- IMPORTANT: does NOT release a course, set memberships, or grant entitlements.
-- Existing RPC was informational but omitted the global release switch.
-- This patch ensures even its preview answer cannot imply access when OFF.
BEGIN;
DO $guard$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Trusted database owner required';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM premium_private.release_control
    WHERE singleton=true AND enabled=false
  ) THEN
    RAISE EXCEPTION 'Course release must be OFF for this migration';
  END IF;
END;
$guard$;

CREATE OR REPLACE FUNCTION public.member_access_status()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path=''
AS $fn$
DECLARE
  caller_id uuid := auth.uid();
  member_status text := 'inactive';
  member_expires timestamptz;
  age_ok boolean := false;
  age_expires timestamptz;
  billing_ok boolean := false;
  release_enabled boolean := false;
  trusted_test_subscription_active boolean := false;
BEGIN
  IF caller_id IS NULL OR auth.role() IS DISTINCT FROM 'authenticated' THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000';
  END IF;

  SELECT m.status, m.expires_at
    INTO member_status, member_expires
  FROM premium_private.memberships m
  WHERE m.user_id=caller_id;

  SELECT a.verified_adult IS TRUE, a.expires_at
    INTO age_ok, age_expires
  FROM premium_private.age_eligibility a
  WHERE a.user_id=caller_id;

  SELECT rc.enabled INTO release_enabled
  FROM premium_private.release_control rc
  WHERE rc.singleton=true;

  age_ok:=coalesce(age_ok,false)
    AND age_expires IS NOT NULL AND age_expires>now();
  billing_ok:=coalesce(member_status,'inactive')='active'
    AND member_expires IS NOT NULL AND member_expires>now();

  -- This is an informational Stripe-only TEST record, never a payment
  -- entitlement. It cannot, by itself, unlock a private course.
  SELECT EXISTS (
    SELECT 1
    FROM premium_private.stripe_subscriptions s
    JOIN premium_private.stripe_customers c
      ON c.user_id=s.user_id
     AND c.stripe_customer_id=s.stripe_customer_id
     AND c.livemode=s.livemode
    WHERE s.user_id=caller_id AND s.livemode=false
      AND s.stripe_status='active'
      AND s.current_period_end>now()
  ) INTO trusted_test_subscription_active;

  -- FAIL CLOSED while release is disabled. Even if release later becomes
  -- true, this preview does not authorize access: a future independently
  -- verified live entitlement + policy gateway must be implemented.
  RETURN pg_catalog.jsonb_build_object(
    'membership_status', coalesce(member_status,'inactive'),
    'membership_expires_at',member_expires,
    'paid_membership_active',billing_ok,
    'adult_age_verified',age_ok,
    'test_subscription_active',trusted_test_subscription_active,
    'course_release_enabled',coalesce(release_enabled,false),
    'premium_access_allowed',false,
    'entitlement_automation_ready',false
  );
END;
$fn$;
REVOKE ALL ON FUNCTION public.member_access_status()
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.member_access_status()
  TO authenticated;
COMMIT;

SELECT
  (SELECT enabled FROM premium_private.release_control
   WHERE singleton=true) AS course_release_enabled,
  pg_catalog.has_function_privilege(
    'authenticated','public.member_access_status()','EXECUTE')
    AS authenticated_can_execute,
  pg_catalog.has_function_privilege(
    'anon','public.member_access_status()','EXECUTE')
    AS anonymous_can_execute;
-- Expect false, true, false.
