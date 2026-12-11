-- DISPOSABLE EMPTY DATABASE ONLY. Never run this fixture against production.
-- psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/premium_training_db_fixture.sql
\set ON_ERROR_STOP on
\ir ../supabase/tests/daily_question_automation_fixture.sql
\ir ../supabase/design/premium-localization-v1.sql
CREATE TABLE auth.users(id uuid PRIMARY KEY,email_confirmed_at timestamptz);
INSERT INTO auth.users VALUES
 ('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',now()),
 ('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',now()),
 ('cccccccc-cccc-4ccc-cccc-cccccccccccc',now()),
 ('dddddddd-dddd-4ddd-dddd-dddddddddddd',now());
INSERT INTO general_billing.fixture_entitlements VALUES('dddddddd-dddd-4ddd-dddd-dddddddddddd');
\ir ../supabase/design/premium-training-v1.sql
\ir ../supabase/design/premium-training-eligibility-optimization-v1.sql
BEGIN;
CREATE FUNCTION public.training_assert(passed boolean,why text) RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN IF passed IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',why; END IF; END $fn$;
DO $seed$
DECLARE track text;category text;n integer;id text;label text;
BEGIN
 FOREACH track IN ARRAY ARRAY['logic','numbers','patterns','probability','planning','words'] LOOP
  category:=CASE track WHEN 'numbers' THEN 'math' WHEN 'probability' THEN 'ordered_dice_conditional_probability'
   WHEN 'planning' THEN 'weighted_interval_nonoverlap' ELSE track END;
  FOR n IN 1..6 LOOP
   id:='gq-training-'||track||'-'||n;
   label:=(ARRAY['Amber','Birch','Cedar','Dove','Elm','Fir'])[n];
   INSERT INTO general_content.questions(question_id,question_en,question_zh,options_en,options_zh,correct_index,
    explanation_en,explanation_zh,hints_en,hints_zh,source_urls)
   VALUES(id,'Synthetic '||track||' fixture '||label||' asks which listed choice is second.',
    '这是'||track||'分类的'||label||'合成测试题，哪个选项排在第二位？',
    '["first","second","third","fourth"]','["甲","乙","丙","丁"]',1,
    'The second option is explicitly second. This is synthetic fixture content only.',
    '第二个选项在第二位。这是只用于测试的合成题目。',
    '["Read the fixture order.","Compare each listed position.","Keep the second listed position."]',
    '["阅读测试题中的顺序。","比较每个选项的位置。","保留处于第二位的选项。"]','["https://example.org/synthetic-training-fixture"]');
   INSERT INTO general_content.editorial_signoffs
    SELECT q.question_id,general_content.question_content_sha256_v1(q),'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
     'PASS','PASS','PASS','PASS','PASS','authenticated_editor',now() FROM general_content.questions q WHERE q.question_id=id;
   UPDATE general_content.questions SET editorial_status='approved',is_published=true,reviewed_at=now(),published_at=now() WHERE question_id=id;
   INSERT INTO general_content.editorial_candidates(batch_id,ordinal,question_data,audience)
    SELECT 'training-fixture-'||track,n,jsonb_build_object('category',category,'difficulty','medium',
     'question',jsonb_build_array(q.question_en,q.question_zh)),'general' FROM general_content.questions q WHERE q.question_id=id;
  END LOOP;
 END LOOP;
