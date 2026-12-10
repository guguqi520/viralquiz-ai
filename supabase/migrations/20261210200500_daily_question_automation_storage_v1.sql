BEGIN;
ALTER TABLE general_content.questions ADD COLUMN source_mode text NOT NULL
 DEFAULT 'external_reference'
 CHECK (source_mode IN ('external_reference','self_contained'));
ALTER TABLE general_content.questions DROP CONSTRAINT general_sources_required;
ALTER TABLE general_content.questions ADD CONSTRAINT general_sources_required CHECK (
 CASE WHEN jsonb_typeof(source_urls)='array' THEN
   (source_mode='self_contained' AND jsonb_array_length(source_urls)=0)
   OR (source_mode='external_reference'
       AND jsonb_array_length(source_urls) BETWEEN 1 AND 3
       AND jsonb_typeof(source_urls->0)='string'
       AND source_urls->>0 LIKE 'https://%')
 ELSE false END
);

CREATE TABLE general_content.daily_automation_policy_v1 (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT true,
 starts_on date NOT NULL DEFAULT (timezone('Australia/Perth',statement_timestamp())::date),
 free_target smallint NOT NULL DEFAULT 50 CHECK(free_target=50),
 premium_target smallint NOT NULL DEFAULT 100 CHECK(premium_target=100),
 daily_budget_usd numeric(12,6) NOT NULL DEFAULT 2 CHECK(daily_budget_usd>0 AND daily_budget_usd<=20),
 monthly_budget_usd numeric(12,6) NOT NULL DEFAULT 30 CHECK(monthly_budget_usd>0 AND monthly_budget_usd<=300),
 authorization_source text NOT NULL DEFAULT 'explicit_owner_daily_automation_request'
   CHECK(authorization_source='explicit_owner_daily_automation_request'),
 created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO general_content.daily_automation_policy_v1(singleton) VALUES(true);

CREATE TABLE general_content.daily_runs_v1 (
 day date PRIMARY KEY,
 started_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz
);
CREATE TABLE general_content.daily_accepted_questions_v1 (
 question_id text PRIMARY KEY CHECK(question_id ~ '^(gq|fq)-auto-[a-f0-9]{32}$'),
 day date NOT NULL REFERENCES general_content.daily_runs_v1(day),
 tier text NOT NULL CHECK(tier IN ('free','premium')),
 payload_sha256 text NOT NULL CHECK(payload_sha256 ~ '^[a-f0-9]{64}$'),
 question_data jsonb NOT NULL CHECK(jsonb_typeof(question_data)='object'),
 review_data jsonb NOT NULL CHECK(jsonb_typeof(review_data)='object'),
 reasoning_key text NOT NULL CHECK(length(reasoning_key) BETWEEN 6 AND 200),
 category text NOT NULL CHECK(category IN ('logic','math','patterns','science','words','trivia')),
 difficulty text NOT NULL CHECK(difficulty IN ('easy','medium','hard')),
 accepted_at timestamptz NOT NULL DEFAULT now(),
 published_at timestamptz,
 release_ref text CHECK(release_ref IS NULL OR release_ref ~ '^[A-Za-z0-9_.:/-]{7,200}$'),
 UNIQUE(tier,payload_sha256),
 CHECK((tier='premium' AND question_id LIKE 'gq-auto-%')
       OR (tier='free' AND question_id LIKE 'fq-auto-%'))
);
CREATE INDEX daily_accepted_day_tier_v1 ON general_content.daily_accepted_questions_v1(day,tier);
CREATE INDEX daily_accepted_reasoning_v1 ON general_content.daily_accepted_questions_v1(lower(reasoning_key));

CREATE TABLE general_content.machine_approvals_v1 (
 question_id text PRIMARY KEY REFERENCES general_content.questions(question_id) ON DELETE RESTRICT,
 accepted_id text NOT NULL UNIQUE REFERENCES general_content.daily_accepted_questions_v1(question_id) ON DELETE RESTRICT,
 question_snapshot_sha256 text NOT NULL CHECK(question_snapshot_sha256 ~ '^[a-f0-9]{64}$'),
 approval_source text NOT NULL DEFAULT 'ai_independent_review_v1'
   CHECK(approval_source='ai_independent_review_v1'),
 generator_model text NOT NULL CHECK(length(generator_model) BETWEEN 1 AND 120),
 blind_model text NOT NULL CHECK(length(blind_model) BETWEEN 1 AND 120),
 reviewer_model text NOT NULL CHECK(length(reviewer_model) BETWEEN 1 AND 120),
 generation_request_id text NOT NULL CHECK(length(generation_request_id) BETWEEN 8 AND 200),
 blind_request_id text NOT NULL CHECK(length(blind_request_id) BETWEEN 8 AND 200),
 review_request_id text NOT NULL CHECK(length(review_request_id) BETWEEN 8 AND 200),
 checks jsonb NOT NULL CHECK(checks='{"structure":"PASS","answer":"PASS","translation":"PASS","source":"SELF_CONTAINED","safety":"PASS","play_value":"PASS","novelty":"PASS"}'::jsonb),
 review_notes text NOT NULL CHECK(length(btrim(review_notes)) BETWEEN 20 AND 2000),
 approved_at timestamptz NOT NULL,
 revoked_at timestamptz,
 CHECK(question_id=accepted_id),
 CHECK(generation_request_id<>blind_request_id AND generation_request_id<>review_request_id AND blind_request_id<>review_request_id)
);
CREATE TABLE general_content.daily_attempts_v1 (
 day date NOT NULL REFERENCES general_content.daily_runs_v1(day),
 attempt_key text NOT NULL CHECK(length(attempt_key) BETWEEN 8 AND 200),
 tier text NOT NULL CHECK(tier IN ('free','premium')),
 rejected_count integer NOT NULL CHECK(rejected_count BETWEEN 0 AND 1000),
 error_code text NOT NULL CHECK(error_code ~ '^[A-Za-z0-9_.:-]{1,100}$'),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(day,attempt_key)
);
CREATE TABLE general_content.daily_api_calls_v1 (
 request_key text PRIMARY KEY CHECK(request_key ~ '^[A-Za-z0-9_.:-]{8,200}$'),
 day date NOT NULL REFERENCES general_content.daily_runs_v1(day),
 billing_day date NOT NULL,
 stage text NOT NULL CHECK(stage IN ('generate','blind','editorial')),
 max_cost_usd numeric(12,6) NOT NULL CHECK(max_cost_usd>0 AND max_cost_usd<=2),
 actual_cost_usd numeric(12,6) CHECK(actual_cost_usd>=0 AND actual_cost_usd<=20),
 outcome text NOT NULL DEFAULT 'reserved' CHECK(outcome IN ('reserved','uncertain','completed','failed')),
 reserved_at timestamptz NOT NULL DEFAULT now(),
 settled_at timestamptz,
 CHECK((outcome IN ('reserved','uncertain') AND actual_cost_usd IS NULL AND settled_at IS NULL)
       OR (outcome IN ('completed','failed') AND actual_cost_usd IS NOT NULL AND settled_at IS NOT NULL))
);
CREATE INDEX daily_api_calls_billing_day_v1 ON general_content.daily_api_calls_v1(billing_day);

ALTER TABLE general_content.daily_automation_policy_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_content.daily_automation_policy_v1 FORCE ROW LEVEL SECURITY;
ALTER TABLE general_content.daily_runs_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_content.daily_runs_v1 FORCE ROW LEVEL SECURITY;
ALTER TABLE general_content.daily_accepted_questions_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_content.daily_accepted_questions_v1 FORCE ROW LEVEL SECURITY;
ALTER TABLE general_content.machine_approvals_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_content.machine_approvals_v1 FORCE ROW LEVEL SECURITY;
ALTER TABLE general_content.daily_attempts_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_content.daily_attempts_v1 FORCE ROW LEVEL SECURITY;
ALTER TABLE general_content.daily_api_calls_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_content.daily_api_calls_v1 FORCE ROW LEVEL SECURITY;
REVOKE ALL ON general_content.daily_automation_policy_v1,general_content.daily_runs_v1,
 general_content.daily_accepted_questions_v1,general_content.machine_approvals_v1,
 general_content.daily_attempts_v1,general_content.daily_api_calls_v1
 FROM PUBLIC,anon,authenticated,service_role;
COMMIT;