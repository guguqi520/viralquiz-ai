-- Stage 15: authenticated read-only Stripe shadow billing status for member UI.
-- Run in Sydney Supabase SQL Editor after the private Stripe billing ledger.
-- NEVER treats the shadow record as a purchase, entitlement or age proof.
BEGIN;
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM premium_private.release_control
                WHERE singleton=true AND enabled=false) THEN
  RAISE EXCEPTION 'Premium release must be disabled before installation';
 END IF;
END $$;

CREATE OR REPLACE FUNCTION public.premium_billing_preview_status()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
 caller uuid := auth.uid();
 subscription_count integer := 0;
 customer_linked boolean := false;
 latest_status text := 'not_connected';
 last_update timestamptz;
 release_enabled boolean := false;
BEGIN
 IF caller IS NULL OR auth.role() IS DISTINCT FROM 'authenticated' THEN
  RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000';
 END IF;
 SELECT coalesce(r.enabled,false) INTO release_enabled
   FROM premium_private.release_control r WHERE r.singleton=true;
 -- Fail closed: preview is never an access authorization.
 IF release_enabled IS DISTINCT FROM false THEN
  RAISE EXCEPTION 'Billing preview disabled' USING ERRCODE='42501';
 END IF;
 SELECT EXISTS(SELECT 1 FROM premium_private.stripe_customers c
               WHERE c.user_id=caller) INTO customer_linked;
 SELECT count(*) INTO subscription_count
   FROM premium_private.stripe_subscriptions s WHERE s.user_id=caller;
 SELECT s.stripe_status,s.last_reconciled_at
   INTO latest_status,last_update
   FROM premium_private.stripe_subscriptions s
   WHERE s.user_id=caller
   ORDER BY s.last_reconciled_at DESC, s.stripe_subscription_id
   LIMIT 1;
 latest_status:=coalesce(latest_status,'not_connected');
 RETURN jsonb_build_object(
   'customer_linked',customer_linked,
   'subscription_records',subscription_count,
   'subscription_status',latest_status,
   'last_checked_at',last_update,
   'billing_automated',false,
   'paid_access_granted',false,
   'course_release_enabled',false
 );
END;
$$;
REVOKE ALL ON FUNCTION public.premium_billing_preview_status() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.premium_billing_preview_status() TO authenticated;
-- No SELECT on private tables; the function takes no user ID.
COMMIT;
SELECT 'Read-only billing preview ready; no paid access granted' AS result;
