-- Widen locale metadata only. Preserve account ownership, privacy, rate limits and existing privileges.
BEGIN;
ALTER TABLE account_deletion.requests DROP CONSTRAINT requests_locale_check;
ALTER TABLE account_deletion.requests ADD CONSTRAINT requests_locale_check CHECK (locale IN ('en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'));
ALTER TABLE player_support.tickets DROP CONSTRAINT tickets_locale_check;
ALTER TABLE player_support.tickets ADD CONSTRAINT tickets_locale_check CHECK (locale IN ('en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'));

CREATE OR REPLACE FUNCTION public.vq_account_deletion_gateway_v1(p_user_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
   or p_payload->>'locale' is null or p_payload->>'locale' not in ('en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko')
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
$function$
;

CREATE OR REPLACE FUNCTION public.vq_player_feedback_gateway_v1(p_user_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
   or (p_payload->>'locale') not in ('en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko')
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
$function$
;

COMMIT;

