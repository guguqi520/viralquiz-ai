-- Independent story catalogue. No daily allocations or membership changes.
create schema midnight;
revoke all on schema midnight from public, anon, authenticated, service_role;
grant usage on schema midnight to service_role;
create table midnight.cases_v1 (
  case_id text primary key check (case_id ~ '^mn1-(detective|horror|ghost|escape|twist)-(00[1-9]|0[1-9][0-9]|100)$'),
  payload jsonb not null,
  approved_sha256 text check (approved_sha256 ~ '^[a-f0-9]{64}$'),
  published_at timestamptz,
  constraint released_together check ((approved_sha256 is null) = (published_at is null)),
  constraint valid_case check ((
    jsonb_typeof(payload->'q'->'en'->0)='string'
    and jsonb_typeof(payload->'q'->'zh'->0)='string'
    and jsonb_array_length(payload->'q'->'en'->1)=4
    and jsonb_array_length(payload->'q'->'zh'->1)=4
    and jsonb_array_length(payload->'q'->'en'->2)=case when case_id like 'mn1-twist-%' then 2 else 0 end
    and jsonb_array_length(payload->'q'->'zh'->2)=case when case_id like 'mn1-twist-%' then 2 else 0 end
    and jsonb_typeof(payload->'a'->'k')='number' and payload->'a'->>'k' in ('0','1','2','3')
    and length(payload->'a'->>'en')>0 and length(payload->'a'->>'zh')>0
  ) is true)
);
alter table midnight.cases_v1 enable row level security;
revoke all on midnight.cases_v1 from public, anon, authenticated, service_role;
create unique index midnight_en_once on midnight.cases_v1 ((payload #>> '{q,en,0}'));
create unique index midnight_zh_once on midnight.cases_v1 ((payload #>> '{q,zh,0}'));

-- Identity comes from the authenticated Edge handler. Both reads and answers
-- check live entitlement. Unreviewed or subsequently modified cases stay dark.
create function midnight.case_v1(p_user_id uuid,p_case_id text,p_choice integer)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog
as $$
declare item jsonb;
begin
  if auth.uid() is not null or p_user_id is null or p_case_id is null
     or p_choice is null or p_choice not between -1 and 3 then
    return jsonb_build_object('ok',false,'reason','invalid_request');
  end if;
  if (select enabled from general_content.release_control where singleton) is distinct from true
     or general_billing.live_general_entitlement_check_v1(p_user_id) is distinct from true then
    return jsonb_build_object('ok',false,'reason','entitlement_not_available');
  end if;
  select c.payload into item from midnight.cases_v1 c
    where c.case_id=p_case_id and c.published_at is not null
      and c.approved_sha256=encode(extensions.digest(convert_to(c.case_id||c.payload::text,'UTF8'),'sha256'),'hex');
  if item is null then return jsonb_build_object('ok',false,'reason','case_unavailable'); end if;
  if p_choice=-1 then return jsonb_build_object('ok',true,'q',item->'q'); end if;
  return jsonb_build_object('ok',true,'a',item->'a');
end;
$$;
revoke all on function midnight.case_v1(uuid,text,integer) from public, anon, authenticated;
grant execute on function midnight.case_v1(uuid,text,integer) to service_role;
create function public.vq_midnight_case_v1(p_user_id uuid,p_case_id text,p_choice integer)
returns jsonb language sql stable security invoker set search_path=pg_catalog
as $$ select midnight.case_v1(p_user_id,p_case_id,p_choice) $$;
revoke all on function public.vq_midnight_case_v1(uuid,text,integer) from public, anon, authenticated;
grant execute on function public.vq_midnight_case_v1(uuid,text,integer) to service_role;
