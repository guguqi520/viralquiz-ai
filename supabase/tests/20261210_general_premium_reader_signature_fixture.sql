-- Disposable database only. Verify the actual versioned Premium RPC definitions.
-- Never calls the customer Stripe account or production Supabase.
\set ON_ERROR_STOP on
BEGIN;
DO $roles$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN;END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN;END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN;END IF;
END $roles$;

CREATE SCHEMA general_content;
CREATE SCHEMA general_billing;
CREATE TABLE general_content.release_control(singleton boolean PRIMARY KEY,enabled boolean NOT NULL);
CREATE TABLE general_billing.release_control(singleton boolean PRIMARY KEY,enabled boolean NOT NULL);
INSERT INTO general_content.release_control VALUES(true,false);
INSERT INTO general_billing.release_control VALUES(true,false);
CREATE TABLE general_content.questions(
 question_id text PRIMARY KEY,
 question_en text NOT NULL,
 question_zh text NOT NULL,
 options_en jsonb NOT NULL,options_zh jsonb NOT NULL,
 correct_index smallint NOT NULL,
 explanation_en text,explanation_zh text,
 hints_en jsonb,hints_zh jsonb,
 audience text NOT NULL,editorial_status text NOT NULL,
 is_published boolean NOT NULL DEFAULT false,
 reviewed_at timestamptz,published_at timestamptz
);
CREATE TABLE general_content.editorial_signoffs(
 question_id text PRIMARY KEY,
 question_snapshot_sha256 text NOT NULL,
 reviewer_auth_user_id uuid,
 approval_source text,
 fact_check text,translation_check text,answer_check text,
 source_check text,play_value_check text
);
CREATE TABLE general_billing.fixture_grants(user_id uuid PRIMARY KEY);
-- The disposable fixture uses md5 solely to make tampering observable;
-- production uses the installed SHA-256 of every substantive field.
CREATE FUNCTION general_content.question_content_sha256_v1(q general_content.questions)
RETURNS text LANGUAGE sql IMMUTABLE STRICT AS
$digest$ SELECT md5(q.question_en||':'||q.correct_index::text) $digest$;
CREATE FUNCTION general_billing.live_general_entitlement_check_v1(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE AS
$ent$
 SELECT EXISTS(SELECT 1 FROM general_billing.fixture_grants WHERE user_id=p_user_id)
 AND (SELECT enabled FROM general_content.release_control WHERE singleton)
 AND (SELECT enabled FROM general_billing.release_control WHERE singleton)
$ent$;

\ir ../migrations/20261210_general_premium_reader_current_signature.sql

INSERT INTO general_billing.fixture_grants VALUES ('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa');
INSERT INTO general_content.questions VALUES(
 'gq-fixture-signed-00001',
 'Which choice is justified by the evidence?',
 '根据证据哪个选项正确？',
 '["First","Second","Third","Fourth"]'::jsonb,
 '["甲","乙","丙","丁"]'::jsonb,
 2,'Third is correct.','第三项正确。',
 '["Hint one"]'::jsonb,'["提示一"]'::jsonb,
 'general','approved',false,now(),NULL
);
INSERT INTO general_content.editorial_signoffs
SELECT q.question_id,general_content.question_content_sha256_v1(q),
 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb','authenticated_editor',
 'PASS','PASS','PASS','PASS','PASS'
FROM general_content.questions q;

DO $tests$
DECLARE
 v uuid := 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
 result jsonb;
BEGIN
 result:=public.vq_general_premium_question_read_v1(v,'gq-fixture-signed-00001');
 IF result->>'reason' IS DISTINCT FROM 'entitlement_not_available'
 THEN RAISE EXCEPTION 'Closed release must deny question';END IF;
 result:=public.vq_general_premium_answer_check_v1(v,'gq-fixture-signed-00001',2);
 IF result->>'reason' IS DISTINCT FROM 'entitlement_not_available'
 THEN RAISE EXCEPTION 'Closed release must deny answer';END IF;

 UPDATE general_content.release_control SET enabled=true WHERE singleton;
 UPDATE general_billing.release_control SET enabled=true WHERE singleton;
 result:=public.vq_general_premium_question_read_v1(v,'gq-fixture-signed-00001');
 IF result->>'reason' IS DISTINCT FROM 'content_not_available'
 THEN RAISE EXCEPTION 'Unpublished content was accessible';END IF;

 UPDATE general_content.questions
 SET is_published=true,published_at=now() WHERE question_id='gq-fixture-signed-00001';
 result:=public.vq_general_premium_question_read_v1(v,'gq-fixture-signed-00001');
 IF result->>'ok' IS DISTINCT FROM 'true'
   OR result->'question'->>'question_en' IS DISTINCT FROM 'Which choice is justified by the evidence?'
   OR result->'question' ? 'correct_index'
 THEN RAISE EXCEPTION 'Signed question read or projection failed';END IF;
 result:=public.vq_general_premium_answer_check_v1(v,'gq-fixture-signed-00001',2);
 IF result->>'ok' IS DISTINCT FROM 'true' OR result->>'is_correct' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Signed answer check failed';END IF;

 UPDATE general_content.questions
 SET question_en='Changed after editorial approval' WHERE question_id='gq-fixture-signed-00001';
 result:=public.vq_general_premium_question_read_v1(v,'gq-fixture-signed-00001');
 IF result->>'reason' IS DISTINCT FROM 'content_not_available'
 THEN RAISE EXCEPTION 'Tampered question was readable';END IF;
 result:=public.vq_general_premium_answer_check_v1(v,'gq-fixture-signed-00001',2);
 IF result->>'reason' IS DISTINCT FROM 'content_not_available'
 THEN RAISE EXCEPTION 'Tampered answer was readable';END IF;

 UPDATE general_content.questions SET question_en='Which choice is justified by the evidence?'
 WHERE question_id='gq-fixture-signed-00001';
 UPDATE general_content.editorial_signoffs SET source_check='FAIL';
 result:=public.vq_general_premium_question_read_v1(v,'gq-fixture-signed-00001');
 IF result->>'reason' IS DISTINCT FROM 'content_not_available'
 THEN RAISE EXCEPTION 'Failed editorial check bypassed';END IF;
 result:=public.vq_general_premium_answer_check_v1(v,'gq-fixture-signed-00001',2);
 IF result->>'reason' IS DISTINCT FROM 'content_not_available'
 THEN RAISE EXCEPTION 'Failed answer review bypassed';END IF;

 result:=public.vq_general_premium_question_read_v1('cccccccc-cccc-4ccc-cccc-cccccccccccc','gq-fixture-signed-00001');
 IF result->>'reason' IS DISTINCT FROM 'entitlement_not_available'
 THEN RAISE EXCEPTION 'Unowned user read content';END IF;

 IF pg_catalog.has_function_privilege('anon','public.vq_general_premium_question_read_v1(uuid,text)','EXECUTE')
    OR pg_catalog.has_function_privilege('authenticated','public.vq_general_premium_answer_check_v1(uuid,text,integer)','EXECUTE')
    OR NOT pg_catalog.has_function_privilege('service_role','public.vq_general_premium_question_read_v1(uuid,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Privilege regression';END IF;
 RAISE NOTICE 'PASS: signed reader/answer, no published bypass, tamper denial, failed review, closed entitlement';
END $tests$;
ROLLBACK;
