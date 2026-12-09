-- Ordinary Premium LIVE billing reconciliation foundation (private, inert).
-- This migration does not initiate checkout, publish content, grant access
-- or enable any existing release control. Apply to Sydney project only.
begin;
create table if not exists general_billing.live_webhook_receipts (
  stripe_event_id text primary key
    check (stripe_event_id ~ '^evt_[A-Za-z0-9]+$'),
  event_type text not null
    check (length(event_type) between 3 and 100),
  provider_object_id text not null
    check (length(provider_object_id) between 6 and 160),
  stripe_created_at timestamptz not null,
  recorded_at timestamptz not null default now(),
  verified_livemode boolean not null check (verified_livemode = true),
  processing_state text not null default 'pending_verification'
    check (processing_state in ('pending_verification','verified','suppressed','rejected')),
  subject_user_id uuid null references auth.users(id),
  adult_access boolean not null default false check (adult_access = false),
  created_by_worker boolean not null default false check (created_by_worker = false)
);
create table if not exists general_billing.live_membership_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  plan_id text not null references general_billing.plan_catalog(plan_id),
  stripe_customer_id text not null check (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  stripe_subscription_id text null check (
      stripe_subscription_id is null or stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
  stripe_invoice_id text null check (
      stripe_invoice_id is null or stripe_invoice_id ~ '^in_[A-Za-z0-9]+$'),
  stripe_checkout_id text null check (
      stripe_checkout_id is null or stripe_checkout_id ~ '^cs_live_[A-Za-z0-9]+$'),
  period_start timestamptz not null,
  period_end timestamptz not null check (period_end > period_start),
  payment_verified boolean not null default false check (payment_verified = false),
  access_eligible boolean not null default false check (access_eligible = false),
  adult_access boolean not null default false check (adult_access = false),
  created_at timestamptz not null default now(),
  check (stripe_invoice_id is not null or stripe_checkout_id is not null)
);
create table if not exists general_billing.live_membership_suppressions (
  stripe_event_id text primary key check (stripe_event_id ~ '^evt_[A-Za-z0-9]+$'),
  user_id uuid null references auth.users(id),
  stripe_subscription_id text null,
  stripe_checkout_id text null,
  suppression_reason text not null check (suppression_reason in
    ('refund','dispute','cancellation','failed_renewal','ownership_mismatch','other')),
  recorded_at timestamptz not null default now(),
  check (stripe_subscription_id is not null or stripe_checkout_id is not null)
);
alter table general_billing.live_webhook_receipts enable row level security;
alter table general_billing.live_membership_periods enable row level security;
alter table general_billing.live_membership_suppressions enable row level security;
revoke all on general_billing.live_webhook_receipts from public,anon,authenticated;
revoke all on general_billing.live_membership_periods from public,anon,authenticated;
revoke all on general_billing.live_membership_suppressions from public,anon,authenticated;
-- Verify no publish or checkout flags are altered.
do $$begin
  if (select enabled from general_billing.release_control where singleton) is distinct from false
   or (select enabled from general_content.release_control where singleton) is distinct from false
  then raise exception 'Release controls must remain disabled'; end if;
end$$;
commit;
