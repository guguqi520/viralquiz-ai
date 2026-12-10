-- ViralQuiz Live subscription self-service: restricted read-only owner lookup.
-- No Checkout, Stripe charge, member grant, release switch or public data API permission.
-- IMPORTANT: cancellation may be needed even if checkout later shuts down.
-- Do not couple existing-subscriber self-service to future-sales release switches.
CREATE OR REPLACE FUNCTION public.vq_general_live_portal_customer_lookup_v1(
 p_user_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_customer text;
BEGIN
 IF p_user_id IS NULL THEN
   RETURN jsonb_build_object('ok',false,'reason','invalid_request');
 END IF;
 SELECT b.stripe_customer_id INTO v_customer
 FROM general_billing.live_customer_bindings b
 WHERE b.user_id=p_user_id
   AND b.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
   AND b.provider_verified IS TRUE
   AND b.stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'
   AND EXISTS (
     SELECT 1
     FROM general_billing.live_checkout_reservations r
     JOIN general_billing.live_membership_periods p
       ON p.user_id=r.user_id
      AND p.stripe_customer_id=r.stripe_customer_id
      AND p.stripe_subscription_id=r.stripe_subscription_id
      AND p.plan_id=r.plan_id
     WHERE r.user_id=b.user_id
       AND r.stripe_customer_id=b.stripe_customer_id
       AND r.stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'
       AND r.stripe_checkout_id ~ '^cs_live_[A-Za-z0-9]+$'
       AND r.adult_access IS FALSE
       AND p.payment_verified IS TRUE
       AND p.adult_access IS FALSE
       AND (
         (r.plan_id='general_premium_monthly'
          AND r.stripe_price_id='price_1Ukjbn6Y3OnFo1tHtILgD77t')
         OR
         (r.plan_id='general_premium_annual'
          AND r.stripe_price_id='price_1Ukjbp6Y3OnFo1tHLn93KS8w')
       )
   )
 LIMIT 1;
 IF NOT FOUND OR v_customer IS NULL THEN
   RETURN jsonb_build_object('ok',false,'reason','verified_subscription_not_found');
 END IF;
 -- The customer ID may be used only by the privileged Edge endpoint after
 -- verifying the authenticated GoTrue principal and independent Live Stripe.
 RETURN jsonb_build_object('ok',true,'customer_id',v_customer);
END
$function$;
REVOKE ALL ON FUNCTION public.vq_general_live_portal_customer_lookup_v1(uuid)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_general_live_portal_customer_lookup_v1(uuid)
 TO service_role;
