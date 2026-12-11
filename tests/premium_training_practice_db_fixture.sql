-- DISPOSABLE EMPTY DATABASE ONLY. All content here is synthetic, never production.
-- This runs every prior training suite before exercising the additive practice bank.
\set ON_ERROR_STOP on
\ir premium_training_all_tracks_db_fixture.sql

CREATE TEMP TABLE practice_before(relation_name text PRIMARY KEY,rows_json jsonb NOT NULL);
DO $snapshot$
DECLARE relation_name text; rows_json jsonb;
BEGIN
 FOREACH relation_name IN ARRAY ARRAY[
  'premium_learning.units','premium_learning.curated_reviews','premium_learning.unit_questions',
  'premium_learning.sessions','premium_learning.items','premium_learning.review_queue',
  'general_content.questions','general_content.daily_automation_policy_v1','general_content.daily_runs_v1',
  'general_content.daily_api_calls_v1','general_content.release_control','general_billing.release_control',
  'general_billing.fixture_entitlements'] LOOP
  EXECUTE format('SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb) FROM %s t',relation_name) INTO rows_json;
  INSERT INTO practice_before VALUES(relation_name,rows_json);
 END LOOP;
END $snapshot$;
\ir ../supabase/design/premium-training-practice-v1.sql

DO $preservation$
DECLARE old_row record; current_rows jsonb; value_json jsonb;
BEGIN
 FOR old_row IN SELECT * FROM practice_before LOOP
  IF old_row.relation_name='premium_learning.items' THEN
   SELECT COALESCE(jsonb_agg(to_jsonb(t)-'practice_base_problem_id'-'practice_assignment_sha256'
    ORDER BY (to_jsonb(t)-'practice_base_problem_id'-'practice_assignment_sha256')::text),'[]'::jsonb)
    INTO current_rows FROM premium_learning.items t;
  ELSE
   EXECUTE format('SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb) FROM %s t',old_row.relation_name) INTO current_rows;
  END IF;
  PERFORM public.all_tracks_assert(current_rows=old_row.rows_json,'practice migration preserves prior rows in '||old_row.relation_name);
 END LOOP;
 PERFORM public.all_tracks_assert(NOT EXISTS(SELECT 1 FROM premium_learning.practice_reviews),'migration seeds no practice content or receipts');
 PERFORM public.all_tracks_assert((SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid='premium_learning.practice_reviews'::regclass),
  'practice bank forces RLS');
 PERFORM public.all_tracks_assert(NOT has_schema_privilege('authenticated','premium_learning','USAGE')
  AND NOT has_schema_privilege('service_role','premium_learning','USAGE')
  AND NOT has_table_privilege('anon','premium_learning.practice_reviews','SELECT')
  AND NOT has_table_privilege('authenticated','premium_learning.practice_reviews','SELECT')
  AND NOT has_table_privilege('service_role','premium_learning.practice_reviews','INSERT')
  AND NOT has_function_privilege('service_role','premium_learning.practice_eligible_v1(text)','EXECUTE')
  AND NOT has_function_privilege('service_role','premium_learning.question_read_internal_v1(uuid,text)','EXECUTE')
  AND NOT has_function_privilege('authenticated','premium_learning.answer_check_internal_v1(uuid,text,integer)','EXECUTE')
  AND NOT has_function_privilege('service_role','premium_learning.localized_action_internal_v1(uuid,text,text,text,integer,integer)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.vq_premium_training_gateway_v1(uuid,text,jsonb)','EXECUTE')
  AND has_function_privilege('service_role','public.vq_premium_training_gateway_v1(uuid,text,jsonb)','EXECUTE'),
  'practice retains private bank and service-only gateway');
 value_json:=public.vq_premium_training_gateway_v1('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','overview','{"locale":"en"}');
 PERFORM public.all_tracks_assert(value_json#>>'{capabilities,unit_practice}'='true'
  AND (SELECT bool_and(v->>'practice_available'='false') FROM jsonb_array_elements(value_json->'units') v),
  'capability is explicit but no unit advertises an empty bank');
END $preservation$;

