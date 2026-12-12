-- Candidate, not a deployment receipt. Run only after the disposable fixture.
-- Coarse self-declaration for email eligibility; never proof of verified age.
-- Does not change authentication, gameplay, purchases or paid entitlements.
begin;

alter table player_insights.profiles
  add column age_band text,
  add column age_declared_at timestamptz,
  add column age_policy_version text,
  add column marketing_age_paused_at timestamptz,
  add constraint player_age_declaration_shape check (
    (age_band is null and age_declared_at is null and age_policy_version is null)
    or (age_band is not null and age_band in ('13_17','18_or_over')
      and age_declared_at is not null and age_policy_version is not distinct from '2026-12-12'));

-- Record policy suppression separately from a player's own withdrawal.
alter table player_insights.profiles drop constraint profiles_consent_source_check;
alter table player_insights.profiles add constraint profiles_consent_source_check
  check (consent_source is null or consent_source in ('player-preferences','age-policy'));
alter table player_insights.consent_history drop constraint consent_history_consent_source_check;
alter table player_insights.consent_history add constraint consent_history_consent_source_check
  check (consent_source in ('player-preferences','age-policy'));
with paused as (
  update player_insights.profiles set marketing_opt_in=false,
    marketing_updated_at=clock_timestamp(),marketing_age_paused_at=clock_timestamp(),
    consent_source='age-policy'
  where marketing_opt_in
  returning user_id,marketing_updated_at,consent_version
) insert into player_insights.consent_history(user_id,opted_in,recorded_at,consent_version,consent_source)
  select user_id,false,marketing_updated_at,consent_version,'age-policy' from paused;

-- IS NOT DISTINCT FROM is intentional: a NULL age must never satisfy CHECK.
alter table player_insights.profiles add constraint player_marketing_age_guard
  check (not marketing_opt_in or (age_band is not distinct from '18_or_over'
    and age_declared_at is not null and age_policy_version is not distinct from '2026-12-12'));

create or replace function player_insights.profile_json(p_user_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'marketing_opt_in',p.marketing_opt_in,'marketing_updated_at',p.marketing_updated_at,
    'marketing_opt_in_at',p.marketing_opt_in_at,'marketing_withdrawn_at',p.marketing_withdrawn_at,
    'marketing_age_paused_at',p.marketing_age_paused_at,
    'consent_version',p.consent_version,'consent_source',p.consent_source,
    'age_policy_version','2026-12-12','age_band',p.age_band,'age_declared_at',p.age_declared_at,
    'marketing_eligible',p.age_band is not distinct from '18_or_over',
    'preferred_categories',p.preferred_categories,'preferred_difficulty',p.preferred_difficulty,
    'preferred_session_minutes',p.preferred_session_minutes,'survey_updated_at',p.survey_updated_at)
  from player_insights.profiles p where p.user_id = p_user_id;
$$;

-- Preserve the reviewed analytics implementation and its rate/ownership guards.
-- Existing Edge versions still call the same public signature. The base helper
-- is private, so an old caller cannot bypass the new marketing constraint.
alter function public.vq_player_analytics_gateway_v1(uuid,text,jsonb) set schema player_insights;
alter function player_insights.vq_player_analytics_gateway_v1(uuid,text,jsonb) rename to analytics_base_v1;
revoke all on function player_insights.analytics_base_v1(uuid,text,jsonb) from public,anon,authenticated,service_role;

create function public.vq_player_analytics_gateway_v1(p_user_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_profile player_insights.profiles%rowtype;
  v_result jsonb;
  v_age text;
  v_now timestamptz := clock_timestamp();
begin
  if p_user_id is null or p_action is null or p_action not in
    ('profile_get','profile_update','age_update','event_batch','admin_dashboard')
    or jsonb_typeof(p_payload) is distinct from 'object' then
    return jsonb_build_object('ok',false,'error','invalid_request');
  end if;
  if not exists(select 1 from auth.users u where u.id=p_user_id and u.email_confirmed_at is not null) then
    return jsonb_build_object('ok',false,'error','verified_email_required');
  end if;
  if p_action='age_update' then
    if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('age_band','age_policy_version'))
      or p_payload->>'age_band' is null or p_payload->>'age_band' not in ('13_17','18_or_over')
      or jsonb_typeof(p_payload->'age_band') is distinct from 'string'
      or p_payload->>'age_policy_version' is distinct from '2026-12-12' then
      return jsonb_build_object('ok',false,'error','invalid_request');
    end if;
    -- Creates/locks only this verified profile and counts exactly one request.
    v_result := player_insights.analytics_base_v1(p_user_id,'profile_get','{}');
    if v_result->>'ok' is distinct from 'true' then return v_result; end if;
    select * into v_profile from player_insights.profiles where user_id=p_user_id for update;
    v_age := p_payload->>'age_band';
    if v_age is distinct from v_profile.age_band then
      if v_profile.marketing_opt_in and v_age<>'18_or_over' then
        insert into player_insights.consent_history(user_id,opted_in,recorded_at,consent_version,consent_source)
          values(p_user_id,false,v_now,'2026-12-10','age-policy');
      end if;
      update player_insights.profiles set age_band=v_age,age_declared_at=v_now,age_policy_version='2026-12-12',
        marketing_opt_in=case when v_age='18_or_over' then marketing_opt_in else false end,
        marketing_updated_at=case when marketing_opt_in and v_age<>'18_or_over' then v_now else marketing_updated_at end,
        marketing_age_paused_at=case when marketing_opt_in and v_age<>'18_or_over' then v_now else marketing_age_paused_at end,
        consent_source=case when marketing_opt_in and v_age<>'18_or_over' then 'age-policy' else consent_source end
      where user_id=p_user_id;
    end if;
    -- Becoming eligible does not restore old consent or subscribe the account.
    return jsonb_build_object('ok',true,'profile',player_insights.profile_json(p_user_id));
  end if;
  if p_action='profile_update' and p_payload->'marketing_opt_in'='true'::jsonb then
    -- Serialize with both age updates and original preference requests.
    perform pg_advisory_xact_lock(hashtextextended('vq-player:'||p_user_id::text,0));
    select * into v_profile from player_insights.profiles where user_id=p_user_id for update;
    if v_profile.age_band is distinct from '18_or_over' then
      return jsonb_build_object('ok',false,'error','marketing_age_required');
    end if;
  end if;
  return player_insights.analytics_base_v1(p_user_id,p_action,p_payload);
end;
$$;

revoke all on function public.vq_player_analytics_gateway_v1(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.vq_player_analytics_gateway_v1(uuid,text,jsonb) to service_role;
revoke all on function player_insights.profile_json(uuid) from public,anon,authenticated,service_role;
comment on function public.vq_player_analytics_gateway_v1(uuid,text,jsonb) is
  'Verified-account analytics and coarse self-declared age. Marketing requires age 18 or over plus separate current opt-in. No verified-age, authentication, billing or entitlement authority.';

commit;
