-- ViralQuiz ordinary Premium: private TEST-only payment records foundation.
-- This migration is additive and DOES NOT activate Stripe or membership access.
-- Explicitly separate from premium_private (legacy, including sensitive content).
create schema if not exists general_billing;
revoke all on schema general_billing from public, anon, authenticated;
create table if not exists general_billing.plan_catalog (
  plan_id text primary key check (plan_id in (
    'general_pass_3d','general_premium_monthly','general_premium_annual')),
  currency text not null default 'AUD' check (currency='AUD'),
  amount_minor integer not null check (amount_minor > 0),
  billing_kind text not null check (billing_kind in ('one_time','recurring')),
  enabled boolean not null default false check (enabled=false),
  grants_adult_access boolean not null default false check (grants_adult_access=false),
  created_at timestamptz not null default now()
);
insert into general_billing.plan_catalog
  (plan_id,currency,amount_minor,billing_kind,enabled,grants_adult_access)
values
  ('general_pass_3d','AUD',299,'one_time',false,false),
  ('general_premium_monthly','AUD',999,'recurring',false,false),
  ('general_premium_annual','AUD',7999,'recurring',false,false)
on conflict (plan_id) do nothing;
create table if not exists general_billing.test_purchase_events (
  id bigint generated always as identity primary key,
  provider text not null check (provider='stripe_test'),
  event_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null references general_billing.plan_catalog(plan_id),
  provider_customer_id text not null,
  provider_purchase_id text not null,
  event_type text not null,
  financial_status text not null check (financial_status in
    ('pending','paid','active','past_due','canceled','expired','refunded','disputed')),
  period_starts_at timestamptz,
  period_ends_at timestamptz,
  verified_at timestamptz not null default now(),
  constraint uq_general_event unique (provider, event_id),
  constraint general_period_order check (period_ends_at is null or
    (period_starts_at is not null and period_ends_at > period_starts_at))
);
create index if not exists idx_general_events_user on general_billing.test_purchase_events(user_id,verified_at desc);
create table if not exists general_billing.release_control (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false check (enabled=false),
  updated_at timestamptz not null default now()
);
insert into general_billing.release_control(singleton,enabled)
values(true,false) on conflict(singleton) do nothing;
alter table general_billing.plan_catalog enable row level security;
alter table general_billing.test_purchase_events enable row level security;
alter table general_billing.release_control enable row level security;
revoke all on all tables in schema general_billing from public,anon,authenticated;
revoke all on all sequences in schema general_billing from public,anon,authenticated;
-- No user-facing RPC, policies, or writer grants. A future authenticated
-- provider-verified worker must be separately reviewed before installing it.
