-- Keep AI snapshot filters, day accounting and connection history consistent.
-- No role changes, billing changes or larger spending limits.
begin;
do $$begin
 if md5(pg_get_functiondef('public.vq_admin_analytics_gateway_v1(uuid,text,jsonb)'::regprocedure))<>'9df80ae84fdd78361707ade354276626' then
   raise exception 'Unexpected admin gateway definition; review concurrent changes before applying';
 end if;
end$$;

create or replace function public.vq_admin_analytics_gateway_v1(p_user_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_now timestamptz:=clock_timestamp();v_id uuid;v_thread uuid;v_row jsonb;v_rec record;v_hash text;
 v_source text;v_dimension text;v_timezone text;v_key text;v_metric text;v_currency text;v_value numeric;v_day date;
 v_count integer;v_existing admin_analytics.ai_requests%rowtype;v_reservation numeric;v_tokens integer;v_budget numeric;
 v_requests integer;v_reserved numeric;v_charged numeric;v_reserved_tokens bigint;v_used_tokens bigint;v_message text;v_result jsonb;
 v_budget_day date;v_days integer;v_platform text;v_environment text;
begin
 if jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>524288 then return jsonb_build_object('ok',false,'error','invalid_request');end if;
 if p_action='traffic' then
   if p_user_id is not null and not exists(select 1 from auth.users where id=p_user_id and email_confirmed_at is not null) then
     return jsonb_build_object('ok',false,'error','verified_email_required');end if;
   if not(p_payload ?& array['event_id','session_id','page','platform','language','device','referrer'])
     or p_payload->>'page' !~ '^[a-z0-9][a-z0-9_-]{0,79}\.html$'
     or p_payload->>'platform' not in ('web','android','ios')
     or p_payload->>'language' !~ '^[a-z]{2,3}(-[a-z0-9]{2,8})?$'
     or p_payload->>'device' not in ('desktop','mobile','tablet','unknown')
     or length(p_payload->>'referrer')>120 or p_payload->>'referrer' !~ '^[a-z0-9.-]+$'
     then return jsonb_build_object('ok',false,'error','invalid_request');end if;
   v_id:=(p_payload->>'event_id')::uuid;v_thread:=(p_payload->>'session_id')::uuid;
   if exists(select 1 from admin_analytics.traffic where event_id=v_id) then return jsonb_build_object('ok',true,'duplicate',true);end if;
   -- Global capacity is checked before any attacker-chosen session key is stored.
   if not admin_analytics.take_limit('traffic-day:'||(v_now at time zone 'UTC')::date::text,100000,86400)
     then return jsonb_build_object('ok',false,'error','rate_limited');end if;
   if not admin_analytics.take_limit('session:'||v_thread::text,120,3600)
     then return jsonb_build_object('ok',false,'error','rate_limited');end if;
   insert into admin_analytics.traffic(event_id,session_id,user_id,page,platform,language,device,referrer)
   values(v_id,v_thread,p_user_id,p_payload->>'page',p_payload->>'platform',p_payload->>'language',p_payload->>'device',p_payload->>'referrer') on conflict(event_id) do nothing;
   delete from admin_analytics.traffic where event_id in (select event_id from admin_analytics.traffic where received_at<v_now-interval '90 days' order by received_at limit 1000);
   delete from admin_analytics.request_limits where key in (select key from admin_analytics.request_limits where window_at<v_now-interval '2 days' limit 1000);
   return jsonb_build_object('ok',true,'received_at',v_now);
 end if;
 if p_user_id is null or not exists(select 1 from auth.users u where u.id=p_user_id and u.email_confirmed_at is not null) then
   return jsonb_build_object('ok',false,'error','verified_email_required');end if;
 if not exists(select 1 from auth.users u where u.id=p_user_id and u.raw_app_meta_data->'analytics_admin'='true'::jsonb) then
   return jsonb_build_object('ok',false,'error','admin_required');end if;
 if not admin_analytics.take_limit('admin:'||p_user_id::text,120,60) then return jsonb_build_object('ok',false,'error','rate_limited');end if;
 if p_action='dashboard' then return admin_analytics.dashboard(p_user_id,p_payload);end if;
 if p_action='chat_status' then
   return jsonb_build_object('ok',true,'day_usage',(select jsonb_build_object('requests',count(*),
   'reserved_usd',coalesce(sum(reserved_usd) filter(where state='reserved'),0),'charged_usd',coalesce(sum(charged_usd),0),
   'reserved_tokens',coalesce(sum(reserved_tokens) filter(where state='reserved'),0),'used_tokens',coalesce(sum(input_tokens+output_tokens),0))
   from admin_analytics.ai_requests where request_day=(v_now at time zone 'UTC')::date),
   'last_success',(select jsonb_build_object('completed_at',settled_at,'model',model) from admin_analytics.ai_requests
     where owner_id=p_user_id and state='completed' order by settled_at desc nulls last limit 1));
 end if;

 if p_action='import_store' then
   v_source:=p_payload->>'source';v_dimension:=p_payload->>'dimension';v_timezone:=p_payload->>'timezone';v_key:=btrim(p_payload->>'report_key');
   if v_source not in ('google_play','apple') or v_dimension not in ('total','country','language','app_version','product')
     or v_timezone not in ('America/Los_Angeles','UTC') or length(v_key) not between 1 and 150
     or jsonb_typeof(p_payload->'rows')<>'array' or jsonb_array_length(p_payload->'rows') not between 1 and 1000
     then return jsonb_build_object('ok',false,'error','invalid_request');end if;
   for v_row in select value from jsonb_array_elements(p_payload->'rows') loop
     v_metric:=v_row->>'metric';v_currency:=coalesce(v_row->>'currency','');v_day:=(v_row->>'date')::date;v_value:=(v_row->>'value')::numeric;
     if jsonb_typeof(v_row)<>'object' or v_day is null or v_day>(v_now at time zone 'UTC')::date+1 or v_day<'2020-01-01'::date
       or length(v_row->>'key') not between 1 and 100
       or v_metric not in ('downloads','redownloads','updates','uninstalls','store_visitors','purchases','gross_sales','refunds','net_proceeds')
       or v_value< -1000000000000 or (v_value<0 and v_metric<>'net_proceeds') or v_value>1000000000000 or (v_metric not in ('gross_sales','refunds','net_proceeds') and v_value<>trunc(v_value))
       or (v_metric in ('gross_sales','refunds','net_proceeds') and v_currency !~ '^[A-Z]{3}$')
       or (v_metric not in ('gross_sales','refunds','net_proceeds') and v_currency<>'')
       or (v_dimension='total' and v_row->>'key'<>'all')
       then return jsonb_build_object('ok',false,'error','invalid_report_row');end if;
     if v_metric in ('downloads','redownloads','updates','uninstalls','store_visitors') and
       ((v_source='google_play' and v_timezone<>'America/Los_Angeles') or (v_source='apple' and v_timezone<>'UTC')) then
       return jsonb_build_object('ok',false,'error','report_timezone_mismatch');end if;
   end loop;
   if exists(select 1 from jsonb_array_elements(p_payload->'rows') r group by r->>'date',r->>'key',r->>'metric',coalesce(r->>'currency','') having count(*)>1) then
     return jsonb_build_object('ok',false,'error','duplicate_report_rows');end if;
   v_hash:=md5(p_payload::text);
   perform pg_advisory_xact_lock(hashtext('admin-store:'||v_source||':'||v_key));
   if exists(select 1 from jsonb_array_elements(p_payload->'rows') r
    join admin_analytics.store_daily d on d.source=v_source and d.dimension=v_dimension and d.report_date=(r->>'date')::date
     and d.metric=r->>'metric' and d.currency=coalesce(r->>'currency','') and d.timezone<>v_timezone
    join admin_analytics.store_imports i on i.id=d.import_id where not(i.source=v_source and i.report_key=v_key)) then
    return jsonb_build_object('ok',false,'error','report_timezone_mismatch');end if;
   select id into v_id from admin_analytics.store_imports where source=v_source and report_key=v_key and payload_hash=v_hash;
   if v_id is not null then
     if (select id from admin_analytics.store_imports where source=v_source and report_key=v_key order by imported_at desc,id desc limit 1)<>v_id then
       return jsonb_build_object('ok',false,'error','stale_report_revision');end if;
     if (select count(*) from admin_analytics.store_daily where import_id=v_id)<>jsonb_array_length(p_payload->'rows') then
       return jsonb_build_object('ok',false,'error','report_cells_changed');end if;
     return jsonb_build_object('ok',true,'duplicate',true,'import_id',v_id,'report_key',v_key,'imported_rows',jsonb_array_length(p_payload->'rows'));
   end if;
   -- Whole-report revision: only cells still owned by an older revision of this
   -- exact report are removed. Cells corrected by a different report stay intact.
   delete from admin_analytics.store_daily d using admin_analytics.store_imports i
   where d.import_id=i.id and i.source=v_source and i.report_key=v_key;
   insert into admin_analytics.store_imports(source,report_key,dimension,payload_hash,rows_count,imported_by)
   values(v_source,v_key,v_dimension,v_hash,jsonb_array_length(p_payload->'rows'),p_user_id) returning id into v_id;
   insert into admin_analytics.store_daily(source,dimension,report_date,dimension_key,metric,currency,value,timezone,import_id)
   select v_source,v_dimension,(r->>'date')::date,r->>'key',r->>'metric',coalesce(r->>'currency',''),(r->>'value')::numeric,v_timezone,v_id from jsonb_array_elements(p_payload->'rows') r
   on conflict(source,dimension,report_date,dimension_key,metric,currency) do update set value=excluded.value,timezone=excluded.timezone,import_id=excluded.import_id,imported_at=v_now;
   return jsonb_build_object('ok',true,'import_id',v_id,'report_key',v_key,'imported_rows',jsonb_array_length(p_payload->'rows'));
 end if;
 if p_action='threads' then
   return jsonb_build_object('ok',true,'threads',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select id,title,created_at,updated_at from admin_analytics.threads where owner_id=p_user_id order by updated_at desc limit 100) q));
 end if;
 if p_action='thread_create' then
   if length(btrim(p_payload->>'title')) not between 1 and 150 then return jsonb_build_object('ok',false,'error','invalid_request');end if;
   if (select count(*) from admin_analytics.threads where owner_id=p_user_id)>=500 then return jsonb_build_object('ok',false,'error','storage_limit');end if;
   insert into admin_analytics.threads(owner_id,title) values(p_user_id,btrim(p_payload->>'title')) returning id into v_id;
   return jsonb_build_object('ok',true,'thread',(select to_jsonb(t)-'owner_id' from admin_analytics.threads t where id=v_id));
 end if;
 if p_action='thread_read' then
   v_thread:=(p_payload->>'thread_id')::uuid;
   if not exists(select 1 from admin_analytics.threads where id=v_thread and owner_id=p_user_id) then return jsonb_build_object('ok',false,'error','not_found');end if;
   return jsonb_build_object('ok',true,'thread',(select to_jsonb(t)-'owner_id' from admin_analytics.threads t where id=v_thread),
   'messages',(select coalesce(jsonb_agg(to_jsonb(q) order by created_at),'[]'::jsonb) from (select id,role,content,created_at from admin_analytics.messages where thread_id=v_thread order by created_at desc limit 100) q),
   'context_notes',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select id,title,content,updated_at from admin_analytics.context_notes where owner_id=p_user_id order by updated_at desc limit 20) q));
 end if;
 if p_action='context_save' then
   if length(btrim(p_payload->>'title')) not between 1 and 150 or length(btrim(p_payload->>'content')) not between 1 and 12000 then return jsonb_build_object('ok',false,'error','invalid_request');end if;
   if (select count(*) from admin_analytics.context_notes where owner_id=p_user_id)>=20 and not exists(select 1 from admin_analytics.context_notes where owner_id=p_user_id and title=btrim(p_payload->>'title')) then return jsonb_build_object('ok',false,'error','storage_limit');end if;
   insert into admin_analytics.context_notes(owner_id,title,content) values(p_user_id,btrim(p_payload->>'title'),btrim(p_payload->>'content'))
   on conflict(owner_id,title) do update set content=excluded.content,updated_at=v_now returning id into v_id;
   return jsonb_build_object('ok',true,'note',(select to_jsonb(t)-'owner_id' from admin_analytics.context_notes t where id=v_id));
 end if;
 if p_action='strategy_save' then
   if length(btrim(p_payload->>'title')) not between 1 and 150 or length(btrim(p_payload->>'description')) not between 1 and 8000 then return jsonb_build_object('ok',false,'error','invalid_request');end if;
   if (select count(*) from admin_analytics.strategies where owner_id=p_user_id)>=1000 then return jsonb_build_object('ok',false,'error','storage_limit');end if;
   insert into admin_analytics.strategies(owner_id,title,description) values(p_user_id,btrim(p_payload->>'title'),btrim(p_payload->>'description')) returning id into v_id;
   return jsonb_build_object('ok',true,'strategy',(select to_jsonb(t)-'owner_id' from admin_analytics.strategies t where id=v_id));
 end if;
 if p_action='strategy_update' then
   v_id:=(p_payload->>'strategy_id')::uuid;
   if p_payload->>'status' not in ('planned','in_progress','done','archived') then return jsonb_build_object('ok',false,'error','invalid_request');end if;
   update admin_analytics.strategies set status=p_payload->>'status',updated_at=v_now where id=v_id and owner_id=p_user_id;
   if not found then return jsonb_build_object('ok',false,'error','not_found');end if;
   return jsonb_build_object('ok',true,'strategy',(select to_jsonb(t)-'owner_id' from admin_analytics.strategies t where id=v_id));
 end if;
 if p_action='chat_reserve' then
   v_id:=(p_payload->>'request_id')::uuid;v_thread:=(p_payload->>'thread_id')::uuid;v_message:=btrim(p_payload->>'message');
   v_reservation:=(p_payload->>'reservation_usd')::numeric;v_tokens:=(p_payload->>'reservation_tokens')::integer;v_budget:=least(0.10,coalesce((p_payload->>'daily_budget_usd')::numeric,0.10));
   v_days:=coalesce((p_payload->>'days')::integer,30);v_platform:=coalesce(p_payload->>'platform','all');v_environment:=coalesce(p_payload->>'environment','live');
   if v_id is null or length(v_message) not between 1 and 8000 or v_reservation is null or v_reservation<=0 or v_reservation>0.03
     or v_tokens is null or v_tokens not between 1 and 30000 or v_budget<=0 or length(p_payload->>'model') not between 1 and 100
     or v_days not in (7,30,90) or v_platform not in ('all','web','android','ios') or v_environment not in ('live','test','all')
     or (p_payload ? 'days' and jsonb_typeof(p_payload->'days')<>'number')
     or (p_payload ? 'platform' and jsonb_typeof(p_payload->'platform')<>'string')
     or (p_payload ? 'environment' and jsonb_typeof(p_payload->'environment')<>'string')
     then return jsonb_build_object('ok',false,'error','invalid_request');end if;
   perform pg_advisory_xact_lock(hashtext('viralquiz-admin-ai-budget'));
   -- A waiting request can cross UTC midnight. Check and book the same day after the lock.
   v_now:=clock_timestamp();v_budget_day:=(v_now at time zone 'UTC')::date;
   v_hash:='v2:'||md5(jsonb_build_object('message',v_message,'days',v_days,'platform',v_platform,'environment',v_environment)::text);
   select * into v_existing from admin_analytics.ai_requests where id=v_id;
   if found then
     -- The pre-migration owner acceptance call used message-only hashing and 30/all/live.
     if v_existing.owner_id<>p_user_id or (v_existing.message_hash<>v_hash and not(v_existing.message_hash=md5(v_message) and v_days=30 and v_platform='all' and v_environment='live'))
       or v_existing.model<>p_payload->>'model' or (v_thread is not null and v_existing.thread_id<>v_thread) then return jsonb_build_object('ok',false,'error','request_conflict');end if;
     if v_existing.state='completed' then return jsonb_build_object('ok',true,'replayed',true,'thread_id',v_existing.thread_id,'request_id',v_id,'response_text',v_existing.response_text,'input_tokens',v_existing.input_tokens,'output_tokens',v_existing.output_tokens,'actual_cost_usd',v_existing.charged_usd,'model',v_existing.model);end if;
     return jsonb_build_object('ok',false,'error',case when v_existing.state='reserved' then 'request_in_progress' else 'request_failed' end);
   end if;
   select count(*),coalesce(sum(reserved_usd) filter(where state='reserved'),0),coalesce(sum(charged_usd),0),coalesce(sum(reserved_tokens) filter(where state='reserved'),0),coalesce(sum(input_tokens+output_tokens),0)
   into v_requests,v_reserved,v_charged,v_reserved_tokens,v_used_tokens from admin_analytics.ai_requests where request_day=v_budget_day;
   if v_requests>=20 or v_reserved+v_charged+v_reservation>v_budget or v_reserved_tokens+v_used_tokens+v_tokens>250000 then return jsonb_build_object('ok',false,'error','daily_budget_reached');end if;
   if v_thread is null then
     if (select count(*) from admin_analytics.threads where owner_id=p_user_id)>=500 then return jsonb_build_object('ok',false,'error','storage_limit');end if;
     insert into admin_analytics.threads(owner_id,title) values(p_user_id,left(v_message,100)) returning id into v_thread;
   elsif not exists(select 1 from admin_analytics.threads where id=v_thread and owner_id=p_user_id) then return jsonb_build_object('ok',false,'error','not_found');end if;
   if (select count(*) from admin_analytics.messages where thread_id=v_thread)>=500 then return jsonb_build_object('ok',false,'error','storage_limit');end if;
   insert into admin_analytics.ai_requests(id,owner_id,thread_id,message_hash,model,reserved_usd,reserved_tokens,request_day)
   values(v_id,p_user_id,v_thread,v_hash,p_payload->>'model',v_reservation,v_tokens,v_budget_day);
   insert into admin_analytics.messages(thread_id,role,content) values(v_thread,'user',v_message);
   update admin_analytics.threads set updated_at=v_now where id=v_thread;
   return jsonb_build_object('ok',true,'thread_id',v_thread,'request_id',v_id,
   'messages',(select coalesce(jsonb_agg(to_jsonb(q) order by created_at),'[]'::jsonb) from (select role,content,created_at from admin_analytics.messages where thread_id=v_thread order by created_at desc limit 12) q),
   'project_context',(select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select title,content from admin_analytics.context_notes where owner_id=p_user_id order by updated_at desc limit 20) q),
   'dashboard',admin_analytics.dashboard(p_user_id,jsonb_build_object('days',v_days,'platform',v_platform,'environment',v_environment)),
   'day_usage',jsonb_build_object('requests',v_requests+1,'reserved_usd',v_reserved+v_reservation,'charged_usd',v_charged,'reserved_tokens',v_reserved_tokens+v_tokens,'used_tokens',v_used_tokens));
 end if;
 if p_action in ('chat_commit','chat_fail') then
   v_id:=(p_payload->>'request_id')::uuid;
   select * into v_existing from admin_analytics.ai_requests where id=v_id and owner_id=p_user_id for update;
   if not found then return jsonb_build_object('ok',false,'error','not_found');end if;
   if v_existing.state<>'reserved' then return jsonb_build_object('ok',true,'duplicate',true,'thread_id',v_existing.thread_id,'request_id',v_id);end if;
   if p_action='chat_commit' then
     if length(p_payload->>'response_text') not between 1 and 24000 or (p_payload->>'input_tokens')::integer not between 0 and 1000000
      or (p_payload->>'output_tokens')::integer not between 0 and 100000 or (p_payload->>'actual_cost_usd')::numeric not between 0 and 10
      or p_payload->>'model'<>v_existing.model then return jsonb_build_object('ok',false,'error','invalid_request');end if;
     update admin_analytics.ai_requests set state='completed',response_text=p_payload->>'response_text',input_tokens=(p_payload->>'input_tokens')::integer,
       output_tokens=(p_payload->>'output_tokens')::integer,charged_usd=(p_payload->>'actual_cost_usd')::numeric,settled_at=v_now where id=v_id;
     insert into admin_analytics.messages(thread_id,role,content) values(v_existing.thread_id,'assistant',p_payload->>'response_text');
     update admin_analytics.threads set updated_at=v_now where id=v_existing.thread_id;
   else
     update admin_analytics.ai_requests set state='failed',error_code=left(coalesce(p_payload->>'error_code','unknown'),100),
       charged_usd=case when coalesce((p_payload->>'charge_reserved')::boolean,true) then reserved_usd else 0 end,
       input_tokens=case when coalesce((p_payload->>'charge_reserved')::boolean,true) then reserved_tokens else 0 end,settled_at=v_now where id=v_id;
   end if;
   return jsonb_build_object('ok',true,'thread_id',v_existing.thread_id,'request_id',v_id);
 end if;
 return jsonb_build_object('ok',false,'error','invalid_request');
exception when invalid_text_representation or numeric_value_out_of_range or datetime_field_overflow or check_violation or not_null_violation then
 return jsonb_build_object('ok',false,'error','invalid_request');
end$$;
revoke all on function public.vq_admin_analytics_gateway_v1(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.vq_admin_analytics_gateway_v1(uuid,text,jsonb) to service_role;
commit;
