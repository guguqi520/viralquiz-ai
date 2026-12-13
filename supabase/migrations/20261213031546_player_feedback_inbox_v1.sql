-- Private player feedback. No content grants, entitlement changes or email delivery.
-- Generated with `supabase migration new player_feedback_inbox_v1`.
begin;

create schema player_support;
revoke all on schema player_support from public, anon, authenticated, service_role;
alter default privileges in schema player_support revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema player_support revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges in schema player_support revoke all on functions from public, anon, authenticated, service_role;

create table player_support.tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_reference text not null unique default ('VQ-'||upper(encode(extensions.gen_random_bytes(10),'hex')))
    check(ticket_reference ~ '^VQ-[A-F0-9]{20}$'),
  request_id uuid not null unique,
  request_sha256 text not null check(request_sha256 ~ '^[a-f0-9]{64}$'),
  topic text not null check(topic in ('wrong_answer','unclear_question','broken_question','translation_issue',
    'technical_issue','suggestion','complaint','contact','general-game')),
  question_id text check(question_id ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$'),
  locale text not null check(locale in ('en','zh-CN','es','pt-BR','ja','de','fr')),
  mode text not null check(mode ~ '^[a-z][a-z0-9_-]{0,39}$'),
  platform text not null check(platform in ('web','android','ios')),
  app_version text not null check(app_version ~ '^[A-Za-z0-9][A-Za-z0-9._+-]{0,31}$'),
  message text check(char_length(message) between 1 and 1500),
  reply_email text check(char_length(reply_email) between 3 and 254),
  verified_account boolean not null,
  status text not null default 'open' check(status in ('open','in_progress','resolved')),
  received_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check(topic not in ('wrong_answer','unclear_question','broken_question','translation_issue') or question_id is not null)
);
create index player_support_queue on player_support.tickets(received_at desc,id desc);
create index player_support_status_queue on player_support.tickets(status,received_at desc,id desc);

-- No IP, user agent, browser identifier or raw Auth identity is retained.
create table player_support.rate_limits (
  bucket_key text primary key check(char_length(bucket_key)<=100),
  window_at timestamptz not null,
  calls integer not null check(calls between 0 and 3000)
);
create table player_support.status_events (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references player_support.tickets(id) on delete cascade,
  actor_sha256 text not null check(actor_sha256 ~ '^[a-f0-9]{64}$'),
  previous_status text not null check(previous_status in ('open','in_progress','resolved')),
  status text not null check(status in ('open','in_progress','resolved')),
  created_at timestamptz not null default clock_timestamp()
);
create index player_support_status_events_ticket on player_support.status_events(ticket_id,created_at);

alter table player_support.tickets enable row level security;
alter table player_support.tickets force row level security;
alter table player_support.rate_limits enable row level security;
alter table player_support.rate_limits force row level security;
alter table player_support.status_events enable row level security;
alter table player_support.status_events force row level security;
revoke all on all tables in schema player_support from public, anon, authenticated, service_role;
revoke all on all sequences in schema player_support from public, anon, authenticated, service_role;

-- Reject obvious credentials and Luhn-valid card numbers, not help requests
-- that merely mention passwords or verification codes. This is a safety net;
-- unrestricted prose cannot be guaranteed to contain no personal information.
create function player_support.contains_sensitive_information(p_text text)
returns boolean language plpgsql immutable set search_path='' as $$
declare
 v_match text[];
 v_digits text;
 v_sum integer;
 v_digit integer;
 v_i integer;
 v_double boolean;
begin
 if p_text is null then return false; end if;
 if p_text ~* '(^|[^A-Za-z0-9_])(Bearer[[:space:]]+[A-Za-z0-9._~+/=-]{12,}|eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}|(sk_live_|sk_test_|rk_live_|rk_test_|sb_secret_|whsec_)[A-Za-z0-9_-]{8,})'
  or p_text ~* '(password|passwd|passcode|otp|api[ _-]?key|access[ _-]?token|refresh[ _-]?token|cvv|cvc|密码|密碼|验证码|驗證碼|安全码|安全碼)[[:space:]]*[:=：][[:space:]]*[^[:space:]]+'
 then return true; end if;
 -- Digit runs embedded in a SHA/reference are not standalone card candidates.
 for v_match in select regexp_matches(p_text,'(?<![A-Za-z0-9-])(?:[0-9][ -]?){12,18}[0-9](?![A-Za-z0-9-])','g') loop
  v_digits:=regexp_replace(v_match[1],'[^0-9]','','g');
  v_sum:=0; v_double:=false;
  for v_i in reverse char_length(v_digits)..1 loop
   v_digit:=substring(v_digits from v_i for 1)::integer;
   if v_double then v_digit:=v_digit*2; if v_digit>9 then v_digit:=v_digit-9; end if; end if;
   v_sum:=v_sum+v_digit; v_double:=not v_double;
  end loop;
  if v_sum%10=0 and v_digits !~ '^0+$' then return true; end if;
 end loop;
 return false;