-- Synthetic receipts exercise integrity and delivery; they are not editorial evidence.
CREATE FUNCTION public.practice_fixture_seed(p_unit text,p_number integer,p_base integer DEFAULT NULL)
RETURNS text LANGUAGE plpgsql AS $seed$
DECLARE u premium_learning.units%ROWTYPE; payload jsonb; payload_text text; assignment_text text;
 qid text; source_hash text; stamp timestamptz; q general_content.questions%ROWTYPE; family text; base_id text;
BEGIN
 SELECT * INTO STRICT u FROM premium_learning.units WHERE unit_id=p_unit AND version=1;
 family:='fixture-'||p_unit||'-family-'||(COALESCE(p_base,p_number)%3);
 base_id:='fixture-'||p_unit||'-base-'||COALESCE(p_base,p_number);
 payload:=jsonb_build_object('tier','premium','question',jsonb_build_array(
  'Synthetic ongoing practice '||p_unit||' sample '||p_number||': which listed choice is second?',
  '这是专项练习'||p_unit||'的第'||p_number||'道合成测试题：哪个选项位于第二位？'),
  'options','[["first","甲"],["second","乙"],["third","丙"],["fourth","丁"]]'::jsonb,'correct',1,
  'explanation',jsonb_build_array(
   'The choices are explicitly ordered from first to fourth, so the second listed option is correct. This artificial question exists only to exercise database behavior, never to teach a real player.',
   '题目明确给出了四个选项的顺序，因此第二个选项处在第二位。这是一道专门为数据库行为验证而编写的合成测试题，不会发布给任何真实玩家，也不代表实际课程质量。'),
  'category',CASE u.track WHEN 'logic' THEN 'logic' WHEN 'planning' THEN 'logic' WHEN 'numbers' THEN 'math' WHEN 'probability' THEN 'math' ELSE u.track END,
  'difficulty','easy','reasoning_key','fixture-practice-'||p_unit||'-'||p_number,
  'hints','[["Read the order specified in the fixture.","阅读合成测试题中给出的明确顺序。"],["Compare the first and second listed positions.","比较第一个位置和第二个位置分别对应的选项。"],["Keep the option occupying the second listed position.","保留位于列表第二个位置的选项，并检查它与题目要求是否一致。"]]'::jsonb);
 qid:='gq-practice-'||substr(encode(extensions.digest(convert_to(payload::text,'UTF8'),'sha256'),'hex'),1,24);
 payload:=payload||jsonb_build_object('id',qid);payload_text:=payload::text;
 assignment_text:=jsonb_build_object('unit_id',p_unit,'unit_version',1,'pool','practice','family_id',family,
  'base_problem_id',base_id,'stage','foundation','question',payload)::text;
 INSERT INTO general_content.questions(question_id,question_en,question_zh,options_en,options_zh,correct_index,
  explanation_en,explanation_zh,hints_en,hints_zh,source_urls,source_mode)
 VALUES(qid,payload#>>'{question,0}',payload#>>'{question,1}','["first","second","third","fourth"]','["甲","乙","丙","丁"]',1,
  payload#>>'{explanation,0}',payload#>>'{explanation,1}',
  (SELECT jsonb_agg(v->0 ORDER BY ord) FROM jsonb_array_elements(payload->'hints') WITH ORDINALITY h(v,ord)),
  (SELECT jsonb_agg(v->1 ORDER BY ord) FROM jsonb_array_elements(payload->'hints') WITH ORDINALITY h(v,ord)),
  '[]','self_contained') RETURNING * INTO q;
 source_hash:=general_content.question_content_sha256_v1(q);stamp:=clock_timestamp();
 INSERT INTO premium_learning.practice_reviews(question_id,batch_id,unit_id,unit_version,pool,family_id,base_problem_id,stage,
  source_sha256,payload_canonical,payload_sha256,assignment_canonical,assignment_sha256,
  author_agent_id,author_evidence_id,author_evidence_sha256,blind_agent_id,blind_evidence_id,blind_evidence_sha256,
  editorial_agent_id,editorial_evidence_id,editorial_evidence_sha256,blind_selected_index,checks,approved_at)
 VALUES(qid,'foundation_practice_v1',p_unit,1,'practice',family,base_id,'foundation',source_hash,payload_text,
  encode(extensions.digest(convert_to(payload_text,'UTF8'),'sha256'),'hex'),assignment_text,
  encode(extensions.digest(convert_to(assignment_text,'UTF8'),'sha256'),'hex'),
  'fixture-author','fixture-author-'||qid,repeat('a',64),'fixture-blind','fixture-blind-'||qid,repeat('b',64),
  'fixture-editorial','fixture-editorial-'||qid,repeat('c',64),1,
  '{"structure":"PASS","answer":"PASS","translation":"PASS","source":"SELF_CONTAINED","safety":"PASS","play_value":"PASS","novelty":"PASS","unit_alignment":"PASS","pool_separation":"PASS"}',stamp);
 UPDATE general_content.questions SET editorial_status='approved',is_published=true,reviewed_at=stamp,published_at=stamp WHERE question_id=qid;
 RETURN qid;
