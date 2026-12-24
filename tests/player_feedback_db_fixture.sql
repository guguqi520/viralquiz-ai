-- Run only in a disposable empty PostgreSQL 17+ database. Synthetic data only.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema extensions;
create extension pgcrypto with schema extensions;
create table auth.users (
 id uuid primary key, role text not null default 'authenticated', email_confirmed_at timestamptz,
 is_anonymous boolean not null default false,banned_until timestamptz,deleted_at timestamptz,
 raw_app_meta_data jsonb not null default '{}',raw_user_meta_data jsonb not null default '{}'
);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;
$$;
create schema general_billing;
create table general_billing.release_control (name text primary key,enabled boolean not null);
insert into general_billing.release_control values('live_checkout',false),('existing_subscription',true);
create schema premium_content;
create table premium_content.questions(id text primary key,answer text);
insert into premium_content.questions values('private-fixture-question','must never leave the private source');
revoke all on schema premium_content from public,anon,authenticated,service_role;
revoke all on premium_content.questions from public,anon,authenticated,service_role;

\ir ../supabase/migrations/20261213031546_player_feedback_inbox_v1.sql

create table public.fixture_assertions(id integer generated always as identity,label text not null);
create function public.fixture_assert(ok boolean,label text) returns void language plpgsql as $$
 begin if ok is distinct from true then raise exception 'Assertion failed: %',label; end if;
 insert into public.fixture_assertions(label) values(label); end;
$$;
create function public.fixture_body(extra jsonb default '{}'::jsonb) returns jsonb language sql as $$
 select jsonb_build_object('request_id',gen_random_uuid(),'topic','wrong_answer','question_id','private-fixture-question',
 'locale','en','mode','free','platform','web','version','3.6')||extra;
