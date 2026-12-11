-- Authenticated intake and manual fulfillment only. No auth/data erasure or mail.
-- A queued receipt is not proof that an account has been deleted.
begin;
create schema if not exists account_deletion;
revoke all on schema account_deletion from public, anon, authenticated, service_role;
alter default privileges in schema account_deletion revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema account_deletion revoke all on functions from public, anon, authenticated, service_role;
alter default privileges in schema account_deletion revoke all on sequences from public, anon, authenticated, service_role;

create table account_deletion.requests (
  id uuid primary key default gen_random_uuid(),
  -- SET NULL retains a minimal completion receipt after an operator deletes Auth.
  user_id uuid references auth.users(id) on delete set null,
  locale text not null check(locale in ('en','zh-CN','es','pt-BR','ja','de','fr')),
  confirmation_version text not null check(confirmation_version='2026-12-11'),
  status text not null default 'requested' check(status in ('requested','processing','completed','cancelled')),
  requested_at timestamptz not null default clock_timestamp(),
  target_by timestamptz not null default (clock_timestamp()+interval '30 days'),
  updated_at timestamptz not null default clock_timestamp(),
  closed_at timestamptz,
  cleanup_confirmed boolean not null default false,
  notification_confirmed boolean not null default false,
  check(target_by > requested_at),
  check((status in ('completed','cancelled'))=(closed_at is not null)),
  check(status<>'completed' or (user_id is null and cleanup_confirmed and notification_confirmed))
);
create unique index account_deletion_one_open_user on account_deletion.requests(user_id)
  where status in ('requested','processing');
create index account_deletion_user_requested on account_deletion.requests(user_id,requested_at desc);
create index account_deletion_queue on account_deletion.requests(target_by,id)
  where status in ('requested','processing');
create index account_deletion_terminal on account_deletion.requests(closed_at)
  where closed_at is not null;

create table account_deletion.events (
  id bigint generated always as identity primary key,
  request_id uuid not null references account_deletion.requests(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  event text not null check(event in ('requested','processing','completed','cancelled')),
  created_at timestamptz not null default clock_timestamp()
);
create index account_deletion_event_request on account_deletion.events(request_id,created_at);
create table account_deletion.rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_at timestamptz not null,
  calls integer not null check(calls between 0 and 60)
);
alter table account_deletion.requests enable row level security;
alter table account_deletion.requests force row level security;
alter table account_deletion.events enable row level security;
alter table account_deletion.events force row level security;
alter table account_deletion.rate_limits enable row level security;
alter table account_deletion.rate_limits force row level security;
revoke all on all tables in schema account_deletion from public, anon, authenticated, service_role;
revoke all on all sequences in schema account_deletion from public, anon, authenticated, service_role;

create function account_deletion.receipt(p_request account_deletion.requests)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('request_id',p_request.id,'status',p_request.status,
  'requested_at',p_request.requested_at,'target_by',p_request.target_by,
  'updated_at',p_request.updated_at,'closed_at',p_request.closed_at,'locale',p_request.locale);
$$;

