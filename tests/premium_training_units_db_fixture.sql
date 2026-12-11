-- DISPOSABLE EMPTY DATABASE ONLY. Synthetic content/receipts, no production data.
-- This runs the complete existing training suite first, then the real additive unit SQL.
-- psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/premium_training_units_db_fixture.sql
\set ON_ERROR_STOP on
\ir premium_training_db_fixture.sql
CREATE TEMP TABLE before_units_daily_policy AS SELECT to_jsonb(p) AS value FROM general_content.daily_automation_policy_v1 p;
\ir ../supabase/design/premium-training-units-v1.sql
BEGIN;
CREATE FUNCTION public.unit_assert(passed boolean,why text) RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN IF passed IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',why; END IF; END $fn$;

DO $security$
BEGIN
 PERFORM public.unit_assert((SELECT count(*)=7 AND bool_and(c.relrowsecurity AND c.relforcerowsecurity)
  FROM pg_class c WHERE c.relnamespace='premium_learning'::regnamespace AND c.relkind='r'),'all seven private tables force RLS');
 PERFORM public.unit_assert(NOT has_schema_privilege('anon','premium_learning','USAGE')
  AND NOT has_schema_privilege('authenticated','premium_learning','USAGE')
  AND NOT has_schema_privilege('service_role','premium_learning','USAGE'),'no direct private schema access');
 PERFORM public.unit_assert(NOT has_table_privilege('service_role','premium_learning.curated_reviews','INSERT')
  AND NOT has_table_privilege('authenticated','premium_learning.unit_questions','SELECT')
  AND NOT has_table_privilege('anon','premium_learning.units','SELECT'),'new ledger and catalog have no client/service table grants');
 PERFORM public.unit_assert(NOT has_function_privilege('service_role','premium_learning.curated_eligible_v1(text)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.vq_premium_training_gateway_v1(uuid,text,jsonb)','EXECUTE')
  AND has_function_privilege('service_role','public.vq_premium_training_gateway_v1(uuid,text,jsonb)','EXECUTE'),'only existing service gateway is executable');
 PERFORM public.unit_assert((SELECT count(*)=6 AND bool_and(NOT u.enabled) FROM premium_learning.units u)
  AND NOT EXISTS(SELECT 1 FROM premium_learning.curated_reviews),'install does not approve, publish or enable any course question');
 PERFORM public.unit_assert(NOT EXISTS((SELECT to_jsonb(p) FROM general_content.daily_automation_policy_v1 p)
  EXCEPT ALL (SELECT b.value FROM before_units_daily_policy b)),'daily policy remains byte-equivalent');
 PERFORM public.unit_assert((SELECT general_content.is_current_review_approved_v1(q)
  FROM general_content.questions q WHERE q.question_id='gq-human-fixture-legacy'),'original valid human review still works');
 BEGIN
  UPDATE premium_learning.units SET lesson_id='changed-after-review' WHERE unit_id='logic-ordering';
  RAISE EXCEPTION 'metadata update should fail';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $security$;

-- Each fixture review has synthetic, explicitly test-only evidence. These strings
-- do not represent independent real-world reviews and must never be imported live.
DO $seed$
DECLARE
 u premium_learning.units%ROWTYPE; v_pool text; v_pos integer; v_id text; v_payload jsonb;
 v_payload_text text; v_assignment_text text; v_source text; v_stamp timestamptz;
 v_q general_content.questions%ROWTYPE;
