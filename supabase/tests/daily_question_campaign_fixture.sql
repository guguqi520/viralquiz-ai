-- DISPOSABLE LOCAL DATABASE ONLY. All costs/questions below are synthetic.
-- The Python runner creates and drops a fresh database before executing this.
\set ON_ERROR_STOP on
\ir daily_question_automation_fixture.sql

CREATE TEMP TABLE campaign_original_policy AS
 SELECT to_jsonb(p) AS policy FROM general_content.daily_automation_policy_v1 p;
CREATE TEMP TABLE campaign_original_function_security AS
 SELECT proowner,proacl,prosecdef,proconfig FROM pg_proc
 WHERE oid='public.vq_daily_generation_gateway_v1(text,jsonb)'::regprocedure;
\ir ../migrations/20261212025645_daily_question_credit_campaign_guard_v1.sql

BEGIN;
CREATE FUNCTION public.campaign_assert(passed boolean,why text) RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN IF passed IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',why; END IF; END $fn$;

-- Only synthetic fixture content; never a production question or paid review.
CREATE FUNCTION public.campaign_candidate(tier text,label text) RETURNS jsonb LANGUAGE sql AS $fn$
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
CREATE FUNCTION public.campaign_review() RETURNS jsonb LANGUAGE sql AS $fn$
 SELECT '{"generator_model":"fixture-generator","blind_model":"fixture-solver","reviewer_model":"fixture-editor","generation_request_id":"resp_fixture_generation","blind_request_id":"resp_fixture_blind","review_request_id":"resp_fixture_editorial","checks":{"structure":"PASS","answer":"PASS","translation":"PASS","source":"SELF_CONTAINED","safety":"PASS","play_value":"PASS","novelty":"PASS"},"review_notes":"Synthetic fixture assertions only; never actual AI review or production evidence."}'::jsonb
$fn$;

DO $tests$
DECLARE d date:=timezone('Australia/Perth',statement_timestamp())::date;
 r jsonb; free_id text; premium_id text; start_time timestamptz; before_stamp timestamptz;
