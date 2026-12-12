-- Add a configurable cumulative paid-reservation budget without changing
-- publication, credentials, daily/monthly budgets, or the scheduled start.
-- Amounts/deadlines are configured separately by a reviewed private transaction.
-- An unconfigured campaign fails closed for new paid requests only.
BEGIN;
SET LOCAL lock_timeout='10s';
SET LOCAL statement_timeout='30s';

-- Existing gateway calls read the policy before taking this advisory lock.
-- Keep that order so schema changes cannot deadlock waiting callers.
LOCK TABLE general_content.daily_automation_policy_v1 IN ACCESS EXCLUSIVE MODE;
SELECT pg_advisory_xact_lock(867541,50100);
DO $precondition$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc
     WHERE oid='public.vq_daily_generation_gateway_v1(text,jsonb)'::regprocedure)
    IS DISTINCT FROM 'f4e935627b3bba696b78a2435df02750' THEN
  RAISE EXCEPTION 'Daily gateway changed; re-review before applying the campaign guard';
 END IF;
END $precondition$;

ALTER TABLE general_content.daily_automation_policy_v1
 ADD COLUMN campaign_started_at timestamptz,
 ADD COLUMN campaign_ends_at timestamptz,
 ADD COLUMN campaign_budget_usd numeric(12,6),
 ADD CONSTRAINT daily_automation_campaign_window_v1 CHECK (
  (campaign_started_at IS NULL AND campaign_ends_at IS NULL AND campaign_budget_usd IS NULL)
  OR (campaign_started_at IS NOT NULL AND campaign_ends_at IS NOT NULL AND campaign_budget_usd IS NOT NULL
      AND isfinite(campaign_started_at) AND isfinite(campaign_ends_at)
      AND campaign_ends_at>campaign_started_at
      AND campaign_budget_usd>0 AND campaign_budget_usd<=300)
 );