END $seed$;

BEGIN;
SELECT public.all_tracks_fixture_seed('four_tracks_starter_v1');
SELECT public.practice_fixture_seed('logic-ordering',n) FROM generate_series(1,10) n;
SELECT public.practice_fixture_seed('logic-ordering',11,1);
SELECT public.practice_fixture_seed('patterns-differences',n) FROM generate_series(1,5) n;

-- A genuine ordinary-quiz fixture proves that the dedicated-bank wrappers do
-- not block unrelated approved ordinary content or its existing response shape.
INSERT INTO general_content.questions(question_id,question_en,question_zh,options_en,options_zh,correct_index,
 explanation_en,explanation_zh,hints_en,hints_zh,source_urls)
VALUES('gq-ordinary-practice-compat-fixture','Synthetic ordinary quiz compatibility asks which listed choice is second.',
 '这是普通问答兼容性的合成测试题，哪个选项排在第二位？','["first","second","third","fourth"]','["甲","乙","丙","丁"]',1,
 'The second option is explicitly second. This is synthetic fixture content only.',
 '第二个选项在第二位。这是只用于测试的合成题目。',
 '["Read the fixture order.","Compare each listed position.","Keep the second listed position."]',
 '["阅读测试题中的顺序。","比较每个选项的位置。","保留处于第二位的选项。"]','["https://example.org/synthetic-training-fixture"]');
INSERT INTO general_content.editorial_signoffs
 SELECT q.question_id,general_content.question_content_sha256_v1(q),'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
  'PASS','PASS','PASS','PASS','PASS','authenticated_editor',now()
 FROM general_content.questions q WHERE q.question_id='gq-ordinary-practice-compat-fixture';
UPDATE general_content.questions SET editorial_status='approved',is_published=true,reviewed_at=now(),published_at=now()
 WHERE question_id='gq-ordinary-practice-compat-fixture';

DO $practice_roundtrips$
#variable_conflict use_variable
DECLARE member uuid:=gen_random_uuid(); other_member uuid:=gen_random_uuid(); old_member uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
 request_json jsonb; result jsonb; started jsonb; overview_json jsonb; unit_json jsonb; old_progress jsonb;
 session_id uuid; qid text; n integer; value_json jsonb; item_row record;
