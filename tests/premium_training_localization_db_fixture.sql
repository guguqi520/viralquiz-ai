-- DISPOSABLE EMPTY DATABASE ONLY. Every source and translation is synthetic.
-- Runs all previous training suites, including selected-answer preservation.
\set ON_ERROR_STOP on
\ir premium_training_selected_answer_db_fixture.sql

CREATE TEMP TABLE course_locale_checks(name text NOT NULL);
CREATE TEMP SEQUENCE course_locale_check_count;
CREATE FUNCTION public.course_locale_assert(passed boolean,why text)
RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN
 IF passed IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',why; END IF;
 PERFORM nextval('pg_temp.course_locale_check_count');
 INSERT INTO course_locale_checks VALUES(why);
END $fn$;

CREATE TEMP TABLE course_locale_before(relation_name text PRIMARY KEY,rows_json jsonb NOT NULL);
CREATE TEMP TABLE course_locale_function_metadata AS SELECT p.oid,to_jsonb(p)-'prosrc' AS metadata
 FROM pg_proc p WHERE p.oid IN (
 'premium_learning.curated_eligible_v1(text)'::regprocedure,
 'premium_learning.practice_eligible_v1(text)'::regprocedure,
 'premium_learning.units_overview_v1(uuid,text,timestamptz)'::regprocedure,
 'public.vq_premium_training_gateway_v1(uuid,text,jsonb)'::regprocedure);
DO $snapshot$
DECLARE relation_name text;rows_json jsonb;
BEGIN
 FOREACH relation_name IN ARRAY ARRAY[
  'premium_learning.units','premium_learning.curated_reviews','premium_learning.unit_questions',
  'premium_learning.practice_reviews','premium_learning.sessions','premium_learning.items',
  'premium_learning.review_queue','premium_learning.request_limits','general_content.questions',
  'general_content.question_localizations_v1','general_content.release_control',
  'general_billing.release_control','general_billing.fixture_entitlements',
  'general_content.daily_automation_policy_v1','general_content.daily_runs_v1','general_content.daily_api_calls_v1'] LOOP
  EXECUTE format('SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb) FROM %s t',relation_name) INTO rows_json;
  INSERT INTO course_locale_before VALUES(relation_name,rows_json);
 END LOOP;
END $snapshot$;

\ir ../supabase/migrations/20261213025449_premium_training_course_localization_v1.sql

