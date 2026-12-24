-- Preserve v1/v2 authorization, idempotence, rate limits and retention.
-- New v3 endpoint rejects empty feedback and accepts private, bounded JPEGs.
begin;
alter table player_support.tickets add column screenshot_jpeg text, add column diagnostics jsonb;
alter table player_support.tickets add constraint feedback_diagnostics_bound check (diagnostics is null or (jsonb_typeof(diagnostics)='object' and octet_length(diagnostics::text)<=512));
alter table player_support.tickets add constraint feedback_screenshot_bound check (
 screenshot_jpeg is null or (length(screenshot_jpeg) between 32 and 192000 and length(screenshot_jpeg)%4=0 and screenshot_jpeg ~ '^[A-Za-z0-9+/]+={0,2}$' and left(screenshot_jpeg,4)='/9j/'));
create function public.vq_player_feedback_gateway_v3(p_user_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare shot text; image_bytes bytea; r jsonb; existing text; msg text; diag jsonb; old_diag jsonb;
begin
 if auth.uid() is not null then return jsonb_build_object('ok',false,'error','server_only'); end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>220000 then return jsonb_build_object('ok',false,'error','invalid_request'); end if;
 if p_payload ? 'screenshot_jpeg' then
  if p_action is distinct from 'submit' or jsonb_typeof(p_payload->'screenshot_jpeg') is distinct from 'string' then return jsonb_build_object('ok',false,'error','invalid_request'); end if;
  shot:=p_payload->>'screenshot_jpeg';
  if length(shot) not between 32 and 192000 or length(shot)%4<>0 or shot !~ '^[A-Za-z0-9+/]+={0,2}$' or left(shot,4)<>'/9j/' then return jsonb_build_object('ok',false,'error','invalid_screenshot'); end if;
  begin
   image_bytes:=decode(shot,'base64');
   if substring(image_bytes from 1 for 3)<>decode('ffd8ff','hex') or right(encode(image_bytes,'hex'),4)<>'ffd9' then return jsonb_build_object('ok',false,'error','invalid_screenshot'); end if;
  exception when others then return jsonb_build_object('ok',false,'error','invalid_screenshot'); end;
 end if;
 if p_payload ? 'diagnostics' then
  diag:=p_payload->'diagnostics';
  if p_action is distinct from 'submit' or jsonb_typeof(diag) is distinct from 'object' or diag='{}'::jsonb or octet_length(diag::text)>512 then return jsonb_build_object('ok',false,'error','invalid_request'); end if;
  if exists(select 1 from jsonb_each(diag) d where d.key not in ('page','model','os') or jsonb_typeof(d.value) is distinct from 'string' or (d.key='page' and (d.value#>>'{}') !~ '^[a-z0-9-]{1,48}[.]html$') or (d.key<>'page' and (d.value#>>'{}') !~ '^[A-Za-z0-9][A-Za-z0-9 ._()+-]{0,79}$') or player_support.contains_sensitive_information(d.value#>>'{}')) then return jsonb_build_object('ok',false,'error','invalid_request'); end if;
 end if;
 if p_action='submit' then
  msg:=p_payload->>'message';
  if (msg is null or msg ~ '^[[:space:] 　]*$') and not (p_payload ? 'question_snapshot') and shot is null then
   return jsonb_build_object('ok',false,'error','missing_evidence');
  end if;
 end if;
 -- Only the validated Edge Function uses this service-only route. The existing
 -- v2/v1 route validates public question evidence and all original fields.
 r:=public.vq_player_feedback_gateway_v2(p_user_id,p_action,p_payload-'screenshot_jpeg'-'diagnostics');
 if r->>'ok' is distinct from 'true' then return r; end if;
 if p_action='submit' then
  if r->>'duplicate'='true' then
   select screenshot_jpeg,diagnostics into existing,old_diag from player_support.tickets where ticket_reference=r->>'ticket_reference';
   if existing is distinct from shot or old_diag is distinct from diag then return jsonb_build_object('ok',false,'error','request_conflict'); end if;
  elsif shot is not null or diag is not null then
   update player_support.tickets set screenshot_jpeg=shot,diagnostics=diag where ticket_reference=r->>'ticket_reference';
  end if;
 elsif p_action='admin_get' then
  select screenshot_jpeg,diagnostics into existing,old_diag from player_support.tickets where ticket_reference=p_payload->>'ticket_reference';
  if existing is not null then r:=jsonb_set(r,'{ticket,screenshot_jpeg}',to_jsonb(existing)); end if;
  if old_diag is not null then r:=jsonb_set(r,'{ticket,diagnostics}',old_diag); end if;
 end if;
 return r;
end;
$$;
revoke all on function public.vq_player_feedback_gateway_v3(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.vq_player_feedback_gateway_v3(uuid,text,jsonb) to service_role;
commit;