-- CREATE OR REPLACE retains the existing owner and EXECUTE ACL. No grants change.
CREATE OR REPLACE FUNCTION public.vq_daily_generation_gateway_v1(p_action text,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $gateway$
DECLARE
 policy general_content.daily_automation_policy_v1%ROWTYPE;
 d date; billing_date date:=timezone('Australia/Perth',statement_timestamp())::date;
 v_tier text; q jsonb; review jsonb; qid text; payload_hash text; snapshot text;
 found_row general_content.daily_accepted_questions_v1%ROWTYPE;
 inserted_question general_content.questions%ROWTYPE;
 api_call general_content.daily_api_calls_v1%ROWTYPE;
 stamp timestamptz; result jsonb; rows_json jsonb; counts jsonb;
 n integer; total integer; lim integer; off integer; free_count integer; premium_count integer;
 free_published integer; premium_published integer; attempt_count integer; rejected integer;
 max_cost numeric; actual_cost numeric; daily_used numeric; monthly_used numeric; campaign_used numeric;
 v_request_key text; v_outcome text; v_stage text; v_release_ref text; error_code text;
 wanted_checks constant jsonb:='{"structure":"PASS","answer":"PASS","translation":"PASS","source":"SELF_CONTAINED","safety":"PASS","play_value":"PASS","novelty":"PASS"}'::jsonb;
BEGIN
 -- Browser roles have no EXECUTE grant. Also reject a user JWT if a caller
 -- accidentally passes one through a privileged server integration.
 IF auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'Server automation only' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('status','inventory','accept','pending_free','mark_free_published','record_attempt','reserve_call','settle_call','resume_day')
    OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
    OR octet_length(p_payload::text)>50000
 THEN RAISE EXCEPTION 'Invalid automation request' USING ERRCODE='22023'; END IF;
 SELECT * INTO STRICT policy FROM general_content.daily_automation_policy_v1 WHERE singleton;

 IF p_action='inventory' THEN
  IF p_payload ? 'offset' AND (p_payload->>'offset') !~ '^[0-9]{1,8}$'
    OR p_payload ? 'limit' AND (p_payload->>'limit') !~ '^[0-9]{1,4}$'
  THEN RAISE EXCEPTION 'Invalid inventory page' USING ERRCODE='22023'; END IF;
  off:=COALESCE((p_payload->>'offset')::integer,0); lim:=COALESCE((p_payload->>'limit')::integer,500);
  IF off<0 OR lim NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Invalid inventory page' USING ERRCODE='22023'; END IF;
  WITH inventory AS (
   SELECT q.question_id AS id,'premium'::text AS tier,jsonb_build_array(q.question_en,q.question_zh) AS question,
    a.day,COALESCE(a.reasoning_key,'') AS reasoning_key,COALESCE(a.category,(SELECT min(c.question_data->>'category') FROM general_content.editorial_candidates c
      WHERE c.question_data#>>'{question,0}'=q.question_en AND c.question_data#>>'{question,1}'=q.question_zh)) AS category,
    encode(extensions.digest(convert_to(regexp_replace(lower(btrim(q.question_en)),'[[:digit:]]+([.][[:digit:]]+)?','<n>','g'),'UTF8'),'sha256'),'hex') AS template_sha256,
    encode(extensions.digest(convert_to(jsonb_build_array(q.options_en,q.options_zh,q.correct_index,q.explanation_en,q.explanation_zh)::text,'UTF8'),'sha256'),'hex') AS solution_sha256
   FROM general_content.questions q LEFT JOIN general_content.daily_accepted_questions_v1 a ON a.question_id=q.question_id
   UNION ALL
   SELECT a.question_id,a.tier,a.question_data->'question',a.day,a.reasoning_key,a.category,
    encode(extensions.digest(convert_to(regexp_replace(lower(btrim(a.question_data#>>'{question,0}')),'[[:digit:]]+([.][[:digit:]]+)?','<n>','g'),'UTF8'),'sha256'),'hex'),
    encode(extensions.digest(convert_to(jsonb_build_array(
      (SELECT jsonb_agg(v->0 ORDER BY ord) FROM jsonb_array_elements(a.question_data->'options') WITH ORDINALITY o(v,ord)),
      (SELECT jsonb_agg(v->1 ORDER BY ord) FROM jsonb_array_elements(a.question_data->'options') WITH ORDINALITY o(v,ord)),
      a.question_data->'correct',a.question_data#>>'{explanation,0}',a.question_data#>>'{explanation,1}')::text,'UTF8'),'sha256'),'hex')
   FROM general_content.daily_accepted_questions_v1 a WHERE a.tier='free'
  ), page AS (SELECT * FROM inventory i ORDER BY i.tier,i.id OFFSET off LIMIT lim)
  SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY page.tier,page.id),'[]'::jsonb),(SELECT count(*) FROM inventory)
  INTO rows_json,total FROM page;
  RETURN jsonb_build_object('ok',true,'rows',rows_json,'next_offset',CASE WHEN off+lim<total THEN off+lim ELSE NULL END);
 END IF;

 IF p_payload ? 'day' AND (jsonb_typeof(p_payload->'day') IS DISTINCT FROM 'string' OR (p_payload->>'day') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
 THEN RAISE EXCEPTION 'Invalid quota day' USING ERRCODE='22023'; END IF;
 d:=COALESCE((p_payload->>'day')::date,billing_date);
 IF p_action='resume_day' THEN
  IF d<>billing_date THEN RAISE EXCEPTION 'Resume uses the current business day' USING ERRCODE='22023'; END IF;
  IF NOT policy.enabled OR billing_date<policy.starts_on THEN
   RETURN jsonb_build_object('ok',true,'day',greatest(policy.starts_on,billing_date),
    'enabled',policy.enabled,'starts_on',policy.starts_on,'ready',false,
    'waiting',billing_date<policy.starts_on,
    'reason',CASE WHEN NOT policy.enabled THEN 'automation_disabled' ELSE 'scheduled_start_pending' END);
  END IF;
  SELECT min(r.day)::date INTO d
   FROM generate_series(policy.starts_on::timestamp,billing_date::timestamp,interval '1 day') r(day)
   WHERE (SELECT count(*) FROM general_content.daily_accepted_questions_v1 a WHERE a.day=r.day::date AND a.tier='free' AND a.published_at IS NOT NULL)<50
      OR (SELECT count(*) FROM general_content.daily_accepted_questions_v1 a WHERE a.day=r.day::date AND a.tier='premium' AND a.published_at IS NOT NULL)<100;
  RETURN jsonb_build_object('ok',true,'day',COALESCE(d,billing_date),
   'enabled',policy.enabled,'starts_on',policy.starts_on,'ready',true,
   'waiting',false,'reason','ready');
 ELSIF p_action='status' THEN
  SELECT count(*) FILTER(WHERE a.tier='free'),count(*) FILTER(WHERE a.tier='premium'),
    count(*) FILTER(WHERE a.tier='free' AND a.published_at IS NOT NULL),
    count(*) FILTER(WHERE a.tier='premium' AND a.published_at IS NOT NULL)
   INTO free_count,premium_count,free_published,premium_published
   FROM general_content.daily_accepted_questions_v1 a WHERE a.day=d;
  SELECT count(*),COALESCE(sum(rejected_count),0) INTO attempt_count,rejected FROM general_content.daily_attempts_v1 WHERE day=d;
  SELECT COALESCE(sum(COALESCE(actual_cost_usd,max_cost_usd)) FILTER(WHERE billing_day=billing_date),0),
   COALESCE(sum(COALESCE(actual_cost_usd,max_cost_usd)) FILTER(WHERE date_trunc('month',billing_day::timestamp)=date_trunc('month',billing_date::timestamp)),0),
   COALESCE(sum(COALESCE(actual_cost_usd,max_cost_usd)) FILTER(WHERE reserved_at>=policy.campaign_started_at),0)
   INTO daily_used,monthly_used,campaign_used FROM general_content.daily_api_calls_v1;
  SELECT jsonb_build_object('free',COALESCE(jsonb_object_agg(c.category,c.cnt) FILTER(WHERE c.tier='free'),'{}'::jsonb),
   'premium',COALESCE(jsonb_object_agg(c.category,c.cnt) FILTER(WHERE c.tier='premium'),'{}'::jsonb)) INTO counts
   FROM (SELECT a.tier,a.category,count(*) cnt FROM general_content.daily_accepted_questions_v1 a WHERE a.day=d GROUP BY a.tier,a.category)c;
  RETURN jsonb_build_object('ok',true,'day',d,'enabled',policy.enabled,
   'starts_on',policy.starts_on,
   'ready',policy.enabled AND billing_date>=policy.starts_on,
   'waiting',billing_date<policy.starts_on,
   'reason',CASE WHEN NOT policy.enabled THEN 'automation_disabled'
     WHEN billing_date<policy.starts_on THEN 'scheduled_start_pending' ELSE 'ready' END,
   'targets',jsonb_build_object('free',50,'premium',100),
   'accepted',jsonb_build_object('free',free_count,'premium',premium_count),
   'published',jsonb_build_object('free',free_published,'premium',premium_published),
   'complete',free_published=50 AND premium_published=100,'attempts',attempt_count,'rejected',rejected,
   'category_counts',counts,'budget',jsonb_build_object('billing_day',billing_date,
     'daily_limit_usd',policy.daily_budget_usd,'monthly_limit_usd',policy.monthly_budget_usd,
     'daily_used_or_reserved_usd',daily_used,'monthly_used_or_reserved_usd',monthly_used,
     'campaign_configured',policy.campaign_started_at IS NOT NULL,
     'campaign_started_at',policy.campaign_started_at,'campaign_ends_at',policy.campaign_ends_at,
     'campaign_limit_usd',policy.campaign_budget_usd,'campaign_used_or_reserved_usd',campaign_used,
     'campaign_remaining_usd',CASE WHEN policy.campaign_budget_usd IS NULL THEN NULL
       ELSE greatest(0,policy.campaign_budget_usd-campaign_used) END));
 ELSIF p_action='pending_free' THEN
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id',a.question_id,'question',a.question_data,'published_at',a.published_at) ORDER BY a.accepted_at,a.question_id),'[]'::jsonb)
   INTO rows_json FROM general_content.daily_accepted_questions_v1 a WHERE a.day=d AND a.tier='free';
  RETURN jsonb_build_object('ok',true,'day',d,'questions',rows_json);
 END IF;

 IF (NOT policy.enabled AND p_action<>'settle_call') OR d<policy.starts_on OR d>billing_date THEN
  RETURN jsonb_build_object('ok',true,'accepted',false,'allowed',false,'reason','automation_disabled_or_invalid_day');
 END IF;
 -- One short lock serializes reservations, quotas and duplicate checks.
 -- AI calls happen outside this transaction; no model invocation holds a lock.
 PERFORM pg_advisory_xact_lock(867541,50100);
 INSERT INTO general_content.daily_runs_v1(day) VALUES(d) ON CONFLICT(day) DO NOTHING;

 IF p_action='reserve_call' THEN
  -- Refresh after the advisory lock, and prevent a concurrent owner UPDATE
  -- from changing the budget while this new reservation is checked/inserted.
  SELECT * INTO STRICT policy FROM general_content.daily_automation_policy_v1 WHERE singleton FOR SHARE;
  billing_date:=timezone('Australia/Perth',clock_timestamp())::date;
  IF NOT policy.enabled OR d<policy.starts_on OR d>billing_date THEN
   RETURN jsonb_build_object('ok',true,'accepted',false,'allowed',false,'reason','automation_disabled_or_invalid_day');
  END IF;
  v_request_key:=p_payload->>'request_key'; v_stage:=p_payload->>'stage';
  IF v_request_key IS NULL OR v_request_key !~ '^[A-Za-z0-9_.:-]{8,200}$' OR v_stage IS NULL OR v_stage NOT IN ('generate','blind','editorial')
   OR jsonb_typeof(p_payload->'max_cost_usd') IS DISTINCT FROM 'number'
  THEN RAISE EXCEPTION 'Invalid cost reservation' USING ERRCODE='22023'; END IF;
  max_cost:=(p_payload->>'max_cost_usd')::numeric;
  IF max_cost<=0 OR max_cost>2 THEN RAISE EXCEPTION 'Invalid reservation maximum' USING ERRCODE='22023'; END IF;
  max_cost:=ceil(max_cost*1000000)/1000000;
  SELECT * INTO api_call FROM general_content.daily_api_calls_v1 c WHERE c.request_key=v_request_key;
  IF FOUND THEN
   IF api_call.day<>d OR api_call.stage<>v_stage OR api_call.max_cost_usd<>max_cost THEN
    RAISE EXCEPTION 'Reservation key reuse mismatch' USING ERRCODE='22023'; END IF;
   RETURN jsonb_build_object('ok',true,'allowed',false,'replayed',true,'reason','already_reserved','request_key',v_request_key,'outcome',api_call.outcome);
  END IF;
  -- A new paid request requires a configured campaign and a fresh snapshot.
  -- Existing-key replays above never authorize a second provider request.
  IF policy.campaign_started_at IS NULL THEN
   RETURN jsonb_build_object('ok',true,'allowed',false,'replayed',false,'reason','campaign_not_configured');
  END IF;
  IF current_setting('transaction_isolation')<>'read committed' THEN
   RETURN jsonb_build_object('ok',true,'allowed',false,'replayed',false,'reason','reservation_isolation_unsupported');
  END IF;
  SELECT COALESCE(sum(COALESCE(actual_cost_usd,max_cost_usd)) FILTER(WHERE billing_day=billing_date),0),
   COALESCE(sum(COALESCE(actual_cost_usd,max_cost_usd)) FILTER(WHERE date_trunc('month',billing_day::timestamp)=date_trunc('month',billing_date::timestamp)),0),
   COALESCE(sum(COALESCE(actual_cost_usd,max_cost_usd)) FILTER(WHERE reserved_at>=policy.campaign_started_at),0)
   INTO daily_used,monthly_used,campaign_used FROM general_content.daily_api_calls_v1;
  IF campaign_used+max_cost>policy.campaign_budget_usd THEN
   RETURN jsonb_build_object('ok',true,'allowed',false,'replayed',false,'reason','campaign_budget_cap',
    'campaign_remaining_usd',greatest(0,policy.campaign_budget_usd-campaign_used));
  END IF;
  IF daily_used+max_cost>policy.daily_budget_usd OR monthly_used+max_cost>policy.monthly_budget_usd THEN
   RETURN jsonb_build_object('ok',true,'allowed',false,'replayed',false,'reason','budget_cap',
    'daily_remaining_usd',greatest(0,policy.daily_budget_usd-daily_used),'monthly_remaining_usd',greatest(0,policy.monthly_budget_usd-monthly_used));
  END IF;
  -- Use wall time after the lock/budget work. A transaction started before
  -- configuration or the cutoff cannot backdate a new reservation.
  stamp:=clock_timestamp();
  IF stamp<policy.campaign_started_at OR stamp>=policy.campaign_ends_at THEN
   RETURN jsonb_build_object('ok',true,'allowed',false,'replayed',false,'reason','campaign_window_closed',
    'campaign_ends_at',policy.campaign_ends_at);
  END IF;
  INSERT INTO general_content.daily_api_calls_v1(request_key,day,billing_day,stage,max_cost_usd,reserved_at)
   VALUES(v_request_key,d,billing_date,v_stage,max_cost,stamp);
  RETURN jsonb_build_object('ok',true,'allowed',true,'replayed',false,'reason','reserved','request_key',v_request_key,'max_cost_usd',max_cost);
 ELSIF p_action='settle_call' THEN
  v_request_key:=p_payload->>'request_key'; v_outcome:=p_payload->>'outcome';
  IF v_request_key IS NULL OR v_request_key !~ '^[A-Za-z0-9_.:-]{8,200}$' OR v_outcome IS NULL OR v_outcome NOT IN ('completed','failed','uncertain')
  THEN RAISE EXCEPTION 'Invalid cost settlement' USING ERRCODE='22023'; END IF;
  SELECT * INTO api_call FROM general_content.daily_api_calls_v1 c WHERE c.request_key=v_request_key AND c.day=d FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reservation missing' USING ERRCODE='22023'; END IF;
  IF api_call.outcome IN ('completed','failed') THEN
   IF jsonb_typeof(p_payload->'actual_cost_usd') IS DISTINCT FROM 'number'
      OR ceil((p_payload->>'actual_cost_usd')::numeric*1000000)/1000000<>api_call.actual_cost_usd OR v_outcome<>api_call.outcome THEN
    RAISE EXCEPTION 'Settlement is immutable' USING ERRCODE='22023'; END IF;
   RETURN jsonb_build_object('ok',true,'settled',true,'replayed',true);
  END IF;
  IF v_outcome='uncertain' THEN
   UPDATE general_content.daily_api_calls_v1 c SET outcome='uncertain' WHERE c.request_key=v_request_key;
   RETURN jsonb_build_object('ok',true,'settled',false,'reservation_retained',true);
  END IF;
  IF jsonb_typeof(p_payload->'actual_cost_usd') IS DISTINCT FROM 'number' THEN
   RAISE EXCEPTION 'Known cost required for settlement' USING ERRCODE='22023'; END IF;
  actual_cost:=(p_payload->>'actual_cost_usd')::numeric;
  IF actual_cost<0 OR actual_cost>20 THEN RAISE EXCEPTION 'Invalid actual cost' USING ERRCODE='22023'; END IF;
  actual_cost:=ceil(actual_cost*1000000)/1000000;
  UPDATE general_content.daily_api_calls_v1 c SET actual_cost_usd=actual_cost,outcome=p_payload->>'outcome',settled_at=clock_timestamp()
   WHERE c.request_key=v_request_key;
  RETURN jsonb_build_object('ok',true,'settled',true,'replayed',false,'budget_overrun',actual_cost>api_call.max_cost_usd);
 ELSIF p_action='record_attempt' THEN
  v_tier:=p_payload->>'tier'; v_request_key:=p_payload->>'attempt_key'; error_code:=COALESCE(p_payload->>'error_code','none');
  IF v_tier IS NULL OR v_tier NOT IN ('free','premium') OR jsonb_typeof(p_payload->'rejected_count') IS DISTINCT FROM 'number'
   OR (p_payload->>'rejected_count') !~ '^[0-9]{1,4}$' OR error_code !~ '^[A-Za-z0-9_.:-]{1,100}$'
  THEN RAISE EXCEPTION 'Invalid attempt summary' USING ERRCODE='22023'; END IF;
  rejected:=(p_payload->>'rejected_count')::integer;
  IF rejected>1000 THEN RAISE EXCEPTION 'Invalid rejection count' USING ERRCODE='22023'; END IF;
  IF v_request_key IS NULL THEN v_request_key:='auto-'||encode(extensions.digest(convert_to(p_payload::text,'UTF8'),'sha256'),'hex'); END IF;
  IF length(v_request_key) NOT BETWEEN 8 AND 200 THEN RAISE EXCEPTION 'Invalid attempt identity' USING ERRCODE='22023'; END IF;
  INSERT INTO general_content.daily_attempts_v1(day,attempt_key,tier,rejected_count,error_code)
   VALUES(d,v_request_key,v_tier,rejected,error_code) ON CONFLICT(day,attempt_key) DO NOTHING;
  UPDATE general_content.daily_runs_v1 SET updated_at=clock_timestamp() WHERE day=d;
  SELECT count(*) INTO attempt_count FROM general_content.daily_attempts_v1 WHERE day=d;
  RETURN jsonb_build_object('ok',true,'attempts',attempt_count);
 ELSIF p_action='mark_free_published' THEN
  v_release_ref:=p_payload->>'release_ref'; rows_json:=p_payload->'question_ids';
  IF v_release_ref IS NULL OR v_release_ref !~ '^[A-Za-z0-9_.:/-]{7,200}$' OR jsonb_typeof(rows_json) IS DISTINCT FROM 'array'
    OR jsonb_array_length(rows_json) NOT BETWEEN 1 AND 50
  THEN RAISE EXCEPTION 'Invalid verified free release' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(rows_json) v WHERE jsonb_typeof(v)<>'string')
    OR (SELECT count(DISTINCT value) FROM jsonb_array_elements_text(rows_json))<>jsonb_array_length(rows_json)
    OR (SELECT count(*) FROM general_content.daily_accepted_questions_v1 a WHERE a.day=d AND a.tier='free' AND a.question_id IN (SELECT value FROM jsonb_array_elements_text(rows_json)))<>jsonb_array_length(rows_json)
  THEN RAISE EXCEPTION 'Free release does not match accepted content' USING ERRCODE='22023'; END IF;
  stamp:=clock_timestamp();
  UPDATE general_content.daily_accepted_questions_v1 a SET published_at=COALESCE(a.published_at,stamp),release_ref=COALESCE(a.release_ref,v_release_ref)
   WHERE a.day=d AND a.tier='free' AND a.question_id IN (SELECT value FROM jsonb_array_elements_text(rows_json));
  UPDATE general_content.daily_runs_v1 r SET updated_at=stamp,
   completed_at=CASE WHEN (SELECT count(*) FROM general_content.daily_accepted_questions_v1 a WHERE a.day=d AND a.published_at IS NOT NULL)=150
     THEN COALESCE(r.completed_at,stamp) ELSE NULL END WHERE r.day=d;
  RETURN jsonb_build_object('ok',true,'marked_published',jsonb_array_length(rows_json));
 END IF;

 -- Only ACCEPT remains. Failed candidates never enter any content table.
 v_tier:=p_payload->>'tier'; q:=p_payload->'question'; review:=p_payload->'review';
 IF NOT general_content.daily_candidate_shape_valid_v1(q,v_tier) THEN
  RETURN jsonb_build_object('ok',true,'accepted',false,'reason','invalid_candidate'); END IF;
 IF jsonb_typeof(review) IS DISTINCT FROM 'object' OR review->'checks' IS DISTINCT FROM wanted_checks
  OR jsonb_typeof(review->'review_notes') IS DISTINCT FROM 'string' OR length(btrim(review->>'review_notes')) NOT BETWEEN 20 AND 2000
  OR jsonb_typeof(review->'generator_model') IS DISTINCT FROM 'string' OR length(review->>'generator_model') NOT BETWEEN 1 AND 120
  OR jsonb_typeof(review->'reviewer_model') IS DISTINCT FROM 'string' OR length(review->>'reviewer_model') NOT BETWEEN 1 AND 120
  OR jsonb_typeof(review->'generation_request_id') IS DISTINCT FROM 'string' OR length(COALESCE(review->>'generation_request_id','')) NOT BETWEEN 8 AND 200
  OR jsonb_typeof(review->'blind_request_id') IS DISTINCT FROM 'string' OR length(COALESCE(review->>'blind_request_id','')) NOT BETWEEN 8 AND 200
  OR jsonb_typeof(review->'review_request_id') IS DISTINCT FROM 'string' OR length(COALESCE(review->>'review_request_id','')) NOT BETWEEN 8 AND 200
  OR review->>'generation_request_id'=review->>'blind_request_id'
  OR review->>'generation_request_id'=review->>'review_request_id'
  OR review->>'blind_request_id'=review->>'review_request_id'
 THEN RETURN jsonb_build_object('ok',true,'accepted',false,'reason','review_failed'); END IF;
 payload_hash:=encode(extensions.digest(convert_to((q-'id')::text,'UTF8'),'sha256'),'hex');
 qid:=(CASE v_tier WHEN 'premium' THEN 'gq-auto-' ELSE 'fq-auto-' END)||substr(payload_hash,1,32);
 SELECT * INTO found_row FROM general_content.daily_accepted_questions_v1 a WHERE a.question_id=qid;
 IF FOUND THEN
  RETURN jsonb_build_object('ok',true,'accepted',found_row.day=d AND found_row.tier=v_tier,
   'reason',CASE WHEN found_row.day=d AND found_row.tier=v_tier THEN 'already_accepted' ELSE 'duplicate' END,'question_id',qid);
 END IF;
 SELECT count(*) INTO n FROM general_content.daily_accepted_questions_v1 a WHERE a.day=d AND a.tier=v_tier;
 IF n>=(CASE v_tier WHEN 'free' THEN 50 ELSE 100 END) THEN
  RETURN jsonb_build_object('ok',true,'accepted',false,'reason','quota_complete'); END IF;
 IF v_tier='premium' AND (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM true THEN
  RETURN jsonb_build_object('ok',true,'accepted',false,'reason','release_disabled'); END IF;
 IF EXISTS(SELECT 1 FROM general_content.questions old
   WHERE lower(btrim(old.question_en))=lower(btrim(q#>>'{question,0}'))
      OR lower(btrim(old.question_zh))=lower(btrim(q#>>'{question,1}'))
      OR regexp_replace(lower(btrim(old.question_en)),'[[:digit:]]+([.][[:digit:]]+)?','<n>','g')=
         regexp_replace(lower(btrim(q#>>'{question,0}')),'[[:digit:]]+([.][[:digit:]]+)?','<n>','g')
      OR (old.correct_index=(q->>'correct')::smallint AND old.explanation_en=q#>>'{explanation,0}' AND old.explanation_zh=q#>>'{explanation,1}'
          AND old.options_en=(SELECT jsonb_agg(v->0 ORDER BY ord) FROM jsonb_array_elements(q->'options') WITH ORDINALITY o(v,ord))
          AND old.options_zh=(SELECT jsonb_agg(v->1 ORDER BY ord) FROM jsonb_array_elements(q->'options') WITH ORDINALITY o(v,ord))))
  OR EXISTS(SELECT 1 FROM general_content.daily_accepted_questions_v1 old
   WHERE lower(btrim(old.question_data#>>'{question,0}'))=lower(btrim(q#>>'{question,0}'))
      OR lower(btrim(old.question_data#>>'{question,1}'))=lower(btrim(q#>>'{question,1}'))
      OR lower(old.reasoning_key)=lower(btrim(q->>'reasoning_key'))
      OR regexp_replace(lower(btrim(old.question_data#>>'{question,0}')),'[[:digit:]]+([.][[:digit:]]+)?','<n>','g')=
         regexp_replace(lower(btrim(q#>>'{question,0}')),'[[:digit:]]+([.][[:digit:]]+)?','<n>','g')
      OR (old.question_data->'options'=q->'options' AND old.question_data->'correct'=q->'correct' AND old.question_data->'explanation'=q->'explanation'))
 THEN RETURN jsonb_build_object('ok',true,'accepted',false,'reason','duplicate'); END IF;
 stamp:=clock_timestamp(); q:=jsonb_set(q,'{id}',to_jsonb(qid));
 INSERT INTO general_content.daily_accepted_questions_v1(question_id,day,tier,payload_sha256,question_data,review_data,reasoning_key,category,difficulty,accepted_at)
  VALUES(qid,d,v_tier,payload_hash,q,review||jsonb_build_object('approval_source','ai_independent_review_v1'),
    btrim(q->>'reasoning_key'),q->>'category',q->>'difficulty',stamp);
 IF v_tier='premium' THEN
  INSERT INTO general_content.questions(question_id,audience,question_en,question_zh,options_en,options_zh,correct_index,
   explanation_en,explanation_zh,hints_en,hints_zh,source_urls,source_mode,editorial_status,is_published)
  VALUES(qid,'general',q#>>'{question,0}',q#>>'{question,1}',
   (SELECT jsonb_agg(v->0 ORDER BY ord) FROM jsonb_array_elements(q->'options') WITH ORDINALITY o(v,ord)),
   (SELECT jsonb_agg(v->1 ORDER BY ord) FROM jsonb_array_elements(q->'options') WITH ORDINALITY o(v,ord)),(q->>'correct')::smallint,
   q#>>'{explanation,0}',q#>>'{explanation,1}',
   (SELECT jsonb_agg(v->0 ORDER BY ord) FROM jsonb_array_elements(q->'hints') WITH ORDINALITY o(v,ord)),
   (SELECT jsonb_agg(v->1 ORDER BY ord) FROM jsonb_array_elements(q->'hints') WITH ORDINALITY o(v,ord)),
   '[]'::jsonb,'self_contained','pending_review',false) RETURNING * INTO inserted_question;
  snapshot:=general_content.question_content_sha256_v1(inserted_question);
  INSERT INTO general_content.machine_approvals_v1(question_id,accepted_id,question_snapshot_sha256,
   generator_model,blind_model,reviewer_model,generation_request_id,blind_request_id,review_request_id,checks,review_notes,approved_at)
  VALUES(qid,qid,snapshot,review->>'generator_model',COALESCE(review->>'blind_model',review->>'reviewer_model'),review->>'reviewer_model',
   review->>'generation_request_id',review->>'blind_request_id',review->>'review_request_id',wanted_checks,review->>'review_notes',stamp);
  UPDATE general_content.questions SET editorial_status='approved',reviewed_at=stamp,is_published=true,published_at=stamp WHERE question_id=qid;
  UPDATE general_content.daily_accepted_questions_v1 SET published_at=stamp,release_ref='supabase:machine_review_v1' WHERE question_id=qid;
 END IF;
 UPDATE general_content.daily_runs_v1 r SET updated_at=stamp,
  completed_at=CASE WHEN (SELECT count(*) FROM general_content.daily_accepted_questions_v1 a WHERE a.day=d AND a.published_at IS NOT NULL)=150
    THEN COALESCE(r.completed_at,stamp) ELSE NULL END WHERE r.day=d;
 RETURN jsonb_build_object('ok',true,'accepted',true,'reason','accepted','question_id',qid,'published',v_tier='premium');
END $gateway$;

COMMIT;
