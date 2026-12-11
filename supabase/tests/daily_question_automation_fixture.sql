-- DISPOSABLE DATABASE ONLY. All question/review data here is synthetic test data.
-- Run: psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/daily_question_automation_fixture.sql
-- Executes the actual reviewed SQL, no network requests and no paid AI calls.
\set ON_ERROR_STOP on
CREATE SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
DO $roles$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $roles$;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $fn$
 SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$fn$;
CREATE SCHEMA general_content;
CREATE SCHEMA general_billing;
REVOKE ALL ON SCHEMA general_content FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE general_content.release_control(singleton boolean PRIMARY KEY,enabled boolean NOT NULL);
CREATE TABLE general_billing.release_control(singleton boolean PRIMARY KEY,enabled boolean NOT NULL);
INSERT INTO general_content.release_control VALUES(true,true);
INSERT INTO general_billing.release_control VALUES(true,true);
CREATE TABLE general_content.questions(
 question_id text PRIMARY KEY CHECK(question_id ~ '^gq-[a-z0-9][a-z0-9-]{6,63}$'),
 audience text NOT NULL DEFAULT 'general' CHECK(audience='general'),
 question_en text NOT NULL CHECK(length(btrim(question_en)) BETWEEN 12 AND 350),
 question_zh text NOT NULL CHECK(length(btrim(question_zh)) BETWEEN 3 AND 350),
 options_en jsonb NOT NULL CHECK(jsonb_typeof(options_en)='array' AND jsonb_array_length(options_en)=4),
 options_zh jsonb NOT NULL CHECK(jsonb_typeof(options_zh)='array' AND jsonb_array_length(options_zh)=4),
 correct_index smallint NOT NULL CHECK(correct_index BETWEEN 0 AND 3),
 explanation_en text NOT NULL CHECK(length(btrim(explanation_en)) BETWEEN 12 AND 900),
 explanation_zh text NOT NULL CHECK(length(btrim(explanation_zh)) BETWEEN 3 AND 900),
 editorial_status text NOT NULL DEFAULT 'pending_review' CHECK(editorial_status IN ('pending_review','approved','rejected')),
 is_published boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),reviewed_at timestamptz,published_at timestamptz,
 hints_en jsonb NOT NULL,hints_zh jsonb NOT NULL,source_urls jsonb NOT NULL,
 CONSTRAINT general_sources_required CHECK(jsonb_typeof(source_urls)='array' AND jsonb_array_length(source_urls) BETWEEN 1 AND 3),
 CONSTRAINT general_publication_review_gate CHECK(NOT is_published OR (editorial_status='approved' AND reviewed_at IS NOT NULL AND published_at IS NOT NULL))
);
CREATE UNIQUE INDEX general_questions_stem_en_unique ON general_content.questions(lower(btrim(question_en)));
CREATE UNIQUE INDEX general_questions_stem_zh_unique ON general_content.questions(lower(btrim(question_zh)));
ALTER TABLE general_content.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_content.questions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON general_content.questions FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE general_content.editorial_candidates(
 batch_id text,ordinal smallint,question_data jsonb,audience text DEFAULT 'general',PRIMARY KEY(batch_id,ordinal)
);
CREATE TABLE general_content.editorial_signoffs(
 question_id text,question_snapshot_sha256 text,reviewer_auth_user_id uuid,
 fact_check text,translation_check text,answer_check text,source_check text,play_value_check text,
 approval_source text DEFAULT 'authenticated_editor',approved_at timestamptz,
 PRIMARY KEY(question_id,question_snapshot_sha256)
);
CREATE FUNCTION general_content.question_content_sha256_v1(q general_content.questions)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog AS $fn$
 SELECT encode(extensions.digest(convert_to(jsonb_build_array(q.question_en,q.question_zh,q.options_en,q.options_zh,
  q.correct_index,q.explanation_en,q.explanation_zh,q.hints_en,q.hints_zh,q.source_urls)::text,'UTF8'),'sha256'),'hex')
