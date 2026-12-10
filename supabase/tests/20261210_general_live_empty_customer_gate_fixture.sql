\set ON_ERROR_STOP on
-- Disposable PostgreSQL only. No Stripe/network/real customer.
BEGIN;
DO $roles$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
END $roles$;
CREATE SCHEMA general_content;
CREATE SCHEMA general_billing;
CREATE TABLE general_content.release_control(singleton boolean PRIMARY KEY,enabled boolean NOT NULL,updated_at timestamptz,CONSTRAINT release_control_enabled_check CHECK(enabled=false));
CREATE TABLE general_billing.release_control(singleton boolean PRIMARY KEY,enabled boolean NOT NULL,updated_at timestamptz,CONSTRAINT release_control_enabled_check CHECK(enabled=false));
INSERT INTO general_content.release_control VALUES(true,false,now());
INSERT INTO general_billing.release_control VALUES(true,false,now());
CREATE TABLE general_billing.plan_catalog(plan_id text,enabled boolean);
INSERT INTO general_billing.plan_catalog VALUES('general_pass_3d',false),('general_premium_monthly',false),('general_premium_annual',false);
CREATE TABLE general_billing.live_checkout_reservations(id text);
CREATE TABLE general_billing.live_customer_bindings(id text);
CREATE TABLE general_billing.live_membership_periods(id text);
CREATE TABLE general_billing.live_webhook_receipts(id text);
CREATE TABLE general_billing.live_fulfillment_attestations(id text);
CREATE TABLE general_content.questions(
 question_id text PRIMARY KEY,audience text,question_en text,
 editorial_status text,is_published boolean,published_at timestamptz,reviewed_at timestamptz
);
CREATE TABLE general_content.editorial_signoffs(
 question_id text PRIMARY KEY,question_snapshot_sha256 text,
 reviewer_auth_user_id uuid,approved_at timestamptz,approval_source text,
 fact_check text,translation_check text,answer_check text,source_check text,play_value_check text
);
CREATE TABLE general_content.editorial_review_queue_v1(
 question_id text PRIMARY KEY,current_snapshot_sha256 text,
 independent_answer_verified boolean,editorial_duplicate_warning boolean
);
CREATE TABLE general_content.premium_release_staging_v1(
 question_id text PRIMARY KEY,snapshot_sha256 text,reviewer_auth_user_id uuid,signed_at timestamptz
);
CREATE FUNCTION general_content.question_content_sha256_v1(q general_content.questions)
RETURNS text LANGUAGE sql IMMUTABLE STRICT AS
$digest$ SELECT md5(q.question_en) $digest$;
CREATE FUNCTION public.vq_general_premium_question_index_v1(uuid,integer) RETURNS jsonb
LANGUAGE sql AS $f$ SELECT '{}'::jsonb $f$;
CREATE FUNCTION public.vq_general_premium_question_read_v1(uuid,text) RETURNS jsonb
LANGUAGE sql AS $f$ SELECT '{}'::jsonb $f$;
CREATE FUNCTION public.vq_general_premium_answer_check_v1(uuid,text,integer) RETURNS jsonb
LANGUAGE sql AS $f$ SELECT '{}'::jsonb $f$;
REVOKE ALL ON FUNCTION public.vq_general_premium_question_index_v1(uuid,integer),
  public.vq_general_premium_question_read_v1(uuid,text),
  public.vq_general_premium_answer_check_v1(uuid,text,integer) FROM PUBLIC,anon,authenticated;
INSERT INTO general_content.questions
SELECT 'gq-fixture-'||lpad(n::text,5,'0'),'general','Question '||n,
 'approved',true,now(),now() FROM generate_series(1,1000) n;
INSERT INTO general_content.questions VALUES
('gq-fixture-unapproved','general','Unapproved','pending_review',false,NULL,NULL);
INSERT INTO general_content.editorial_signoffs
SELECT question_id,general_content.question_content_sha256_v1(q),
 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'::uuid,reviewed_at,
 'authenticated_editor','PASS','PASS','PASS','PASS','PASS'
FROM general_content.questions q WHERE editorial_status='approved';
INSERT INTO general_content.editorial_review_queue_v1
SELECT question_id,general_content.question_content_sha256_v1(q),true,false
FROM general_content.questions q WHERE editorial_status='approved';
INSERT INTO general_content.premium_release_staging_v1
SELECT question_id,general_content.question_content_sha256_v1(q),
 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'::uuid,reviewed_at
FROM general_content.questions q WHERE editorial_status='approved';

\ir ../migrations/20261210_general_live_owner_gate_constraint_cutover_v2.sql
DO $verify$
BEGIN
 IF (SELECT enabled FROM general_content.release_control WHERE singleton) IS DISTINCT FROM true
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton) IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'Shared gate toggles did not commit';END IF;
 IF (SELECT count(*) FROM general_billing.plan_catalog WHERE enabled)<>0
 OR (SELECT count(*) FROM general_billing.live_membership_periods)<>0
 THEN RAISE EXCEPTION 'Unexpected saleable plan or paid member';END IF;
 IF EXISTS(SELECT 1 FROM pg_catalog.pg_constraint
   WHERE conname='release_control_enabled_check'
   AND conrelid IN ('general_content.release_control'::regclass,'general_billing.release_control'::regclass))
 THEN RAISE EXCEPTION 'Hard-locked release check not converted';END IF;
 IF (SELECT count(*) FROM general_content.questions WHERE is_published=true)<>1000
 THEN RAISE EXCEPTION 'Unapproved question exposed';END IF;
 RAISE NOTICE 'PASS: 1000 verified prepared questions, release checks staged, 0 paid members and 0 plans sellable';
END $verify$;
ROLLBACK;