$$;
insert into auth.users(id,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
 ('10000000-0000-4000-8000-000000000001',now(),'{}','{}'),
 ('10000000-0000-4000-8000-000000000002',now(),'{"premium_editor":true}','{}'),
 ('10000000-0000-4000-8000-000000000003',now(),'{}','{"premium_editor":true}'),
 ('10000000-0000-4000-8000-000000000004',null,'{}','{}'),
 ('10000000-0000-4000-8000-000000000005',now(),'{"premium_editor":"true"}','{}'),
 ('10000000-0000-4000-8000-000000000006',now(),'{}','{}'),
 ('10000000-0000-4000-8000-000000000007',now(),'{}','{}'),
 ('10000000-0000-4000-8000-000000000008',now(),'{}','{}');
update auth.users set banned_until=now()+interval '1 day' where id='10000000-0000-4000-8000-000000000006';
update auth.users set deleted_at=now() where id='10000000-0000-4000-8000-000000000007';
update auth.users set is_anonymous=true where id='10000000-0000-4000-8000-000000000008';

do $$
declare r text; t text; f oid;
begin
 foreach r in array array['anon','authenticated','service_role'] loop
  perform fixture_assert(not has_schema_privilege(r,'player_support','USAGE'),r||' cannot use private schema');
  foreach t in array array['tickets','rate_limits','status_events'] loop
   perform fixture_assert(not has_table_privilege(r,'player_support.'||t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'),r||' no table rights '||t);
  end loop;
  perform fixture_assert(not has_function_privilege(r,'player_support.contains_sensitive_information(text)','EXECUTE'),r||' no private helper execute');
 end loop;
 perform fixture_assert((select count(*)=3 and bool_and(relrowsecurity and relforcerowsecurity) from pg_class c
  join pg_namespace n on n.oid=c.relnamespace where n.nspname='player_support' and c.relkind='r'),'all private tables FORCE RLS');
 perform fixture_assert((select count(*)=0 from pg_policies where schemaname='player_support'),'no client RLS policies');
 f:='public.vq_player_feedback_gateway_v1(uuid,text,jsonb)'::regprocedure;
 perform fixture_assert(not has_function_privilege('anon',f,'EXECUTE'),'anon cannot call privileged RPC');
 perform fixture_assert(not has_function_privilege('authenticated',f,'EXECUTE'),'authenticated cannot call privileged RPC');
 perform fixture_assert(has_function_privilege('service_role',f,'EXECUTE'),'only service role can call privileged RPC');
 perform fixture_assert((select prosecdef and proconfig=array['search_path=""'] from pg_proc where oid=f),'definer has empty search path');
 perform fixture_assert(not has_table_privilege('anon','premium_content.questions','SELECT'),'question reporting grants no private read');
end;
$$;

-- Exercise actual role permission errors, not just catalog privilege predicates.
set role anon;
do $$ begin
 begin perform * from player_support.tickets; raise exception 'anon SELECT unexpectedly allowed'; exception when insufficient_privilege then null; end;
 begin perform public.vq_player_feedback_gateway_v1(null,'submit','{}'); raise exception 'anon RPC unexpectedly allowed'; exception when insufficient_privilege then null; end;
end; $$;
reset role;
set role authenticated;
do $$ begin
 begin update player_support.tickets set status='resolved'; raise exception 'authenticated UPDATE unexpectedly allowed'; exception when insufficient_privilege then null; end;
 begin perform public.vq_player_feedback_gateway_v1(null,'submit','{}'); raise exception 'authenticated RPC unexpectedly allowed'; exception when insufficient_privilege then null; end;
end; $$;
reset role;
set role service_role;
do $$ declare r jsonb; begin
 begin perform * from player_support.tickets; raise exception 'service direct SELECT unexpectedly allowed'; exception when insufficient_privilege then null; end;
 r:=public.vq_player_feedback_gateway_v1(null,'submit','{"request_id":"20000000-0000-4000-8000-000000000001","topic":"wrong_answer","question_id":"gq-opaque-private-reference","locale":"en","mode":"premium-training","platform":"web","version":"3.6"}');
 if r->>'ok'<>'true' then raise exception 'actual service-only guest submission failed: %',r; end if;
end; $$;
reset role;

do $$
declare r jsonb; again jsonb; b jsonb; before_count bigint; k text; value jsonb; locale text; topic text; uid uuid;
begin
 b:=fixture_body('{"request_id":"20000000-0000-4000-8000-000000000002","message":" \t\n","reply_email":""}');
 r:=public.vq_player_feedback_gateway_v1(null,'submit',b);
 perform fixture_assert(r->>'ok'='true' and r->>'duplicate'='false' and r->>'ticket_reference' ~ '^VQ-[A-F0-9]{20}$','guest reason-only creates a random receipt');
 perform fixture_assert((select message is null and reply_email is null and not verified_account from player_support.tickets where request_id=(b->>'request_id')::uuid),'blank optional values become null');
 perform fixture_assert((select count(*)=4 from jsonb_object_keys(r)),'submit receipt has only four documented fields');
 again:=public.vq_player_feedback_gateway_v1(null,'submit',b-'message'-'reply_email');
 perform fixture_assert(again->>'duplicate'='true' and again->>'ticket_reference'=r->>'ticket_reference' and again->>'received_at'=r->>'received_at','normalized idempotent retry returns original receipt');
 perform fixture_assert((select count(*)=1 from player_support.tickets where request_id=(b->>'request_id')::uuid),'retry creates no duplicate row');
 perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',b||'{"message":"changed"}')->>'error'='request_conflict','same request with changed body conflicts');
 perform fixture_assert(public.vq_player_feedback_gateway_v1('10000000-0000-4000-8000-000000000001','submit',b)->>'error'='request_conflict','same request cannot switch verified actor');
 perform fixture_assert((select calls=2 from player_support.rate_limits where bucket_key='global:minute'),'retry and conflicts do not spend rate tokens');

 foreach locale in array array['en','zh-CN','es','pt-BR','ja','de','fr'] loop
  r:=public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(jsonb_build_object('locale',locale,'topic','translation_issue')));
  perform fixture_assert(r->>'ok'='true','all supported locale submissions '||locale);
 end loop;
 foreach topic in array array['wrong_answer','unclear_question','broken_question','translation_issue'] loop
  perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(jsonb_build_object('topic',topic))-'question_id')->>'error'='invalid_request','question category requires reference '||topic);
 end loop;
 foreach topic in array array['technical_issue','suggestion','complaint','contact','general-game'] loop
  r:=public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(jsonb_build_object('topic',topic,'question_id',null)));
  perform fixture_assert(r->>'ok'='true','general topic works without question '||topic);
 end loop;
 foreach k in array array['puzzle-lab:v1:ordering:fixtureseed:3','visual-arcade:v1:odd-1','legacy:v1:abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcd','legacy:v1:abc4242424242424242def','gq-private-question-not-existing'] loop
  perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(jsonb_build_object('question_id',k)))->>'ok'='true','opaque safe question reference '||k);
 end loop;
 foreach k in array array['web','android','ios'] loop
  perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(jsonb_build_object('platform',k)))->>'ok'='true','supported platform '||k);
 end loop;
 r:=public.vq_player_feedback_gateway_v1('10000000-0000-4000-8000-000000000001','submit',fixture_body('{"mode":"premium-training","reply_email":" player@example.invalid ","message":"密码重置失败，收不到验证码"}'));
 perform fixture_assert(r->>'ok'='true','confirmed account can report private question without membership lookup');
 perform fixture_assert((select verified_account and reply_email='player@example.invalid' from player_support.tickets where ticket_reference=r->>'ticket_reference'),'only explicitly supplied reply email retained');

 before_count:=(select count(*) from player_support.tickets);
 foreach uid in array array['10000000-0000-4000-8000-000000000004'::uuid,'10000000-0000-4000-8000-000000000006'::uuid,
  '10000000-0000-4000-8000-000000000007'::uuid,'10000000-0000-4000-8000-000000000008'::uuid,'10000000-0000-4000-8000-000000000099'::uuid] loop
  perform fixture_assert(public.vq_player_feedback_gateway_v1(uid,'submit',fixture_body())->>'error'='invalid_session','DB rejects unusable verified identity '||uid);
 end loop;
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body())->>'error'='server_only','user JWT context cannot invoke service gateway');
 perform set_config('request.jwt.claim.sub','',true);

 foreach k in array array['question_text','answer','options','card_number','password','token','user_id','status','ip','user_agent'] loop
  perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(jsonb_build_object(k,'forbidden')))->>'error'='invalid_request','reject unapproved payload field '||k);
 end loop;
 foreach k in array array['request_id','topic','locale','mode','platform','version'] loop
  perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body()-k)->>'error'='invalid_request','required field '||k);
  foreach value in array array['null'::jsonb,'123'::jsonb,'true'::jsonb,'[]'::jsonb,'{}'::jsonb] loop
   perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(jsonb_build_object(k,value)))->>'error'='invalid_request','required field rejects wrong type '||k||' '||value::text);
  end loop;
 end loop;
 foreach k in array array['question_id','message','reply_email'] loop
  foreach value in array array['123'::jsonb,'true'::jsonb,'[]'::jsonb,'{}'::jsonb] loop
   perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(jsonb_build_object(k,value)))->>'error'='invalid_request','optional field rejects wrong type '||k||' '||value::text);
  end loop;
 end loop;
 foreach value in array array['null'::jsonb,'123'::jsonb,'true'::jsonb,'[]'::jsonb,'{}'::jsonb] loop
  perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',value)->>'error'='invalid_request','nonobject/empty payload rejected '||value::text);
 end loop;
 for value in select x from jsonb_array_elements('[{"request_id":"bad"},{"locale":"EN"},{"topic":"refund"},{"mode":"../secret"},{"platform":"windows"},{"version":"3.6\n"},{"question_id":"question has spaces"},{"reply_email":"x@y"},{"reply_email":"玩家@example.invalid"},{"reply_email":"Name <x@example.invalid>"}]') x loop
  perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(value))->>'error'='invalid_request','invalid scalar value rejected '||value::text);
 end loop;
 perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(jsonb_build_object('message',repeat('😀',1501))))->>'error'='invalid_request','message length is Unicode codepoints');
 perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(jsonb_build_object('message','x'||chr(1))))->>'error'='invalid_request','message control characters rejected');
 perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(jsonb_build_object('message',repeat('a',9000))))->>'error'='invalid_request','RPC payload byte limit applies independently');
 perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(jsonb_build_object('reply_email',repeat('a',243)||'@example.invalid')))->>'error'='invalid_request','reply email length limit');

 foreach k in array array['Bearer abcdefghijklmnop','eyJabcdef.abcdefghi.abcdefghi','sk_live_abcdefgh12345678','sb_secret_abcdefgh12345678',
  'password: example-secret','CVV=123','密码：示例秘密','4242 4242 4242 4242','4012888888881881','378282246310005'] loop
  perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(jsonb_build_object('message',k)))->>'error'='sensitive_information','structured sensitive information rejected');
 end loop;
 perform fixture_assert((select count(*)=before_count from player_support.tickets),'rejected requests create no private rows');
 foreach k in array array['Forgot password','I cannot receive a verification code','密码重置失败','验证码一直收不到','The password reset page does not load.','Order reference 1234567890123','Reference abc4242424242424242def'] loop
  perform fixture_assert(not player_support.contains_sensitive_information(k),'legitimate help wording is not a credential '||k);
  perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(jsonb_build_object('topic','contact','message',k)))->>'ok'='true','legitimate help reaches inbox '||k);
 end loop;
 perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body(jsonb_build_object('message',repeat('😀',1500))))->>'ok'='true','1500 multibyte Unicode codepoints accepted');