DO $preservation$
DECLARE old record;rows_json jsonb;loaded jsonb;unit_json jsonb;member uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
BEGIN
 FOR old IN SELECT * FROM course_locale_before LOOP
  EXECUTE format('SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb) FROM %s t',old.relation_name) INTO rows_json;
  PERFORM public.course_locale_assert(rows_json=old.rows_json,'migration changes no existing rows: '||old.relation_name);
 END LOOP;
 PERFORM public.course_locale_assert(NOT EXISTS(SELECT 1 FROM course_locale_function_metadata b JOIN pg_proc p ON p.oid=b.oid
  WHERE (to_jsonb(p)-'prosrc') IS DISTINCT FROM b.metadata),'OID, owner, ACL, search_path and execution mode preserved');
 PERFORM public.course_locale_assert(NOT has_schema_privilege('service_role','premium_learning','USAGE')
  AND NOT has_table_privilege('authenticated','general_content.question_localizations_v1','SELECT')
  AND NOT has_table_privilege('service_role','general_content.question_localizations_v1','SELECT')
  AND NOT has_function_privilege('service_role','premium_learning.curated_eligible_v1(text)','EXECUTE')
  AND NOT has_function_privilege('service_role','premium_learning.practice_eligible_v1(text)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.vq_premium_training_gateway_v1(uuid,text,jsonb)','EXECUTE')
  AND NOT has_function_privilege('anon','public.vq_premium_training_gateway_v1(uuid,text,jsonb)','EXECUTE')
  AND has_function_privilege('service_role','public.vq_premium_training_gateway_v1(uuid,text,jsonb)','EXECUTE'),
  'private content stays private and the gateway remains service-only');
 PERFORM public.course_locale_assert((SELECT bool_and(relrowsecurity AND relforcerowsecurity) FROM pg_class
  WHERE oid IN ('general_content.questions'::regclass,'general_content.question_localizations_v1'::regclass,
   'premium_learning.sessions'::regclass,'premium_learning.items'::regclass,'premium_learning.practice_reviews'::regclass)),
  'source, translation, assignment and user-state tables retain forced RLS');
 loaded:=public.vq_premium_training_gateway_v1(member,'overview','{"locale":"fr"}');
 PERFORM public.course_locale_assert(loaded->>'ok'='true' AND loaded#>>'{capabilities,unit_localization}'='true'
  AND (SELECT bool_and(v->>'available_in_locale'='false' AND v->>'guided_available'='false'
   AND v->>'checkpoint_available'='false' AND v->>'practice_available'='false'
   AND NOT (v->'locales') ? 'fr') FROM jsonb_array_elements(loaded->'units') v),
  'support does not advertise untranslated fixed or ongoing content');
 SELECT * INTO STRICT old FROM selected_answer_before;
 loaded:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',old.session_id,'question_id',old.question_id));
 PERFORM public.course_locale_assert(loaded->>'ok'='true'
  AND (loaded#>>'{answer,selected_index}')::integer=old.selected_index
  AND (loaded#>>'{answer,correct_index}')::integer=old.correct_index
  AND ((loaded->'answer')-'selected_index')=old.saved_answer,
  'pre-migration owned session resumes with its same recorded answer and explanation');
END $preservation$;

BEGIN;
SELECT public.all_tracks_fixture_seed('four_tracks_starter_v1');
SELECT public.practice_fixture_seed('logic-ordering',n) FROM generate_series(1,5) n;
SELECT public.practice_fixture_seed('patterns-differences',n) FROM generate_series(1,5) n;

-- These visibly synthetic strings exercise localization storage, never language quality.
INSERT INTO general_content.question_localizations_v1(question_id,locale,source_sha256,question,options,hints,explanation)
 SELECT q.question_id,l.locale,general_content.question_content_sha256_v1(q),
  'Synthetic '||l.locale||' course translation: which fixture option is second?',
  '["fixture first","fixture second","fixture third","fixture fourth"]'::jsonb,
  jsonb_build_array('Synthetic '||l.locale||' hint one.','Synthetic '||l.locale||' hint two.','Synthetic '||l.locale||' hint three.'),
  'Synthetic '||l.locale||' explanation: the second fixture choice is correct; this is not production content.'
 FROM general_content.questions q CROSS JOIN unnest(ARRAY['es','pt-BR','ja','de','fr']) l(locale)
 WHERE EXISTS(SELECT 1 FROM premium_learning.unit_questions u WHERE u.question_id=q.question_id
   AND u.unit_id IN ('logic-ordering','patterns-differences'))
  OR EXISTS(SELECT 1 FROM premium_learning.practice_reviews p WHERE p.question_id=q.question_id);
UPDATE general_content.question_localizations_v1 l SET reviewed_at=clock_timestamp(),
 reviewed_sha256=general_content.localization_content_sha256_v1(l) WHERE reviewed_at IS NULL;

DO $roundtrips$
#variable_conflict use_variable
DECLARE member uuid:=gen_random_uuid();other_member uuid:=gen_random_uuid();outsider uuid:=gen_random_uuid();
 locale text;mode text;started jsonb;result jsonb;request_json jsonb;payload jsonb;unit_json jsonb;
 sid uuid;qid text;n integer;language_position integer:=0;answer_json jsonb;queue_count integer;kind text;
BEGIN
 INSERT INTO auth.users VALUES(member,clock_timestamp()),(other_member,clock_timestamp()),(outsider,clock_timestamp());
 INSERT INTO general_billing.fixture_entitlements VALUES(member),(other_member);
 FOREACH locale IN ARRAY ARRAY['es','pt-BR','ja','de','fr'] LOOP
  language_position:=language_position+1;
  PERFORM public.course_locale_assert((SELECT count(*)=20 AND bool_and(locale_sha256 IS NOT NULL)
   FROM premium_learning.curated_eligible_v1(locale)),locale||': only reviewed fixed translations are eligible');
  PERFORM public.course_locale_assert((SELECT count(*)=10 AND bool_and(locale_sha256 IS NOT NULL)
   FROM premium_learning.practice_eligible_v1(locale)),locale||': ongoing translations carry their approved hash');
  result:=public.vq_premium_training_gateway_v1(member,'overview',jsonb_build_object('locale',locale));
  SELECT v INTO unit_json FROM jsonb_array_elements(result->'units') v WHERE v->>'id'='logic-ordering';
  PERFORM public.course_locale_assert(unit_json->>'available_in_locale'='true'
   AND unit_json->>'guided_available'='true' AND unit_json->>'checkpoint_available'='true'
   AND unit_json->>'practice_available'='true' AND unit_json->'locales' ? locale
   AND unit_json->'guided_locales' ? locale AND unit_json->'checkpoint_locales' ? locale AND unit_json->'practice_locales' ? locale,
   locale||': inventory advertises only complete requested pools');
  SELECT v INTO unit_json FROM jsonb_array_elements(result->'units') v WHERE v->>'id'='numbers-cycles';
  PERFORM public.course_locale_assert(unit_json->>'available_in_locale'='false' AND NOT (unit_json->'locales') ? locale,
   locale||': other untranslated units do not inherit availability');
  FOREACH mode IN ARRAY ARRAY['learn','checkpoint','practice'] LOOP
   request_json:=jsonb_build_object('track','logic','unit_id','logic-ordering','mode',mode,'locale',locale,'request_id',gen_random_uuid());
   started:=public.vq_premium_training_gateway_v1(member,'start',request_json);
   PERFORM public.course_locale_assert(started->>'ok'='true'
    AND jsonb_array_length(started#>'{session,question_ids}')=5
    AND (started#>>'{session,fresh_count}')::integer=CASE WHEN language_position=1 THEN 5 ELSE 0 END,
    locale||'/'||mode||': round starts with honest cross-language exposure');
   sid:=(started#>>'{session,id}')::uuid;
   result:=public.vq_premium_training_gateway_v1(member,'start',request_json);
   PERFORM public.course_locale_assert(result=started,locale||'/'||mode||': repeated start is idempotent');
   PERFORM public.course_locale_assert((SELECT bool_and(i.locale_sha256=l.reviewed_sha256 AND i.source_sha256=l.source_sha256)
    FROM premium_learning.items i JOIN general_content.question_localizations_v1 l ON l.question_id=i.question_id AND l.locale=locale
    WHERE i.session_id=sid),locale||'/'||mode||': each assignment binds source and translation');
   FOR n IN 0..4 LOOP
    qid:=started#>>ARRAY['session','question_ids',n::text];payload:=jsonb_build_object('session_id',sid,'question_id',qid);
    result:=public.vq_premium_training_gateway_v1(member,'get',payload);
    PERFORM public.course_locale_assert(result->>'ok'='true' AND result#>>'{question,locale}'=locale
     AND result#>>'{question,question}'='Synthetic '||locale||' course translation: which fixture option is second?'
     AND result#>'{question,options}'='["fixture first","fixture second","fixture third","fixture fourth"]'::jsonb
     AND NOT (result->'question') ?| ARRAY['correct_index','explanation','hints','hints_en','hints_zh']
     AND result->'answer'='null'::jsonb,
     locale||'/'||mode||'/'||n||': localized get preserves order and conceals solutions');
    IF n=0 THEN
     result:=public.vq_premium_training_gateway_v1(member,'hint',payload||'{"hint_index":1}');
     PERFORM public.course_locale_assert(CASE WHEN mode='checkpoint' THEN result->>'reason'='hints_disabled'
      ELSE result->>'ok'='true' AND result->>'hint'='Synthetic '||locale||' hint one.' END,
      locale||'/'||mode||': progressive hint policy is preserved');
    END IF;
    answer_json:=public.vq_premium_training_gateway_v1(member,'answer',payload||'{"selected_index":1,"confidence":"sure"}');
    PERFORM public.course_locale_assert(answer_json->>'ok'='true' AND answer_json->>'is_correct'='true'
     AND answer_json->>'correct_index'='1' AND answer_json->>'selected_index'='1'
     AND answer_json->>'explanation'='Synthetic '||locale||' explanation: the second fixture choice is correct; this is not production content.'
     AND (language_position=1 OR answer_json->>'independent'='false'),
     locale||'/'||mode||'/'||n||': original source index grades localized choices');
    IF n=0 THEN
     result:=public.vq_premium_training_gateway_v1(member,'get',payload);
     PERFORM public.course_locale_assert(result#>>'{answer,selected_index}'='1'
      AND result#>>'{answer,correct_index}'='1' AND result#>>'{answer,explanation}'=answer_json->>'explanation',
      locale||'/'||mode||': resume retains recorded choice and localized explanation');
     result:=public.vq_premium_training_gateway_v1(member,'answer',payload||'{"selected_index":1,"confidence":"sure"}');
     PERFORM public.course_locale_assert(result=answer_json,locale||'/'||mode||': answer retry cannot double-score');
    END IF;
   END LOOP;
   PERFORM public.course_locale_assert(answer_json#>>'{session,completed_at}' IS NOT NULL,
    locale||'/'||mode||': five answers complete the same session');
  END LOOP;
 END LOOP;
 SELECT count(*) INTO queue_count FROM premium_learning.review_queue WHERE user_id=member;
 PERFORM public.course_locale_assert(queue_count=15,'five languages share the same source-based review queue');
 FOREACH kind IN ARRAY ARRAY['course','practice'] LOOP
  UPDATE premium_learning.review_queue SET due_at=clock_timestamp()+interval '1 day' WHERE user_id=member;
  SELECT q.question_id INTO STRICT qid FROM premium_learning.review_queue q
   WHERE q.user_id=member AND q.question_id LIKE 'gq-'||kind||'-%' ORDER BY q.question_id LIMIT 1;
  UPDATE premium_learning.review_queue SET due_at=clock_timestamp()-interval '1 second' WHERE user_id=member AND question_id=qid;
  request_json:=jsonb_build_object('track','logic','mode','review','locale','de','request_id',gen_random_uuid())
   ||CASE WHEN kind='course' THEN '{"unit_id":"logic-ordering"}'::jsonb ELSE '{}'::jsonb END;
  started:=public.vq_premium_training_gateway_v1(member,'start',request_json);
  PERFORM public.course_locale_assert(started->>'ok'='true' AND started#>'{session,question_ids}'=jsonb_build_array(qid),
   kind||': translated due review keeps unit-specific or track-wide assignment scope');
  sid:=(started#>>'{session,id}')::uuid;payload:=jsonb_build_object('session_id',sid,'question_id',qid);
  result:=public.vq_premium_training_gateway_v1(member,'get',payload);
  PERFORM public.course_locale_assert(result->>'ok'='true' AND result#>>'{question,locale}'='de' AND result->>'first_exposure'='false',
   kind||': translated review resumes the original source exposure');
  result:=public.vq_premium_training_gateway_v1(member,'answer',payload||'{"selected_index":1,"confidence":"sure"}');
  PERFORM public.course_locale_assert(result->>'ok'='true' AND result->>'is_correct'='true' AND result->>'independent'='false',
   kind||': translated review remains practice and grades the source answer');
 END LOOP;
 -- Reuse the last completed session for ownership and current entitlement checks.
 result:=public.vq_premium_training_gateway_v1(other_member,'get',payload);
 PERFORM public.course_locale_assert(result->>'reason'='session_not_available' AND NOT result ? 'question','another paid account cannot resume the translated session');
 result:=public.vq_premium_training_gateway_v1(outsider,'get',payload);
 PERFORM public.course_locale_assert(result->>'reason'='entitlement_not_available','an unpaid account cannot read translated private content');
 result:=public.vq_general_premium_localized_action_v1(member,'get','fr',qid);
 PERFORM public.course_locale_assert(result->>'reason'='content_not_available','ordinary endpoint cannot read a known translated dedicated ID');
 result:=public.vq_general_premium_localized_action_v1(member,'list','fr');
 PERFORM public.course_locale_assert(NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(result->'question_ids') q WHERE q ~ '^gq-(course|practice)-'),
  'ordinary localized discovery still excludes dedicated content');
 result:=public.vq_premium_training_gateway_v1(member,'overview','{"locale":"it"}');
 PERFORM public.course_locale_assert(result->>'reason'='invalid_request','unimplemented locales remain rejected explicitly');
END $roundtrips$;

DO $revocation_and_shortages$
#variable_conflict use_variable
DECLARE member uuid:=gen_random_uuid();mode text;action text;started jsonb;result jsonb;payload jsonb;request_json jsonb;
 unit_json jsonb;sid uuid;qid text;translation general_content.question_localizations_v1%ROWTYPE;
 before_items jsonb;before_queue jsonb;old_active uuid;kind text;
BEGIN
 INSERT INTO auth.users VALUES(member,clock_timestamp());INSERT INTO general_billing.fixture_entitlements VALUES(member);
 FOREACH mode IN ARRAY ARRAY['learn','practice'] LOOP
  request_json:=jsonb_build_object('track','patterns','unit_id','patterns-differences','mode',mode,'locale','es','request_id',gen_random_uuid());
  started:=public.vq_premium_training_gateway_v1(member,'start',request_json);
  sid:=(started#>>'{session,id}')::uuid;qid:=started#>>'{session,question_ids,0}';
  payload:=jsonb_build_object('session_id',sid,'question_id',qid);
  result:=public.vq_premium_training_gateway_v1(member,'get',payload);
  PERFORM public.course_locale_assert(result->>'ok'='true',mode||': start a translated session for revocation tests');
  SELECT * INTO STRICT translation FROM general_content.question_localizations_v1 WHERE question_id=qid AND locale='es';
  SELECT jsonb_agg(to_jsonb(i) ORDER BY position) INTO before_items FROM premium_learning.items i WHERE session_id=sid;
  SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY question_id),'[]'::jsonb) INTO before_queue FROM premium_learning.review_queue q WHERE user_id=member;
  FOREACH kind IN ARRAY ARRAY['missing','unreviewed','tampered','new_review','wrong_source'] LOOP
   IF kind='missing' THEN
    DELETE FROM general_content.question_localizations_v1 WHERE question_id=qid AND locale='es';
   ELSIF kind='unreviewed' THEN
    UPDATE general_content.question_localizations_v1 SET reviewed_at=NULL,reviewed_sha256=NULL WHERE question_id=qid AND locale='es';
   ELSIF kind='tampered' THEN
    UPDATE general_content.question_localizations_v1 SET explanation=explanation||' Changed without review.' WHERE question_id=qid AND locale='es';
   ELSIF kind='new_review' THEN
    UPDATE general_content.question_localizations_v1 SET explanation=explanation||' Newly reviewed replacement.' WHERE question_id=qid AND locale='es';
    UPDATE general_content.question_localizations_v1 l SET reviewed_at=clock_timestamp(),reviewed_sha256=general_content.localization_content_sha256_v1(l)
     WHERE question_id=qid AND locale='es';
   ELSE
    UPDATE general_content.question_localizations_v1 SET source_sha256=repeat('b',64) WHERE question_id=qid AND locale='es';
    UPDATE general_content.question_localizations_v1 l SET reviewed_at=clock_timestamp(),reviewed_sha256=general_content.localization_content_sha256_v1(l)
     WHERE question_id=qid AND locale='es';
   END IF;
   FOREACH action IN ARRAY ARRAY['get','hint','answer'] LOOP
    result:=public.vq_premium_training_gateway_v1(member,action,payload||CASE action
     WHEN 'hint' THEN '{"hint_index":1}'::jsonb WHEN 'answer' THEN '{"selected_index":1,"confidence":"sure"}'::jsonb ELSE '{}'::jsonb END);
    PERFORM public.course_locale_assert(result->>'reason'='content_changed' AND NOT result ?| ARRAY['question','hint','correct_index','explanation'],
     mode||'/'||kind||'/'||action||': stale translation cannot read, hint or grade');
   END LOOP;
   SELECT v INTO unit_json FROM jsonb_array_elements(premium_learning.units_overview_v1(member,'es',clock_timestamp())) v
    WHERE v->>'id'='patterns-differences';
   PERFORM public.course_locale_assert(
    (unit_json->>CASE mode WHEN 'practice' THEN 'practice_available_count' ELSE 'guided_count' END)::integer
     =CASE WHEN kind='new_review' THEN 5 ELSE 4 END
    AND (unit_json->>CASE mode WHEN 'practice' THEN 'practice_available' ELSE 'guided_available' END)::boolean=(kind='new_review'),
    mode||'/'||kind||': materialized language overview uses current hash and review validity');
   IF kind<>'new_review' THEN
    PERFORM public.course_locale_assert(NOT EXISTS(SELECT 1 FROM premium_learning.eligible('es') e WHERE e.question_id=qid),
     mode||'/'||kind||': invalid translation is removed from eligibility');
    result:=public.vq_premium_training_gateway_v1(member,'start',request_json||jsonb_build_object('request_id',gen_random_uuid()));
    PERFORM public.course_locale_assert(result->>'reason'=CASE mode WHEN 'practice' THEN 'practice_content_unavailable' ELSE 'unit_content_unavailable' END
     AND result->>'available_count'='4' AND (SELECT superseded_at IS NULL FROM premium_learning.sessions WHERE id=sid),
     mode||'/'||kind||': shortage preserves active session and never borrows content');
   END IF;
   DELETE FROM general_content.question_localizations_v1 WHERE question_id=qid AND locale='es';
   INSERT INTO general_content.question_localizations_v1 SELECT (translation).*;
  END LOOP;
  PERFORM public.course_locale_assert((SELECT jsonb_agg(to_jsonb(i) ORDER BY position)=before_items FROM premium_learning.items i WHERE session_id=sid)
   AND (SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY question_id),'[]'::jsonb)=before_queue FROM premium_learning.review_queue q WHERE user_id=member),
   mode||': denied actions do not alter saved answers, hints, exposure or review queue');
  BEGIN
   UPDATE general_content.questions SET editorial_status='pending_review',is_published=false,reviewed_at=NULL,published_at=NULL,
    explanation_en=explanation_en||' Changed source.' WHERE question_id=qid;
   result:=public.vq_premium_training_gateway_v1(member,'get',payload);
   PERFORM public.course_locale_assert(result->>'reason'='content_changed',mode||': changed source snapshot is rejected');
   RAISE EXCEPTION 'rollback fixture source edit' USING ERRCODE='ZX001';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;END;
  BEGIN
   IF mode='practice' THEN UPDATE premium_learning.practice_reviews SET revoked_at=clock_timestamp() WHERE question_id=qid;
   ELSE UPDATE premium_learning.curated_reviews SET revoked_at=clock_timestamp() WHERE question_id=qid;END IF;
   FOREACH action IN ARRAY ARRAY['get','hint','answer'] LOOP
    result:=public.vq_premium_training_gateway_v1(member,action,payload||CASE action
     WHEN 'hint' THEN '{"hint_index":1}'::jsonb WHEN 'answer' THEN '{"selected_index":1,"confidence":"sure"}'::jsonb ELSE '{}'::jsonb END);
    PERFORM public.course_locale_assert(result->>'reason'=CASE mode WHEN 'practice' THEN 'practice_content_unavailable' ELSE 'unit_content_unavailable' END,
     mode||': assignment revocation rejects '||action||' despite valid translation');
   END LOOP;
   RAISE EXCEPTION 'rollback fixture revocation' USING ERRCODE='ZX001';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;END;
  BEGIN
   UPDATE premium_learning.units SET enabled=false WHERE unit_id='patterns-differences';
   result:=public.vq_premium_training_gateway_v1(member,'get',payload);
   PERFORM public.course_locale_assert(result->>'reason'=CASE mode WHEN 'practice' THEN 'practice_content_unavailable' ELSE 'unit_content_unavailable' END,
    mode||': disabling the reviewed unit blocks its translated session');
   RAISE EXCEPTION 'rollback fixture unit disable' USING ERRCODE='ZX001';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;END;
  BEGIN
   DELETE FROM general_billing.fixture_entitlements WHERE user_id=member;
   FOREACH action IN ARRAY ARRAY['get','hint','answer'] LOOP
    result:=public.vq_premium_training_gateway_v1(member,action,payload||CASE action
     WHEN 'hint' THEN '{"hint_index":1}'::jsonb WHEN 'answer' THEN '{"selected_index":1,"confidence":"sure"}'::jsonb ELSE '{}'::jsonb END);
    PERFORM public.course_locale_assert(result->>'reason'='entitlement_not_available',mode||': current entitlement required for '||action);
   END LOOP;
   RAISE EXCEPTION 'rollback fixture membership removal' USING ERRCODE='ZX001';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;END;
  -- A newly reviewed translation may serve new sessions but cannot replace a held snapshot.
  result:=public.vq_premium_training_gateway_v1(member,'get',payload);
  PERFORM public.course_locale_assert(result->>'ok'='true',mode||': unchanged original session resumes after the fixture rollback');
 END LOOP;
 -- Empty and incomplete per-mode inventory are reflected without an English fallback.
 DELETE FROM general_content.question_localizations_v1 l USING premium_learning.unit_questions u
  WHERE l.question_id=u.question_id AND l.locale='ja' AND u.unit_id='logic-ordering' AND u.pool='checkpoint';
 result:=public.vq_premium_training_gateway_v1(member,'overview','{"locale":"ja"}');
 SELECT v INTO unit_json FROM jsonb_array_elements(result->'units') v WHERE v->>'id'='logic-ordering';
 PERFORM public.course_locale_assert(unit_json->>'available_in_locale'='false' AND unit_json->>'guided_available'='true'
  AND unit_json->>'checkpoint_available'='false' AND unit_json->>'practice_available'='true'
  AND NOT (unit_json->'locales') ? 'ja' AND unit_json->'guided_locales' ? 'ja'
  AND NOT (unit_json->'checkpoint_locales') ? 'ja' AND unit_json->'practice_locales' ? 'ja',
  'fixed-complete and per-mode language availability describe the actual pool');
 result:=public.vq_premium_training_gateway_v1(member,'start',jsonb_build_object('track','logic','unit_id','logic-ordering','mode','checkpoint','locale','ja','request_id',gen_random_uuid()));
 PERFORM public.course_locale_assert(result->>'reason'='unit_locale_unavailable' AND result->>'available_count'='0',
  'zero translated checkpoint content is a locale shortage and never falls back');
 result:=public.vq_premium_training_gateway_v1(member,'start',jsonb_build_object('track','logic','unit_id','logic-ordering','mode','learn','locale','ja','request_id',gen_random_uuid()));
 PERFORM public.course_locale_assert(result->>'ok'='true','complete guided pool can start independently of untranslated checkpoint');
END $revocation_and_shortages$;

SELECT 'private course localization checks passed: '||last_value AS result FROM course_locale_check_count;
ROLLBACK;