end;
$$;

-- Service-only, narrowly scoped gateway. An anonymous report is a reference,
-- never evidence of ownership or permission to read the reported question.
create function public.vq_player_feedback_gateway_v1(p_user_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_now timestamptz:=clock_timestamp();
 v_admin boolean:=false;
 v_ticket player_support.tickets%rowtype;
 v_request_id uuid;
 v_hash text;
 v_actor text;
 v_message text;
 v_email text;
 v_question text;
 v_topic text;
 v_key text;
 v_bucket text;
 v_seconds integer;
 v_cap integer;
 v_calls integer;
 v_window timestamptz;
 v_retry integer:=0;
 v_limit integer;
 v_offset integer;
 v_items jsonb;
 v_status text;
 v_expected timestamptz;
begin
 if auth.uid() is not null then return jsonb_build_object('ok',false,'error','server_only'); end if;
 if p_action is null or p_action not in ('submit','admin_list','admin_get','admin_set_status')
  or p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>8192 then
  return jsonb_build_object('ok',false,'error','invalid_request');
 end if;
 if p_user_id is not null then
  select coalesce(u.raw_app_meta_data @> '{"premium_editor":true}'::jsonb,false) into v_admin
  from auth.users u where u.id=p_user_id and u.role='authenticated' and u.email_confirmed_at is not null
   and u.is_anonymous is false and (u.banned_until is null or u.banned_until<=v_now) and u.deleted_at is null;
  if not found then return jsonb_build_object('ok',false,'error','invalid_session'); end if;
 end if;
 if p_action like 'admin_%' and not v_admin then return jsonb_build_object('ok',false,'error','admin_required'); end if;
 v_actor:=encode(extensions.digest(convert_to('vq-player-feedback-actor:v1:'||coalesce(p_user_id::text,'guest'),'UTF8'),'sha256'),'hex');

 if p_action='submit' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in
   ('request_id','topic','question_id','locale','mode','platform','version','message','reply_email')) then
   return jsonb_build_object('ok',false,'error','invalid_request');
  end if;
  foreach v_key in array array['request_id','topic','locale','mode','platform','version'] loop
   if jsonb_typeof(p_payload->v_key) is distinct from 'string' then
    return jsonb_build_object('ok',false,'error','invalid_request');
   end if;
  end loop;
  foreach v_key in array array['question_id','message','reply_email'] loop
   if p_payload ? v_key and jsonb_typeof(p_payload->v_key) not in ('string','null') then
    return jsonb_build_object('ok',false,'error','invalid_request');
   end if;
  end loop;
  v_topic:=p_payload->>'topic';
  v_question:=nullif(btrim(p_payload->>'question_id',E' \t\r\n'),'');
  -- Keep trimming consistent with the Edge contract: ASCII space/tab/CR/LF.
  v_message:=nullif(btrim(p_payload->>'message',E' \t\r\n'),'');
  v_email:=nullif(btrim(p_payload->>'reply_email',E' \t\r\n'),'');
  if (p_payload->>'request_id') !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
   or v_topic not in ('wrong_answer','unclear_question','broken_question','translation_issue','technical_issue','suggestion','complaint','contact','general-game')
   or (v_question is not null and v_question !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$')
   or (v_topic in ('wrong_answer','unclear_question','broken_question','translation_issue') and v_question is null)
   or (p_payload->>'locale') not in ('en','zh-CN','es','pt-BR','ja','de','fr')
   or (p_payload->>'mode') !~ '^[a-z][a-z0-9_-]{0,39}$'
   or (p_payload->>'platform') not in ('web','android','ios')
   or (p_payload->>'version') !~ '^[A-Za-z0-9][A-Za-z0-9._+-]{0,31}$'
   or char_length(v_message)>1500
   or coalesce(v_message,'') ~ E'[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]'
   or (v_email is not null and (char_length(v_email)>254 or v_email !~ '^[A-Za-z0-9.!#$%&''*+/=?^_`{|}~-]+@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)+$')) then
   return jsonb_build_object('ok',false,'error','invalid_request');
  end if;
  if player_support.contains_sensitive_information(v_message)
   or player_support.contains_sensitive_information(v_email)
   or player_support.contains_sensitive_information(v_question)
   or player_support.contains_sensitive_information(p_payload->>'mode')
   or player_support.contains_sensitive_information(p_payload->>'version') then
   return jsonb_build_object('ok',false,'error','sensitive_information');
  end if;
  v_request_id:=(p_payload->>'request_id')::uuid;
  v_hash:=encode(extensions.digest(convert_to(jsonb_build_object('actor',v_actor,'topic',v_topic,'question_id',v_question,
   'locale',p_payload->>'locale','mode',p_payload->>'mode','platform',p_payload->>'platform','version',p_payload->>'version',
   'message',v_message,'reply_email',v_email)::text,'UTF8'),'sha256'),'hex');

  -- One short transaction serializes receipt creation and every shared bucket.
  -- A retry is checked before rate accounting, so a committed receipt is recoverable.
  perform pg_advisory_xact_lock(hashtextextended('vq-player-feedback-submit:v1',0));
  v_now:=clock_timestamp();
  select * into v_ticket from player_support.tickets where request_id=v_request_id;
  if found then
   if v_ticket.request_sha256<>v_hash then return jsonb_build_object('ok',false,'error','request_conflict'); end if;
   return jsonb_build_object('ok',true,'ticket_reference',v_ticket.ticket_reference,'received_at',v_ticket.received_at,'duplicate',true);
  end if;
  for v_bucket,v_seconds,v_cap in
   select b.bucket,b.seconds,b.cap from (values
    ('global:minute',60,60),('global:hour',3600,600),('global:day',86400,3000),
    (case when p_user_id is null then 'guest:hour' else 'account:hour:'||v_actor end,3600,case when p_user_id is null then 120 else 20 end),
    (case when p_user_id is null then 'guest:day' else null end,86400,600)
   ) as b(bucket,seconds,cap) where b.bucket is not null
  loop
   select r.window_at,r.calls into v_window,v_calls from player_support.rate_limits r where r.bucket_key=v_bucket;
   if found and v_window>v_now-make_interval(secs=>v_seconds) and v_calls>=v_cap then
    v_retry:=greatest(v_retry,greatest(1,ceil(extract(epoch from (v_window+make_interval(secs=>v_seconds)-v_now)))::integer));
   end if;
  end loop;
  if v_retry>0 then return jsonb_build_object('ok',false,'error','rate_limited','retry_after_seconds',v_retry); end if;
  for v_bucket,v_seconds in
   select b.bucket,b.seconds from (values
    ('global:minute',60),('global:hour',3600),('global:day',86400),
    (case when p_user_id is null then 'guest:hour' else 'account:hour:'||v_actor end,3600),
    (case when p_user_id is null then 'guest:day' else null end,86400)
   ) as b(bucket,seconds) where b.bucket is not null
  loop
   insert into player_support.rate_limits as r(bucket_key,window_at,calls) values(v_bucket,v_now,1)
   on conflict(bucket_key) do update set
    window_at=case when r.window_at<=v_now-make_interval(secs=>v_seconds) then v_now else r.window_at end,
    calls=case when r.window_at<=v_now-make_interval(secs=>v_seconds) then 1 else r.calls+1 end;
  end loop;
  insert into player_support.tickets(request_id,request_sha256,topic,question_id,locale,mode,platform,app_version,
   message,reply_email,verified_account,received_at,updated_at)
  values(v_request_id,v_hash,v_topic,v_question,p_payload->>'locale',p_payload->>'mode',p_payload->>'platform',
   p_payload->>'version',v_message,v_email,p_user_id is not null,v_now,v_now) returning * into v_ticket;

  -- Bounded activity-triggered retention, not a promised nightly cleanup job.
  with expired as (select id from player_support.tickets where received_at<v_now-interval '90 days'
   order by received_at limit 50 for update skip locked)
  delete from player_support.tickets t using expired e where t.id=e.id;
  with expired as (select bucket_key from player_support.rate_limits where window_at<v_now-interval '2 days'
   order by window_at limit 100 for update skip locked)
  delete from player_support.rate_limits r using expired e where r.bucket_key=e.bucket_key;
  return jsonb_build_object('ok',true,'ticket_reference',v_ticket.ticket_reference,'received_at',v_ticket.received_at,'duplicate',false);
 end if;

 if p_action='admin_list' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('limit','offset','status','topic'))
   or (p_payload ? 'limit' and (jsonb_typeof(p_payload->'limit')<>'number' or (p_payload->>'limit') !~ '^[0-9]{1,2}$'))
   or (p_payload ? 'offset' and (jsonb_typeof(p_payload->'offset')<>'number' or (p_payload->>'offset') !~ '^[0-9]{1,5}$'))
   or (p_payload ? 'status' and (jsonb_typeof(p_payload->'status')<>'string' or (p_payload->>'status') not in ('open','in_progress','resolved')))
   or (p_payload ? 'topic' and (jsonb_typeof(p_payload->'topic')<>'string' or (p_payload->>'topic') not in
    ('wrong_answer','unclear_question','broken_question','translation_issue','technical_issue','suggestion','complaint','contact','general-game'))) then
   return jsonb_build_object('ok',false,'error','invalid_request');
  end if;
  v_limit:=coalesce((p_payload->>'limit')::integer,20); v_offset:=coalesce((p_payload->>'offset')::integer,0);
  if v_limit not between 1 and 20 or v_offset not between 0 and 10000 then return jsonb_build_object('ok',false,'error','invalid_request'); end if;
  select coalesce(jsonb_agg(x.item order by x.received_at desc,x.id desc),'[]'::jsonb) into v_items from (
   select t.id,t.received_at,jsonb_build_object('ticket_reference',t.ticket_reference,'topic',t.topic,'question_id',t.question_id,
    'locale',t.locale,'mode',t.mode,'platform',t.platform,'version',t.app_version,'verified_account',t.verified_account,
    'status',t.status,'received_at',t.received_at,'updated_at',t.updated_at,
    'has_message',t.message is not null,'has_reply_email',t.reply_email is not null) as item
   from player_support.tickets t where t.received_at>=v_now-interval '90 days'
    and (not p_payload ? 'status' or t.status=p_payload->>'status') and (not p_payload ? 'topic' or t.topic=p_payload->>'topic')
   order by t.received_at desc,t.id desc limit v_limit+1 offset v_offset
  ) x;
  return jsonb_build_object('ok',true,'items',case when jsonb_array_length(v_items)>v_limit then v_items-v_limit else v_items end,
   'has_more',jsonb_array_length(v_items)>v_limit);
 end if;

 if p_action in ('admin_get','admin_set_status') then
  if exists(select 1 from jsonb_object_keys(p_payload) k where
    k not in ('ticket_reference') and (p_action<>'admin_set_status' or k not in ('status','expected_updated_at')))
   or jsonb_typeof(p_payload->'ticket_reference') is distinct from 'string'
   or (p_payload->>'ticket_reference') !~ '^VQ-[A-F0-9]{20}$' then
   return jsonb_build_object('ok',false,'error','invalid_request');
  end if;
  if p_action='admin_set_status' then
   v_status:=p_payload->>'status';
   if jsonb_typeof(p_payload->'status') is distinct from 'string' or v_status not in ('open','in_progress','resolved')
    or jsonb_typeof(p_payload->'expected_updated_at') is distinct from 'string'
    or char_length(p_payload->>'expected_updated_at')>40
    or (p_payload->>'expected_updated_at') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$' then
    return jsonb_build_object('ok',false,'error','invalid_request');
   end if;
   begin v_expected:=(p_payload->>'expected_updated_at')::timestamptz;
   exception when invalid_datetime_format or datetime_field_overflow then return jsonb_build_object('ok',false,'error','invalid_request'); end;
   select * into v_ticket from player_support.tickets where ticket_reference=p_payload->>'ticket_reference'
    and received_at>=v_now-interval '90 days' for update;
  else
   select * into v_ticket from player_support.tickets where ticket_reference=p_payload->>'ticket_reference'
    and received_at>=v_now-interval '90 days';
  end if;
  if not found then return jsonb_build_object('ok',false,'error','ticket_not_found'); end if;
  if p_action='admin_get' then
   return jsonb_build_object('ok',true,'ticket',jsonb_build_object('ticket_reference',v_ticket.ticket_reference,'topic',v_ticket.topic,
    'question_id',v_ticket.question_id,'locale',v_ticket.locale,'mode',v_ticket.mode,'platform',v_ticket.platform,'version',v_ticket.app_version,
    'message',v_ticket.message,'reply_email',v_ticket.reply_email,'verified_account',v_ticket.verified_account,
    'status',v_ticket.status,'received_at',v_ticket.received_at,'updated_at',v_ticket.updated_at));
  end if;
  if v_ticket.updated_at<>v_expected then return jsonb_build_object('ok',false,'error','status_conflict'); end if;
  if v_ticket.status<>v_status then
   insert into player_support.status_events(ticket_id,actor_sha256,previous_status,status)
   values(v_ticket.id,v_actor,v_ticket.status,v_status);
   update player_support.tickets set status=v_status,updated_at=clock_timestamp() where id=v_ticket.id returning * into v_ticket;
  end if;
  return jsonb_build_object('ok',true,'ticket_reference',v_ticket.ticket_reference,'status',v_ticket.status,'updated_at',v_ticket.updated_at);
 end if;
 return jsonb_build_object('ok',false,'error','invalid_request');
end;
$$;

revoke all on all functions in schema player_support from public, anon, authenticated, service_role;
revoke all on function public.vq_player_feedback_gateway_v1(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.vq_player_feedback_gateway_v1(uuid,text,jsonb) to service_role;
comment on schema player_support is 'Private player feedback only; no client grants, email transport or content access.';
comment on function public.vq_player_feedback_gateway_v1(uuid,text,jsonb) is
 'Server-only feedback submission and premium_editor inbox management. Optional Auth identity is verified by Edge and rechecked here.';
commit;