BEGIN
 FOR u IN SELECT * FROM premium_learning.units ORDER BY track,position LOOP
  FOREACH v_pool IN ARRAY ARRAY['guided','checkpoint'] LOOP
   FOR v_pos IN 1..5 LOOP
    v_payload:=jsonb_build_object('tier','premium','question',jsonb_build_array(
     'Synthetic '||u.unit_id||' '||v_pool||' sample '||v_pos||': which listed choice is second?',
     '合成课程'||u.unit_id||'的'||v_pool||'第'||v_pos||'题：哪个选项处于第二位？'),
     'options','[["first","甲"],["second","乙"],["third","丙"],["fourth","丁"]]'::jsonb,'correct',1,
     'explanation',jsonb_build_array(
      'The choices are explicitly ordered from first to fourth, so the second listed option is correct. This artificial question exists only to exercise database behavior, never to teach a real player.',
      '题目明确给出了四个选项的顺序，因此第二个选项处在第二位。这是一道专门为数据库行为验证而编写的合成测试题，不会发布给任何真实玩家，也不代表实际课程质量。'),
     'category',CASE u.track WHEN 'logic' THEN 'logic' ELSE 'math' END,'difficulty','easy',
     'reasoning_key','fixture-'||u.unit_id||'-'||v_pool||'-'||v_pos,
     'hints','[["Read the order specified in the fixture.","阅读合成测试题中给出的明确顺序。"],["Compare the first and second listed positions.","比较第一个位置和第二个位置分别对应的选项。"],["Keep the option occupying the second listed position.","保留位于列表第二个位置的选项，并检查它与题目要求是否一致。"]]'::jsonb);
    v_id:='gq-course-'||substr(encode(extensions.digest(convert_to(v_payload::text,'UTF8'),'sha256'),'hex'),1,24);
    v_payload:=v_payload||jsonb_build_object('id',v_id);v_payload_text:=v_payload::text;
    v_assignment_text:=jsonb_build_object('unit_id',u.unit_id,'pool',v_pool,'position',v_pos,'question',v_payload)::text;
    INSERT INTO general_content.questions(question_id,question_en,question_zh,options_en,options_zh,correct_index,
     explanation_en,explanation_zh,hints_en,hints_zh,source_urls,source_mode)
    VALUES(v_id,v_payload#>>'{question,0}',v_payload#>>'{question,1}',
     '["first","second","third","fourth"]','["甲","乙","丙","丁"]',1,
     v_payload#>>'{explanation,0}',v_payload#>>'{explanation,1}',
     (SELECT jsonb_agg(v->0 ORDER BY ord) FROM jsonb_array_elements(v_payload->'hints') WITH ORDINALITY h(v,ord)),
     (SELECT jsonb_agg(v->1 ORDER BY ord) FROM jsonb_array_elements(v_payload->'hints') WITH ORDINALITY h(v,ord)),
     '[]','self_contained') RETURNING * INTO v_q;
    v_source:=general_content.question_content_sha256_v1(v_q);v_stamp:=clock_timestamp();
    INSERT INTO premium_learning.curated_reviews(question_id,batch_id,unit_id,unit_version,pool,position,
     source_sha256,payload_canonical,payload_sha256,assignment_canonical,assignment_sha256,
     author_agent_id,author_evidence_id,author_evidence_sha256,blind_agent_id,blind_evidence_id,blind_evidence_sha256,
     editorial_agent_id,editorial_evidence_id,editorial_evidence_sha256,blind_selected_index,checks,approved_at)
    VALUES(v_id,u.batch_id,u.unit_id,u.version,v_pool,v_pos,v_source,v_payload_text,
     encode(extensions.digest(convert_to(v_payload_text,'UTF8'),'sha256'),'hex'),v_assignment_text,
     encode(extensions.digest(convert_to(v_assignment_text,'UTF8'),'sha256'),'hex'),
     'fixture-author','fixture-author-'||v_id,repeat('a',64),'fixture-blind','fixture-blind-'||v_id,repeat('b',64),
     'fixture-editorial','fixture-editorial-'||v_id,repeat('c',64),1,
     '{"structure":"PASS","answer":"PASS","translation":"PASS","source":"SELF_CONTAINED","safety":"PASS","play_value":"PASS","novelty":"PASS","unit_alignment":"PASS","pool_separation":"PASS"}',v_stamp);
    INSERT INTO premium_learning.unit_questions VALUES(u.unit_id,u.version,v_pool,v_pos,v_id,v_source);
    UPDATE general_content.questions SET editorial_status='approved',is_published=true,reviewed_at=v_stamp,published_at=v_stamp WHERE question_id=v_id;
   END LOOP;
  END LOOP;
 END LOOP;
 UPDATE premium_learning.units SET enabled=true;
 -- A small unrelated approved pool proves generic starts cannot consume the course.
 FOR v_pos IN 1..6 LOOP
  v_id:='gq-unit-generic-fixture-'||v_pos;v_stamp:=clock_timestamp();
  INSERT INTO general_content.questions(question_id,question_en,question_zh,options_en,options_zh,correct_index,
   explanation_en,explanation_zh,hints_en,hints_zh,source_urls)
  VALUES(v_id,'Generic synthetic fixture '||v_pos||' asks which listed choice is second.',
   '通用合成测试题'||v_pos||'询问哪个选项位于第二位。','["first","second","third","fourth"]','["甲","乙","丙","丁"]',1,
   'The second choice is explicitly second in this synthetic fixture.','第二个选项明确位于合成测试题的第二位。',
   '["Read the fixture order.","Compare the listed positions.","Keep the second listed position."]',
   '["阅读测试题的顺序。","比较选项所处的位置。","保留第二个位置上的选项。"]','["https://example.org/synthetic-unit-generic-fixture"]');
  INSERT INTO general_content.editorial_signoffs
   SELECT q.question_id,general_content.question_content_sha256_v1(q),'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
    'PASS','PASS','PASS','PASS','PASS','authenticated_editor',v_stamp FROM general_content.questions q WHERE q.question_id=v_id;
  UPDATE general_content.questions SET editorial_status='approved',is_published=true,reviewed_at=v_stamp,published_at=v_stamp WHERE question_id=v_id;
  INSERT INTO general_content.editorial_candidates(batch_id,ordinal,question_data,audience)
   SELECT 'unit-generic-fixture',v_pos,jsonb_build_object('category','logic','difficulty','medium',
    'question',jsonb_build_array(q.question_en,q.question_zh)),'general' FROM general_content.questions q WHERE q.question_id=v_id;
 END LOOP;
