\set ON_ERROR_STOP on
-- Disposable PostgreSQL only: verifies exact one-time pilot plan and no sales.
BEGIN;
DO $roles$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN;END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN;END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN;END IF;
END $roles$;
CREATE SCHEMA general_content;
CREATE SCHEMA general_billing;
CREATE TABLE general_content.release_control(singleton boolean PRIMARY KEY,enabled boolean);
CREATE TABLE general_billing.release_control(singleton boolean PRIMARY KEY,enabled boolean);
INSERT INTO general_content.release_control VALUES(true,true);
INSERT INTO general_billing.release_control VALUES(true,true);
CREATE TABLE general_billing.plan_catalog(
 plan_id text PRIMARY KEY,currency text,amount_minor integer,billing_kind text,
 enabled boolean,grants_adult_access boolean,
 CONSTRAINT plan_catalog_enabled_check CHECK (enabled=false)
);
INSERT INTO general_billing.plan_catalog VALUES
 ('general_pass_3d','AUD',299,'one_time',false,false),
 ('general_premium_monthly','AUD',999,'recurring',false,false),
 ('general_premium_annual','AUD',7999,'recurring',false,false);
CREATE TABLE general_billing.live_checkout_reservations(id text);
CREATE TABLE general_billing.live_customer_bindings(id text);
CREATE TABLE general_billing.live_membership_periods(id text);
CREATE TABLE general_billing.live_webhook_receipts(id text);
CREATE TABLE general_billing.live_fulfillment_attestations(id text);
CREATE TABLE general_content.questions(
 question_id text PRIMARY KEY,audience text,question_en text,
 editorial_status text,is_published boolean,published_at timestamptz
);
CREATE TABLE general_content.editorial_signoffs(
 question_id text PRIMARY KEY,question_snapshot_sha256 text,
 approval_source text,fact_check text,translation_check text,
 answer_check text,source_check text,play_value_check text
);
CREATE TABLE general_content.premium_release_staging_v1(
 question_id text PRIMARY KEY,snapshot_sha256 text
);
CREATE FUNCTION general_content.question_content_sha256_v1(q general_content.questions)
RETURNS text LANGUAGE sql IMMUTABLE STRICT AS
$digest$ SELECT md5(q.question_en) $digest$;
INSERT INTO general_content.questions SELECT
 'gq-fixture-'||lpad(i::text,5,'0'),'general','Reasoned question '||i,
 'approved',true,now()
FROM generate_series(1,1000) i;
INSERT INTO general_content.questions VALUES
 ('gq-fixture-pending','general','Needs review','pending_review',false,NULL);
INSERT INTO general_content.editorial_signoffs
SELECT q.question_id,general_content.question_content_sha256_v1(q),
 'authenticated_editor','PASS','PASS','PASS','PASS','PASS'
FROM general_content.questions q WHERE editorial_status='approved';
INSERT INTO general_content.premium_release_staging_v1
SELECT q.question_id,general_content.question_content_sha256_v1(q)
FROM general_content.questions q WHERE editorial_status='approved';

\ir ../migrations/20261210_general_live_first_money_3day_only_catalog.sql
DO $verify$
DECLARE enabled_count int; other_count int;
BEGIN
 SELECT count(*) INTO enabled_count FROM general_billing.plan_catalog WHERE enabled=true;
 SELECT count(*) INTO other_count FROM general_billing.plan_catalog
 WHERE enabled=true AND plan_id<>'general_pass_3d';
 IF enabled_count<>1 OR other_count<>0 THEN
  RAISE EXCEPTION 'Incorrect canary activation';
 END IF;
 IF (SELECT count(*) FROM pg_catalog.pg_constraint
     WHERE conname='plan_catalog_canary_only_enabled_check'
       AND conrelid='general_billing.plan_catalog'::regclass)<>1
 THEN RAISE EXCEPTION 'New canary-only check not installed';END IF;
 IF (SELECT count(*) FROM pg_catalog.pg_constraint
     WHERE conname='plan_catalog_enabled_check'
       AND conrelid='general_billing.plan_catalog'::regclass)<>0
 THEN RAISE EXCEPTION 'Old enabled false check still active';END IF;
 IF (SELECT count(*) FROM general_billing.live_membership_periods)<>0
 THEN RAISE EXCEPTION 'Mock membership unexpectedly created';END IF;
 RAISE NOTICE 'PASS: only private A$2.99 one-time pilot enabled, no recurring plan or paid customer';
END $verify$;
ROLLBACK;
