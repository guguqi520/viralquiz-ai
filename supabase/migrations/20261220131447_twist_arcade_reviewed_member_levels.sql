-- Premium Arcade: only the selected, reviewed board is returned.
create table twist_arcade.levels_v2(
 game text not null check(game in ('rotate','spot','route','mirror','dots','coffee','fish','cards','bell','film')),
 ordinal smallint not null check(ordinal between 0 and 49),
 seed integer not null check(seed>0),
 story jsonb,
 primary key(game,ordinal),
 unique(game,seed),
 constraint story_format check(
  case when game='fish' then (jsonb_typeof(story->'lines')='array'
   and jsonb_array_length(story->'lines')=8 and length(story->>'id') between 2 and 12) is true
  else story is null end)
);
create unique index distinct_story_ids_v2 on twist_arcade.levels_v2((story->>'id')) where story is not null;
alter table twist_arcade.levels_v2 enable row level security;
revoke all on twist_arcade.levels_v2 from public,anon,authenticated,service_role;
create policy no_direct_access on twist_arcade.levels_v2 as restrictive for all to public using(false) with check(false);
create function twist_arcade.issue_v2(p_game text,p_index integer) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog as $fn$
declare uid uuid:=auth.uid(); selected twist_arcade.levels_v2;
begin
 if uid is null or p_game is null or p_index is null or p_index not between 0 and 49 then
  return jsonb_build_object('ok',false,'reason','invalid');
 end if;
 if (select enabled from general_content.release_control where singleton) is distinct from true
    or general_billing.live_general_entitlement_check_v1(uid) is distinct from true then
  return jsonb_build_object('ok',false,'reason','membership');
 end if;
 if p_game='access' then return jsonb_build_object('ok',true);end if;
 select * into selected from twist_arcade.levels_v2 where game=p_game and ordinal=p_index;
 if not found then return jsonb_build_object('ok',false,'reason','missing');end if;
 return jsonb_build_object('ok',true,'seed',selected.seed,'extra',selected.story);
end;
$fn$;
revoke all on function twist_arcade.issue_v2(text,integer) from public,anon,authenticated,service_role;
grant execute on function twist_arcade.issue_v2(text,integer) to authenticated;
create function public.vq_twist_round_v2(p_game text,p_index integer) returns jsonb
language sql stable security invoker set search_path=pg_catalog
as $fn$ select twist_arcade.issue_v2(p_game,p_index) $fn$;
revoke all on function public.vq_twist_round_v2(text,integer) from public,anon,authenticated,service_role;
grant execute on function public.vq_twist_round_v2(text,integer) to authenticated;