create function public.vq_account_deletion_gateway_v1(p_user_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_now timestamptz:=clock_timestamp();
 v_admin boolean:=false;
 v_request account_deletion.requests%rowtype;
 v_rate account_deletion.rate_limits%rowtype;
 v_id uuid;
 v_items jsonb;
 v_limit integer;
 v_offset integer;
begin
 if p_user_id is null or p_action is null or p_action not in ('status','submit','cancel','admin_queue','admin_start','admin_complete')
  or p_payload is null or jsonb_typeof(p_payload)<>'object' then
  return jsonb_build_object('ok',false,'error','invalid_request');
 end if;
 if not exists(select 1 from auth.users u where u.id=p_user_id and u.role='authenticated'
  and u.email_confirmed_at is not null and u.is_anonymous is false
  and (u.banned_until is null or u.banned_until<=v_now) and u.deleted_at is null) then
  return jsonb_build_object('ok',false,'error','verified_email_required');
 end if;
 select coalesce(u.raw_app_meta_data @> '{"premium_editor":true}'::jsonb,false) into v_admin
  from auth.users u where u.id=p_user_id;
 if p_action like 'admin_%' and not v_admin then
  return jsonb_build_object('ok',false,'error','admin_required');
 end if;
 perform pg_advisory_xact_lock(hashtextextended('vq-deletion:'||p_user_id::text,0));
 insert into account_deletion.rate_limits(user_id,window_at,calls) values(p_user_id,v_now,0)
  on conflict(user_id) do nothing;
 select * into v_rate from account_deletion.rate_limits where user_id=p_user_id for update;
 if v_rate.window_at<v_now-interval '5 minutes' then
  update account_deletion.rate_limits set window_at=v_now,calls=1 where user_id=p_user_id;
 elsif v_rate.calls>=60 then
  return jsonb_build_object('ok',false,'error','rate_limited');
 else
  update account_deletion.rate_limits set calls=calls+1 where user_id=p_user_id;
 end if;
 -- Bounded, activity-triggered cleanup; no promise of a nightly cleanup job.
 with expired as (select id from account_deletion.requests where closed_at<v_now-interval '90 days'
  order by closed_at limit 50 for update skip locked)
 delete from account_deletion.requests r using expired e where r.id=e.id;

 if p_action='status' then
  if p_payload<>'{}'::jsonb then return jsonb_build_object('ok',false,'error','invalid_request'); end if;
  select * into v_request from account_deletion.requests where user_id=p_user_id order by requested_at desc,id desc limit 1;
  return jsonb_build_object('ok',true,'request',case when v_request.id is null then null else account_deletion.receipt(v_request) end,
   'can_manage_requests',v_admin,'processing_target_days',30);
 end if;
 if p_action='submit' then
  if p_payload->'confirmed' is distinct from 'true'::jsonb or p_payload->>'confirmation_version' is distinct from '2026-12-11'
   or p_payload->>'locale' is null or p_payload->>'locale' not in ('en','zh-CN','es','pt-BR','ja','de','fr')
   or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('confirmed','confirmation_version','locale')) then
   return jsonb_build_object('ok',false,'error','confirmation_required');
  end if;
  select * into v_request from account_deletion.requests where user_id=p_user_id and status in ('requested','processing') for update;
  if v_request.id is null then
   if (select count(*) from account_deletion.requests where user_id=p_user_id and requested_at>v_now-interval '1 day')>=3 then
    return jsonb_build_object('ok',false,'error','rate_limited');
   end if;
   insert into account_deletion.requests(user_id,locale,confirmation_version,requested_at,target_by,updated_at)
    values(p_user_id,p_payload->>'locale','2026-12-11',v_now,v_now+interval '30 days',v_now) returning * into v_request;
   insert into account_deletion.events(request_id,actor_user_id,event) values(v_request.id,p_user_id,'requested');
  end if;
  return jsonb_build_object('ok',true,'request',account_deletion.receipt(v_request));
 end if;
 if p_action='admin_queue' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('limit','offset')) then
   return jsonb_build_object('ok',false,'error','invalid_request');
  end if;
  v_limit:=coalesce((p_payload->>'limit')::integer,20);v_offset:=coalesce((p_payload->>'offset')::integer,0);
  if v_limit not between 1 and 20 or v_offset not between 0 and 10000 then return jsonb_build_object('ok',false,'error','invalid_request'); end if;
  select coalesce(jsonb_agg(account_deletion.receipt(q)||jsonb_build_object('user_id',q.user_id) order by q.target_by,q.id),'[]'::jsonb) into v_items
   from (select r.* from account_deletion.requests r where status in ('requested','processing') order by target_by,id limit v_limit offset v_offset) q;
  return jsonb_build_object('ok',true,'requests',v_items,'offset',v_offset,'limit',v_limit,
   'total',(select count(*) from account_deletion.requests where status in ('requested','processing')));
 end if;
 if p_payload->>'request_id' is null or p_payload->>'request_id' !~* '^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$'
  or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('request_id','cleanup_confirmed','notification_confirmed'))
  or (p_action<>'admin_complete' and (p_payload?'cleanup_confirmed' or p_payload?'notification_confirmed')) then
  return jsonb_build_object('ok',false,'error','invalid_request');
 end if;
 v_id:=(p_payload->>'request_id')::uuid;
 select * into v_request from account_deletion.requests where id=v_id and (v_admin and p_action like 'admin_%' or user_id=p_user_id) for update;
 if v_request.id is null then return jsonb_build_object('ok',false,'error','request_not_found'); end if;
 if p_action='cancel' then
  if v_request.status<>'requested' then return jsonb_build_object('ok',false,'error','request_closed'); end if;
  update account_deletion.requests set status='cancelled',closed_at=v_now,updated_at=v_now where id=v_id returning * into v_request;
 elsif p_action='admin_start' then
  if v_request.status not in ('requested','processing') then return jsonb_build_object('ok',false,'error','request_closed'); end if;
  if v_request.status='processing' then return jsonb_build_object('ok',true,'request',account_deletion.receipt(v_request)); end if;
  update account_deletion.requests set status='processing',updated_at=v_now where id=v_id returning * into v_request;
 elsif p_action='admin_complete' then
  if v_request.status<>'processing' then return jsonb_build_object('ok',false,'error','request_closed'); end if;
  if v_request.user_id is not null then return jsonb_build_object('ok',false,'error','account_still_exists'); end if;
  if p_payload->'cleanup_confirmed' is distinct from 'true'::jsonb or p_payload->'notification_confirmed' is distinct from 'true'::jsonb then
   return jsonb_build_object('ok',false,'error','completion_confirmation_required');
  end if;
  update account_deletion.requests set status='completed',closed_at=v_now,updated_at=v_now,
   cleanup_confirmed=true,notification_confirmed=true where id=v_id returning * into v_request;
 end if;
 insert into account_deletion.events(request_id,actor_user_id,event) values(v_request.id,p_user_id,v_request.status);
 return jsonb_build_object('ok',true,'request',account_deletion.receipt(v_request));
exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then
 return jsonb_build_object('ok',false,'error','invalid_request');
end;
$$;
revoke all on all functions in schema account_deletion from public, anon, authenticated, service_role;
revoke all on function public.vq_account_deletion_gateway_v1(uuid,text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.vq_account_deletion_gateway_v1(uuid,text,jsonb) to service_role;
comment on function public.vq_account_deletion_gateway_v1(uuid,text,jsonb) is
 'Server-only normal verified-auth request intake and restricted manual fulfillment. Does not delete Auth/data or send messages. Completion requires Auth row absent plus cleanup and notification attestation.';
commit;
