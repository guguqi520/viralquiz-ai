\set ON_ERROR_STOP on
-- All operations occur in a disposable PostgreSQL database only.
BEGIN;
CREATE SCHEMA general_content;
CREATE SCHEMA general_billing;
CREATE TABLE general_content.release_control(singleton boolean PRIMARY KEY,enabled boolean NOT NULL);
CREATE TABLE general_billing.release_control(singleton boolean PRIMARY KEY,enabled boolean NOT NULL);
INSERT INTO general_content.release_control VALUES(true,false);
INSERT INTO general_billing.release_control VALUES(true,false);
CREATE TABLE general_content.questions(
 question_id text PRIMARY KEY,audience text,question_en text,
 editorial_status text,is_published boolean,reviewed_at timestamptz,published_at timestamptz
);
CREATE TABLE general_content.editorial_signoffs(
 question_id text PRIMARY KEY,question_snapshot_sha256 text,reviewer_auth_user_id uuid,
 approved_at timestamptz,approval_source text,fact_check text,translation_check text,
 answer_check text,source_check text,play_value_check text
);
CREATE TABLE general_content.editorial_review_queue_v1(
 question_id text PRIMARY KEY,current_snapshot_sha256 text,
 independent_answer_verified boolean,editorial_duplicate_warning boolean
);
CREATE TABLE general_content.premium_release_staging_v1(
 batch_key text,question_id text PRIMARY KEY,reviewer_auth_user_id uuid,
 signed_at timestamptz,snapshot_sha256 text,stage_state text
);
CREATE FUNCTION general_content.question_content_sha256_v1(q general_content.questions)
RETURNS text LANGUAGE sql IMMUTABLE STRICT
AS $digest$ SELECT md5(q.question_en) $digest$;
CREATE FUNCTION general_content.assert_signed_fixture() RETURNS trigger
LANGUAGE plpgsql AS $trigger$
BEGIN
 IF NEW.is_published IS TRUE AND NOT EXISTS(
  SELECT 1 FROM general_content.editorial_signoffs s WHERE s.question_id=NEW.question_id
   AND s.question_snapshot_sha256=general_content.question_content_sha256_v1(NEW)
   AND s.approved_at=NEW.reviewed_at)
 THEN RAISE EXCEPTION 'Not editor-signed';END IF;
 RETURN NEW;
END $trigger$;
CREATE TRIGGER trg_signed BEFORE UPDATE OF is_published,question_en
ON general_content.questions FOR EACH ROW
EXECUTE FUNCTION general_content.assert_signed_fixture();
INSERT INTO general_content.questions
SELECT 'gq-fixture-'||lpad(g::text,5,'0'),
 'general','Reasoned question #'||g,'approved',false,now(),NULL
FROM generate_series(1,1000) g;
INSERT INTO general_content.questions VALUES
('gq-fixture-pending','general','Unreviewed question','pending_review',false,NULL,NULL);
INSERT INTO general_content.editorial_signoffs
SELECT q.question_id,general_content.question_content_sha256_v1(q),
 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'::uuid,q.reviewed_at,'authenticated_editor',
 'PASS','PASS','PASS','PASS','PASS'
FROM general_content.questions q WHERE q.editorial_status='approved';
INSERT INTO general_content.editorial_review_queue_v1
SELECT q.question_id,general_content.question_content_sha256_v1(q),true,false
FROM general_content.questions q WHERE q.editorial_status='approved';
INSERT INTO general_content.premium_release_staging_v1
SELECT 'fixture-batch',q.question_id,'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'::uuid,
 q.reviewed_at,general_content.question_content_sha256_v1(q),
 'private_pending_live_verification'
FROM general_content.questions q WHERE q.editorial_status='approved';
\ir ../migrations/20261210_general_live_private_signed_content_prepare.sql
DO $assert$
DECLARE published integer; signed integer;
BEGIN
 SELECT count(*) INTO published FROM general_content.questions WHERE is_published;
 SELECT count(*) INTO signed FROM general_content.questions q
 JOIN general_content.editorial_signoffs s USING(question_id)
 WHERE q.is_published AND q.published_at IS NOT NULL
   AND s.question_snapshot_sha256=general_content.question_content_sha256_v1(q);
 IF published<>1000 OR signed<>1000 THEN
  RAISE EXCEPTION 'Wrong private preparation count (% vs %)',published,signed;
 END IF;
 IF EXISTS(SELECT 1 FROM general_content.questions
           WHERE question_id='gq-fixture-pending' AND is_published) THEN
  RAISE EXCEPTION 'Unreviewed question was published';
 END IF;
 IF (SELECT enabled FROM general_content.release_control WHERE singleton)
    OR (SELECT enabled FROM general_billing.release_control WHERE singleton) THEN
  RAISE EXCEPTION 'Public release flag was improperly enabled';
 END IF;
 RAISE NOTICE 'PASS: 1000 exact signed rows privately prepared, pending excluded, both release controls OFF';
END $assert$;
ROLLBACK;