end;
$$;

do $$
declare r jsonb; detail jsonb; old_time text; ref text; uid uuid; value jsonb; n bigint;
begin
 select ticket_reference into ref from player_support.tickets where reply_email='player@example.invalid';
 foreach uid in array array[null::uuid,'10000000-0000-4000-8000-000000000001'::uuid,'10000000-0000-4000-8000-000000000003'::uuid,'10000000-0000-4000-8000-000000000005'::uuid] loop
  perform fixture_assert(public.vq_player_feedback_gateway_v1(uid,'admin_list','{}')->>'error'='admin_required','guest/user/user_metadata/string admin cannot list');
  perform fixture_assert(public.vq_player_feedback_gateway_v1(uid,'admin_get',jsonb_build_object('ticket_reference',ref))->>'error'='admin_required','unauthorized actor cannot read a ticket');
  perform fixture_assert(public.vq_player_feedback_gateway_v1(uid,'admin_set_status',jsonb_build_object('ticket_reference',ref))->>'error'='admin_required','unauthorized actor cannot modify status');
 end loop;
 uid:='10000000-0000-4000-8000-000000000002';
 r:=public.vq_player_feedback_gateway_v1(uid,'admin_list','{"limit":2,"offset":0}');
 perform fixture_assert(r->>'ok'='true' and jsonb_array_length(r->'items')=2 and r->>'has_more'='true','admin bounded queue and pagination');
 perform fixture_assert(not ((r->'items'->0) ?| array['message','reply_email','user_id','request_id','request_sha256']),'admin list minimizes sensitive data');
 r:=public.vq_player_feedback_gateway_v1(uid,'admin_list','{"limit":20,"status":"open","topic":"translation_issue"}');
 perform fixture_assert(jsonb_array_length(r->'items')=7,'admin status/topic filter');
 detail:=public.vq_player_feedback_gateway_v1(uid,'admin_get',jsonb_build_object('ticket_reference',ref));
 perform fixture_assert(detail->'ticket'->>'reply_email'='player@example.invalid' and detail->'ticket'->>'message'='密码重置失败，收不到验证码','verified manager can actually read submitted message and optional email');
 perform fixture_assert(not ((detail->'ticket') ?| array['user_id','request_id','request_sha256','ip','user_agent']),'admin details omit raw auth identity and idempotency data');
 old_time:=detail->'ticket'->>'updated_at';
 r:=public.vq_player_feedback_gateway_v1(uid,'admin_set_status',jsonb_build_object('ticket_reference',ref,'status','in_progress','expected_updated_at',old_time));
 perform fixture_assert(r->>'ok'='true' and r->>'status'='in_progress' and (r->>'updated_at')::timestamptz>old_time::timestamptz,'manager updates only status with optimistic lock');
 perform fixture_assert((select count(*)=1 from player_support.status_events),'status change writes minimal audit event');
 perform fixture_assert(public.vq_player_feedback_gateway_v1(uid,'admin_set_status',jsonb_build_object('ticket_reference',ref,'status','resolved','expected_updated_at',old_time))->>'error'='status_conflict','stale status change cannot overwrite newer action');
 old_time:=r->>'updated_at';
 r:=public.vq_player_feedback_gateway_v1(uid,'admin_set_status',jsonb_build_object('ticket_reference',ref,'status','in_progress','expected_updated_at',old_time));
 perform fixture_assert(r->>'ok'='true' and r->>'updated_at'=old_time,'same-state write has no new timestamp');
 perform fixture_assert((select count(*)=1 from player_support.status_events),'same-state write has no duplicate event');
 r:=public.vq_player_feedback_gateway_v1(uid,'admin_set_status',jsonb_build_object('ticket_reference',ref,'status','resolved','expected_updated_at',old_time));
 perform fixture_assert(r->>'ok'='true' and r->>'status'='resolved','manager can mark feedback resolved');
 perform fixture_assert((select message='密码重置失败，收不到验证码' and reply_email='player@example.invalid' from player_support.tickets where ticket_reference=ref),'status action cannot rewrite feedback');
 perform fixture_assert(public.vq_player_feedback_gateway_v1(uid,'admin_get','{"ticket_reference":"VQ-00000000000000000000"}')->>'error'='ticket_not_found','unknown reference returns controlled 404 code');
 for value in select x from jsonb_array_elements('[{"limit":0},{"limit":21},{"limit":1.5},{"limit":"2"},{"limit":null},{"offset":10001},{"offset":-1},{"offset":null},{"status":null},{"status":"all"},{"topic":"unknown"},{"message":"not allowed"}]') x loop
  perform fixture_assert(public.vq_player_feedback_gateway_v1(uid,'admin_list',value)->>'error'='invalid_request','admin list rejects invalid filter '||value::text);
 end loop;
 for value in select x from jsonb_array_elements('[{"status":"deleted"},{"status":null},{"expected_updated_at":"tomorrow"},{"expected_updated_at":"2026-99-99T00:00:00Z"},{"message":"replace"},{"reply_email":"replace@example.invalid"}]') x loop
  perform fixture_assert(public.vq_player_feedback_gateway_v1(uid,'admin_set_status',jsonb_build_object('ticket_reference',ref,'status','resolved','expected_updated_at',r->>'updated_at')||value)->>'error'='invalid_request','status action rejects unsafe value '||value::text);
 end loop;
 perform fixture_assert(public.vq_player_feedback_gateway_v1(uid,'delete',jsonb_build_object('ticket_reference',ref))->>'error'='invalid_request','no arbitrary delete action');
 update auth.users set raw_app_meta_data='{}' where id=uid;
 perform fixture_assert(public.vq_player_feedback_gateway_v1(uid,'admin_get',jsonb_build_object('ticket_reference',ref))->>'error'='admin_required','DB immediately respects revoked manager role');
 update auth.users set raw_app_meta_data='{"premium_editor":true}' where id=uid;