BEGIN
 PERFORM public.campaign_assert((SELECT to_jsonb(p)-ARRAY['campaign_started_at','campaign_ends_at','campaign_budget_usd'] = o.policy
   FROM general_content.daily_automation_policy_v1 p CROSS JOIN campaign_original_policy o),'all prior policy fields are preserved');
 PERFORM public.campaign_assert((SELECT p.proowner=o.proowner AND p.proacl IS NOT DISTINCT FROM o.proacl
   AND p.prosecdef=o.prosecdef AND p.proconfig=o.proconfig FROM pg_proc p CROSS JOIN campaign_original_function_security o
   WHERE p.oid='public.vq_daily_generation_gateway_v1(text,jsonb)'::regprocedure),'function owner, ACL and security settings are preserved');
 PERFORM public.campaign_assert(NOT has_function_privilege('anon','public.vq_daily_generation_gateway_v1(text,jsonb)','EXECUTE')
   AND NOT has_function_privilege('authenticated','public.vq_daily_generation_gateway_v1(text,jsonb)','EXECUTE')
   AND has_function_privilege('service_role','public.vq_daily_generation_gateway_v1(text,jsonb)','EXECUTE'),'only the existing server role retains execute');
 PERFORM public.campaign_assert(NOT has_table_privilege('service_role','general_content.daily_automation_policy_v1','UPDATE')
   AND (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid='general_content.daily_automation_policy_v1'::regclass),'policy RLS and direct-access restrictions preserved');

 r:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','campaign-unconfigured','stage','generate','max_cost_usd',0.1));
 PERFORM public.campaign_assert(r->>'reason'='campaign_not_configured' AND r->>'allowed'='false','unconfigured campaign fails closed');
 PERFORM public.campaign_assert((SELECT count(*)=0 FROM general_content.daily_api_calls_v1),'unconfigured reservation does not create paid liability');
 BEGIN
  UPDATE general_content.daily_automation_policy_v1 SET campaign_budget_usd=2;
  RAISE EXCEPTION 'FAIL: partial campaign configuration accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
  UPDATE general_content.daily_automation_policy_v1 SET campaign_started_at=clock_timestamp(),campaign_ends_at='infinity',campaign_budget_usd=2;
  RAISE EXCEPTION 'FAIL: infinite campaign accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;

 INSERT INTO general_content.daily_api_calls_v1(request_key,day,billing_day,stage,max_cost_usd,actual_cost_usd,outcome,reserved_at,settled_at)
 VALUES('campaign-old-history',d,d,'generate',1.2,1.2,'completed',clock_timestamp()-interval '1 hour',clock_timestamp()-interval '59 minutes');
 UPDATE general_content.daily_automation_policy_v1
 SET campaign_started_at=clock_timestamp(),campaign_ends_at=clock_timestamp()+interval '1 day',campaign_budget_usd=2;
 SELECT campaign_started_at INTO start_time FROM general_content.daily_automation_policy_v1;
 PERFORM public.campaign_assert(start_time>transaction_timestamp(),'test transaction started before configuration');
 r:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','campaign-new-cutover','stage','generate','max_cost_usd',0.1));
 PERFORM public.campaign_assert(r->>'allowed'='true','new reservation after configuration succeeds');
 PERFORM public.campaign_assert((SELECT reserved_at>=start_time FROM general_content.daily_api_calls_v1 WHERE request_key='campaign-new-cutover'),'new reservation uses wall time, not the old transaction start');
 r:=public.vq_daily_generation_gateway_v1('status',jsonb_build_object('day',d));
 PERFORM public.campaign_assert((r#>>'{budget,campaign_used_or_reserved_usd}')::numeric=0.1
   AND (r#>>'{budget,daily_used_or_reserved_usd}')::numeric=1.3,'history remains in daily accounting but is not charged again to the campaign');

 -- Cross-month cost remains cumulative even though only the current month
 -- contributes to the separate monthly cap.
 TRUNCATE general_content.daily_api_calls_v1;
 UPDATE general_content.daily_automation_policy_v1 SET daily_budget_usd=3,monthly_budget_usd=93,
  campaign_started_at=date_trunc('month',clock_timestamp())-interval '2 months',
  campaign_ends_at=clock_timestamp()+interval '1 day',campaign_budget_usd=2;
 INSERT INTO general_content.daily_api_calls_v1(request_key,day,billing_day,stage,max_cost_usd,actual_cost_usd,outcome,reserved_at,settled_at)
 VALUES('campaign-previous-month',d,(date_trunc('month',d::timestamp)-interval '1 day')::date,'generate',1,0.8,'completed',
   date_trunc('month',clock_timestamp())-interval '1 day',clock_timestamp());
 INSERT INTO general_content.daily_api_calls_v1(request_key,day,billing_day,stage,max_cost_usd,reserved_at)
 VALUES('campaign-current-month',d,d,'blind',0.9,clock_timestamp());
 r:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','campaign-cross-month-block','stage','editorial','max_cost_usd',0.4));
 PERFORM public.campaign_assert(r->>'reason'='campaign_budget_cap','a calendar-month boundary does not reset campaign cost');
 r:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','campaign-exact-boundary','stage','editorial','max_cost_usd',0.3));
 PERFORM public.campaign_assert(r->>'allowed'='true','reservation exactly at the cumulative boundary is allowed');
 r:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','campaign-beyond-boundary','stage','editorial','max_cost_usd',0.000001));
 PERFORM public.campaign_assert(r->>'reason'='campaign_budget_cap','one micro-dollar over the boundary is denied');
 r:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','campaign-exact-boundary','stage','editorial','max_cost_usd',0.3));
 PERFORM public.campaign_assert(r->>'replayed'='true' AND r->>'allowed'='false','duplicate reservation cannot buy another call at the cap');
 PERFORM public.campaign_assert((SELECT count(*)=3 FROM general_content.daily_api_calls_v1),'blocked/duplicate calls create no additional ledger row');
 BEGIN
  PERFORM public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','campaign-exact-boundary','stage','generate','max_cost_usd',0.3));
  RAISE EXCEPTION 'FAIL: request-key mismatch accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;

 PERFORM public.vq_daily_generation_gateway_v1('settle_call',jsonb_build_object('day',d,'request_key','campaign-exact-boundary','outcome','completed','actual_cost_usd',0.1));
 r:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','campaign-uncertain-liability','stage','editorial','max_cost_usd',0.2));
 PERFORM public.campaign_assert(r->>'allowed'='true','lower actual cost releases unused reservation headroom');
 PERFORM public.vq_daily_generation_gateway_v1('settle_call',jsonb_build_object('day',d,'request_key','campaign-uncertain-liability','outcome','uncertain'));
 r:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','campaign-uncertain-block','stage','generate','max_cost_usd',0.01));
 PERFORM public.campaign_assert(r->>'reason'='campaign_budget_cap','uncertain response retains full liability');
 r:=public.vq_daily_generation_gateway_v1('settle_call',jsonb_build_object('day',d,'request_key','campaign-uncertain-liability','outcome','completed','actual_cost_usd',0.4));
 PERFORM public.campaign_assert(r->>'settled'='true' AND r->>'budget_overrun'='true','honest overrun is recorded even when campaign becomes exhausted');
 r:=public.vq_daily_generation_gateway_v1('status',jsonb_build_object('day',d));
 PERFORM public.campaign_assert((r#>>'{budget,campaign_used_or_reserved_usd}')::numeric=2.2
   AND (r#>>'{budget,campaign_remaining_usd}')::numeric=0,'settlement overrun remains visible and remaining headroom is clamped to zero');

 -- Existing daily and monthly checks still apply independently.
 TRUNCATE general_content.daily_api_calls_v1;
 UPDATE general_content.daily_automation_policy_v1 SET campaign_budget_usd=100;
 INSERT INTO general_content.daily_api_calls_v1(request_key,day,billing_day,stage,max_cost_usd,actual_cost_usd,outcome,reserved_at,settled_at)
 VALUES('campaign-day-used-a',d,d,'generate',2,2,'completed',clock_timestamp(),clock_timestamp()),
       ('campaign-day-used-b',d,d,'generate',0.9,0.9,'completed',clock_timestamp(),clock_timestamp());
 r:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','campaign-daily-cap','stage','blind','max_cost_usd',0.2));
 PERFORM public.campaign_assert(r->>'reason'='budget_cap','existing daily cap still wins below campaign cap');
 TRUNCATE general_content.daily_api_calls_v1;
 INSERT INTO general_content.daily_api_calls_v1(request_key,day,billing_day,stage,max_cost_usd,actual_cost_usd,outcome,reserved_at,settled_at)
 SELECT 'campaign-month-used-'||i,d,date_trunc('month',d::timestamp)::date,'generate',2,
   CASE WHEN i=5 THEN 12.9 ELSE 20 END,'completed',clock_timestamp(),clock_timestamp() FROM generate_series(1,5) i;
 -- On the first of the month these entries also hit the daily cap; both limits
 -- remain conservative and the returned monthly headroom is still asserted.
 r:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','campaign-monthly-cap','stage','blind','max_cost_usd',0.2));
 PERFORM public.campaign_assert(r->>'reason'='budget_cap' AND (r->>'monthly_remaining_usd')::numeric=0.1,'existing monthly cap retains exact headroom');

 -- End the paid window while preserving a response awaiting settlement.
 TRUNCATE general_content.daily_api_calls_v1;
 UPDATE general_content.daily_automation_policy_v1 SET campaign_started_at=clock_timestamp()-interval '1 day',
  campaign_ends_at=clock_timestamp()-interval '1 second',campaign_budget_usd=3;
 INSERT INTO general_content.daily_api_calls_v1(request_key,day,billing_day,stage,max_cost_usd,reserved_at)
 VALUES('campaign-before-cutoff',d,d,'editorial',0.5,clock_timestamp()-interval '2 seconds');
 r:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','campaign-after-cutoff','stage','generate','max_cost_usd',0.1));
 PERFORM public.campaign_assert(r->>'reason'='campaign_window_closed' AND r->>'allowed'='false','new paid reservations are denied after the cutoff');
 r:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d,'request_key','campaign-before-cutoff','stage','editorial','max_cost_usd',0.5));
 PERFORM public.campaign_assert(r->>'reason'='already_reserved' AND r->>'allowed'='false','duplicate after cutoff remains a non-paying replay');
 r:=public.vq_daily_generation_gateway_v1('settle_call',jsonb_build_object('day',d,'request_key','campaign-before-cutoff','outcome','completed','actual_cost_usd',0.1));
 PERFORM public.campaign_assert(r->>'settled'='true','previously reserved call can settle after cutoff');
 r:=public.vq_daily_generation_gateway_v1('settle_call',jsonb_build_object('day',d,'request_key','campaign-before-cutoff','outcome','completed','actual_cost_usd',0.1));
 PERFORM public.campaign_assert(r->>'replayed'='true','settlement retry remains idempotent after cutoff');
 PERFORM public.campaign_assert((SELECT count(*)=1 FROM general_content.daily_api_calls_v1),'cutoff denials do not create paid liability');
 UPDATE general_content.daily_automation_policy_v1 SET starts_on=d-1;
 r:=public.vq_daily_generation_gateway_v1('reserve_call',jsonb_build_object('day',d-1,'request_key','campaign-backdate-cutoff','stage','generate','max_cost_usd',0.1));
 PERFORM public.campaign_assert(r->>'reason'='campaign_window_closed','backdating the quota does not bypass actual cutoff');
 UPDATE general_content.daily_automation_policy_v1 SET starts_on=d;

 -- Paid, independently reviewed content can still be persisted and delivered.
 r:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','premium','question',public.campaign_candidate('premium','aftercutoffpremium'),'review',public.campaign_review()));
 premium_id:=r->>'question_id';
 PERFORM public.campaign_assert(r->>'accepted'='true' AND r->>'published'='true','reviewed premium content can publish after cutoff');
 r:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','free','question',public.campaign_candidate('free','aftercutofffree'),'review',public.campaign_review()));
 free_id:=r->>'question_id';
 PERFORM public.campaign_assert(r->>'accepted'='true','reviewed free content can persist after cutoff');
 r:=public.vq_daily_generation_gateway_v1('pending_free',jsonb_build_object('day',d));
 PERFORM public.campaign_assert(jsonb_array_length(r->'questions')=1,'free materialization remains available after cutoff');
 r:=public.vq_daily_generation_gateway_v1('mark_free_published',jsonb_build_object('day',d,'question_ids',jsonb_build_array(free_id),'release_ref','fixture:campaign-delivered'));
 PERFORM public.campaign_assert(r->>'marked_published'='1','verified free publication can finish after cutoff');
 SELECT published_at INTO before_stamp FROM general_content.daily_accepted_questions_v1 WHERE question_id=free_id;
 PERFORM public.vq_daily_generation_gateway_v1('mark_free_published',jsonb_build_object('day',d,'question_ids',jsonb_build_array(free_id),'release_ref','fixture:campaign-delivered'));
 PERFORM public.campaign_assert((SELECT published_at=before_stamp FROM general_content.daily_accepted_questions_v1 WHERE question_id=free_id),'publication retry preserves original evidence');
 UPDATE general_content.release_control SET enabled=false;
 r:=public.vq_daily_generation_gateway_v1('accept',jsonb_build_object('day',d,'tier','premium','question',public.campaign_candidate('premium','closedrelease'),'review',public.campaign_review()));
 PERFORM public.campaign_assert(r->>'reason'='release_disabled','campaign recovery cannot bypass release switch');
 UPDATE general_content.release_control SET enabled=true;
 r:=public.vq_daily_generation_gateway_v1('status',jsonb_build_object('day',d));
 PERFORM public.campaign_assert(r->>'ready'='true' AND r->>'waiting'='false','readiness still permits non-paid recovery after campaign cutoff');

 RAISE NOTICE 'PASS: policy/security preservation, unconfigured denial, wall-clock cutover, history exclusion, cross-month cap, rounding boundary, replay, unknown liability, honest settlement, existing caps, cutoff and content recovery';
END $tests$;
ROLLBACK;
