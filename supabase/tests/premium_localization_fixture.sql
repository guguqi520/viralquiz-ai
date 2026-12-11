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
 result:=public.vq_general_premium_localized_action_v1(member_id,'list','fr');
 PERFORM public.locale_fixture_assert(result->>'ok'='true' AND result->>'available_count'='0'
  AND result->>'count'='0' AND result->'question_ids'='[]'::jsonb,
  'membership stays valid when the selected language has no approved questions');
 result:=public.vq_general_premium_localized_action_v1(outsider,'list','fr');
 PERFORM public.locale_fixture_assert(result->>'reason'='entitlement_not_available'
  AND NOT result ? 'question_ids','empty translated pool does not bypass entitlement');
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

-- Keep the automated-source cases in a separate locale so an empty index proves
-- that the changed/revoked source disappeared without invalidating membership.
CREATE FUNCTION public.locale_fixture_assert_fr_withheld(
 member_id uuid,question_id text,expected_reason text,scenario text)
RETURNS void LANGUAGE plpgsql AS $fn$
DECLARE result jsonb; action text;
BEGIN
 result:=public.vq_general_premium_localized_action_v1(member_id,'list','fr');
 PERFORM public.locale_fixture_assert(result->>'ok'='true' AND result->>'available_count'='0'
  AND result->>'count'='0' AND result->'question_ids'='[]'::jsonb,
  scenario||': no list entry; paid membership still valid');
 FOREACH action IN ARRAY ARRAY['get','answer'] LOOP
  result:=public.vq_general_premium_localized_action_v1(member_id,action,'fr',question_id,
   CASE WHEN action='answer' THEN 0 ELSE NULL END);
  PERFORM public.locale_fixture_assert(result->>'ok'='false' AND result->>'reason'=expected_reason
   AND NOT (result ?| ARRAY['question','correct_index','is_correct','explanation','explanation_en','explanation_zh']),
   scenario||': '||action||' denies content and answer data');
 END LOOP;
END $fn$;

DO $automated_source_tests$
DECLARE member_id uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
 fixture_day date:=timezone('Australia/Perth',statement_timestamp())::date;
 machine_id text; result jsonb; original_question text; original_hash text;
 candidate jsonb:='{
  "id":"fixture-localized-machine-source","tier":"premium",
  "question":["A synthetic localization fixture lists Alpha, Beta, Gamma, Delta in that order. Which option is first?","本地语言测试按顺序列出甲、乙、丙、丁。哪一个选项排在第一位？"],
  "options":[["Alpha","甲"],["Beta","乙"],["Gamma","丙"],["Delta","丁"]],"correct":0,
  "explanation":["This is synthetic data for a disposable localization fixture. Alpha is explicitly listed first, followed by Beta, Gamma and Delta. Therefore the first option is the only correct answer.","这是专用于可销毁数据库的本地语言测试资料。题目明确按顺序列出甲、乙、丙、丁，因此甲排在第一位，其他三个选项分别排在第二、第三和第四位。"],
  "hints":[["Read the order given in the fixture.","先阅读题目给出的排列顺序。"],["Compare each option with the beginning of the list.","把每个选项与列表的开头逐一比较。"],["Keep the option in position one and exclude the later positions.","保留位于第一位的选项，排除所有排在后面的选项。"]],
  "category":"logic","difficulty":"hard","reasoning_key":"fixture_localized_machine_source"
 }'::jsonb;
 synthetic_review jsonb:='{
  "generator_model":"fixture-generator","blind_model":"fixture-solver","reviewer_model":"fixture-editor",
  "generation_request_id":"resp_locale_fixture_generation","blind_request_id":"resp_locale_fixture_blind","review_request_id":"resp_locale_fixture_editorial",
  "checks":{"structure":"PASS","answer":"PASS","translation":"PASS","source":"SELF_CONTAINED","safety":"PASS","play_value":"PASS","novelty":"PASS"},
  "review_notes":"Synthetic disposable fixture evidence only; no actual AI calls or production review."
 }'::jsonb;
