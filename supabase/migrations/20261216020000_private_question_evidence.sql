-- Private, optional question-only evidence. Existing v1 contract remains unchanged.
begin;
alter table player_support.tickets add column question_snapshot jsonb;
alter table player_support.tickets add constraint feedback_snapshot_bound check (question_snapshot is null or (jsonb_typeof(question_snapshot)='object' and octet_length(question_snapshot::text)<=12000 and question_id is not null));
create function player_support.valid_question_snapshot(s jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare o jsonb; k text; n integer;
begin
 if s is null or jsonb_typeof(s)<>'object' or octet_length(s::text)>12000 then return false; end if;
 if exists(select 1 from jsonb_object_keys(s) as keys(key) where keys.key not in ('prompt','options','limit_seconds','selected_index','revealed_index')) then return false; end if;
 if jsonb_typeof(s->'prompt') is distinct from 'string' or char_length(s->>'prompt') not between 1 and 1000 or player_support.contains_sensitive_information(s->>'prompt') or (s->>'prompt')~'[A-Za-z0-9_.+%-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}' then return false; end if;
 if jsonb_typeof(s->'options') is distinct from 'array' then return false; end if;
 n:=jsonb_array_length(s->'options');
 if n not between 2 and 16 then return false; end if;
 for o in select value from jsonb_array_elements(s->'options') loop
  if jsonb_typeof(o)<>'string' or char_length(o#>>'{}') not between 1 and 160 or player_support.contains_sensitive_information(o#>>'{}') or (o#>>'{}')~'[A-Za-z0-9_.+%-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}' then return false; end if;
 end loop;
 foreach k in array array['limit_seconds','selected_index','revealed_index'] loop
  if s ? k then
   if jsonb_typeof(s->k)<>'number' or (s->>k)!~'^[0-9]{1,3}$' then return false; end if;
   if k='limit_seconds' and (s->>k)::integer not between 1 and 300 then return false; end if;
   if k<>'limit_seconds' and (s->>k)::integer not between 0 and n-1 then return false; end if;
  end if;
 end loop;
 return true;
end;
$$;
revoke all on function player_support.valid_question_snapshot(jsonb) from public, anon, authenticated, service_role;
create function public.vq_player_feedback_gateway_v2(p_user_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s jsonb; r jsonb; existing jsonb;
begin
 if auth.uid() is not null then return jsonb_build_object('ok',false,'error','server_only'); end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>24576 then return jsonb_build_object('ok',false,'error','invalid_request'); end if;
 if p_payload ? 'question_snapshot' then
  s:=p_payload->'question_snapshot';
  if p_action is distinct from 'submit' or coalesce(p_payload->>'mode','') not in ('free-library','daily-adaptive','logic','trivia','visual','featured','daily','random','ai','aidaily','personality') or coalesce(p_payload->>'topic','') not in ('wrong_answer','unclear_question','broken_question','translation_issue','technical_issue') or not player_support.valid_question_snapshot(s) or nullif(p_payload->>'question_id','') is null then return jsonb_build_object('ok',false,'error','invalid_request'); end if;
 end if;
 -- The existing gateway performs all authorization, validation, rate limiting,
 -- receipt creation and serialization. The wrapper never relaxes these gates.
 r:=public.vq_player_feedback_gateway_v1(p_user_id,p_action,p_payload-'question_snapshot');
 if r->>'ok' is distinct from 'true' then return r; end if;
 if p_action='submit' then
  if r->>'duplicate'='true' then
   select question_snapshot into existing from player_support.tickets where ticket_reference=r->>'ticket_reference';
   if existing is distinct from s then return jsonb_build_object('ok',false,'error','request_conflict'); end if;
  elsif s is not null then
   update player_support.tickets set question_snapshot=s where ticket_reference=r->>'ticket_reference';
  end if;
 elsif p_action='admin_get' then
  select question_snapshot into existing from player_support.tickets where ticket_reference=p_payload->>'ticket_reference';
  if existing is not null then r:=jsonb_set(r,'{ticket,question_snapshot}',existing); end if;
 end if;
 return r;
end;
$$;
revoke all on function public.vq_player_feedback_gateway_v2(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.vq_player_feedback_gateway_v2(uuid,text,jsonb) to service_role;
commit;