END $seed$;
-- Grouped candidate matching preserves exact bilingual matches, same-track
-- aliases and rejection of a source with conflicting mapped categories.
DO $grouping$
DECLARE qid text:='gq-training-numbers-1';
BEGIN
 INSERT INTO general_content.editorial_candidates(batch_id,ordinal,question_data,audience)
  SELECT 'training-grouped-alias',1,jsonb_build_object('category','numbers','difficulty','easy',
   'question',jsonb_build_array(q.question_en,q.question_zh)),'general'
  FROM general_content.questions q WHERE q.question_id=qid;
 PERFORM public.training_assert((SELECT count(*)=1 AND bool_and(track='numbers' AND difficulty_rank=1)
  FROM premium_learning.eligible('en') e WHERE e.question_id=qid),'same-track aliases preserve single eligibility and original minimum difficulty');
 INSERT INTO general_content.editorial_candidates(batch_id,ordinal,question_data,audience)
  SELECT 'training-grouped-conflict',1,jsonb_build_object('category','words','difficulty','medium',
   'question',jsonb_build_array(q.question_en,q.question_zh)),'general'
  FROM general_content.questions q WHERE q.question_id=qid;
 PERFORM public.training_assert(NOT EXISTS(SELECT 1 FROM premium_learning.eligible('en') e WHERE e.question_id=qid),
  'conflicting mapped categories remain excluded');
 DELETE FROM general_content.editorial_candidates WHERE batch_id IN ('training-grouped-alias','training-grouped-conflict');
 INSERT INTO general_content.editorial_candidates(batch_id,ordinal,question_data,audience)
  SELECT 'training-grouped-other-language',1,jsonb_build_object('category','words','difficulty','easy',
   'question',jsonb_build_array(q.question_en,q.question_zh||'不同。')),'general'
  FROM general_content.questions q WHERE q.question_id=qid;
 PERFORM public.training_assert((SELECT count(*)=1 AND bool_and(track='numbers' AND difficulty_rank=2)
  FROM premium_learning.eligible('en') e WHERE e.question_id=qid),'an English-only match cannot change the mapped track');
 DELETE FROM general_content.editorial_candidates WHERE batch_id='training-grouped-other-language';
END $grouping$;
INSERT INTO general_content.question_localizations_v1(question_id,locale,source_sha256,question,options,hints,explanation)
 SELECT q.question_id,'es',general_content.question_content_sha256_v1(q),
  'Esta prueba pregunta qué opción ocupa la segunda posición.',
  '["primera","segunda","tercera","cuarta"]',
  '["Lee el orden dado.","Compara la posición de cada opción.","Conserva la segunda posición."]',
  'La segunda opción ocupa exactamente la segunda posición indicada en esta prueba.'
 FROM general_content.questions q WHERE q.question_id LIKE 'gq-training-words-%';
UPDATE general_content.question_localizations_v1 l SET reviewed_at=now(),
 reviewed_sha256=general_content.localization_content_sha256_v1(l);

DO $tests$
DECLARE
 member uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
 other_member uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddd';
 outsider uuid:='cccccccc-cccc-4ccc-cccc-cccccccccccc';
 request uuid:=gen_random_uuid();session_id uuid;checkpoint_id uuid;other_id uuid;spanish_id uuid;
 result jsonb;start_result jsonb;grade jsonb;data jsonb;id text;first_id text;old_question text;
 n integer;before_count integer;old_expiry timestamptz;due_stamp timestamptz;