end;
$$;

-- Limits use real database state and the same atomic write path as submission.
do $$
declare r jsonb; b jsonb; bucket text; cap integer; ref text; n bigint; key text; i integer;
begin
 b:=fixture_body();
 delete from player_support.rate_limits;
 r:=public.vq_player_feedback_gateway_v1(null,'submit',b);
 for bucket,cap in select * from (values('global:minute',60),('global:hour',600),('global:day',3000),('guest:hour',120),('guest:day',600)) x(k,c) loop
  update player_support.rate_limits set calls=0,window_at=clock_timestamp();
  update player_support.rate_limits set calls=cap where bucket_key=bucket;
  n:=(select count(*) from player_support.tickets);
  r:=public.vq_player_feedback_gateway_v1(null,'submit',fixture_body());
  perform fixture_assert(r->>'error'='rate_limited' and (r->>'retry_after_seconds')::integer between 1 and 86400,'real enforced shared bucket '||bucket);
  perform fixture_assert((select count(*)=n from player_support.tickets),'rate denial creates no ticket '||bucket);
  perform fixture_assert((select calls=cap from player_support.rate_limits where bucket_key=bucket),'rate denial does not charge exhausted bucket '||bucket);
  perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',b)->>'duplicate'='true','committed receipt survives exhausted bucket '||bucket);
 end loop;
 update player_support.rate_limits set calls=0,window_at=clock_timestamp();
 key:='account:hour:'||encode(extensions.digest(convert_to('vq-player-feedback-actor:v1:10000000-0000-4000-8000-000000000001','UTF8'),'sha256'),'hex');
 for i in 1..20 loop
  perform fixture_assert(public.vq_player_feedback_gateway_v1('10000000-0000-4000-8000-000000000001','submit',fixture_body())->>'ok'='true','20 accepted account submissions '||i);
 end loop;
 perform fixture_assert(public.vq_player_feedback_gateway_v1('10000000-0000-4000-8000-000000000001','submit',fixture_body())->>'error'='rate_limited','account hour limit is enforced');
 perform fixture_assert((select calls=20 and bucket_key not like '%10000000%' from player_support.rate_limits where bucket_key=key),'account rate state stores digest only');
 update player_support.rate_limits set window_at=clock_timestamp()-interval '2 hours' where bucket_key=key;
 perform fixture_assert(public.vq_player_feedback_gateway_v1('10000000-0000-4000-8000-000000000001','submit',fixture_body())->>'ok'='true','expired account window resets');
 perform fixture_assert((select calls=1 from player_support.rate_limits where bucket_key=key),'reset starts one new counter');
 perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body())->>'ok'='true','guest does not inherit another account counter');

 -- One fixture ticket expires; the new receipt drives bounded removal and FK cleanup.
 select ticket_reference into ref from player_support.tickets where status='resolved' limit 1;
 update player_support.tickets set received_at=clock_timestamp()-interval '91 days' where ticket_reference=ref;
 perform fixture_assert(public.vq_player_feedback_gateway_v1('10000000-0000-4000-8000-000000000002','admin_get',jsonb_build_object('ticket_reference',ref))->>'error'='ticket_not_found','expired ticket excluded before physical cleanup');
 insert into player_support.rate_limits values('expired-fixture-bucket',clock_timestamp()-interval '3 days',1);
 perform fixture_assert(public.vq_player_feedback_gateway_v1(null,'submit',fixture_body())->>'ok'='true','valid activity performs bounded retention cleanup');
 perform fixture_assert(not exists(select 1 from player_support.tickets where ticket_reference=ref),'old ticket physically removed on activity');
 perform fixture_assert(not exists(select 1 from player_support.status_events),'old ticket status events cascade with retention');
 perform fixture_assert(not exists(select 1 from player_support.rate_limits where bucket_key='expired-fixture-bucket'),'old digest rate bucket removed on activity');
 perform fixture_assert((select jsonb_object_agg(name,enabled)='{"live_checkout":false,"existing_subscription":true}'::jsonb from general_billing.release_control),'billing and release switches unchanged');
 perform fixture_assert((select answer='must never leave the private source' from premium_content.questions),'private source question unchanged');
 perform fixture_assert(not exists(select 1 from information_schema.columns where table_schema='player_support' and column_name in
  ('user_id','ip','user_agent','token','authorization','body','request_body','answer','question_text','card_number','password')),'storage contains no raw identity/credential/answer/request-cache columns');
