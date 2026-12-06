-- ViralQuiz AI member access status (no premium answers exposed).
-- Run in Supabase SQL Editor of project viralquiz-premium-au.
-- Tables must already exist in premium_private schema.
--
-- SECURITY: takes no user_id input, checks auth.uid(), and only returns
-- a small access-status summary for the currently authenticated user.
CREATE OR REPLACE FUNCTION public.member_access_status()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  caller_id uuid := auth.uid();
  member_status text := 'inactive';
  member_expires timestamptz;
  age_ok boolean := false;
  age_expires timestamptz;
  billing_ok boolean := false;
BEGIN
  IF caller_id IS NULL OR auth.role() IS DISTINCT FROM 'authenticated' THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '28000';
  END IF;

  SELECT m.status, m.expires_at
    INTO member_status, member_expires
  FROM premium_private.memberships AS m
  WHERE m.user_id = caller_id;

  SELECT (a.verified_adult IS TRUE), a.expires_at
    INTO age_ok, age_expires
  FROM premium_private.age_eligibility AS a
  WHERE a.user_id = caller_id;

  member_status := coalesce(member_status, 'inactive');
  age_ok := coalesce(age_ok, false)
            AND age_expires IS NOT NULL
            AND age_expires > now();
  billing_ok := member_status = 'active'
                AND member_expires IS NOT NULL
                AND member_expires > now();

  RETURN jsonb_build_object(
    'membership_status', member_status,
    'membership_expires_at', member_expires,
    'paid_membership_active', billing_ok,
    'adult_age_verified', age_ok,
    'premium_access_allowed', (billing_ok AND age_ok)
  );
END;
$$;

-- Supabase/Postgres grants EXECUTE to PUBLIC by default on functions;
-- lock it down explicitly, then allow only logged-in members.
REVOKE ALL ON FUNCTION public.member_access_status() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.member_access_status() FROM anon;
GRANT EXECUTE ON FUNCTION public.member_access_status() TO authenticated;

-- Explicitly reject anonymous clients and keep data private.
-- Do not grant any direct SELECT access to premium_private tables.
-- Reminder: premium_access_allowed is an informational check only;
-- future premium question endpoints must repeat the server-side checks.
SELECT 'Member access status RPC ready' AS result;