BEGIN
 PERFORM public.training_assert((SELECT count(*)=4 AND bool_and(relrowsecurity AND relforcerowsecurity)
  FROM pg_class WHERE relnamespace='premium_learning'::regnamespace AND relkind='r'),'all training tables force RLS');
 PERFORM public.training_assert(NOT has_schema_privilege('anon','premium_learning','USAGE')
  AND NOT has_schema_privilege('authenticated','premium_learning','USAGE')
  AND NOT has_schema_privilege('service_role','premium_learning','USAGE'),'no direct schema access');
 PERFORM public.training_assert(NOT has_table_privilege('service_role','premium_learning.items','SELECT')
  AND NOT has_table_privilege('authenticated','premium_learning.sessions','DELETE'),'no direct data grants');
 PERFORM public.training_assert(NOT has_function_privilege('anon','public.vq_premium_training_gateway_v1(uuid,text,jsonb)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.vq_premium_training_gateway_v1(uuid,text,jsonb)','EXECUTE')
  AND has_function_privilege('service_role','public.vq_premium_training_gateway_v1(uuid,text,jsonb)','EXECUTE'),'service-only gateway');
 PERFORM public.training_assert(premium_learning.track_for_category('science') IS NULL
  AND premium_learning.track_for_category('unknown') IS NULL
  AND premium_learning.track_for_category('fixed_weight_binary_divisible_codes')='numbers'
  AND premium_learning.track_for_category('patterns')='patterns','explicit honest taxonomy');
 result:=public.vq_premium_training_gateway_v1(outsider,'overview','{"locale":"en"}');
 PERFORM public.training_assert(result->>'reason'='entitlement_not_available','unpaid member cannot inspect training inventory');
 result:=public.vq_premium_training_gateway_v1(member,'overview','{"locale":"en","score":100}');
 PERFORM public.training_assert(result->>'reason'='invalid_request','client scores rejected');
 result:=public.vq_premium_training_gateway_v1(member,'overview','{"locale":"en"}');
 PERFORM public.training_assert(result->>'ok'='true' AND jsonb_array_length(result->'tracks')=6
  AND (SELECT bool_and((v->>'available_count')::int=6 AND (v->>'fresh_count')::int=6) FROM jsonb_array_elements(result->'tracks') v),
  'six genuine tracks expose counts from approved source categories');
 result:=public.vq_premium_training_gateway_v1(member,'overview','{"locale":"fr"}');
 PERFORM public.training_assert(result->>'ok'='true'
  AND (SELECT bool_and((v->>'available_count')::int=0) FROM jsonb_array_elements(result->'tracks') v),'locale shortage preserves valid membership');

 data:=jsonb_build_object('track','logic','mode','learn','locale','en','request_id',request);
 start_result:=public.vq_premium_training_gateway_v1(member,'start',data);
 session_id:=(start_result#>>'{session,id}')::uuid;first_id:=start_result#>>'{session,question_ids,0}';
 PERFORM public.training_assert(start_result->>'ok'='true' AND jsonb_array_length(start_result#>'{session,question_ids}')=5
  AND (SELECT bool_and(v LIKE 'gq-training-logic-%') FROM jsonb_array_elements_text(start_result#>'{session,question_ids}') v),'learn starts five same-track questions');
 result:=public.vq_premium_training_gateway_v1(member,'start',data);
 PERFORM public.training_assert(result=start_result AND (SELECT count(*) FROM premium_learning.sessions WHERE user_id=member)=1,'start replay creates no duplicate');
 result:=public.vq_premium_training_gateway_v1(member,'start',data||'{"track":"words"}');
 PERFORM public.training_assert(result->>'reason'='request_conflict','request key cannot switch track');
 result:=public.vq_premium_training_gateway_v1(other_member,'get',jsonb_build_object('session_id',session_id,'question_id',first_id));
 PERFORM public.training_assert(result->>'reason'='session_not_available' AND NOT result ? 'question','cross-account session denied');
 result:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',session_id,'question_id',start_result#>>'{session,question_ids,1}'));
 PERFORM public.training_assert(result->>'reason'='question_order','cannot skip session question order');
 result:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',session_id,'question_id',first_id));
 PERFORM public.training_assert(result->>'ok'='true' AND result->>'first_exposure'='true'
  AND NOT (result->'question' ?| ARRAY['hints','hints_en','hints_zh','correct_index','explanation'])
  AND result->'revealed_hints'='[]'::jsonb AND result->'answer'='null'::jsonb,'first read contains no unopened hints or solution');
 result:=public.vq_premium_training_gateway_v1(member,'hint',jsonb_build_object('session_id',session_id,'question_id',first_id,'hint_index',3));
 PERFORM public.training_assert(result->>'reason'='hint_order','cannot jump to final hint');
 data:=jsonb_build_object('session_id',session_id,'question_id',first_id,'hint_index',1);
 result:=public.vq_premium_training_gateway_v1(member,'hint',data);
 PERFORM public.training_assert(result->>'hints_used'='1' AND result->>'hint'='Read the fixture order.','one hint returned and recorded');
 result:=public.vq_premium_training_gateway_v1(member,'hint',data);
 PERFORM public.training_assert(result->>'hints_used'='1','hint retry does not skip or inflate');
 data:=jsonb_build_object('session_id',session_id,'question_id',first_id,'selected_index',0,'confidence','sure');
 grade:=public.vq_premium_training_gateway_v1(member,'answer',data);
 PERFORM public.training_assert(grade->>'is_correct'='false' AND grade->>'independent'='false'
  AND grade->>'hints_used'='1' AND grade->>'correct_index'='1','grading uses source answer and marks assisted practice');
 result:=public.vq_premium_training_gateway_v1(member,'answer',data);
 PERFORM public.training_assert(result=grade AND (SELECT attempts FROM premium_learning.review_queue WHERE user_id=member AND question_id=first_id)=1,'answer replay is idempotent');
 result:=public.vq_premium_training_gateway_v1(member,'answer',data||'{"selected_index":1}');
 PERFORM public.training_assert(result->>'reason'='answer_conflict','cannot replace recorded answer');
 FOR n IN 1..4 LOOP
  id:=start_result#>>ARRAY['session','question_ids',n::text];
  PERFORM public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',session_id,'question_id',id));
  result:=public.vq_premium_training_gateway_v1(member,'answer',jsonb_build_object('session_id',session_id,'question_id',id,'selected_index',1,'confidence',CASE WHEN n=1 THEN 'unsure' ELSE 'sure' END));
  IF n=1 THEN
   PERFORM public.training_assert(result->>'is_correct'='true' AND result->>'independent'='false'
    AND result->>'first_exposure'='true' AND result->>'hints_used'='0' AND result->>'confidence'='unsure'
    AND (SELECT interval_stage=0 AND due_at>clock_timestamp()+interval '23 hours'
      AND due_at<clock_timestamp()+interval '25 hours' FROM premium_learning.review_queue WHERE user_id=member AND question_id=id),
    'an unsure first correct answer preserves the grade but stays practice with one-day review');
  ELSE
   PERFORM public.training_assert(result->>'is_correct'='true' AND result->>'independent'='true','confident fresh unassisted answer recorded independently');
  END IF;
 END LOOP;
 PERFORM public.training_assert(result#>>'{session,answered_count}'='5' AND result#>>'{session,completed_at}' IS NOT NULL,'complete only after all five answers');
 result:=public.vq_premium_training_gateway_v1(member,'overview','{"locale":"en"}');
 SELECT v INTO data FROM jsonb_array_elements(result->'tracks') v WHERE v->>'id'='logic';
 PERFORM public.training_assert(data->>'independent_attempts'='3' AND data->>'independent_correct'='3'
  AND data->>'practice_attempts'='2' AND data->>'fresh_count'='1' AND data->>'completed_sessions'='1','overview keeps unsure guesses in practice and reports transparent counts');
 result:=public.vq_premium_training_gateway_v1(member,'start',jsonb_build_object('track','logic','mode','checkpoint','locale','en','request_id',gen_random_uuid()));
 PERFORM public.training_assert(result->>'reason'='track_content_unavailable' AND result->>'available_count'='1','checkpoint never mixes tracks or reuses recorded exposure');

 -- One due item is enough for a useful review session.
 UPDATE premium_learning.review_queue SET due_at=clock_timestamp()-interval '1 minute' WHERE user_id=member AND question_id=first_id;
 start_result:=public.vq_premium_training_gateway_v1(member,'start',jsonb_build_object('track','logic','mode','review','locale','en','request_id',gen_random_uuid()));
 session_id:=(start_result#>>'{session,id}')::uuid;
 PERFORM public.training_assert(jsonb_array_length(start_result#>'{session,question_ids}')=1,'one due question can be reviewed');
 result:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',session_id,'question_id',first_id));
 PERFORM public.training_assert(result->>'first_exposure'='false','review is not mislabeled new exposure');
 result:=public.vq_premium_training_gateway_v1(member,'answer',jsonb_build_object('session_id',session_id,'question_id',first_id,'selected_index',1,'confidence','sure'));
 PERFORM public.training_assert(result->>'is_correct'='true' AND result->>'independent'='false'
  AND result#>>'{session,completed_at}' IS NOT NULL
  AND (SELECT interval_stage=1 AND due_at>clock_timestamp()+interval '2 days 23 hours' FROM premium_learning.review_queue WHERE user_id=member AND question_id=first_id),
  'successful due review advances product schedule to three days, not independent first-attempt score');
 FOR n IN 2..3 LOOP
  UPDATE premium_learning.review_queue SET due_at=clock_timestamp()-interval '1 minute' WHERE user_id=member AND question_id=first_id;
  start_result:=public.vq_premium_training_gateway_v1(member,'start',jsonb_build_object('track','logic','mode','review','locale','en','request_id',gen_random_uuid()));
  session_id:=(start_result#>>'{session,id}')::uuid;
  PERFORM public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',session_id,'question_id',first_id));
  PERFORM public.vq_premium_training_gateway_v1(member,'answer',jsonb_build_object('session_id',session_id,'question_id',first_id,'selected_index',1,'confidence','sure'));
  PERFORM public.training_assert((SELECT interval_stage=n AND due_at>clock_timestamp()+make_interval(days=>(ARRAY[1,3,7,14])[n+1])-interval '1 hour'
   FROM premium_learning.review_queue WHERE user_id=member AND question_id=first_id),'review advances to seven/fourteen days');
 END LOOP;
 UPDATE premium_learning.review_queue SET due_at=clock_timestamp()-interval '1 minute' WHERE user_id=member AND question_id=first_id;
 start_result:=public.vq_premium_training_gateway_v1(member,'start',jsonb_build_object('track','logic','mode','review','locale','en','request_id',gen_random_uuid()));
 session_id:=(start_result#>>'{session,id}')::uuid;
 PERFORM public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',session_id,'question_id',first_id));
 PERFORM public.vq_premium_training_gateway_v1(member,'answer',jsonb_build_object('session_id',session_id,'question_id',first_id,'selected_index',1,'confidence','unsure'));
 PERFORM public.training_assert((SELECT interval_stage=0 AND due_at<clock_timestamp()+interval '25 hours' FROM premium_learning.review_queue WHERE user_id=member AND question_id=first_id),'uncertain answer resets to earlier review');

 start_result:=public.vq_premium_training_gateway_v1(member,'start',jsonb_build_object('track','patterns','mode','checkpoint','locale','en','request_id',gen_random_uuid()));
 checkpoint_id:=(start_result#>>'{session,id}')::uuid;id:=start_result#>>'{session,question_ids,0}';
 PERFORM public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',checkpoint_id,'question_id',id));
 result:=public.vq_premium_training_gateway_v1(member,'hint',jsonb_build_object('session_id',checkpoint_id,'question_id',id,'hint_index',1));
 PERFORM public.training_assert(result->>'reason'='hints_disabled','checkpoint has no hint route');
 result:=public.vq_premium_training_gateway_v1(member,'answer',jsonb_build_object('session_id',checkpoint_id,'question_id',id,'selected_index',1,'confidence','sure'));
 PERFORM public.training_assert(result->>'independent'='true','checkpoint grades the real source');
 -- Even a replay must lose access immediately after entitlement revocation.
 DELETE FROM general_billing.fixture_entitlements WHERE user_id=member;
 result:=public.vq_premium_training_gateway_v1(member,'answer',jsonb_build_object('session_id',checkpoint_id,'question_id',id,'selected_index',1,'confidence','sure'));
 PERFORM public.training_assert(result->>'reason'='entitlement_not_available' AND NOT result ? 'explanation','replay does not bypass current entitlement');
 INSERT INTO general_billing.fixture_entitlements VALUES(member);
 id:=start_result#>>'{session,question_ids,1}';
 SELECT question_en INTO old_question FROM general_content.questions WHERE question_id=id;
 UPDATE general_content.questions SET editorial_status='pending_review',is_published=false,question_en=question_en||' Changed.' WHERE question_id=id;
 result:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',checkpoint_id,'question_id',id));
 PERFORM public.training_assert(result->>'reason'='content_changed' AND NOT result ? 'question','source snapshot changes stop session content');
 UPDATE general_content.questions SET question_en=old_question,editorial_status='approved',is_published=true WHERE question_id=id;
 DELETE FROM general_content.editorial_signoffs WHERE question_id=id;
 result:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',checkpoint_id,'question_id',id));
 PERFORM public.training_assert(result->>'reason'='content_not_available' AND NOT result ? 'question','current editorial revocation stops unchanged content');

 start_result:=public.vq_premium_training_gateway_v1(member,'start',jsonb_build_object('track','words','mode','learn','locale','es','request_id',gen_random_uuid()));
 spanish_id:=(start_result#>>'{session,id}')::uuid;id:=start_result#>>'{session,question_ids,0}';
 result:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',spanish_id,'question_id',id));
 PERFORM public.training_assert(result#>>'{question,locale}'='es' AND result#>>'{question,options,1}'='segunda'
  AND NOT (result->'question' ?| ARRAY['question_en','question_zh','hints','correct_index']),'selected-language training has no source-language/hint/key leakage');
 result:=public.vq_premium_training_gateway_v1(member,'hint',jsonb_build_object('session_id',spanish_id,'question_id',id,'hint_index',1));
 PERFORM public.training_assert(result->>'hint'='Lee el orden dado.','selected-language hint delivered individually');
 data:=jsonb_build_object('session_id',spanish_id,'question_id',id,'selected_index',1,'confidence','sure');
 result:=public.vq_premium_training_gateway_v1(member,'answer',data);
 PERFORM public.training_assert(result->>'is_correct'='true' AND result->>'explanation' LIKE 'La segunda%',
  'selected-language grade is source-authoritative and localized');
 UPDATE general_content.question_localizations_v1 l SET question=l.question||' Cambio.' WHERE l.question_id=id AND l.locale='es';
 result:=public.vq_premium_training_gateway_v1(member,'answer',data);
 PERFORM public.training_assert(result->>'reason'='language_content_unavailable' AND NOT result ? 'explanation',
  'unreviewed translation changes deny even an answer replay');
 UPDATE general_content.question_localizations_v1 l SET reviewed_sha256=general_content.localization_content_sha256_v1(l)
  WHERE l.question_id=id AND l.locale='es';
 result:=public.vq_premium_training_gateway_v1(member,'answer',data);
 PERFORM public.training_assert(result->>'reason'='content_changed','reapproved changed translation cannot change an active session snapshot');
 UPDATE premium_learning.sessions s SET created_at=clock_timestamp()-interval '2 days',expires_at=clock_timestamp()-interval '1 second' WHERE s.id=spanish_id;
 result:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',spanish_id,'question_id',id));
 PERFORM public.training_assert(result->>'reason'='session_expired','sessions expire before any private read');

 -- Distinct user data exists and must survive another user's reset.
 start_result:=public.vq_premium_training_gateway_v1(other_member,'start',jsonb_build_object('track','words','mode','learn','locale','en','request_id',gen_random_uuid()));
 other_id:=(start_result#>>'{session,id}')::uuid;
 PERFORM public.training_assert(other_id IS NOT NULL,'second member session exists');
 SELECT count(*) INTO before_count FROM general_content.questions;
 DELETE FROM general_billing.fixture_entitlements WHERE user_id=member;
 result:=public.vq_premium_training_gateway_v1(member,'reset','{"confirmation":"RESET_MY_TRAINING"}');
 PERFORM public.training_assert(result->>'reset'='true'
  AND NOT EXISTS(SELECT 1 FROM premium_learning.sessions WHERE user_id=member)
  AND NOT EXISTS(SELECT 1 FROM premium_learning.review_queue WHERE user_id=member)
  AND EXISTS(SELECT 1 FROM premium_learning.sessions s WHERE s.id=other_id)
  AND (SELECT count(*) FROM general_content.questions)=before_count
  AND EXISTS(SELECT 1 FROM general_billing.fixture_entitlements WHERE user_id=other_member),'expired member reset deletes only own learning');
 UPDATE premium_learning.request_limits SET request_count=300,window_at=clock_timestamp() WHERE user_id=other_member;
 result:=public.vq_premium_training_gateway_v1(other_member,'overview','{"locale":"en"}');
 PERFORM public.training_assert(result->>'reason'='rate_limited','bounded per-account request rate');
 DELETE FROM auth.users u WHERE u.id=other_member;
 PERFORM public.training_assert(NOT EXISTS(SELECT 1 FROM premium_learning.sessions s WHERE s.id=other_id)
  AND NOT EXISTS(SELECT 1 FROM premium_learning.items i WHERE i.session_id=other_id)
  AND NOT EXISTS(SELECT 1 FROM premium_learning.request_limits WHERE user_id=other_member),'account deletion cascades learning and limits');
 PERFORM set_config('request.jwt.claim.sub',member::text,true);
 result:=public.vq_premium_training_gateway_v1(member,'overview','{"locale":"en"}');
 PERFORM public.training_assert(result->>'reason'='server_only','user JWT rejected even at privileged gateway');
 PERFORM set_config('request.jwt.claim.sub','',true);
 RAISE NOTICE 'PASS: secure training taxonomy, ownership, hint isolation, source grading, first-exposure counts, checkpoint separation, due review, replay safety, current revocation and private deletion';
END $tests$;
ROLLBACK;
