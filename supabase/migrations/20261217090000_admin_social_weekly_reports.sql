-- Private aggregate-only social reports. Reviewed migration; do not deploy without approval.
begin;
create table admin_analytics.social_weekly_reports_v1 (
  period_start date not null,
  period_end date primary key,
  summary text not null check (char_length(btrim(summary)) between 1 and 12000),
  coverage text not null check (char_length(btrim(coverage)) between 1 and 4000),
  generated_at timestamptz not null default clock_timestamp(),
  check (period_end = period_start + 6)
);
alter table admin_analytics.social_weekly_reports_v1 enable row level security;
alter table admin_analytics.social_weekly_reports_v1 force row level security;
revoke all on table admin_analytics.social_weekly_reports_v1 from public, anon, authenticated, service_role;

-- The existing Edge verifies the caller with Auth and invokes with service credentials.
-- No browser write/read grants; independently check the current admin flag.
create function public.vq_admin_social_reports_v1(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null or p_user_id is null then
    return jsonb_build_object('ok',false,'error','admin_required');
  end if;
  if not exists (
    select 1 from auth.users u
    where u.id=p_user_id and u.email_confirmed_at is not null
      and u.is_anonymous is false and u.role='authenticated'
      and u.raw_app_meta_data->'analytics_admin'='true'::jsonb
  ) then
    return jsonb_build_object('ok',false,'error','admin_required');
  end if;
  return jsonb_build_object('ok',true,'reports',coalesce((
    select jsonb_agg(to_jsonb(r) order by r.period_end desc)
    from (
      select period_start,period_end,summary,coverage,generated_at
      from admin_analytics.social_weekly_reports_v1
      order by period_end desc limit 26
    ) r
  ),'[]'::jsonb));
end;
$$;
revoke all on function public.vq_admin_social_reports_v1(uuid) from public, anon, authenticated, service_role;
grant execute on function public.vq_admin_social_reports_v1(uuid) to service_role;
commit;
