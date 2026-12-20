-- One approved round at a time. No writes to accounts, billing or the daily catalogue.
-- Private story content is provisioned independently of the app and public site.
create schema twist_arcade;
revoke all on schema twist_arcade from public,anon,authenticated,service_role;
grant usage on schema twist_arcade to authenticated;
create table twist_arcade.story_v1 (
 key text primary key check (key in ('shade','pane')),
 item jsonb not null check ((
   item->>'id'=key and jsonb_typeof(item->'lines')='array'
   and jsonb_array_length(item->'lines')=8
 ) is true)
);
alter table twist_arcade.story_v1 enable row level security;
revoke all on twist_arcade.story_v1 from public,anon,authenticated,service_role;

-- No caller-supplied user IDs, dynamic SQL, or user-editable entitlement claims.
create function twist_arcade.issue_v1(p_game text,p_previous text default null) returns jsonb
language plpgsql volatile security definer set search_path=pg_catalog
as $body$
declare
 uid uuid := auth.uid();
 n integer;
 extra jsonb := null;
begin
 if uid is null or p_game is null or p_game not in
 ('rotate','spot','route','mirror','dots','coffee','fish','cards','bell','film') then
   return jsonb_build_object('ok',false,'reason','invalid');
 end if;
 if (select enabled from general_content.release_control where singleton) is distinct from true
    or general_billing.live_general_entitlement_check_v1(uid) is distinct from true then
   return jsonb_build_object('ok',false,'reason','membership');
 end if;
 n := 1+floor(random()*2147483646)::integer;
 if p_game='fish' then
   select item into extra from twist_arcade.story_v1 where key=case when p_previous='shade' then 'pane' when p_previous='pane' then 'shade' when n%2=0 then 'shade' else 'pane' end;
   if extra is null then return jsonb_build_object('ok',false,'reason','missing');end if;
 end if;
 return jsonb_build_object('ok',true,'seed',n,'extra',extra);
end;
$body$;
revoke all on function twist_arcade.issue_v1(text,text) from public,anon,authenticated,service_role;
grant execute on function twist_arcade.issue_v1(text,text) to authenticated;
create function public.vq_twist_round_v1(p_game text,p_previous text default null) returns jsonb
language sql volatile security invoker set search_path=pg_catalog
as $body$ select twist_arcade.issue_v1(p_game,p_previous) $body$;
revoke all on function public.vq_twist_round_v1(text,text) from public,anon,authenticated,service_role;
grant execute on function public.vq_twist_round_v1(text,text) to authenticated;
