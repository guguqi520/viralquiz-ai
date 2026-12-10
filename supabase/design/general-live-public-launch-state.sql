-- Read-only operational verification; returns no user, question or Stripe keys.
SELECT jsonb_build_object(
 'launch',public.vq_live_public_launch_status_v1(),
 'plans',(SELECT jsonb_agg(jsonb_build_object('plan_id',plan_id,'enabled',enabled,
   'amount_minor',amount_minor,'currency',currency,'billing_kind',billing_kind) ORDER BY plan_id)
  FROM general_billing.plan_catalog),
 'counts',jsonb_build_object(
  'pending_attempts',(SELECT count(*) FROM general_billing.live_checkout_attempts_v1 WHERE attempt_state='pending'),
  'reservations',(SELECT count(*) FROM general_billing.live_checkout_reservations),
  'verified_paid_periods',(SELECT count(*) FROM general_billing.live_membership_periods WHERE payment_verified),
  'receipts',(SELECT count(*) FROM general_billing.live_webhook_receipts),
  'suppressions',(SELECT count(*) FROM general_billing.live_membership_suppressions)),
 'private_controls',jsonb_build_object(
  'client_can_change_controls',pg_catalog.has_table_privilege('authenticated','general_billing.public_launch_control_v1','UPDATE'),
  'client_can_reserve',pg_catalog.has_function_privilege('authenticated','public.vq_live_public_checkout_control_v1(uuid,text,text,uuid,text,text)','EXECUTE'),
  'old_grant_callable_by_service',pg_catalog.has_function_privilege('service_role','public.vq_live_fulfill_3day_v2(text,timestamptz,uuid,text,text,timestamptz,text)','EXECUTE'))
) AS public_launch_state;