$fn$;
CREATE FUNCTION general_content.require_editorial_signoff_v1() RETURNS trigger LANGUAGE plpgsql AS $fn$
 BEGIN RETURN NEW; END $fn$;
CREATE TRIGGER trg_general_require_editorial_signoff_v1 BEFORE INSERT OR UPDATE ON general_content.questions
 FOR EACH ROW EXECUTE FUNCTION general_content.require_editorial_signoff_v1();
CREATE TABLE general_billing.fixture_entitlements(user_id uuid PRIMARY KEY);
CREATE FUNCTION general_billing.live_general_entitlement_check_v1(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $fn$
 SELECT EXISTS(SELECT 1 FROM general_billing.fixture_entitlements WHERE user_id=p_user_id)
  AND (SELECT enabled FROM general_content.release_control WHERE singleton)
  AND (SELECT enabled FROM general_billing.release_control WHERE singleton)
$fn$;
INSERT INTO general_billing.fixture_entitlements VALUES('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa');
INSERT INTO general_content.questions(question_id,question_en,question_zh,options_en,options_zh,correct_index,explanation_en,explanation_zh,
 hints_en,hints_zh,source_urls,editorial_status,is_published,reviewed_at,published_at)
VALUES('gq-human-fixture-legacy','Which legacy fixture choice is supported?','旧有测试题哪个选项正确？','["one","two","three","four"]',
 '["甲","乙","丙","丁"]',1,'The second legacy choice is correct.','第二个旧有测试选项正确。',
 '["Legacy hint one","Legacy hint two","Legacy hint three"]','["旧提示一","旧提示二","旧提示三"]',
 '["https://example.org/fixture-source"]','approved',true,'2026-01-01 00:00:00+00','2026-01-01 00:00:00+00');
INSERT INTO general_content.editorial_signoffs
 SELECT question_id,general_content.question_content_sha256_v1(q),'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
 'PASS','PASS','PASS','PASS','PASS','authenticated_editor',reviewed_at FROM general_content.questions q;
CREATE TEMP TABLE legacy_digest AS SELECT general_content.question_content_sha256_v1(q) AS digest FROM general_content.questions q;

\ir ../design/daily-question-automation-v1.sql

BEGIN;
CREATE FUNCTION public.fixture_assert(passed boolean,why text) RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN IF passed IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',why; END IF; END $fn$;
CREATE FUNCTION public.fixture_candidate(tier text,label text) RETURNS jsonb LANGUAGE sql AS $fn$
 SELECT jsonb_build_object('id','fixture-'||tier||'-'||label,'tier',tier,
 'question',jsonb_build_array('A synthetic fixture named '||label||' has one verified result. Which option follows?',
   '这是名称为'||label||'的本地合成测试题，按规则哪个选项正确？'),
 'options',jsonb_build_array(jsonb_build_array('First candidate '||label,'第一个选项'||label),jsonb_build_array('Second candidate '||label,'第二个选项'||label),
   jsonb_build_array('Third candidate '||label,'第三个选项'||label),jsonb_build_array('Fourth candidate '||label,'第四个选项'||label)),
 'correct',0,'explanation',jsonb_build_array('This is synthetic fixture data for a disposable database. The first choice follows from the fixture premises, while each other choice contradicts a separate rule. Label '||label||'.',
   '这是只用于可销毁测试数据库的合成资料。根据题目给出的规则，第一个选项符合全部要求，其余三个选项分别违反题设条件，因此只能选择第一个。测试名称为'||label||'。'),
 'category','logic','difficulty','hard','reasoning_key','fixture_'||tier||'_'||label,
 'hints',CASE WHEN tier='premium' THEN jsonb_build_array(
   jsonb_build_array('Identify the constraints in the stated fixture.','先确定测试题中给出的限制条件。'),
   jsonb_build_array('Compare each option against the constraints one at a time.','再逐一比较每个选项是否符合这些限制。'),
   jsonb_build_array('Eliminate each choice that contradicts a rule and retain the consistent choice.','排除所有违反条件的选择，最后保留满足全部条件的那个选项。')) ELSE '[]'::jsonb END)
$fn$;
CREATE FUNCTION public.fixture_review() RETURNS jsonb LANGUAGE sql AS $fn$
 SELECT '{"generator_model":"fixture-generator","blind_model":"fixture-solver","reviewer_model":"fixture-editor", "generation_request_id":"resp_fixture_generation","blind_request_id":"resp_fixture_blind","review_request_id":"resp_fixture_editorial", "checks":{"structure":"PASS","answer":"PASS","translation":"PASS","source":"SELF_CONTAINED","safety":"PASS","play_value":"PASS","novelty":"PASS"}, "review_notes":"Synthetic fixture assertions only; never actual AI review or production evidence."}'::jsonb
$fn$;
DO $tests$
DECLARE d date:=timezone('Australia/Perth',statement_timestamp())::date;
 result jsonb; q jsonb; changed jsonb; review jsonb:=public.fixture_review(); premium_id text; free_id text;
 count_before integer; i integer; label text; old_stamp timestamptz;
 member_id uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
BEGIN
 PERFORM public.fixture_assert((SELECT general_content.question_content_sha256_v1(legacy)=(SELECT digest FROM legacy_digest)
  FROM general_content.questions legacy WHERE question_id='gq-human-fixture-legacy'),'legacy digest remains byte-for-byte unchanged');
 PERFORM public.fixture_assert((public.vq_general_premium_question_read_v1(member_id,'gq-human-fixture-legacy')->>'ok')::boolean,'legacy signed member access preserved');
 result:=public.vq_daily_generation_gateway_v1('inventory','{}');
 PERFORM public.fixture_assert(result#>>'{rows,0,reasoning_key}'='' AND NOT (result->'rows'->0 ? 'correct'), 'legacy inventory is minimal with string reasoning key');
 result:=public.vq_daily_generation_gateway_v1('status',jsonb_build_object('day',d));
 PERFORM public.fixture_assert(result#>>'{accepted,premium}'='0' AND result->>'complete'='false','initial status is incomplete');

 -- Readiness is controlled by the actual Perth business date, not caller input.
 UPDATE general_content.daily_automation_policy_v1 SET enabled=true,starts_on=d+6;
 SELECT jsonb_build_array((SELECT count(*) FROM general_content.daily_runs_v1),(SELECT count(*) FROM general_content.daily_api_calls_v1),(SELECT count(*) FROM general_content.daily_accepted_questions_v1)) INTO changed;
 result:=public.vq_daily_generation_gateway_v1('resume_day',jsonb_build_object('day',d));
 PERFORM public.fixture_assert(result->>'ready'='false' AND result->>'waiting'='true' AND result->>'reason'='scheduled_start_pending' AND (result->>'day')::date=d+6,'future start waits on actual server day');
 result:=public.vq_daily_generation_gateway_v1('status',jsonb_build_object('day',d+6));
 PERFORM public.fixture_assert(result->>'ready'='false' AND result->>'waiting'='true' AND result->>'complete'='false' AND (result->>'starts_on')::date=d+6,'future status cannot fake readiness or completion');
 PERFORM public.fixture_assert(changed=jsonb_build_array((SELECT count(*) FROM general_content.daily_runs_v1),(SELECT count(*) FROM general_content.daily_api_calls_v1),(SELECT count(*) FROM general_content.daily_accepted_questions_v1)),'readiness reads never create future runs or reservations');
 result:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d+6,'request_key','fixture-future-date-bypass','stage','generate','max_cost_usd',0.01));
 PERFORM public.fixture_assert(result->>'allowed'='false','future caller date cannot bypass actual billing day');
 result:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','fixture-current-before-start','stage','generate','max_cost_usd',0.01));
 PERFORM public.fixture_assert(result->>'allowed'='false','today cannot reserve before scheduled start');
 result:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d+6,'tier','premium','question',public.fixture_candidate('premium','futurestart'),'review',review));
 PERFORM public.fixture_assert(result->>'accepted'='false','future date cannot publish early');
 PERFORM public.fixture_assert(changed=jsonb_build_array((SELECT count(*) FROM general_content.daily_runs_v1),(SELECT count(*) FROM general_content.daily_api_calls_v1),(SELECT count(*) FROM general_content.daily_accepted_questions_v1)),'blocked calls leave no run/cost/content side effects');
 UPDATE general_content.daily_automation_policy_v1 SET enabled=false;
 result:=public.vq_daily_generation_gateway_v1('status',jsonb_build_object('day',d+6));
 PERFORM public.fixture_assert(result->>'ready'='false' AND result->>'waiting'='true' AND result->>'reason'='automation_disabled','manual disabled reason has priority over future start');
 UPDATE general_content.daily_automation_policy_v1 SET starts_on=d;
 result:=public.vq_daily_generation_gateway_v1('resume_day',jsonb_build_object('day',d));
 PERFORM public.fixture_assert(result->>'ready'='false' AND result->>'waiting'='false' AND result->>'reason'='automation_disabled','date arrival does not override manual kill switch');
 UPDATE general_content.daily_automation_policy_v1 SET enabled=true;
 result:=public.vq_daily_generation_gateway_v1('resume_day',jsonb_build_object('day',d));
 PERFORM public.fixture_assert(result->>'ready'='true' AND result->>'waiting'='false' AND result->>'reason'='ready','armed policy becomes ready when server date reaches start');
 result:=public.vq_daily_generation_gateway_v1('status',jsonb_build_object('day',d));
 PERFORM public.fixture_assert(result->>'ready'='true' AND result->>'waiting'='false' AND result->>'complete'='false','ready remains separate from quota completion');

 PERFORM public.fixture_assert(NOT has_function_privilege('anon','public.vq_daily_generation_gateway_v1(text,jsonb)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.vq_daily_generation_gateway_v1(text,jsonb)','EXECUTE')
  AND has_function_privilege('service_role','public.vq_daily_generation_gateway_v1(text,jsonb)','EXECUTE'),'gateway restricted to service role');
 PERFORM public.fixture_assert(NOT has_table_privilege('service_role','general_content.daily_accepted_questions_v1','SELECT')
  AND (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid='general_content.daily_accepted_questions_v1'::regclass),'no direct table access and FORCE RLS');
 BEGIN
  SET LOCAL ROLE anon;
  PERFORM public.vq_daily_generation_gateway_v1('status','{}');
  RAISE EXCEPTION 'FAIL: anonymous gateway invocation succeeded';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',member_id::text,true);
 BEGIN
  PERFORM public.vq_daily_generation_gateway_v1('status','{}');
  RAISE EXCEPTION 'FAIL: user JWT accepted as automation';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub','',true);

 q:=public.fixture_candidate('premium','first');
 result:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','premium','question',q,'review',jsonb_set(review,'{checks,answer}','"FAIL"')));
 PERFORM public.fixture_assert(result->>'accepted'='false' AND result->>'reason'='review_failed','failed review rejected');
 PERFORM public.fixture_assert((SELECT count(*) FROM general_content.machine_approvals_v1)=0 AND (SELECT count(*) FROM general_content.daily_accepted_questions_v1)=0,'failed candidate content not persisted');
 result:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','premium','question',q,'review',jsonb_set(review,'{blind_request_id}',review->'generation_request_id')));
 PERFORM public.fixture_assert(result->>'accepted'='false','self-review request reuse rejected');
 result:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','premium','question',jsonb_set(q,'{hints}','[]'),'review',review));
 PERFORM public.fixture_assert(result->>'accepted'='false','premium missing hints rejected');
 result:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','premium','question',q,'review',review));
 premium_id:=result->>'question_id';
 PERFORM public.fixture_assert(result->>'accepted'='true' AND result->>'published'='true','premium atomically approved and published');
 PERFORM public.fixture_assert((SELECT count(*) FROM general_content.editorial_signoffs)=1 AND (SELECT count(*) FROM general_content.machine_approvals_v1)=1,'machine approval never masquerades as human signoff');
 PERFORM public.fixture_assert((SELECT source_mode='self_contained' AND source_urls='[]'::jsonb AND editorial_status='approved' AND is_published
  FROM general_content.questions WHERE question_id=premium_id),'self-contained source provenance with no invented external URL');
 result:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','premium','question',jsonb_set(q,'{id}','"replacement-candidate-id"'),'review',review));
 PERFORM public.fixture_assert(result->>'accepted'='true' AND result->>'reason'='already_accepted' AND result->>'question_id'=premium_id,'accept retry is idempotent across caller IDs');
 result:=public.vq_general_premium_question_read_v1(member_id,premium_id);
 PERFORM public.fixture_assert(result->>'ok'='true' AND NOT(result->'question' ? 'correct_index') AND NOT(result->'question' ? 'explanation_en'),'member question excludes answer and solution');
 result:=public.vq_general_premium_answer_check_v1(member_id,premium_id,0);
 PERFORM public.fixture_assert(result->>'ok'='true' AND result->>'is_correct'='true' AND result ? 'explanation_en','submitted answer receives checked solution');
 result:=public.vq_general_premium_question_read_v1('cccccccc-cccc-4ccc-cccc-cccccccccccc',premium_id);
 PERFORM public.fixture_assert(result->>'reason'='entitlement_not_available','unpaid member denied');
 BEGIN
  UPDATE general_content.questions SET question_en='Tampered after machine review' WHERE question_id=premium_id;
  RAISE EXCEPTION 'FAIL: signed content mutation succeeded';
 EXCEPTION WHEN check_violation THEN NULL; END;
 UPDATE general_content.machine_approvals_v1 SET revoked_at=now() WHERE question_id=premium_id;
 PERFORM public.fixture_assert(public.vq_general_premium_question_read_v1(member_id,premium_id)->>'reason'='content_not_available','revoked machine evidence denied');
 PERFORM public.fixture_assert(public.vq_general_premium_answer_check_v1(member_id,premium_id,0)->>'reason'='content_not_available','revoked evidence cannot reveal answer');
 UPDATE general_content.machine_approvals_v1 SET revoked_at=NULL WHERE question_id=premium_id;
 UPDATE general_content.release_control SET enabled=false;
 result:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','premium','question',public.fixture_candidate('premium','closedgate'),'review',review));
 PERFORM public.fixture_assert(result->>'reason'='release_disabled','automation cannot reopen release switch');
 PERFORM public.fixture_assert(public.vq_general_premium_question_read_v1(member_id,premium_id)->>'reason'='entitlement_not_available','closed release denies existing machine content');
 UPDATE general_content.release_control SET enabled=true;
 changed:=jsonb_set(q,'{reasoning_key}','"changed-key-for-duplicate"');
 result:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','premium','question',changed,'review',review));
 PERFORM public.fixture_assert(result->>'reason'='duplicate','same stem cannot evade dedupe with changed key');
 changed:=jsonb_set(jsonb_set(q,'{question}', '["A substantially rewritten fixture query with the same exact worked solution?","题干重新表述但是选项和完整解答完全相同？"]'),'{reasoning_key}','"unique-key-solution-copy"');
 result:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','premium','question',changed,'review',review));
 PERFORM public.fixture_assert(result->>'reason'='duplicate','exact solution collision rejected despite changed question');

 q:=public.fixture_candidate('free','firstfree');
 result:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','free','question',q,'review',review));
 free_id:=result->>'question_id';
 PERFORM public.fixture_assert(result->>'accepted'='true' AND result->>'published'='false','free acceptance waits for static release evidence');
 PERFORM public.fixture_assert((SELECT review_data->>'blind_request_id'='resp_fixture_blind' FROM general_content.daily_accepted_questions_v1 WHERE question_id=free_id),'free audit preserves independent review provenance');
 result:=public.vq_daily_generation_gateway_v1('pending_free',jsonb_build_object('day',d));
 PERFORM public.fixture_assert(result#>>'{questions,0,id}'=free_id AND result#>>'{questions,0,question,id}'=free_id,'pending free payload uses durable database ID');
 BEGIN
  UPDATE general_content.daily_accepted_questions_v1 SET question_data=jsonb_set(question_data,'{correct}','1') WHERE question_id=free_id;
  RAISE EXCEPTION 'FAIL: accepted Free content changed after review';
 EXCEPTION WHEN check_violation THEN NULL; END;
 result:=public.vq_daily_generation_gateway_v1('mark_free_published',jsonb_build_object('day',d,'question_ids',jsonb_build_array(free_id),'release_ref','fixture:deployed-sha'));
 PERFORM public.fixture_assert(result->>'marked_published'='1','free verified deployment stamped');
 SELECT published_at INTO old_stamp FROM general_content.daily_accepted_questions_v1 WHERE question_id=free_id;
 PERFORM public.vq_daily_generation_gateway_v1('mark_free_published',jsonb_build_object('day',d,'question_ids',jsonb_build_array(free_id),'release_ref','fixture:deployed-sha'));
 PERFORM public.fixture_assert((SELECT published_at=old_stamp FROM general_content.daily_accepted_questions_v1 WHERE question_id=free_id),'free publication retry preserves first timestamp');
 result:=public.vq_daily_generation_gateway_v1('pending_free',jsonb_build_object('day',d));
 PERFORM public.fixture_assert(jsonb_array_length(result->'questions')=1,'pending free still returns already published payload for deploy recovery');

 result:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','fixture-budget-one','stage','generate','max_cost_usd',1.9));
 PERFORM public.fixture_assert(result->>'allowed'='true','first bounded API reservation');
 result:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','fixture-budget-one','stage','generate','max_cost_usd',1.9));
 PERFORM public.fixture_assert(result->>'allowed'='false' AND result->>'replayed'='true','ambiguous request retry cannot buy a second API call');
 result:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','fixture-budget-two','stage','blind','max_cost_usd',0.2));
 PERFORM public.fixture_assert(result->>'reason'='budget_cap','reservation cap considers outstanding liability');
 PERFORM public.vq_daily_generation_gateway_v1('settle_call',jsonb_build_object('day',d,'request_key','fixture-budget-one','outcome','uncertain'));
 PERFORM public.fixture_assert((SELECT actual_cost_usd IS NULL AND outcome='uncertain' FROM general_content.daily_api_calls_v1 WHERE request_key='fixture-budget-one'),'lost response retains full cost liability');
 PERFORM public.vq_daily_generation_gateway_v1('settle_call',jsonb_build_object('day',d,'request_key','fixture-budget-one','outcome','completed','actual_cost_usd',0.05));
 result:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','fixture-budget-two','stage','blind','max_cost_usd',0.2));
 PERFORM public.fixture_assert(result->>'allowed'='true','actual settled cost releases unused reserved headroom');
 UPDATE general_content.daily_automation_policy_v1 SET monthly_budget_usd=0.25;
 result:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','fixture-month-cap','stage','editorial','max_cost_usd',0.01));
 PERFORM public.fixture_assert(result->>'reason'='budget_cap','monthly cap enforced separately');
 UPDATE general_content.daily_automation_policy_v1 SET monthly_budget_usd=30,starts_on=d-2;
 result:=public.vq_daily_generation_gateway_v1('resume_day',jsonb_build_object('day',d));
 PERFORM public.fixture_assert((result->>'day')::date=d-2,'missed day is resumed even without a run row');
 result:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d-2,'request_key','fixture-backfill-budget','stage','generate','max_cost_usd',0.1));
 PERFORM public.fixture_assert(result->>'allowed'='true' AND (SELECT billing_day=d AND day=d-2 FROM general_content.daily_api_calls_v1 WHERE request_key='fixture-backfill-budget'),'backfill charges today budget while preserving quota date');
 UPDATE general_content.daily_automation_policy_v1 SET starts_on=d;

 result:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','fixture-precision-replay','stage','editorial','max_cost_usd',0.01999995));
 PERFORM public.fixture_assert(result->>'allowed'='true' AND (SELECT max_cost_usd=0.020000 FROM general_content.daily_api_calls_v1 WHERE request_key='fixture-precision-replay'),'reservation rounds conservatively to stored precision');
 result:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','fixture-precision-replay','stage','editorial','max_cost_usd',0.01999995));
 PERFORM public.fixture_assert(result->>'allowed'='false' AND result->>'replayed'='true','high precision reservation replays safely');
 PERFORM public.vq_daily_generation_gateway_v1('settle_call',jsonb_build_object('day',d,'request_key','fixture-precision-replay','outcome','completed','actual_cost_usd',0.01720275));
 result:=public.vq_daily_generation_gateway_v1('settle_call',jsonb_build_object('day',d,'request_key','fixture-precision-replay','outcome','completed','actual_cost_usd',0.01720275));
 PERFORM public.fixture_assert(result->>'settled'='true' AND result->>'replayed'='true'
  AND (SELECT actual_cost_usd=0.017203 FROM general_content.daily_api_calls_v1 WHERE request_key='fixture-precision-replay'),'lost settlement response replays despite input precision beyond storage');

 PERFORM public.vq_daily_generation_gateway_v1('record_attempt',jsonb_build_object('day',d,'tier','free','attempt_key','fixture-attempt-one','rejected_count',3,'error_code','review_failed'));
 PERFORM public.vq_daily_generation_gateway_v1('record_attempt',jsonb_build_object('day',d,'tier','free','attempt_key','fixture-attempt-one','rejected_count',3,'error_code','review_failed'));
 result:=public.vq_daily_generation_gateway_v1('status',jsonb_build_object('day',d));
 PERFORM public.fixture_assert(result->>'attempts'='1' AND result->>'rejected'='3' AND result#>>'{category_counts,premium,logic}'='1','attempt accounting idempotent; category counts accurate');
 FOR i IN 1..99 LOOP
  label:=chr(97+i/26)||chr(97+i%26)||'premium';
  result:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','premium','question',public.fixture_candidate('premium',label),'review',review));
  PERFORM public.fixture_assert(result->>'accepted'='true','premium quota fill '||i);
 END LOOP;
 result:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','premium','question',public.fixture_candidate('premium','overquota'),'review',review));
 PERFORM public.fixture_assert(result->>'reason'='quota_complete','no 101st premium question accepted');
 FOR i IN 1..49 LOOP
  label:=chr(97+i/26)||chr(97+i%26)||'free';
  result:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','free','question',public.fixture_candidate('free',label),'review',review));
  PERFORM public.fixture_assert(result->>'accepted'='true','free quota fill '||i);
 END LOOP;
 result:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','free','question',public.fixture_candidate('free','overquotafree'),'review',review));
 PERFORM public.fixture_assert(result->>'reason'='quota_complete','no 51st free question accepted');
 result:=public.vq_daily_generation_gateway_v1('status',jsonb_build_object('day',d));
 PERFORM public.fixture_assert(result#>>'{accepted,free}'='50' AND result#>>'{accepted,premium}'='100'
  AND result#>>'{published,free}'='1' AND result#>>'{published,premium}'='100' AND result->>'complete'='false','accepted 150 is not falsely complete before Free deploy');
 SELECT jsonb_agg(question_id) INTO changed FROM general_content.daily_accepted_questions_v1 WHERE day=d AND tier='free';
 PERFORM public.vq_daily_generation_gateway_v1('mark_free_published',jsonb_build_object('day',d,'question_ids',changed,'release_ref','fixture:full-free-deployment'));
 result:=public.vq_daily_generation_gateway_v1('status',jsonb_build_object('day',d));
 PERFORM public.fixture_assert(result->>'complete'='true' AND (SELECT completed_at IS NOT NULL FROM general_content.daily_runs_v1 WHERE day=d),'complete only at exactly 50 Free and 100 Premium published');
 result:=public.vq_general_premium_question_index_v1(member_id,5);
 PERFORM public.fixture_assert(result->>'ok'='true' AND result->>'count'='5','member round still returns five opaque question IDs');
 RAISE NOTICE 'PASS: legacy hashes/access, private permissions, review gates, tamper/revocation, exact dedupe, quota caps, honest Free deploy, durable budget, missed-day recovery';
END $tests$;
ROLLBACK;
