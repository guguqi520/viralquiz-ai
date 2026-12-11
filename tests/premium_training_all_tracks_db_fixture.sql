-- DISPOSABLE EMPTY DATABASE ONLY. Synthetic course content, never production.
-- Includes both prior suites, then proves upgrade safety with an existing course
-- and real recorded fixture progress before applying the new additive migration.
\set ON_ERROR_STOP on
\ir premium_training_units_db_fixture.sql
CREATE FUNCTION public.all_tracks_assert(passed boolean,why text) RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN IF passed IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',why; END IF; END $fn$;
CREATE FUNCTION public.all_tracks_fixture_seed(p_batch text) RETURNS void LANGUAGE plpgsql AS $seed$
DECLARE
 u premium_learning.units%ROWTYPE; v_pool text; v_pos integer; v_id text; v_payload jsonb;
 v_payload_text text; v_assignment_text text; v_source text; v_stamp timestamptz;
 v_q general_content.questions%ROWTYPE;
BEGIN
 FOR u IN SELECT * FROM premium_learning.units WHERE batch_id=p_batch ORDER BY track,position LOOP
  FOREACH v_pool IN ARRAY ARRAY['guided','checkpoint'] LOOP
   FOR v_pos IN 1..5 LOOP
    v_payload:=jsonb_build_object('tier','premium','question',jsonb_build_array(
     'Synthetic '||u.unit_id||' '||v_pool||' sample '||v_pos||': which listed choice is second?',
     '合成课程'||u.unit_id||'的'||v_pool||'第'||v_pos||'题：哪个选项处于第二位？'),
     'options','[["first","甲"],["second","乙"],["third","丙"],["fourth","丁"]]'::jsonb,'correct',1,
     'explanation',jsonb_build_array(
      'The choices are explicitly ordered from first to fourth, so the second listed option is correct. This artificial question exists only to exercise database behavior, never to teach a real player.',
      '题目明确给出了四个选项的顺序，因此第二个选项处在第二位。这是一道专门为数据库行为验证而编写的合成测试题，不会发布给任何真实玩家，也不代表实际课程质量。'),
     'category',CASE u.track WHEN 'logic' THEN 'logic' WHEN 'planning' THEN 'logic' WHEN 'numbers' THEN 'math' WHEN 'probability' THEN 'math' ELSE u.track END,'difficulty','easy',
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
 UPDATE premium_learning.units SET enabled=true WHERE batch_id=p_batch;
END $seed$;
CREATE FUNCTION public.all_tracks_fixture_finish(p_user uuid,p_session uuid,p_mixed boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE v_item record;v_result jsonb;v_selection integer;v_confidence text;v_mode text;
BEGIN
 SELECT s.mode INTO v_mode FROM premium_learning.sessions s WHERE s.id=p_session;
 FOR v_item IN SELECT i.* FROM premium_learning.items i WHERE i.session_id=p_session ORDER BY i.position LOOP
  v_result:=public.vq_premium_training_gateway_v1(p_user,'get',jsonb_build_object('session_id',p_session,'question_id',v_item.question_id));
  PERFORM public.all_tracks_assert(v_result->>'ok'='true','fixture must read actual owned session question');
  IF p_mixed AND v_item.position=1 AND v_mode<>'checkpoint' THEN
   v_result:=public.vq_premium_training_gateway_v1(p_user,'hint',jsonb_build_object('session_id',p_session,'question_id',v_item.question_id,'hint_index',1));
   PERFORM public.all_tracks_assert(v_result->>'ok'='true','fixture hint records');
  END IF;
  v_selection:=CASE WHEN p_mixed AND v_item.position=1 THEN 0 ELSE 1 END;
  v_confidence:=CASE WHEN p_mixed AND v_item.position=2 THEN 'unsure' ELSE 'sure' END;
  v_result:=public.vq_premium_training_gateway_v1(p_user,'answer',jsonb_build_object('session_id',p_session,
   'question_id',v_item.question_id,'selected_index',v_selection,'confidence',v_confidence));
  PERFORM public.all_tracks_assert(v_result->>'ok'='true','fixture answer succeeds through real gateway');
 END LOOP;
 RETURN v_result;
END $fn$;


SELECT public.all_tracks_fixture_seed('logic_numbers_starter_v1');
DO $old_progress$
DECLARE v_start jsonb;v_mode text;v_user uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
BEGIN
 FOREACH v_mode IN ARRAY ARRAY['learn','checkpoint'] LOOP
  v_start:=public.vq_premium_training_gateway_v1(v_user,'start',jsonb_build_object(
   'track','logic','unit_id','logic-ordering','mode',v_mode,'locale','en','request_id',gen_random_uuid()));
  PERFORM public.all_tracks_assert(v_start->>'ok'='true','pre-extension old unit starts');
  PERFORM public.all_tracks_fixture_finish(v_user,(v_start#>>'{session,id}')::uuid);
 END LOOP;
END $old_progress$;

CREATE TEMP TABLE all_tracks_before(relation_name text PRIMARY KEY,rows_json jsonb NOT NULL);
DO $snapshot$
DECLARE v_relation text;v_rows jsonb;
BEGIN
 FOREACH v_relation IN ARRAY ARRAY[
  'premium_learning.units','premium_learning.curated_reviews','premium_learning.unit_questions',
  'premium_learning.sessions','premium_learning.items','premium_learning.review_queue','premium_learning.request_limits',
  'general_content.questions','general_content.editorial_signoffs','general_content.machine_approvals_v1',
  'general_content.daily_accepted_questions_v1','general_content.daily_automation_policy_v1',
  'general_content.daily_runs_v1','general_content.daily_attempts_v1','general_content.daily_api_calls_v1',
  'general_content.release_control','general_billing.release_control','general_billing.fixture_entitlements'] LOOP
  EXECUTE format('SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb) FROM %s t',v_relation) INTO v_rows;
  INSERT INTO all_tracks_before VALUES(v_relation,v_rows);
 END LOOP;
END $snapshot$;
\ir ../supabase/design/premium-training-all-tracks-v1.sql

DO $preservation$
DECLARE v_before record;v_rows jsonb;v_result jsonb;v_u premium_learning.units%ROWTYPE;
BEGIN
 FOR v_before IN SELECT * FROM all_tracks_before LOOP
  IF v_before.relation_name='premium_learning.units' THEN
   SELECT jsonb_agg(to_jsonb(u) ORDER BY to_jsonb(u)::text) INTO v_rows FROM premium_learning.units u WHERE batch_id='logic_numbers_starter_v1';
  ELSE
   EXECUTE format('SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb) FROM %s t',v_before.relation_name) INTO v_rows;
  END IF;
  PERFORM public.all_tracks_assert(v_rows=v_before.rows_json,'extension preserves every prior row in '||v_before.relation_name);
 END LOOP;
 PERFORM public.all_tracks_assert((SELECT count(*)=18 FROM premium_learning.units)
  AND (SELECT count(*)=12 AND bool_and(NOT enabled) FROM premium_learning.units WHERE batch_id='four_tracks_starter_v1'),
  'exactly twelve new disabled unit rows, original six unchanged');
 PERFORM public.all_tracks_assert((SELECT count(*)=60 FROM premium_learning.curated_reviews)
  AND (SELECT count(*)=60 FROM premium_learning.unit_questions)
  AND (SELECT count(*)=60 FROM premium_learning.curated_eligible_v1('en')),
  'schema extension creates no question review, mapping or newly eligible content');
 PERFORM public.all_tracks_assert((SELECT count(*)=7 AND bool_and(relrowsecurity AND relforcerowsecurity)
  FROM pg_class WHERE relnamespace='premium_learning'::regnamespace AND relkind='r'), 'all seven tables retain forced RLS');
 PERFORM public.all_tracks_assert(NOT has_schema_privilege('anon','premium_learning','USAGE')
  AND NOT has_schema_privilege('authenticated','premium_learning','USAGE')
  AND NOT has_schema_privilege('service_role','premium_learning','USAGE')
  AND NOT has_table_privilege('service_role','premium_learning.curated_reviews','INSERT')
  AND NOT has_function_privilege('authenticated','public.vq_premium_training_gateway_v1(uuid,text,jsonb)','EXECUTE')
  AND has_function_privilege('service_role','public.vq_premium_training_gateway_v1(uuid,text,jsonb)','EXECUTE'),
  'private grants and service-only gateway remain unchanged');
 FOR v_u IN SELECT * FROM premium_learning.units WHERE batch_id='four_tracks_starter_v1' LOOP
  v_result:=public.vq_premium_training_gateway_v1('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','start',jsonb_build_object(
   'track',v_u.track,'unit_id',v_u.unit_id,'mode','learn','locale','en','request_id',gen_random_uuid()));
  PERFORM public.all_tracks_assert(v_result->>'reason'='unit_content_unavailable','new disabled unit never starts or falls back');
 END LOOP;
 BEGIN
  INSERT INTO premium_learning.units(unit_id,version,batch_id,track,position,lesson_id)
   VALUES('science-memory',1,'four_tracks_starter_v1','science',1,'fake');
  RAISE EXCEPTION 'unknown unit should fail';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
  INSERT INTO premium_learning.units(unit_id,version,batch_id,track,position,lesson_id)
   VALUES('patterns-differences',1,'logic_numbers_starter_v1','patterns',1,'patterns-gaps');
  RAISE EXCEPTION 'new unit in old batch should fail';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $preservation$;

-- Actual candidate grading/ownership is tested through the public service gateway.
-- All following new-content and user mutations are disposable and rolled back.
BEGIN;
SELECT public.all_tracks_fixture_seed('four_tracks_starter_v1');
DO $new_roundtrips$
DECLARE
 v_u premium_learning.units%ROWTYPE;v_track text;v_mode text;v_locale text;v_user uuid;v_count integer:=0;
 v_start jsonb;v_result jsonb;v_overview jsonb;v_data jsonb;v_question text;v_session uuid;v_item record;
 v_first boolean;v_read jsonb;v_saved jsonb;
BEGIN
 PERFORM public.all_tracks_assert((SELECT count(*)=180 FROM premium_learning.curated_eligible_v1('en'))
  AND (SELECT count(*)=180 FROM premium_learning.curated_eligible_v1('zh-CN'))
  AND NOT EXISTS(SELECT 1 FROM premium_learning.curated_eligible_v1('es')),
  'all eighteen exact bilingual pools coexist and unsupported locale remains unavailable');
 PERFORM public.all_tracks_assert((SELECT count(*)=120 AND bool_and(
  r.payload_canonical::jsonb->>'category'=CASE u.track WHEN 'probability' THEN 'math' WHEN 'planning' THEN 'logic' ELSE u.track END)
  FROM premium_learning.curated_reviews r JOIN premium_learning.units u ON (u.unit_id,u.version)=(r.unit_id,r.unit_version)
  WHERE r.batch_id='four_tracks_starter_v1'),'course categories agree with all four explicit track mappings');
 FOREACH v_track IN ARRAY ARRAY['patterns','probability','planning','words'] LOOP
  v_user:=gen_random_uuid();
  INSERT INTO auth.users VALUES(v_user,clock_timestamp());
  INSERT INTO general_billing.fixture_entitlements VALUES(v_user);
  v_overview:=public.vq_premium_training_gateway_v1(v_user,'overview','{"locale":"en"}');
  PERFORM public.all_tracks_assert(v_overview->>'ok'='true' AND jsonb_array_length(v_overview->'units')=18,
   'overview exposes all eighteen unit contracts');
  PERFORM public.all_tracks_assert((SELECT v->>'available_count'='0' FROM jsonb_array_elements(v_overview->'tracks') v WHERE v->>'id'=v_track),
   'dedicated course rows are excluded from generic track inventory');
  v_result:=public.vq_premium_training_gateway_v1(v_user,'start',jsonb_build_object('track',v_track,'mode','learn','locale','en','request_id',gen_random_uuid()));
  PERFORM public.all_tracks_assert(v_result->>'reason'='track_content_unavailable','generic learn never consumes a dedicated new unit pool');
  FOR v_u IN SELECT * FROM premium_learning.units WHERE track=v_track ORDER BY position LOOP
   FOREACH v_locale IN ARRAY ARRAY['es','pt-BR','ja','de','fr'] LOOP
    v_result:=public.vq_premium_training_gateway_v1(v_user,'start',jsonb_build_object(
     'track',v_track,'unit_id',v_u.unit_id,'mode','learn','locale',v_locale,'request_id',gen_random_uuid()));
    PERFORM public.all_tracks_assert(v_result->>'reason'='unit_locale_unavailable','all five other locales refuse silently translated course starts');
   END LOOP;
   v_data:=jsonb_build_object('track',v_track,'unit_id',v_u.unit_id,'mode','learn','locale','en','request_id',gen_random_uuid());
   v_result:=public.vq_premium_training_gateway_v1(v_user,'start',v_data||'{"track":"logic"}');
   PERFORM public.all_tracks_assert(v_result->>'reason'='invalid_request','new unit cannot be borrowed by another track');
   FOREACH v_locale IN ARRAY ARRAY['en','zh-CN'] LOOP
    FOREACH v_mode IN ARRAY ARRAY['learn','checkpoint'] LOOP
     v_data:=jsonb_build_object('track',v_track,'unit_id',v_u.unit_id,'mode',v_mode,'locale',v_locale,'request_id',gen_random_uuid());
     v_start:=public.vq_premium_training_gateway_v1(v_user,'start',v_data);
     PERFORM public.all_tracks_assert(v_start->>'ok'='true' AND v_start#>>'{session,unit_id}'=v_u.unit_id
      AND jsonb_array_length(v_start#>'{session,question_ids}')=5,'new unit returns five correct dedicated assignments');
     v_first:=(v_locale='en');
     PERFORM public.all_tracks_assert((v_start#>>'{session,fresh_count}')::integer=CASE WHEN v_first THEN 5 ELSE 0 END
      AND (v_start#>>'{session,repeat_count}')::integer=CASE WHEN v_first THEN 0 ELSE 5 END,
      'cross-locale repeats retain honest recorded-training exposure counts');
     PERFORM public.all_tracks_assert((SELECT bool_and(m.unit_id=v_u.unit_id AND m.pool=CASE v_mode WHEN 'learn' THEN 'guided' ELSE 'checkpoint' END AND m.position=x.ord)
      FROM jsonb_array_elements_text(v_start#>'{session,question_ids}') WITH ORDINALITY x(qid,ord)
      JOIN premium_learning.unit_questions m ON m.question_id=x.qid),'new pools keep exact unit, mode and review-bound position');
     v_session:=(v_start#>>'{session,id}')::uuid;v_question:=v_start#>>'{session,question_ids,0}';
     v_read:=public.vq_premium_training_gateway_v1(v_user,'get',jsonb_build_object('session_id',v_session,'question_id',v_question));
     v_saved:=public.vq_premium_training_gateway_v1(v_user,'get',jsonb_build_object('session_id',v_session,'question_id',v_question));
     PERFORM public.all_tracks_assert(v_read=v_saved AND (v_read->>'first_exposure')::boolean=v_first,
      'new-unit get/resume keeps initial exposure truth');
     IF v_mode='checkpoint' THEN
      v_result:=public.vq_premium_training_gateway_v1(v_user,'hint',jsonb_build_object('session_id',v_session,'question_id',v_question,'hint_index',1));
      PERFORM public.all_tracks_assert(v_result->>'reason'='hints_disabled','all new checkpoints remain hint-free');
     END IF;
     v_result:=public.all_tracks_fixture_finish(v_user,v_session);
     PERFORM public.all_tracks_assert(v_result#>'{session,completed_at}'<>'null'::jsonb,'new-unit round saves completion');
     v_count:=v_count+1;
    END LOOP;
   END LOOP;
   v_overview:=public.vq_premium_training_gateway_v1(v_user,'overview','{"locale":"zh-CN"}');
   SELECT value INTO v_result FROM jsonb_array_elements(v_overview->'units') WHERE value->>'id'=v_u.unit_id;
   PERFORM public.all_tracks_assert(v_result->>'completed'='true' AND v_result#>>'{first_checkpoint,fresh_count}'='5'
    AND v_result#>>'{last_checkpoint,repeat_count}'='5' AND v_result#>>'{last_checkpoint,independent_attempts}'='0',
    'new units save first versus repeated checkpoint summaries without claiming mastery');
  END LOOP;
 END LOOP;
 PERFORM public.all_tracks_assert(v_count=48,'all twelve units complete both five-question modes in both languages');
 -- Revoke only one new receipt inside a subtransaction; its pool must fail closed,
 -- while every original course source remains currently approved.
 BEGIN
  SELECT m.question_id INTO v_question FROM premium_learning.unit_questions m
   WHERE m.unit_id='words-conditionals' AND m.pool='guided' AND m.position=1;
  UPDATE premium_learning.curated_reviews SET revoked_at=clock_timestamp() WHERE question_id=v_question;
  PERFORM public.all_tracks_assert(NOT (SELECT general_content.is_current_review_approved_v1(q) FROM general_content.questions q WHERE q.question_id=v_question),
   'new receipt revocation has no daily/human fallback');
  v_result:=public.vq_premium_training_gateway_v1(v_user,'start',jsonb_build_object('track','words','unit_id','words-conditionals','mode','learn','locale','en','request_id',gen_random_uuid()));
  PERFORM public.all_tracks_assert(v_result->>'reason'='unit_content_unavailable' AND v_result->>'available_count'='4','revoked new pool never borrows fifth question');
  PERFORM public.all_tracks_assert((SELECT count(*)=60 AND bool_and(general_content.is_current_review_approved_v1(q))
   FROM general_content.questions q JOIN premium_learning.curated_reviews r ON r.question_id=q.question_id WHERE r.batch_id='logic_numbers_starter_v1'),
   'new receipt revocation never invalidates original sixty');
  RAISE EXCEPTION 'rollback disposable revocation' USING ERRCODE='ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
END $new_roundtrips$;
ROLLBACK;
-- Final fixture state retains the sixty synthetic existing course rows and their
-- pre-upgrade progress. The twelve newly installed units remain disabled.
SELECT public.all_tracks_assert((SELECT count(*)=60 FROM premium_learning.curated_reviews)
 AND (SELECT count(*)=12 AND bool_and(NOT enabled) FROM premium_learning.units WHERE batch_id='four_tracks_starter_v1'),
 'new fixture content rolled back; prior course survives');