end;
$$;

-- Real separate PostgreSQL connections contend for the actual gateway lock.
-- The connection password below is the synthetic CI PostgreSQL fixture value.
create extension dblink with schema extensions;
select extensions.dblink_connect('feedback_a',format('host=127.0.0.1 port=%s dbname=%L user=postgres password=postgres connect_timeout=5',current_setting('port'),current_database()));
select extensions.dblink_connect('feedback_b',format('host=127.0.0.1 port=%s dbname=%L user=postgres password=postgres connect_timeout=5',current_setting('port'),current_database()));
select extensions.dblink_exec('feedback_a','set role service_role');
select extensions.dblink_exec('feedback_b','set role service_role');
delete from player_support.rate_limits;
do $$
declare a jsonb; b jsonb; a_pid integer; b_pid integer; deadline timestamptz; lock_key bigint;
begin
 select pid into a_pid from extensions.dblink('feedback_a','select pg_backend_pid()') r(pid integer);
 select pid into b_pid from extensions.dblink('feedback_b','select pg_backend_pid()') r(pid integer);
 lock_key:=hashtextextended('vq-player-feedback-submit:v1',0);
 perform pg_advisory_lock(lock_key);
 begin
  perform extensions.dblink_send_query('feedback_a',$q$select public.vq_player_feedback_gateway_v1(null,'submit',public.fixture_body('{"request_id":"30000000-0000-4000-8000-000000000001"}'))$q$);
  perform extensions.dblink_send_query('feedback_b',$q$select public.vq_player_feedback_gateway_v1(null,'submit',public.fixture_body('{"request_id":"30000000-0000-4000-8000-000000000001"}'))$q$);
  deadline:=clock_timestamp()+interval '5 seconds';
  loop
   exit when (select count(*)=2 from pg_locks where locktype='advisory' and not granted and pid in (a_pid,b_pid));
   if clock_timestamp()>deadline then raise exception 'Concurrent submissions did not both wait for the actual lock'; end if;
   perform pg_sleep(0.01);
  end loop;
  perform pg_advisory_unlock(lock_key);
 exception when others then perform pg_advisory_unlock(lock_key); raise; end;
 select result into a from extensions.dblink_get_result('feedback_a') r(result jsonb);
 select result into b from extensions.dblink_get_result('feedback_b') r(result jsonb);
 perform * from extensions.dblink_get_result('feedback_a') r(result jsonb);
 perform * from extensions.dblink_get_result('feedback_b') r(result jsonb);
 perform fixture_assert(a->>'ok'='true' and b->>'ok'='true' and a->>'ticket_reference'=b->>'ticket_reference','concurrent retries receive one committed ticket');
 perform fixture_assert((a->>'duplicate')::boolean<>(b->>'duplicate')::boolean,'exactly one concurrent caller creates the receipt');
 perform fixture_assert((select count(*)=1 from player_support.tickets where request_id='30000000-0000-4000-8000-000000000001'),'real concurrent requests create only one row');
 perform fixture_assert((select calls=1 from player_support.rate_limits where bucket_key='global:minute'),'real concurrent retry charges a single rate token');
end;
$$;
update player_support.rate_limits set calls=59,window_at=clock_timestamp() where bucket_key='global:minute';
do $$
declare a jsonb; b jsonb; a_pid integer; b_pid integer; deadline timestamptz; lock_key bigint;
begin
 select pid into a_pid from extensions.dblink('feedback_a','select pg_backend_pid()') r(pid integer);
 select pid into b_pid from extensions.dblink('feedback_b','select pg_backend_pid()') r(pid integer);
 lock_key:=hashtextextended('vq-player-feedback-submit:v1',0);
 perform pg_advisory_lock(lock_key);
 begin
  perform extensions.dblink_send_query('feedback_a',$q$select public.vq_player_feedback_gateway_v1(null,'submit',public.fixture_body('{"request_id":"30000000-0000-4000-8000-000000000002"}'))$q$);
  perform extensions.dblink_send_query('feedback_b',$q$select public.vq_player_feedback_gateway_v1(null,'submit',public.fixture_body('{"request_id":"30000000-0000-4000-8000-000000000003"}'))$q$);
  deadline:=clock_timestamp()+interval '5 seconds';
  loop
   exit when (select count(*)=2 from pg_locks where locktype='advisory' and not granted and pid in (a_pid,b_pid));
   if clock_timestamp()>deadline then raise exception 'Concurrent limit checks did not both wait for the actual lock'; end if;
   perform pg_sleep(0.01);
  end loop;
  perform pg_advisory_unlock(lock_key);
 exception when others then perform pg_advisory_unlock(lock_key); raise; end;
 select result into a from extensions.dblink_get_result('feedback_a') r(result jsonb);
 select result into b from extensions.dblink_get_result('feedback_b') r(result jsonb);
 perform * from extensions.dblink_get_result('feedback_a') r(result jsonb);
 perform * from extensions.dblink_get_result('feedback_b') r(result jsonb);
 perform fixture_assert((a->>'ok')::boolean<>(b->>'ok')::boolean,'only one competing request gets final shared rate token');
 perform fixture_assert(coalesce(a->>'error',b->>'error')='rate_limited','losing concurrent request is explicitly rate limited');
 perform fixture_assert((select calls=60 from player_support.rate_limits where bucket_key='global:minute'),'concurrency cannot exceed global cap');
 perform fixture_assert((select count(*)=1 from player_support.tickets where request_id in ('30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003')),'only accepted competing request is persisted');