BEGIN
 INSERT INTO auth.users VALUES(member,clock_timestamp()),(other_member,clock_timestamp());
 INSERT INTO general_billing.fixture_entitlements VALUES(member),(other_member);
 SELECT v INTO old_progress FROM jsonb_array_elements(premium_learning.units_overview_v1(old_member,'en',clock_timestamp())) v WHERE v->>'id'='logic-ordering';
 PERFORM public.all_tracks_assert((SELECT count(*)=16 FROM premium_learning.practice_eligible_v1('en'))
  AND (SELECT count(*)=16 FROM premium_learning.practice_eligible_v1('zh-CN'))
  AND NOT EXISTS(SELECT 1 FROM premium_learning.practice_eligible_v1('es')),'exact eligible practice bank is available only in reviewed languages');
 PERFORM public.all_tracks_assert((SELECT count(*)=180 FROM premium_learning.curated_eligible_v1('en')),'fixed course content remains separate and unchanged');
 result:=public.vq_general_premium_localized_action_v1(member,'get','zh-CN','gq-ordinary-practice-compat-fixture');
 PERFORM public.all_tracks_assert(result->>'ok'='true' AND jsonb_array_length(result#>'{question,options}')=4
  AND result#>>'{question,locale}'='zh-CN' AND NOT (result->'question' ? 'correct_index'),'ordinary bilingual reading remains compatible');
 result:=public.vq_general_premium_localized_action_v1(member,'answer','en','gq-ordinary-practice-compat-fixture',1);
 PERFORM public.all_tracks_assert(result->>'ok'='true' AND result->>'is_correct'='true' AND result->>'explanation' IS NOT NULL,
  'ordinary grading and explanation remain compatible');
 BEGIN
  UPDATE general_content.release_control SET enabled=false WHERE singleton=true;
  result:=public.vq_general_premium_question_read_v1(member,'gq-ordinary-practice-compat-fixture');
  PERFORM public.all_tracks_assert(result->>'reason'='content_not_available','closed content gate denies direct ordinary read');
  result:=public.vq_general_premium_answer_check_v1(member,'gq-ordinary-practice-compat-fixture',1);
  PERFORM public.all_tracks_assert(result->>'reason'='content_not_available','closed content gate denies direct ordinary answer');
  result:=public.vq_general_premium_question_index_v1(member,5);
  PERFORM public.all_tracks_assert(result->>'reason'='content_not_available','closed content gate denies ordinary index');
  result:=public.vq_general_premium_localized_action_v1(member,'list','en');
  PERFORM public.all_tracks_assert(result->>'reason'='content_not_available','closed content gate denies localized index');
  result:=public.vq_general_premium_localized_action_v1(member,'get','en','gq-ordinary-practice-compat-fixture');
  PERFORM public.all_tracks_assert(result->>'reason'='content_not_available','closed content gate denies localized read');
  result:=public.vq_general_premium_localized_action_v1(member,'answer','zh-CN','gq-ordinary-practice-compat-fixture',1);
  PERFORM public.all_tracks_assert(result->>'reason'='content_not_available','closed content gate denies localized answer');
  RAISE EXCEPTION 'rollback fixture content gate' USING ERRCODE='ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 BEGIN
  EXECUTE $stub$CREATE OR REPLACE FUNCTION general_billing.live_general_entitlement_check_v1(p_user_id uuid)
   RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS 'SELECT NULL::boolean'$stub$;
  result:=public.vq_general_premium_question_read_v1(member,'gq-ordinary-practice-compat-fixture');
  PERFORM public.all_tracks_assert(result->>'reason'='entitlement_not_available','NULL entitlement denies direct ordinary read');
  result:=public.vq_general_premium_answer_check_v1(member,'gq-ordinary-practice-compat-fixture',1);
  PERFORM public.all_tracks_assert(result->>'reason'='entitlement_not_available','NULL entitlement denies direct ordinary answer');
  result:=public.vq_general_premium_question_index_v1(member,5);
  PERFORM public.all_tracks_assert(result->>'reason'='entitlement_not_available','NULL entitlement denies ordinary index');
  result:=public.vq_general_premium_localized_action_v1(member,'list','en');
  PERFORM public.all_tracks_assert(result->>'reason'='entitlement_not_available','NULL entitlement denies localized index');
  result:=public.vq_general_premium_localized_action_v1(member,'get','en','gq-ordinary-practice-compat-fixture');
  PERFORM public.all_tracks_assert(result->>'reason'='entitlement_not_available','NULL entitlement denies localized read');
  result:=public.vq_general_premium_localized_action_v1(member,'answer','zh-CN','gq-ordinary-practice-compat-fixture',1);
  PERFORM public.all_tracks_assert(result->>'reason'='entitlement_not_available','NULL entitlement denies localized answer');
  result:=public.vq_premium_training_gateway_v1(member,'overview','{"locale":"en"}');
  PERFORM public.all_tracks_assert(result->>'reason'='entitlement_not_available','NULL entitlement denies training');
  RAISE EXCEPTION 'rollback fixture NULL entitlement stub' USING ERRCODE='ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',member::text,true);
  result:=public.vq_general_premium_question_read_v1(member,'gq-ordinary-practice-compat-fixture');
  PERFORM public.all_tracks_assert(result->>'reason'='server_only','authenticated context cannot call internal read via public wrapper');
  result:=public.vq_general_premium_answer_check_v1(member,'gq-ordinary-practice-compat-fixture',1);
  PERFORM public.all_tracks_assert(result->>'reason'='server_only','authenticated context cannot call internal answer via public wrapper');
  result:=public.vq_general_premium_question_index_v1(member,5);
  PERFORM public.all_tracks_assert(result->>'reason'='server_only','ordinary index remains server-only');
  RAISE EXCEPTION 'rollback fixture authenticated context' USING ERRCODE='ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 result:=public.vq_general_premium_question_index_v1(member,10);
 PERFORM public.all_tracks_assert(result->>'ok'='true' AND NOT EXISTS(
  SELECT 1 FROM jsonb_array_elements_text(result->'question_ids') v WHERE v ~ '^gq-(course|practice)-'),
  'ordinary index cannot discover any dedicated course or practice question');
 result:=public.vq_general_premium_localized_action_v1(member,'list','en');
 PERFORM public.all_tracks_assert(result->>'ok'='true' AND NOT EXISTS(
  SELECT 1 FROM jsonb_array_elements_text(result->'question_ids') v WHERE v ~ '^gq-(course|practice)-')
  AND (result->>'available_count')::integer < 180,
  'localized ordinary index and available count exclude dedicated banks');
 FOR qid IN SELECT question_id FROM premium_learning.unit_questions WHERE pool='checkpoint'
  UNION ALL SELECT question_id FROM premium_learning.practice_reviews LOOP
  result:=public.vq_general_premium_question_read_v1(member,qid);
  PERFORM public.all_tracks_assert(result->>'reason'='content_not_available' AND NOT result ? 'question',
   'known dedicated ID cannot reveal hints through ordinary read');
  result:=public.vq_general_premium_answer_check_v1(member,qid,1);
  PERFORM public.all_tracks_assert(result->>'reason'='content_not_available' AND NOT result ? 'correct_index',
   'known dedicated ID cannot reveal an answer through ordinary grading');
  result:=public.vq_general_premium_localized_action_v1(member,'get','en',qid);
  PERFORM public.all_tracks_assert(result->>'reason'='content_not_available','localized get cannot bypass session exposure');
  result:=public.vq_general_premium_localized_action_v1(member,'answer','zh-CN',qid,1);
  PERFORM public.all_tracks_assert(result->>'reason'='content_not_available','localized answer cannot bypass session grading');
 END LOOP;
 FOR n IN 1..2 LOOP
  result:=public.vq_premium_training_gateway_v1(other_member,'start',jsonb_build_object('track','logic','unit_id','logic-exclusion',
   'mode',CASE WHEN n=1 THEN 'learn' ELSE 'checkpoint' END,'locale',CASE WHEN n=1 THEN 'en' ELSE 'zh-CN' END,'request_id',gen_random_uuid()));
  PERFORM public.all_tracks_assert(result->>'ok'='true','existing course modes still start after private reader extraction: '||result::text);
  value_json:=public.all_tracks_fixture_finish(other_member,(result#>>'{session,id}')::uuid);
  PERFORM public.all_tracks_assert(value_json#>>'{session,completed_at}' IS NOT NULL,'existing course modes still grade and complete through private reader');
 END LOOP;
 request_json:=jsonb_build_object('track','logic','unit_id','logic-ordering','mode','practice','locale','en','request_id',gen_random_uuid());
 result:=public.vq_premium_training_gateway_v1(member,'start',request_json-'unit_id');
 PERFORM public.all_tracks_assert(result->>'reason'='invalid_request','practice requires unit selection');
 result:=public.vq_premium_training_gateway_v1(member,'start',request_json||'{"track":"words"}');
 PERFORM public.all_tracks_assert(result->>'reason'='invalid_request','practice unit cannot cross tracks');
 result:=public.vq_premium_training_gateway_v1(member,'start',request_json||'{"locale":"es"}');
 PERFORM public.all_tracks_assert(result->>'reason'='unit_locale_unavailable','practice never silently translates');
 result:=public.vq_premium_training_gateway_v1(member,'start',request_json||'{"unit_id":"logic-exclusion"}');
 PERFORM public.all_tracks_assert(result->>'reason'='practice_content_unavailable','empty method pool does not fall back to course or generic content');
 overview_json:=public.vq_premium_training_gateway_v1(member,'overview','{"locale":"en"}');
 SELECT v INTO unit_json FROM jsonb_array_elements(overview_json->'units') v WHERE v->>'id'='logic-ordering';
 PERFORM public.all_tracks_assert(unit_json->>'practice_available'='true' AND unit_json->>'practice_fresh_available'='true'
  AND unit_json->>'practice_available_count'='10' AND unit_json->>'practice_fresh_count'='10',
  'available and fresh counts deduplicate variants by base');
 result:=public.vq_premium_training_gateway_v1(member,'start',request_json-'unit_id'||'{"mode":"checkpoint"}');
 PERFORM public.all_tracks_assert(result->>'reason'='track_content_unavailable','unscoped checkpoint does not consume practice or fixed course banks');

 FOR n IN 1..3 LOOP
  request_json:=jsonb_build_object('track','logic','unit_id','logic-ordering','mode','practice',
   'locale',CASE WHEN n=2 THEN 'zh-CN' ELSE 'en' END,'request_id',gen_random_uuid());
  started:=public.vq_premium_training_gateway_v1(member,'start',request_json);
  PERFORM public.all_tracks_assert(started->>'ok'='true' AND started#>>'{session,mode}'='practice'
   AND jsonb_array_length(started#>'{session,question_ids}')=5,'five reviewed method items start');
  PERFORM public.all_tracks_assert((started#>>'{session,fresh_count}')::integer=CASE WHEN n<3 THEN 5 ELSE 0 END
   AND (started#>>'{session,repeat_count}')::integer=CASE WHEN n<3 THEN 0 ELSE 5 END,'unseen bases first across languages, repeat round explicitly counted');
  session_id:=(started#>>'{session,id}')::uuid;qid:=started#>>'{session,question_ids,0}';
  PERFORM public.all_tracks_assert((SELECT count(DISTINCT i.practice_base_problem_id)=5
   AND count(DISTINCT r.family_id)=3 AND bool_and(r.unit_id='logic-ordering' AND r.pool='practice')
   FROM premium_learning.items i JOIN premium_learning.practice_reviews r ON r.question_id=i.question_id WHERE i.session_id=session_id),
   'round selects unique base problems and available family diversity from exact unit');
  result:=public.vq_premium_training_gateway_v1(member,'start',request_json);
  PERFORM public.all_tracks_assert(result=started,'practice start retry is idempotent');
  result:=public.vq_premium_training_gateway_v1(member,'start',request_json||jsonb_build_object('unit_id','logic-exclusion','request_id',gen_random_uuid()));
  PERFORM public.all_tracks_assert(result->>'reason'='practice_content_unavailable'
   AND (SELECT s.superseded_at IS NULL FROM premium_learning.sessions s WHERE s.id=session_id),
   'failed practice start preserves the existing active session');
  result:=public.vq_premium_training_gateway_v1(member,'start',request_json||'{"mode":"learn"}');
  PERFORM public.all_tracks_assert(result->>'reason'='request_conflict','request id cannot change mode');
  result:=public.vq_premium_training_gateway_v1(other_member,'get',jsonb_build_object('session_id',session_id,'question_id',qid));
  PERFORM public.all_tracks_assert(result->>'reason'='session_not_available','practice ownership is enforced');
  result:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',session_id,'question_id',qid));
  PERFORM public.all_tracks_assert(result->>'ok'='true' AND (result->>'first_exposure')::boolean=(n<3)
   AND NOT (result->'question' ?| ARRAY['correct_index','explanation','hints']) AND result->'answer'='null'::jsonb,
   'per-item base freshness is honest and get does not reveal answers or unopened hints');
  PERFORM public.all_tracks_fixture_finish(member,session_id,n=1);
 END LOOP;
 overview_json:=public.vq_premium_training_gateway_v1(member,'overview','{"locale":"en"}');
 SELECT v INTO unit_json FROM jsonb_array_elements(overview_json->'units') v WHERE v->>'id'='logic-ordering';
 PERFORM public.all_tracks_assert(unit_json->>'practice_fresh_count'='0' AND unit_json->>'practice_fresh_available'='false'
  AND unit_json#>>'{last_practice,repeat_count}'='5' AND unit_json#>>'{last_practice,independent_attempts}'='0'
  AND unit_json->>'guided_completed'='false' AND unit_json->>'checkpoint_completed'='false' AND unit_json->>'completed'='false',
  'practice records results without completing course or inventing fresh/independent repeat results');
 SELECT v INTO value_json FROM jsonb_array_elements(premium_learning.units_overview_v1(old_member,'en',clock_timestamp())) v WHERE v->>'id'='logic-ordering';
 PERFORM public.all_tracks_assert(value_json->'completed_at'=old_progress->'completed_at'
  AND value_json->'first_checkpoint'=old_progress->'first_checkpoint' AND value_json->>'completed'='true',
  'preexisting completion and first checkpoint remain intact');
 UPDATE premium_learning.review_queue SET due_at=clock_timestamp()-interval '1 second' WHERE user_id=member;
 result:=public.vq_premium_training_gateway_v1(member,'start',jsonb_build_object('track','logic','unit_id','logic-ordering','mode','review','locale','en','request_id',gen_random_uuid()));
 PERFORM public.all_tracks_assert(result->>'ok'='true' AND result#>>'{session,fresh_count}'='0','due practice enters existing unit review');
 PERFORM public.all_tracks_fixture_finish(member,(result#>>'{session,id}')::uuid);

 request_json:=jsonb_build_object('track','patterns','unit_id','patterns-differences','mode','practice','locale','en','request_id',gen_random_uuid());
 started:=public.vq_premium_training_gateway_v1(member,'start',request_json);
 session_id:=(started#>>'{session,id}')::uuid;qid:=started#>>'{session,question_ids,0}';
 BEGIN
  DELETE FROM general_billing.fixture_entitlements WHERE user_id=member;
  result:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',session_id,'question_id',qid));
  PERFORM public.all_tracks_assert(result->>'reason'='entitlement_not_available','each action rechecks entitlement');
  RAISE EXCEPTION 'rollback fixture entitlement' USING ERRCODE='ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 BEGIN
  UPDATE general_content.questions SET explanation_en=explanation_en||' Changed.' WHERE question_id=qid;
  RAISE EXCEPTION 'published reviewed source rewrite must fail';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
  UPDATE general_content.questions SET editorial_status='pending_review',is_published=false,reviewed_at=NULL,published_at=NULL,
   explanation_en=explanation_en||' Changed.' WHERE question_id=qid;
  result:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',session_id,'question_id',qid));
  PERFORM public.all_tracks_assert(result->>'reason'='content_changed','source mutation invalidates ongoing session');
  RAISE EXCEPTION 'rollback fixture source change' USING ERRCODE='ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 BEGIN
  UPDATE premium_learning.practice_reviews SET unit_id='patterns-interleaving' WHERE question_id=qid;
  RAISE EXCEPTION 'assignment rewrite must fail';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
  DELETE FROM premium_learning.practice_reviews WHERE question_id=qid;
  RAISE EXCEPTION 'receipt delete must fail';
 EXCEPTION WHEN check_violation THEN NULL; END;
 UPDATE premium_learning.practice_reviews SET revoked_at=clock_timestamp() WHERE question_id=qid;
 result:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',session_id,'question_id',qid));
 PERFORM public.all_tracks_assert(result->>'reason'='practice_content_unavailable','receipt revocation blocks existing session action');
 PERFORM public.all_tracks_assert(NOT (SELECT general_content.is_current_review_approved_v1(q) FROM general_content.questions q WHERE question_id=qid),
  'revoked practice approval cannot fall back to another approval branch');
 result:=public.vq_premium_training_gateway_v1(member,'start',request_json||jsonb_build_object('request_id',gen_random_uuid()));
 PERFORM public.all_tracks_assert(result->>'reason'='practice_content_unavailable' AND result->>'available_count'='4',
  'revoked pool does not borrow a fifth fixed or cross-unit item');
END $practice_roundtrips$;
ROLLBACK;
SELECT public.all_tracks_assert(NOT EXISTS(SELECT 1 FROM premium_learning.practice_reviews)
 AND (SELECT count(*)=60 FROM premium_learning.curated_reviews),'all synthetic new content rolled back; original fixtures survive');