END $seed$;

CREATE FUNCTION public.unit_fixture_finish(p_user uuid,p_session uuid,p_mixed boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE v_item record;v_result jsonb;v_selection integer;v_confidence text;v_mode text;
BEGIN
 SELECT s.mode INTO v_mode FROM premium_learning.sessions s WHERE s.id=p_session;
 FOR v_item IN SELECT i.* FROM premium_learning.items i WHERE i.session_id=p_session ORDER BY i.position LOOP
  v_result:=public.vq_premium_training_gateway_v1(p_user,'get',jsonb_build_object('session_id',p_session,'question_id',v_item.question_id));
  PERFORM public.unit_assert(v_result->>'ok'='true','fixture must read actual owned session question');
  IF p_mixed AND v_item.position=1 AND v_mode<>'checkpoint' THEN
   v_result:=public.vq_premium_training_gateway_v1(p_user,'hint',jsonb_build_object('session_id',p_session,'question_id',v_item.question_id,'hint_index',1));
   PERFORM public.unit_assert(v_result->>'ok'='true','fixture hint records');
  END IF;
  v_selection:=CASE WHEN p_mixed AND v_item.position=1 THEN 0 ELSE 1 END;
  v_confidence:=CASE WHEN p_mixed AND v_item.position=2 THEN 'unsure' ELSE 'sure' END;
  v_result:=public.vq_premium_training_gateway_v1(p_user,'answer',jsonb_build_object('session_id',p_session,
   'question_id',v_item.question_id,'selected_index',v_selection,'confidence',v_confidence));
  PERFORM public.unit_assert(v_result->>'ok'='true','fixture answer succeeds through real gateway');
 END LOOP;
 RETURN v_result;
END $fn$;

DO $unit_tests$
DECLARE
 v_member uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';v_other uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddd';
 v_result jsonb;v_start jsonb;v_data jsonb;v_overview jsonb;v_unit jsonb;v_summary jsonb;
 v_session uuid;v_guided uuid;v_checkpoint uuid;v_repeat uuid;v_other_session uuid;v_request uuid:=gen_random_uuid();
 v_question text;v_other_question text;v_completed timestamptz;v_count integer;v_daily_count integer;
BEGIN
 PERFORM public.unit_assert((SELECT count(*)=60 FROM premium_learning.curated_eligible_v1('en'))
  AND (SELECT count(*)=60 FROM premium_learning.curated_eligible_v1('zh-CN'))
  AND NOT EXISTS(SELECT 1 FROM premium_learning.curated_eligible_v1('es')),'only reviewed EN/ZH course pools are eligible');
 v_overview:=public.vq_premium_training_gateway_v1(v_member,'overview','{"locale":"en"}');
 PERFORM public.unit_assert(v_overview->>'ok'='true' AND jsonb_array_length(v_overview->'units')=6
  AND (SELECT bool_and(v->>'guided_count'='5' AND v->>'checkpoint_count'='5' AND v->>'guided_fresh_count'='5'
   AND v->>'checkpoint_fresh_count'='5' AND v->>'completed'='false' AND v->'completed_at'='null'::jsonb)
   FROM jsonb_array_elements(v_overview->'units') v),'six unfinished units expose actual reviewed fixed pools');
 PERFORM public.unit_assert((SELECT v->>'available_count'='6' FROM jsonb_array_elements(v_overview->'tracks') v WHERE v->>'id'='logic'),
  'generic inventory excludes every course mapping');
 v_result:=public.vq_premium_training_gateway_v1(v_member,'overview','{"locale":"es"}');
 PERFORM public.unit_assert(v_result->>'ok'='true' AND (SELECT bool_and(v->>'available_in_locale'='false' AND v->>'guided_count'='0')
  FROM jsonb_array_elements(v_result->'units') v),'unsupported course locale does not cancel membership');
 v_data:=jsonb_build_object('track','logic','mode','learn','locale','en','request_id',v_request);
 v_start:=public.vq_premium_training_gateway_v1(v_member,'start',v_data);
 PERFORM public.unit_assert(v_start->>'ok'='true' AND v_start#>'{session,unit_id}'='null'::jsonb
  AND (SELECT bool_and(v LIKE 'gq-unit-generic-fixture-%') FROM jsonb_array_elements_text(v_start#>'{session,question_ids}') v),
  'old track-only learn still works without consuming course questions');
 v_result:=public.vq_premium_training_gateway_v1(v_member,'start',v_data||'{"unit_id":"logic-ordering"}');
 PERFORM public.unit_assert(v_result->>'reason'='request_conflict','request replay cannot switch generic selection into course');
 v_result:=public.vq_premium_training_gateway_v1(v_member,'start',v_data||jsonb_build_object('request_id',gen_random_uuid(),'mode','checkpoint'));
 PERFORM public.unit_assert(v_result->>'ok'='true' AND (SELECT bool_and(v LIKE 'gq-unit-generic-fixture-%')
  FROM jsonb_array_elements_text(v_result#>'{session,question_ids}') v),'generic fresh checkpoint excludes course mappings');
 v_data:=jsonb_build_object('track','logic','mode','learn','locale','en','request_id',gen_random_uuid(),'unit_id','logic-ordering');
 v_result:=public.vq_premium_training_gateway_v1(v_member,'start',v_data||'{"unit_id":null}');
 PERFORM public.unit_assert(v_result->>'reason'='invalid_request','null unit_id is not a silent legacy fallback');
 v_result:=public.vq_premium_training_gateway_v1(v_member,'start',v_data||'{"unit_version":2}');
 PERFORM public.unit_assert(v_result->>'reason'='invalid_request','client cannot choose an unreviewed unit version');
 v_result:=public.vq_premium_training_gateway_v1(v_member,'start',v_data||'{"track":"numbers"}');
 PERFORM public.unit_assert(v_result->>'reason'='invalid_request','unit track mismatch rejected');
 v_result:=public.vq_premium_training_gateway_v1(v_member,'start',v_data||'{"locale":"fr"}');
 PERFORM public.unit_assert(v_result->>'reason'='unit_locale_unavailable','unit does not silently switch requested language');
 v_result:=public.vq_premium_training_gateway_v1(v_member,'start',v_data||'{"unit_id":"logic-case-table","mode":"checkpoint"}');
 PERFORM public.unit_assert(v_result->>'ok'='true' AND v_result#>>'{session,unit_id}'='logic-case-table','recommended prerequisite is not an access lock');

 v_data:=v_data||jsonb_build_object('request_id',gen_random_uuid());
 v_start:=public.vq_premium_training_gateway_v1(v_member,'start',v_data);v_guided:=(v_start#>>'{session,id}')::uuid;
 v_question:=v_start#>>'{session,question_ids,0}';
 PERFORM public.unit_assert(v_start#>>'{session,unit_id}'='logic-ordering' AND v_start#>>'{session,unit_version}'='1'
  AND v_start#>>'{session,fresh_count}'='5' AND v_start#>>'{session,repeat_count}'='0'
  AND (SELECT bool_and(m.unit_id='logic-ordering' AND m.pool='guided' AND m.position=ord)
   FROM jsonb_array_elements_text(v_start#>'{session,question_ids}') WITH ORDINALITY x(qid,ord)
   JOIN premium_learning.unit_questions m ON m.question_id=x.qid),'guided pool is exactly its five ordered reviewed assignments');
 v_result:=public.vq_premium_training_gateway_v1(v_other,'get',jsonb_build_object('session_id',v_guided,'question_id',v_question));
 PERFORM public.unit_assert(v_result->>'reason'='session_not_available','course session still rejects another account');
 SELECT m.question_id INTO v_other_question FROM premium_learning.unit_questions m WHERE m.unit_id='logic-exclusion' AND m.pool='guided' AND m.position=1;
 v_result:=public.vq_premium_training_gateway_v1(v_member,'get',jsonb_build_object('session_id',v_guided,'question_id',v_other_question));
 PERFORM public.unit_assert(v_result->>'reason'='session_not_available','question from another unit is not in this session');
 BEGIN
  UPDATE premium_learning.sessions SET unit_id='logic-exclusion' WHERE id=v_guided;
  v_result:=public.vq_premium_training_gateway_v1(v_member,'get',jsonb_build_object('session_id',v_guided,'question_id',v_question));
  PERFORM public.unit_assert(v_result->>'reason'='unit_content_unavailable','mismatched persisted unit binding cannot serve content');
  RAISE EXCEPTION 'rollback fixture tamper' USING ERRCODE='ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 BEGIN
  UPDATE premium_learning.sessions SET unit_version=2 WHERE id=v_guided;
  RAISE EXCEPTION 'version update should fail';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 v_result:=public.vq_premium_training_gateway_v1(v_member,'get',jsonb_build_object('session_id',v_guided,'question_id',v_question));
 PERFORM public.unit_assert(v_result->>'first_exposure'='true' AND v_result#>>'{session,fresh_count}'='5','get preserves the round initial freshness snapshot');
 v_result:=public.vq_premium_training_gateway_v1(v_member,'get',jsonb_build_object('session_id',v_guided,'question_id',v_question));
 PERFORM public.unit_assert(v_result->>'first_exposure'='true' AND v_result#>>'{session,fresh_count}'='5','resume does not reclassify the same first exposure as repeat');
 v_overview:=public.vq_premium_training_gateway_v1(v_member,'overview','{"locale":"en"}');
 PERFORM public.unit_assert((SELECT v->>'guided_fresh_count'='4' AND v->>'checkpoint_fresh_count'='5'
  FROM jsonb_array_elements(v_overview->'units') v WHERE v->>'id'='logic-ordering'),'current unopened availability is distinct from round freshness');
 v_result:=public.unit_fixture_finish(v_member,v_guided,true);
 v_overview:=public.vq_premium_training_gateway_v1(v_member,'overview','{"locale":"en"}');
 SELECT v INTO v_unit FROM jsonb_array_elements(v_overview->'units') v WHERE v->>'id'='logic-ordering';
 PERFORM public.unit_assert(v_unit->>'guided_completed'='true' AND v_unit->>'completed'='false'
  AND v_unit#>>'{last_guided,total}'='5' AND v_unit#>>'{last_guided,correct}'='4'
  AND v_unit#>>'{last_guided,fresh_count}'='5' AND v_unit#>>'{last_guided,independent_attempts}'='3','guided completion records results without declaring unit mastery');

 -- Opening a checkpoint then replacing it must consume that recorded exposure,
 -- while repeated get/start on the SAME session must leave its first exposure intact.
 v_data:=jsonb_build_object('track','logic','mode','checkpoint','locale','en','request_id',gen_random_uuid(),'unit_id','logic-ordering');
 v_start:=public.vq_premium_training_gateway_v1(v_member,'start',v_data);v_session:=(v_start#>>'{session,id}')::uuid;
 v_question:=v_start#>>'{session,question_ids,0}';
 PERFORM public.unit_assert(v_start#>>'{session,fresh_count}'='5' AND (SELECT bool_and(m.pool='checkpoint')
  FROM jsonb_array_elements_text(v_start#>'{session,question_ids}') x(qid) JOIN premium_learning.unit_questions m ON m.question_id=x.qid),'checkpoint uses its separate untouched pool');
 v_result:=public.vq_premium_training_gateway_v1(v_member,'get',jsonb_build_object('session_id',v_session,'question_id',v_question));
 v_result:=public.vq_premium_training_gateway_v1(v_member,'get',jsonb_build_object('session_id',v_session,'question_id',v_question));
 PERFORM public.unit_assert(v_result->>'first_exposure'='true' AND v_result#>>'{session,fresh_count}'='5','checkpoint resume preserves first exposure and round counts');
 v_result:=public.vq_premium_training_gateway_v1(v_member,'start',v_data);
 PERFORM public.unit_assert(v_result=v_start,'start replay after get keeps initial question selection and counts');
 v_result:=public.vq_premium_training_gateway_v1(v_member,'hint',jsonb_build_object('session_id',v_session,'question_id',v_question,'hint_index',1));
 PERFORM public.unit_assert(v_result->>'reason'='hints_disabled','dedicated checkpoints still prohibit hints');
 v_data:=v_data||jsonb_build_object('request_id',gen_random_uuid());
 v_start:=public.vq_premium_training_gateway_v1(v_member,'start',v_data);v_checkpoint:=(v_start#>>'{session,id}')::uuid;
 PERFORM public.unit_assert(v_start#>>'{session,fresh_count}'='4' AND v_start#>>'{session,repeat_count}'='1','a newly restarted checkpoint reports the one previously opened question');
 v_result:=public.vq_premium_training_gateway_v1(v_member,'get',jsonb_build_object('session_id',v_checkpoint,'question_id',v_question));
 PERFORM public.unit_assert(v_result->>'first_exposure'='false','checkpoint reopening in another session cannot fake first exposure');
 v_result:=public.unit_fixture_finish(v_member,v_checkpoint);
 v_overview:=public.vq_premium_training_gateway_v1(v_member,'overview','{"locale":"en"}');
 SELECT v INTO v_unit FROM jsonb_array_elements(v_overview->'units') v WHERE v->>'id'='logic-ordering';
 v_completed:=(v_unit->>'completed_at')::timestamptz;
 PERFORM public.unit_assert(v_unit->>'completed'='true' AND v_completed IS NOT NULL
  AND v_unit#>>'{first_checkpoint,session_id}'=v_checkpoint::text AND v_unit#>>'{first_checkpoint,fresh_count}'='4'
  AND v_unit#>>'{first_checkpoint,repeat_count}'='1' AND v_unit#>>'{first_checkpoint,independent_attempts}'='4','completion persists guided plus checkpoint and honest first checkpoint evidence');
 v_start:=public.vq_premium_training_gateway_v1(v_member,'start',v_data||jsonb_build_object('request_id',gen_random_uuid()));
 v_repeat:=(v_start#>>'{session,id}')::uuid;
 PERFORM public.unit_assert(v_start#>>'{session,fresh_count}'='0' AND v_start#>>'{session,repeat_count}'='5','fixed checkpoint can repeat explicitly after its pool is exhausted');
 v_result:=public.unit_fixture_finish(v_member,v_repeat,true);
 v_overview:=public.vq_premium_training_gateway_v1(v_member,'overview','{"locale":"en"}');
 SELECT v INTO v_unit FROM jsonb_array_elements(v_overview->'units') v WHERE v->>'id'='logic-ordering';
 PERFORM public.unit_assert(v_unit#>>'{last_checkpoint,session_id}'=v_repeat::text
  AND v_unit#>>'{last_checkpoint,correct}'='4' AND v_unit#>>'{last_checkpoint,repeat_count}'='5'
  AND v_unit#>>'{last_checkpoint,independent_attempts}'='0' AND v_unit#>>'{first_checkpoint,session_id}'=v_checkpoint::text
  AND (v_unit->>'completed_at')::timestamptz=v_completed,'latest repeated result cannot overwrite first checkpoint or completion time');

 -- One due course question is available to both unit-specific and generic review.
 UPDATE premium_learning.review_queue SET due_at=clock_timestamp()-interval '1 minute' WHERE user_id=v_member AND question_id=v_question;
 v_start:=public.vq_premium_training_gateway_v1(v_member,'start',jsonb_build_object('track','logic','mode','review','locale','en','request_id',gen_random_uuid()));
 v_session:=(v_start#>>'{session,id}')::uuid;
 PERFORM public.unit_assert(jsonb_array_length(v_start#>'{session,question_ids}')=1
  AND v_start#>>'{session,question_ids,0}'=v_question AND v_start#>'{session,unit_id}'='null'::jsonb,'generic review can serve a due course question');
 v_result:=public.unit_fixture_finish(v_member,v_session);
 UPDATE premium_learning.review_queue SET due_at=clock_timestamp()-interval '1 minute' WHERE user_id=v_member AND question_id=v_question;
 v_start:=public.vq_premium_training_gateway_v1(v_member,'start',jsonb_build_object('track','logic','mode','review','locale','zh-CN','request_id',gen_random_uuid(),'unit_id','logic-ordering'));
 v_session:=(v_start#>>'{session,id}')::uuid;
 PERFORM public.unit_assert(jsonb_array_length(v_start#>'{session,question_ids}')=1 AND v_start#>>'{session,repeat_count}'='1','unit review serves one due item in requested Chinese locale');
 v_result:=public.unit_fixture_finish(v_member,v_session);
 PERFORM public.unit_assert(v_result->>'independent'='false' AND v_result->>'explanation' LIKE '题目明确%', 'review retains source grade, language and repeated evidence');

 -- Review revocation and all assignment/source seals remain live after selection.
 SELECT m.question_id INTO v_other_question FROM premium_learning.unit_questions m WHERE m.unit_id='logic-exclusion' AND m.pool='guided' AND m.position=1;
 BEGIN
  UPDATE premium_learning.unit_questions SET pool='checkpoint' WHERE question_id=v_other_question;
  RAISE EXCEPTION 'mapping update should fail';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
  UPDATE premium_learning.curated_reviews SET unit_id='logic-case-table' WHERE question_id=v_other_question;
  RAISE EXCEPTION 'review assignment update should fail';
 EXCEPTION WHEN check_violation THEN NULL; END;
 -- Any earlier human signoff prevents the manual branch from overriding it,
 -- even when that signoff is invalid. The actual human branch is unchanged.
 INSERT INTO general_content.editorial_signoffs
  SELECT q.question_id,general_content.question_content_sha256_v1(q),NULL,'FAIL','FAIL','FAIL','FAIL','FAIL','authenticated_editor',q.reviewed_at
  FROM general_content.questions q WHERE q.question_id=v_other_question;
 PERFORM public.unit_assert((SELECT NOT general_content.is_current_review_approved_v1(q) FROM general_content.questions q WHERE q.question_id=v_other_question),
  'manual curriculum review cannot override an existing invalid human signoff');
 DELETE FROM general_content.editorial_signoffs WHERE question_id=v_other_question;
 v_start:=public.vq_premium_training_gateway_v1(v_member,'start',jsonb_build_object('track','logic','mode','learn','locale','en','request_id',gen_random_uuid(),'unit_id','logic-exclusion'));
 v_session:=(v_start#>>'{session,id}')::uuid;
 BEGIN
  UPDATE general_content.questions SET editorial_status='pending_review',is_published=false WHERE question_id=v_other_question;
  UPDATE general_content.questions SET question_en=question_en||' Changed.' WHERE question_id=v_other_question;
  PERFORM public.unit_assert((SELECT NOT general_content.is_current_review_approved_v1(q) FROM general_content.questions q WHERE q.question_id=v_other_question),'changed source invalidates exact curated review');
  v_result:=public.vq_premium_training_gateway_v1(v_member,'get',jsonb_build_object('session_id',v_session,'question_id',v_other_question));
  PERFORM public.unit_assert(v_result->>'reason'='content_changed','active unit cannot read a changed question snapshot');
  RAISE EXCEPTION 'rollback fixture tamper' USING ERRCODE='ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 UPDATE premium_learning.curated_reviews SET revoked_at=clock_timestamp() WHERE question_id=v_other_question;
 PERFORM public.unit_assert((SELECT NOT general_content.is_current_review_approved_v1(q) FROM general_content.questions q WHERE q.question_id=v_other_question)
  AND NOT EXISTS(SELECT 1 FROM premium_learning.eligible('en') e WHERE e.question_id=v_other_question),'revoked curated row cannot fall back into another eligible source branch');
 v_result:=public.vq_premium_training_gateway_v1(v_member,'get',jsonb_build_object('session_id',v_session,'question_id',v_other_question));
 PERFORM public.unit_assert(v_result->>'reason'='unit_content_unavailable' AND NOT v_result ? 'question','revocation denies an already selected course question');
 v_result:=public.vq_premium_training_gateway_v1(v_member,'start',jsonb_build_object('track','logic','mode','learn','locale','en','request_id',gen_random_uuid(),'unit_id','logic-exclusion'));
 PERFORM public.unit_assert(v_result->>'reason'='unit_content_unavailable' AND v_result->>'available_count'='4','unit shortage never borrows another unit or generic item');
 BEGIN
  UPDATE premium_learning.curated_reviews SET revoked_at=NULL WHERE question_id=v_other_question;
  RAISE EXCEPTION 'unrevocation should fail';
 EXCEPTION WHEN check_violation THEN NULL; END;

 -- History reset is account-local even after entitlement expires; course evidence remains.
 v_start:=public.vq_premium_training_gateway_v1(v_other,'start',jsonb_build_object('track','numbers','mode','checkpoint','locale','en','request_id',gen_random_uuid(),'unit_id','numbers-cycles'));
 v_other_session:=(v_start#>>'{session,id}')::uuid;
 PERFORM public.unit_assert(v_other_session IS NOT NULL,'other account gets a separate course session');
 SELECT count(*) INTO v_count FROM premium_learning.curated_reviews;
 SELECT count(*) INTO v_daily_count FROM general_content.daily_accepted_questions_v1;
 DELETE FROM general_billing.fixture_entitlements WHERE user_id=v_member;
 v_result:=public.vq_premium_training_gateway_v1(v_member,'reset','{"confirmation":"RESET_MY_TRAINING"}');
 PERFORM public.unit_assert(v_result->>'reset'='true' AND NOT EXISTS(SELECT 1 FROM premium_learning.sessions s WHERE s.user_id=v_member)
  AND NOT EXISTS(SELECT 1 FROM premium_learning.review_queue r WHERE r.user_id=v_member)
  AND EXISTS(SELECT 1 FROM premium_learning.sessions s WHERE s.id=v_other_session)
  AND (SELECT count(*) FROM premium_learning.curated_reviews)=v_count
  AND (SELECT count(*) FROM general_content.daily_accepted_questions_v1)=v_daily_count,'reset deletes own course history and preserves reviews, other accounts and daily records');
 INSERT INTO general_billing.fixture_entitlements VALUES(v_member);
 v_overview:=public.vq_premium_training_gateway_v1(v_member,'overview','{"locale":"en"}');
 SELECT v INTO v_unit FROM jsonb_array_elements(v_overview->'units') v WHERE v->>'id'='logic-ordering';
 PERFORM public.unit_assert(v_unit->>'completed'='false' AND v_unit->'last_checkpoint'='null'::jsonb
  AND v_unit->>'checkpoint_fresh_count'='5','reset clears derived unit completion and explicitly restarts the recorded exposure history');
 DELETE FROM auth.users WHERE id=v_other;
 PERFORM public.unit_assert(NOT EXISTS(SELECT 1 FROM premium_learning.sessions s WHERE s.id=v_other_session)
  AND (SELECT count(*) FROM premium_learning.curated_reviews)=v_count,'account deletion cascades course sessions without deleting reviewed content');
 RAISE NOTICE 'PASS: versioned course units, sealed independent review ledger, distinct pools, persisted completion, honest resumed/repeated checkpoints, due review, live revocation and account-only reset';
END $unit_tests$;
ROLLBACK;