BEGIN
 -- This fixture runs only against the disposable database created above. The
 -- normal acceptance gateway supplies the source and machine-approval linkage.
 UPDATE general_content.daily_automation_policy_v1 SET enabled=true,starts_on=fixture_day WHERE singleton;
 result:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object(
  'day',fixture_day,'tier','premium','question',candidate,'review',synthetic_review));
 machine_id:=result->>'question_id';
 PERFORM public.locale_fixture_assert(result->>'accepted'='true' AND result->>'published'='true',
  'synthetic automated source accepted through its ordinary gateway');
 PERFORM public.locale_fixture_assert((SELECT source_mode='self_contained'
  AND general_content.is_current_review_approved_v1(q)
  FROM general_content.questions q WHERE q.question_id=machine_id),
  'automated source has a current independent machine approval');
 INSERT INTO general_content.question_localizations_v1(question_id,locale,source_sha256,question,options,hints,explanation)
  SELECT q.question_id,'fr',general_content.question_content_sha256_v1(q),
   'Cette épreuve de traduction donne Alpha, Bêta, Gamma, Delta dans cet ordre. Quel choix est le premier ?',
   '["Alpha","Bêta","Gamma","Delta"]',
   '["Lisez l’ordre indiqué.","Comparez chaque choix au début de la liste.","Conservez uniquement le choix en première position."]',
   'Alpha est explicitement en première position. Les trois autres choix viennent ensuite.'
  FROM general_content.questions q WHERE q.question_id=machine_id;
 UPDATE general_content.question_localizations_v1 l SET reviewed_at=now(),
  reviewed_sha256=general_content.localization_content_sha256_v1(l) WHERE l.question_id=machine_id;
 SELECT q.question_en,general_content.question_content_sha256_v1(q) INTO original_question,original_hash
  FROM general_content.questions q WHERE q.question_id=machine_id;
 result:=public.vq_general_premium_localized_action_v1(member_id,'list','fr');
 PERFORM public.locale_fixture_assert(result->>'ok'='true' AND result->>'available_count'='1'
  AND result->>'count'='1' AND result#>>'{question_ids,0}'=machine_id,
  'approved automated translation enters the selected-language index');
 result:=public.vq_general_premium_localized_action_v1(member_id,'get','fr',machine_id);
 PERFORM public.locale_fixture_assert(result->>'ok'='true' AND result#>>'{question,locale}'='fr'
  AND result#>>'{question,options,0}'='Alpha','approved automated translation can be read');
 result:=public.vq_general_premium_localized_action_v1(member_id,'answer','fr',machine_id,0);
 PERFORM public.locale_fixture_assert(result->>'ok'='true' AND result->>'is_correct'='true',
  'approved automated translation uses the original answer position');

 -- Use the normal pending-review transition; no constraint or trigger is
 -- disabled to create the changed source. The old approval now has a stale hash.
 UPDATE general_content.questions SET editorial_status='pending_review',is_published=false,
  question_en=question_en||' Revised fixture wording.' WHERE question_id=machine_id;
 PERFORM public.locale_fixture_assert((SELECT NOT general_content.is_current_review_approved_v1(q)
  AND general_content.question_content_sha256_v1(q)<>original_hash
  FROM general_content.questions q WHERE q.question_id=machine_id),
  'source mutation invalidates the original machine-approval hash');
 PERFORM public.locale_fixture_assert_fr_withheld(member_id,machine_id,'content_not_available','changed unapproved source');

 -- Simulate a new approval of this disposable source, without re-reviewing its
 -- translation. This isolates the source-hash binding from publication status.
 UPDATE general_content.machine_approvals_v1 m SET question_snapshot_sha256=general_content.question_content_sha256_v1(q)
  FROM general_content.questions q WHERE q.question_id=machine_id AND m.question_id=q.question_id;
 UPDATE general_content.questions SET editorial_status='approved',is_published=true WHERE question_id=machine_id;
 PERFORM public.locale_fixture_assert((SELECT general_content.is_current_review_approved_v1(q)
  FROM general_content.questions q WHERE q.question_id=machine_id)
  AND (SELECT general_content.is_current_localization_approved_v1(l) AND l.source_sha256=original_hash
   FROM general_content.question_localizations_v1 l WHERE l.question_id=machine_id AND l.locale='fr'),
  'source and translation are separately approved but refer to different source snapshots');
 PERFORM public.locale_fixture_assert_fr_withheld(member_id,machine_id,'language_content_unavailable','changed reapproved source');

 -- Restore the exact synthetic source to prove that subsequent denial is due
 -- solely to revocation, rather than the preceding stale-translation test.
 UPDATE general_content.questions SET editorial_status='pending_review',is_published=false,
  question_en=original_question WHERE question_id=machine_id;
 UPDATE general_content.machine_approvals_v1 SET question_snapshot_sha256=original_hash WHERE question_id=machine_id;
 UPDATE general_content.questions SET editorial_status='approved',is_published=true WHERE question_id=machine_id;
 result:=public.vq_general_premium_localized_action_v1(member_id,'list','fr');
 PERFORM public.locale_fixture_assert(result->>'ok'='true' AND result->>'available_count'='1'
  AND result#>>'{question_ids,0}'=machine_id,'restored exact source returns to the localized index');
 result:=public.vq_general_premium_localized_action_v1(member_id,'answer','fr',machine_id,0);
 PERFORM public.locale_fixture_assert(result->>'ok'='true' AND result->>'is_correct'='true',
  'restored exact source permits answers before review revocation');
 UPDATE general_content.machine_approvals_v1 SET revoked_at=now() WHERE question_id=machine_id;
 PERFORM public.locale_fixture_assert((SELECT editorial_status='approved' AND is_published
  AND NOT general_content.is_current_review_approved_v1(q)
  FROM general_content.questions q WHERE q.question_id=machine_id)
  AND (SELECT general_content.is_current_localization_approved_v1(l)
   FROM general_content.question_localizations_v1 l WHERE l.question_id=machine_id AND l.locale='fr'),
  'machine approval revocation invalidates source while translation approval remains current');
 PERFORM public.locale_fixture_assert_fr_withheld(member_id,machine_id,'content_not_available','revoked machine source approval');
 RAISE NOTICE 'PASS: automated source mutation and review revocation remove localized list entries, deny get/answer, and preserve paid empty-index semantics';
END $automated_source_tests$;
ROLLBACK;
