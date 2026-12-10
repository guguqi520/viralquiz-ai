-- Restore a previously reserved Stripe TEST payment link without creating or
-- authorizing a new payment. This is service-role-only and belongs to one user.
create or replace function public.vq_general_test_open_checkout_v1(p_user_id uuid)
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
 select coalesce(
  (
   select jsonb_build_object(
     'ok',true,
     'environment','stripe_test',
     'reservation_state',r.state,
     'checkout_id',r.stripe_session_id,
     'customer_id',b.stripe_customer_id,
     'price_id',r.stripe_price_id,
     'plan_id',r.plan_id,
     'checkout_created',false,
     'production_access_granted',false
   )
   from general_billing.test_checkout_reservations r
   join general_billing.test_customer_bindings b
     on b.user_id=r.user_id
    and b.stripe_account_id=r.stripe_account_id
    and b.livemode=false
   where r.user_id=p_user_id
     and r.stripe_account_id='acct_1Ujciy6Y3OnFo1tH'
     and r.state='recorded'
     and r.plan_id='general_pass_3d'
     and r.stripe_price_id='price_1UkMG96Y3OnFo1tH4LEWPqpE'
     and r.stripe_session_id ~ '^cs_test_[A-Za-z0-9]+$'
   order by r.recorded_at desc nulls last
   limit 1
  ),
  jsonb_build_object(
     'ok',false,
     'environment','stripe_test',
     'reason','no_owned_checkout_reservation',
     'checkout_created',false,
     'production_access_granted',false
  )
 );
$$;
revoke all on function public.vq_general_test_open_checkout_v1(uuid)
  from public, anon, authenticated;
grant execute on function public.vq_general_test_open_checkout_v1(uuid)
  to service_role;
