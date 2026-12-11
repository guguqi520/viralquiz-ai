-- DISPOSABLE DATABASE ONLY: synthetic translations, no paid calls or production data.
\set ON_ERROR_STOP on
\ir daily_question_automation_fixture.sql
\ir ../design/premium-localization-v1.sql
BEGIN;
CREATE FUNCTION public.locale_fixture_assert(passed boolean,why text) RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN IF passed IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',why; END IF; END $fn$;
INSERT INTO general_content.question_localizations_v1(question_id,locale,source_sha256,question,options,hints,explanation)
 SELECT question_id,'es',general_content.question_content_sha256_v1(q),'¿Qué opción de prueba es correcta?',
 '["uno","dos","tres","cuatro"]','["Revisa la regla.","Compara las opciones.","Elige la segunda opción."]',
 'La segunda opción es correcta según la regla de esta prueba.'
 FROM general_content.questions q WHERE question_id='gq-human-fixture-legacy';
UPDATE general_content.question_localizations_v1 l SET reviewed_at=now(),
 reviewed_sha256=general_content.localization_content_sha256_v1(l);
DO $tests$
DECLARE member_id uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
 outsider uuid:='cccccccc-cccc-4ccc-cccc-cccccccccccc';
 id text:='gq-human-fixture-legacy'; result jsonb; old_text text; old_hash text;
BEGIN
 PERFORM public.locale_fixture_assert((SELECT relrowsecurity AND relforcerowsecurity FROM pg_class
  WHERE oid='general_content.question_localizations_v1'::regclass),'private translations force RLS');
 PERFORM public.locale_fixture_assert(NOT has_table_privilege('anon','general_content.question_localizations_v1','SELECT')
  AND NOT has_table_privilege('authenticated','general_content.question_localizations_v1','SELECT')
  AND NOT has_table_privilege('service_role','general_content.question_localizations_v1','SELECT'),'no direct public or service table reads');
 PERFORM public.locale_fixture_assert(NOT has_function_privilege('anon','public.vq_general_premium_localized_action_v1(uuid,text,text,text,integer,integer)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.vq_general_premium_localized_action_v1(uuid,text,text,text,integer,integer)','EXECUTE')
  AND has_function_privilege('service_role','public.vq_general_premium_localized_action_v1(uuid,text,text,text,integer,integer)','EXECUTE'),'service-only RPC');
 result:=public.vq_general_premium_localized_action_v1(member_id,'list','es');
 PERFORM public.locale_fixture_assert(result->>'ok'='true' AND result->>'available_count'='1'
  AND result#>>'{question_ids,0}'=id,'only approved translated content enters locale index');
 result:=public.vq_general_premium_localized_action_v1(member_id,'get','es',id);
 PERFORM public.locale_fixture_assert(result->>'ok'='true' AND result#>>'{question,locale}'='es'
  AND result#>>'{question,question}'='¿Qué opción de prueba es correcta?'
  AND result#>>'{question,options,1}'='dos','selected locale reaches member');
 PERFORM public.locale_fixture_assert(NOT (result->'question' ?| ARRAY['correct_index','explanation','question_en','question_zh']),
  'question read has no answer or fallback language');
 result:=public.vq_general_premium_localized_action_v1(member_id,'answer','es',id,1);
 PERFORM public.locale_fixture_assert(result->>'is_correct'='true' AND result->>'correct_index'='1'
  AND result->>'explanation'='La segunda opción es correcta según la regla de esta prueba.','source answer stays authoritative');
 result:=public.vq_general_premium_localized_action_v1(member_id,'answer','es',id,0);
 PERFORM public.locale_fixture_assert(result->>'is_correct'='false','wrong localized answer rejected');
 result:=public.vq_general_premium_localized_action_v1(member_id,'get','zh-CN',id);
 PERFORM public.locale_fixture_assert(result#>>'{question,question}'='旧有测试题哪个选项正确？','Chinese legacy content remains available');
 result:=public.vq_general_premium_localized_action_v1(member_id,'get','fr',id);
 PERFORM public.locale_fixture_assert(result->>'reason'='language_content_unavailable' AND NOT result ? 'question','missing locale never falls back');
 result:=public.vq_general_premium_localized_action_v1(outsider,'get','es',id);
 PERFORM public.locale_fixture_assert(result->>'reason'='entitlement_not_available' AND NOT result ? 'question','no member bypass through locale');
 result:=public.vq_general_premium_localized_action_v1(member_id,'answer','es',id,4);
 PERFORM public.locale_fixture_assert(result->>'reason'='invalid_request','invalid answer position fails closed');
 result:=public.vq_general_premium_localized_action_v1(member_id,'list','ES');
 PERFORM public.locale_fixture_assert(result->>'reason'='invalid_request','unsupported locale is explicit error');
 SELECT question,source_sha256 INTO old_text,old_hash FROM general_content.question_localizations_v1 WHERE question_id=id;
 UPDATE general_content.question_localizations_v1 SET question=question||' Cambiado.' WHERE question_id=id;
 result:=public.vq_general_premium_localized_action_v1(member_id,'get','es',id);
 PERFORM public.locale_fixture_assert(result->>'reason'='language_content_unavailable','changed translation invalidates review seal');
 UPDATE general_content.question_localizations_v1 SET question=old_text,source_sha256=repeat('a',64) WHERE question_id=id;
 UPDATE general_content.question_localizations_v1 l SET reviewed_sha256=general_content.localization_content_sha256_v1(l) WHERE question_id=id;
 result:=public.vq_general_premium_localized_action_v1(member_id,'get','es',id);
 PERFORM public.locale_fixture_assert(result->>'reason'='language_content_unavailable','reviewed translation must match current source hash');
 UPDATE general_content.question_localizations_v1 SET source_sha256=old_hash,reviewed_at=NULL,reviewed_sha256=NULL WHERE question_id=id;
 result:=public.vq_general_premium_localized_action_v1(member_id,'get','es',id);
 PERFORM public.locale_fixture_assert(result->>'reason'='language_content_unavailable','unreviewed translation stays private');
 UPDATE general_content.question_localizations_v1 l SET reviewed_at=now(),reviewed_sha256=general_content.localization_content_sha256_v1(l) WHERE question_id=id;
 UPDATE general_billing.release_control SET enabled=false;
 result:=public.vq_general_premium_localized_action_v1(member_id,'list','es');
 PERFORM public.locale_fixture_assert(result->>'reason'='entitlement_not_available','billing kill switch preserved');
 UPDATE general_billing.release_control SET enabled=true;
 UPDATE general_content.release_control SET enabled=false;
 result:=public.vq_general_premium_localized_action_v1(member_id,'get','es',id);
 PERFORM public.locale_fixture_assert(result->>'reason'='content_not_available','publication kill switch preserved');
 UPDATE general_content.release_control SET enabled=true;
 PERFORM set_config('request.jwt.claim.sub',member_id::text,true);
 result:=public.vq_general_premium_localized_action_v1(member_id,'get','es',id);
 PERFORM public.locale_fixture_assert(result->>'reason'='server_only','user JWT cannot invoke privileged RPC');
 PERFORM set_config('request.jwt.claim.sub','',true);
 DELETE FROM general_content.editorial_signoffs WHERE question_id=id;
 result:=public.vq_general_premium_localized_action_v1(member_id,'get','es',id);
 PERFORM public.locale_fixture_assert(result->>'reason'='content_not_available','translation cannot revive revoked source approval');
 RAISE NOTICE 'PASS: private locale access, selected-language-only reads, source and translation seals, entitlement and release revocation';
END $tests$;
ROLLBACK;
