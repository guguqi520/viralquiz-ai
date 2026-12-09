-- Immutable identity binding and durable checkout intent for ordinary Live Premium.
-- No customer is created, no checkout starts, no privileges go to players.
begin;
create table if not exists general_billing.live_customer_bindings (
 user_id uuid primary key references auth.users(id),
 stripe_customer_id text not null unique
   check (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
 stripe_account_id text not null default 'acct_1Ujciy6Y3OnFo1tH'
   check (stripe_account_id = 'acct_1Ujciy6Y3OnFo1tH'),
 provider_verified boolean not null default false
   check (provider_verified = false),
 created_at timestamptz not null default now()
);
create table if not exists general_billing.live_checkout_reservations (
 reservation_id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id),
 plan_id text not null references general_billing.plan_catalog(plan_id),
 stripe_customer_id text not null
   check (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
 stripe_price_id text not null
   check (stripe_price_id ~ '^price_[A-Za-z0-9]+$'),
 stripe_checkout_id text unique
   check (stripe_checkout_id is null or stripe_checkout_id ~ '^cs_live_[A-Za-z0-9]+$'),
 created_at timestamptz not null default now(),
 reservation_state text not null default 'not_launched'
   check (reservation_state='not_launched'),
 customer_charge_authorized boolean not null default false
   check (customer_charge_authorized=false),
 adult_access boolean not null default false check (adult_access=false)
);
alter table general_billing.live_customer_bindings enable row level security;
alter table general_billing.live_checkout_reservations enable row level security;
revoke all on general_billing.live_customer_bindings from public,anon,authenticated;
revoke all on general_billing.live_checkout_reservations from public,anon,authenticated;
do $$begin
  if (select enabled from general_billing.release_control where singleton) is distinct from false
    or (select enabled from general_content.release_control where singleton) is distinct from false
  then raise exception 'Release switches must be disabled during staging';end if;
end$$;
commit;