end;
$$;
select extensions.dblink_disconnect('feedback_a');
select extensions.dblink_disconnect('feedback_b');

select jsonb_build_object('assertions',(select count(*) from fixture_assertions),'tickets',(select count(*) from player_support.tickets),
 'result','PASS: actual SQL submission, ACL/RLS, optional Auth, privacy, concurrent idempotency and rate limits, manager inbox') as result;

-- Draft v2 migration must be tested against the real PostgreSQL gateway, not
-- only the mocked Edge transport. This disposable fixture never touches production.
\ir ../supabase/migrations/20261216020000_private_question_evidence.sql

do $$
declare f oid:='public.vq_player_feedback_gateway_v2(uuid,text,jsonb)'::regprocedure;
 r text;
begin
 foreach r in array array['anon','authenticated','service_role'] loop
  perform fixture_assert(not has_schema_privilege(r,'player_support','USAGE'),r||' v2 inherits private schema denial');
  perform fixture_assert(not has_table_privilege(r,'player_support.tickets','SELECT,INSERT,UPDATE,DELETE,TRUNCATE'),r||' v2 has no direct table rights');
  perform fixture_assert(not has_function_privilege(r,'player_support.valid_question_snapshot(jsonb)','EXECUTE'),r||' v2 validation helper is private');
 end loop;
 perform fixture_assert(not has_function_privilege('anon',f,'EXECUTE') and not has_function_privilege('authenticated',f,'EXECUTE'),'v2 RPC unavailable to public clients');
 perform fixture_assert(has_function_privilege('service_role',f,'EXECUTE'),'v2 RPC available to service role only');
 perform fixture_assert((select prosecdef and proconfig=array['search_path=""'] from pg_proc where oid=f),'v2 wrapper has empty search path');
 perform fixture_assert((select relrowsecurity and relforcerowsecurity from pg_class where oid='player_support.tickets'::regclass),'v2 keeps forced RLS');
 perform fixture_assert(not exists(select 1 from player_support.tickets where question_snapshot is not null),'existing v1 tickets retain no snapshot');
end;
$$;

set role anon;
do $$ begin
 begin perform public.vq_player_feedback_gateway_v2(null,'submit','{}'); raise exception 'anon v2 unexpectedly allowed'; exception when insufficient_privilege then null; end;
end; $$;
reset role;
set role authenticated;
do $$ begin
 begin perform public.vq_player_feedback_gateway_v2(null,'admin_get','{}'); raise exception 'authenticated v2 unexpectedly allowed'; exception when insufficient_privilege then null; end;
end; $$;
reset role;

-- Earlier v1 contention test intentionally exhausted the shared minute bucket.
delete from player_support.rate_limits;
set role service_role;
do $$ declare r jsonb; begin
 begin perform * from player_support.tickets; raise exception 'v2 service direct SELECT unexpectedly allowed'; exception when insufficient_privilege then null; end;
 r:=public.vq_player_feedback_gateway_v2(null,'submit','{"request_id":"40000000-0000-4000-8000-000000000001","topic":"unclear_question","question_id":"public-fixture-service-evidence","locale":"en","mode":"free-library","platform":"web","version":"3.6","question_snapshot":{"prompt":"Next after 2?","options":["3","4"]}}');
 if r->>'ok' is distinct from 'true' or r ? 'question_snapshot' then raise exception 'v2 service entry failed, error code: %',coalesce(r->>'error','unexpected receipt shape'); end if;
end; $$;
reset role;

delete from player_support.rate_limits;
do $$
declare s jsonb:='{"prompt":"What is next in 2, 5, 8, 11?","options":["12","14","15"],"selected_index":0,"revealed_index":1,"limit_seconds":45}';
 b jsonb; r jsonb; again jsonb; ref text; detail jsonb; before_count bigint; bad jsonb; admin_id uuid:='10000000-0000-4000-8000-000000000002';
begin
 b:=fixture_body(jsonb_build_object('mode','free-library','question_id','public-fixture-sequence','question_snapshot',s));
 r:=public.vq_player_feedback_gateway_v2(null,'submit',b);
 perform fixture_assert(r->>'ok'='true' and r->>'duplicate'='false','v2 public-question evidence accepted');
 ref:=r->>'ticket_reference';
 perform fixture_assert((select count(*)=4 from jsonb_object_keys(r)) and not (r ? 'question_snapshot'),'v2 receipt never echoes private snapshot');
 perform fixture_assert((select question_snapshot=s from player_support.tickets where ticket_reference=ref),'v2 stores bounded ordered evidence exactly');
 again:=public.vq_player_feedback_gateway_v2(null,'submit',b);
 perform fixture_assert(again->>'duplicate'='true' and again->>'ticket_reference'=ref,'v2 identical retry returns original receipt');
 perform fixture_assert(public.vq_player_feedback_gateway_v2(null,'submit',jsonb_set(b,'{question_snapshot,selected_index}','1'))->>'error'='request_conflict','v2 same UUID with different evidence fails closed');
 perform fixture_assert(public.vq_player_feedback_gateway_v2(null,'submit',b-'question_snapshot')->>'error'='request_conflict','v2 same UUID cannot silently omit previous evidence');
 perform fixture_assert((select calls=1 from player_support.rate_limits where bucket_key='global:minute'),'v2 retries and conflicts charge only one rate token');
 perform fixture_assert((select count(*)=1 from player_support.tickets where request_id=(b->>'request_id')::uuid),'v2 retry and conflicts create just one row');

 detail:=public.vq_player_feedback_gateway_v2(admin_id,'admin_get',jsonb_build_object('ticket_reference',ref));
 perform fixture_assert(detail->'ticket'->'question_snapshot'=s,'v2 manager detail returns question evidence');
 perform fixture_assert(public.vq_player_feedback_gateway_v2(null,'admin_get',jsonb_build_object('ticket_reference',ref))->>'error'='admin_required','v2 guest cannot read evidence');
 perform fixture_assert(public.vq_player_feedback_gateway_v2('10000000-0000-4000-8000-000000000001','admin_get',jsonb_build_object('ticket_reference',ref))->>'error'='admin_required','v2 ordinary verified account cannot read evidence');
 perform fixture_assert(public.vq_player_feedback_gateway_v2('10000000-0000-4000-8000-000000000003','admin_get',jsonb_build_object('ticket_reference',ref))->>'error'='admin_required','v2 untrusted user_metadata cannot grant admin access');
 detail:=public.vq_player_feedback_gateway_v2(admin_id,'admin_list','{}');
 perform fixture_assert(detail->>'ok'='true' and not exists(select 1 from jsonb_array_elements(detail->'items') as items(value) where items.value ? 'question_snapshot'),'v2 list does not expose evidence');
 detail:=public.vq_player_feedback_gateway_v1(admin_id,'admin_get',jsonb_build_object('ticket_reference',ref));
 perform fixture_assert(detail->>'ok'='true' and not ((detail->'ticket') ? 'question_snapshot'),'v1 detail still preserves previous contract');

 before_count:=(select count(*) from player_support.tickets);
 for bad in select x from jsonb_array_elements('[null,{"prompt":"x","options":["a"]},{"prompt":"x","options":["a","b"],"selected_index":2},{"prompt":"x","options":["a","b"],"limit_seconds":301},{"prompt":"password: synthetic","options":["a","b"]},{"prompt":"x","options":["a","b"],"account":"forbidden"}]') x loop
  perform fixture_assert(public.vq_player_feedback_gateway_v2(null,'submit',fixture_body(jsonb_build_object('mode','free-library','question_snapshot',bad)))->>'error'='invalid_request','v2 rejects malformed or unsafe evidence');
 end loop;
 perform fixture_assert(public.vq_player_feedback_gateway_v2(null,'submit',fixture_body(jsonb_build_object('mode','free-library','question_snapshot',jsonb_set(s,'{prompt}',to_jsonb(repeat('x',1001))))))->>'error'='invalid_request','v2 rejects oversized prompt');
 perform fixture_assert(public.vq_player_feedback_gateway_v2(null,'submit',fixture_body(jsonb_build_object('mode','free-library','question_snapshot',s))-'question_id')->>'error'='invalid_request','reported evidence needs question reference');
 perform fixture_assert(public.vq_player_feedback_gateway_v2(null,'submit',fixture_body(jsonb_build_object('mode','premium-training','question_snapshot',s)))->>'error'='invalid_request','premium-mode evidence rejected before receipt');
 perform fixture_assert(public.vq_player_feedback_gateway_v2(null,'submit',fixture_body(jsonb_build_object('mode','contact','question_snapshot',s)))->>'error'='invalid_request','non-public mode evidence rejected');
 perform fixture_assert(public.vq_player_feedback_gateway_v2(null,'submit',fixture_body(jsonb_build_object('mode','free-library','topic','contact','question_snapshot',s)))->>'error'='invalid_request','non-question topic evidence rejected');
 perform fixture_assert(public.vq_player_feedback_gateway_v2(null,'submit',fixture_body(jsonb_build_object('mode','free-library','question_snapshot',jsonb_set(s,'{prompt}',to_jsonb('Player x@example.invalid'::text)))))->>'error'='invalid_request','email in evidence prompt rejected');
 perform fixture_assert(public.vq_player_feedback_gateway_v2(null,'submit',fixture_body(jsonb_build_object('mode','free-library','question_snapshot',jsonb_set(s,'{options,0}',to_jsonb('x@example.invalid'::text)))))->>'error'='invalid_request','email in evidence option rejected');
 perform fixture_assert(public.vq_player_feedback_gateway_v2(admin_id,'admin_get',jsonb_build_object('ticket_reference',ref,'question_snapshot',s))->>'error'='invalid_request','v2 admin request cannot attach evidence');
 perform fixture_assert((select count(*)=before_count from player_support.tickets),'v2 invalid payloads create no rows');
 perform fixture_assert((select question_snapshot=s from player_support.tickets where ticket_reference=ref),'v2 invalid payloads cannot modify existing evidence');

 r:=public.vq_player_feedback_gateway_v1(null,'submit',fixture_body());
 perform fixture_assert(r->>'ok'='true','old v1 intake still works after installing v2 migration');
 perform fixture_assert((select question_snapshot is null from player_support.tickets where ticket_reference=r->>'ticket_reference'),'old v1 submission neither requires nor stores evidence');
 r:=public.vq_player_feedback_gateway_v2(null,'submit',fixture_body());
 perform fixture_assert(r->>'ok'='true','new v2 intake also permits opt-out');
 perform fixture_assert((select question_snapshot is null from player_support.tickets where ticket_reference=r->>'ticket_reference'),'opt-out stores no evidence');

 update player_support.rate_limits set calls=60,window_at=clock_timestamp() where bucket_key='global:minute';
 perform fixture_assert(public.vq_player_feedback_gateway_v2(null,'submit',fixture_body(jsonb_build_object('mode','free-library','question_snapshot',s)))->>'error'='rate_limited','v2 preserves real v1 rate limit');
 perform fixture_assert(public.vq_player_feedback_gateway_v2(null,'submit',b)->>'duplicate'='true','v2 existing receipt survives exhausted bucket');
 update player_support.rate_limits set calls=0,window_at=clock_timestamp();
 update player_support.tickets set received_at=clock_timestamp()-interval '91 days' where ticket_reference=ref;
 perform fixture_assert(public.vq_player_feedback_gateway_v2(admin_id,'admin_get',jsonb_build_object('ticket_reference',ref))->>'error'='ticket_not_found','v2 expired evidence cannot be read');
 perform fixture_assert(public.vq_player_feedback_gateway_v2(null,'submit',fixture_body())->>'ok'='true','valid activity invokes existing retention cleanup');
 perform fixture_assert(not exists(select 1 from player_support.tickets where ticket_reference=ref),'v2 evidence is removed with expired ticket');
 perform fixture_assert((select jsonb_object_agg(name,enabled)='{"live_checkout":false,"existing_subscription":true}'::jsonb from general_billing.release_control),'v2 leaves billing gates untouched');
end;
$$;

select jsonb_build_object('assertions',(select count(*) from fixture_assertions),'result','PASS: v2 snapshot migration, service boundary, manager-only detail, opt-out, retry and retention') as result;


-- Required evidence and screenshot route (only isolated fixture rows).
\ir ../supabase/migrations/20261224233043_player_feedback_required_evidence.sql
delete from player_support.rate_limits;
do $$
declare b jsonb; r jsonb; ref text; shot text:='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCABAAGADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDxmiius8FeCv8AhMPt3/Ew+yfZfL/5Y+Zu3bv9oYxt/WtK9enQpupUdkiIQlOXLHc5OivWP+FK/wDUwf8Akn/9so/4Ur/1MH/kn/8AbK8/+28B/wA/Pwf+Rv8AUq/8v4o8nor1j/hSv/Uwf+Sf/wBso/4Ur/1MH/kn/wDbKP7bwH/Pz8H/AJB9Sr/y/ijyeivWP+FK/wDUwf8Akn/9so/4Ur/1MH/kn/8AbKP7bwH/AD8/B/5B9Sr/AMv4o8nor1j/AIUr/wBTB/5J/wD2yj/hSv8A1MH/AJJ//bKP7bwH/Pz8H/kH1Kv/AC/ijyeivQvE3wv/AOEd8PXWq/2x9o8jZ+6+zbN25wvXecdc9K89rtw2KpYmHPRd1t1/UxqUp03aasFesfBX/mOf9sP/AGpXk9esfBX/AJjn/bD/ANqVxZ3/ALhU+X5o2wX8ePz/ACPWKKKK/Pz3gooooAKKKKACiiigDk/iX/yT7VP+2X/o1K+e6+hPiX/yT7VP+2X/AKNSvnuvteHP91l/if5I8bMP4q9P8wr1j4K/8xz/ALYf+1K8nr1j4K/8xz/th/7Urrzv/cKny/NGWC/jx+f5HrFFFFfn57wUUUUAFFFFABRRRQByfxL/AOSfap/2y/8ARqV8919CfEv/AJJ9qn/bL/0alfPdfa8Of7rL/E/yR42YfxV6f5hXQ+F/GOoeEvtf2CG1k+07N/nqxxt3Yxhh/eNc9RXuVaUKsHCorpnFGTg+aO56F/wuLxD/AM+el/8AfqT/AOLo/wCFxeIf+fPS/wDv1J/8XXntFcf9lYP/AJ9o2+tVv5j0L/hcXiH/AJ89L/79Sf8AxdH/AAuLxD/z56X/AN+pP/i689oo/srB/wDPtB9arfzHoX/C4vEP/Pnpf/fqT/4uj/hcXiH/AJ89L/79Sf8Axdee0Uf2Vg/+faD61W/mPQv+FxeIf+fPS/8Av1J/8XR/wuLxD/z56X/36k/+Lrz2ij+ysH/z7QfWq38x2OufErWdf0efTLu2sEgn27mijcMNrBhjLEdQO1cdRRXVQw9KhHlpRsjKdSU3eTuf/9k='; n bigint; manager uuid:='10000000-0000-4000-8000-000000000002';
begin
 n:=(select count(*) from player_support.tickets);
 b:=fixture_body(jsonb_build_object('topic','technical_issue','mode','contact','question_id',null,'message','  ','reply_email',''));
 perform fixture_assert(public.vq_player_feedback_gateway_v3(null,'submit',b)->>'error'='missing_evidence','v3 blocks an empty report');
 perform fixture_assert(public.vq_player_feedback_gateway_v3(null,'submit',b||jsonb_build_object('screenshot_jpeg','not-an-image'))->>'error'='invalid_screenshot','v3 invalid screenshot rejected');
 perform fixture_assert((select count(*) from player_support.tickets)=n,'invalid reports write no tickets');
 r:=public.vq_player_feedback_gateway_v3(null,'submit',b||jsonb_build_object('screenshot_jpeg',shot));
 perform fixture_assert(r->>'ok'='true' and r->>'duplicate'='false' and not (r ? 'screenshot_jpeg'),'v3 screenshot only succeeds without leaking data');
 ref:=r->>'ticket_reference';
 perform fixture_assert((select screenshot_jpeg=shot from player_support.tickets where ticket_reference=ref),'private screenshot stored exactly');
 perform fixture_assert(public.vq_player_feedback_gateway_v3(null,'submit',b||jsonb_build_object('screenshot_jpeg',shot))->>'duplicate'='true','v3 identical screenshot retry deduplicated');
 perform fixture_assert(public.vq_player_feedback_gateway_v3(null,'admin_get',jsonb_build_object('ticket_reference',ref))->>'error'='admin_required','v3 guest cannot access screenshots');
 perform fixture_assert(public.vq_player_feedback_gateway_v3(manager,'admin_get',jsonb_build_object('ticket_reference',ref))->'ticket'->>'screenshot_jpeg'=shot,'v3 admin explicitly opens screenshot');
 perform fixture_assert(not has_function_privilege('anon','public.vq_player_feedback_gateway_v3(uuid,text,jsonb)','execute') and not has_function_privilege('authenticated','public.vq_player_feedback_gateway_v3(uuid,text,jsonb)','execute'),'v3 service-only entry');
 perform fixture_assert(not has_table_privilege('anon','player_support.tickets','select') and not has_table_privilege('authenticated','player_support.tickets','select'),'screenshot remains private');
end;
$$;
select jsonb_build_object('result','PASS: required evidence and private screenshot') as result;
