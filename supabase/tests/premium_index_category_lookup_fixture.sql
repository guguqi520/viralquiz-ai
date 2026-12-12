-- Offline, disposable PostgreSQL-only test.
-- No production DB, no Stripe keys, no member data and no launch toggles.
\set ON_ERROR_STOP on
DO $roles$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
  CREATE ROLE anon NOLOGIN;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
  CREATE ROLE authenticated NOLOGIN;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
  CREATE ROLE service_role NOLOGIN;
 END IF;
END
$roles$;
CREATE SCHEMA general_content;
CREATE SCHEMA general_billing;
CREATE SCHEMA auth;
CREATE SCHEMA premium_learning;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$fixture$ SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid $fixture$;
CREATE TABLE general_content.daily_accepted_questions_v1(question_id text PRIMARY KEY,category text);
CREATE TABLE premium_learning.unit_questions(question_id text PRIMARY KEY);
CREATE TABLE premium_learning.practice_reviews(question_id text PRIMARY KEY);
CREATE TABLE general_content.release_control (
  singleton boolean PRIMARY KEY, enabled boolean NOT NULL
);
INSERT INTO general_content.release_control VALUES (true,false);
CREATE TABLE general_content.questions (
  question_id text PRIMARY KEY,
  question_en text NOT NULL,
  question_zh text NOT NULL,
  audience text NOT NULL,
  editorial_status text NOT NULL,
  is_published boolean NOT NULL DEFAULT false,
  reviewed_at timestamptz,
  published_at timestamptz
);
CREATE TABLE general_content.editorial_signoffs (
  question_id text PRIMARY KEY,
  question_snapshot_sha256 text NOT NULL
);
CREATE TABLE general_content.editorial_candidates (
  batch_id text,
  ordinal smallint,
  audience text NOT NULL,
  question_data jsonb NOT NULL
);
-- Fixture-only digest: matches each unchanged signed stem. The production
-- implementation hashes every substantive signed field, not only the stem.
CREATE FUNCTION general_content.question_content_sha256_v1(
  q general_content.questions
) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS
$fixture_hash$ SELECT q.question_en $fixture_hash$;
CREATE TABLE general_billing.fixture_entitlements (
  user_id uuid PRIMARY KEY
);
CREATE FUNCTION general_billing.live_general_entitlement_check_v1(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE AS
$fixture_right$ SELECT EXISTS (
  SELECT 1 FROM general_billing.fixture_entitlements f
  WHERE f.user_id=p_user_id
) $fixture_right$;

CREATE FUNCTION general_content.is_current_review_approved_v1(q general_content.questions)
RETURNS boolean LANGUAGE sql STABLE STRICT AS $fixture$
 SELECT EXISTS(SELECT 1 FROM general_content.editorial_signoffs s WHERE s.question_id=q.question_id
 AND s.question_snapshot_sha256=general_content.question_content_sha256_v1(q))
$fixture$;
-- Use the exact before definition so the live drift guard is exercised.
\ir fixtures/premium_index_before_category_lookup.sql
REVOKE ALL ON FUNCTION public.vq_general_premium_question_index_v1(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_general_premium_question_index_v1(uuid,integer) TO service_role;
CREATE TEMP TABLE fixture_security_before AS
 SELECT proowner,proacl,prosecdef,proconfig,provolatile,proparallel FROM pg_proc
 WHERE oid='public.vq_general_premium_question_index_v1(uuid,integer)'::regprocedure;
-- Use the exact CLI-generated migration.
\ir ../migrations/20261212141349_premium_index_category_lookup_v1.sql
BEGIN;

INSERT INTO general_billing.fixture_entitlements
 VALUES ('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa');
INSERT INTO general_content.questions
 (question_id,question_en,question_zh,audience,editorial_status,reviewed_at)
SELECT
 format('gq-fixture-%s-%s',cat.category,n),
 format('For %s puzzle variant %s, choose the correct answer',cat.category,n),
 format('测试 %s 题目 %s',cat.category,n),
 'general','approved',now()
FROM unnest(ARRAY['logic','spatial','pattern','probability','strategy'])
 WITH ORDINALITY AS cat(category,ordinality)
CROSS JOIN generate_series(1,8) AS n;
INSERT INTO general_content.editorial_candidates
 (batch_id,ordinal,audience,question_data)
SELECT 'fixture',row_number() OVER (ORDER BY q.question_id),
 'general',jsonb_build_object(
  'category',split_part(q.question_id,'-',3),
  'question',jsonb_build_array(q.question_en,q.question_zh)
 )
FROM general_content.questions q;
INSERT INTO general_content.editorial_signoffs
 SELECT q.question_id,q.question_en FROM general_content.questions q;

DO $tests$
DECLARE
  result jsonb;
  cats int;
  templates int;
BEGIN
  -- Content release control itself denies when still closed.
  result:=public.vq_general_premium_question_index_v1(
    'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',5);
  IF result->>'reason' IS DISTINCT FROM 'content_not_available' THEN
    RAISE EXCEPTION 'Closed content gate must deny: %',result;
  END IF;

  UPDATE general_content.release_control SET enabled=true WHERE singleton=true;
  -- The release gate is open in this disposable fixture, but no item is published.
  result:=public.vq_general_premium_question_index_v1(
    'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',5);
  IF result->>'ok' IS DISTINCT FROM 'true' OR (result->>'count')::int<>0 THEN
    RAISE EXCEPTION 'Unpublished questions must stay private: %',result;
  END IF;

  UPDATE general_content.questions
    SET is_published=true,published_at=now();
  result:=public.vq_general_premium_question_index_v1(
    'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',5);
  IF result->>'ok' IS DISTINCT FROM 'true' OR (result->>'count')::int<>5 THEN
    RAISE EXCEPTION 'Expected a complete signed round: %',result;
  END IF;
  SELECT count(DISTINCT split_part(q.question_id,'-',3)),
         count(DISTINCT regexp_replace(lower(q.question_en),
           '[[:digit:]]+([.][[:digit:]]+)?','<n>','g'))
  INTO cats,templates
  FROM jsonb_array_elements_text(result->'question_ids') id
  JOIN general_content.questions q ON q.question_id=id.value;
  IF cats<>5 OR templates<>5 THEN
    RAISE EXCEPTION 'Five categories/templates required, got %/%',cats,templates;
  END IF;

  -- Signed snapshots protect against content changes without re-approval.
  UPDATE general_content.editorial_signoffs s SET question_snapshot_sha256='tampered'
  WHERE s.question_id IN (
    SELECT q.question_id FROM general_content.questions q
    WHERE split_part(q.question_id,'-',3)='spatial'
  );
  result:=public.vq_general_premium_question_index_v1(
    'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',5);
  SELECT count(DISTINCT split_part(q.question_id,'-',3)) INTO cats
  FROM jsonb_array_elements_text(result->'question_ids') id
  JOIN general_content.questions q ON q.question_id=id.value;
  IF (result->>'count')::int<>5 OR cats<>4 THEN
    RAISE EXCEPTION 'Tampered signatures not excluded with fallback: %',result;
  END IF;

  -- Entitlement is server-side; content publication alone cannot unlock.
  DELETE FROM general_billing.fixture_entitlements;
  result:=public.vq_general_premium_question_index_v1(
    'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',5);
  IF result->>'reason' IS DISTINCT FROM 'entitlement_not_available' THEN
    RAISE EXCEPTION 'Unentitled user must be denied: %',result;
  END IF;
  result:=public.vq_general_premium_question_index_v1(
    'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',11);
  IF result->>'reason' IS DISTINCT FROM 'invalid_request' THEN
    RAISE EXCEPTION 'Invalid request must fail closed: %',result;
  END IF;
  IF pg_catalog.has_function_privilege('anon',
       'public.vq_general_premium_question_index_v1(uuid,integer)','EXECUTE')
     OR pg_catalog.has_function_privilege('authenticated',
       'public.vq_general_premium_question_index_v1(uuid,integer)','EXECUTE')
     OR NOT pg_catalog.has_function_privilege('service_role',
       'public.vq_general_premium_question_index_v1(uuid,integer)','EXECUTE')
  THEN
    RAISE EXCEPTION 'Premium index RPC privilege regression';
  END IF;
  RAISE NOTICE 'PASS: category diversity, signed snapshots, closed gate, entitlement, permissions';
END
$tests$;

-- Artificial boundary cases only; no production question text is copied.
UPDATE general_content.editorial_signoffs s SET question_snapshot_sha256=q.question_en
 FROM general_content.questions q WHERE q.question_id=s.question_id;
INSERT INTO general_content.questions
 SELECT 'gq-edge-'||name,en,zh,'general','approved',true,now(),now()
 FROM (VALUES
 ('duplicates','Duplicate stem 12','重复题干12'),('blank','Blank stem 24','空白题干24'),
 ('absent','Absent stem 36','缺失题干36'),('daily','Daily stem 48','每日题干48'),
 ('daily-empty','Empty daily 60','空每日60'),('daily-null','Null daily 72','空值每日72'),
 ('null-pair','Null pair 84','空配对84'),('template','  Mixed 12.5 stem 8  ','模板题干')
 ) q(name,en,zh);
INSERT INTO general_content.editorial_signoffs
 SELECT question_id,question_en FROM general_content.questions WHERE question_id LIKE 'gq-edge-%';
INSERT INTO general_content.editorial_candidates(audience,question_data)
 SELECT c.audience,jsonb_build_object('category',c.category,'question',jsonb_build_array(q.question_en,q.question_zh))
 FROM (VALUES
 ('duplicates',' zeta ','general'),('duplicates','alpha','general'),('duplicates','   ','general'),
 ('duplicates',NULL,'general'),('duplicates','000-other-audience','other'),
 ('blank',NULL,'general'),('blank','','general'),('blank','   ','general'),
 ('daily','alpha','general'),('daily-empty','alpha','general'),('daily-null','alpha','general')
 ) c(name,category,audience) JOIN general_content.questions q ON q.question_id='gq-edge-'||c.name;
INSERT INTO general_content.editorial_candidates(audience,question_data) VALUES
 ('general','{"category":"000-wrong-zh","question":["Duplicate stem 12","不同中文"]}'),
 ('general','{"category":"000-wrong-en","question":["Different English","重复题干12"]}'),
 ('general','{"category":"000-null-en","question":[null,"重复题干12"]}'),
 ('general','{"category":"000-null-zh","question":["Duplicate stem 12",null]}'),
 ('general','{"category":"000-null-en","question":[null,"空配对84"]}'),
 ('general','{"category":"000-null-zh","question":["Null pair 84",null]}');
INSERT INTO general_content.daily_accepted_questions_v1 VALUES
 ('gq-edge-daily','daily-priority'),('gq-edge-daily-empty',''),('gq-edge-daily-null',NULL);

-- Execute the eligibility SQL extracted from the installed migration before
-- randomness, rather than reimplementing its category aggregation in the test.
DO $extract$
DECLARE definition text; selection text;
BEGIN
 definition:=pg_get_functiondef('public.vq_general_premium_question_index_v1(uuid,integer)'::regprocedure);
 selection:=split_part(split_part(definition,' WITH candidate_categories AS MATERIALIZED (',2),' ), ranked AS (',1);
 IF selection='' THEN RAISE EXCEPTION 'Actual eligibility query was not found'; END IF;
 EXECUTE 'CREATE TEMP VIEW fixture_actual_categories AS WITH candidate_categories AS MATERIALIZED ('||selection||
  ' ) SELECT question_id,category_key,template_key FROM eligible';
END $extract$;

DO $boundaries$
DECLARE mismatches integer;
BEGIN
 SELECT count(*) INTO mismatches FROM (VALUES
  ('gq-edge-duplicates','alpha'),('gq-edge-blank','uncategorized'),('gq-edge-absent','uncategorized'),
  ('gq-edge-daily','daily-priority'),('gq-edge-daily-empty',''),('gq-edge-daily-null','alpha'),
  ('gq-edge-null-pair','uncategorized'),('gq-edge-template','uncategorized')
 ) expected(id,category) FULL JOIN (SELECT * FROM fixture_actual_categories WHERE question_id LIKE 'gq-edge-%') actual
 ON actual.question_id=expected.id
 WHERE actual.category_key IS DISTINCT FROM expected.category OR actual.question_id IS NULL OR expected.id IS NULL;
 IF mismatches<>0 THEN RAISE EXCEPTION 'Category boundary mismatch: %',mismatches; END IF;
 IF (SELECT template_key FROM fixture_actual_categories WHERE question_id='gq-edge-template')
  IS DISTINCT FROM 'mixed <n> stem <n>' THEN RAISE EXCEPTION 'Template normalization changed'; END IF;
 INSERT INTO premium_learning.unit_questions VALUES('gq-fixture-logic-1');
 INSERT INTO premium_learning.practice_reviews VALUES('gq-fixture-spatial-1');
 IF EXISTS(SELECT 1 FROM fixture_actual_categories WHERE question_id IN ('gq-fixture-logic-1','gq-fixture-spatial-1'))
 THEN RAISE EXCEPTION 'Training/practice content entered Premium pool'; END IF;
 IF EXISTS(
  SELECT proowner,proacl,prosecdef,proconfig,provolatile,proparallel FROM pg_proc
  WHERE oid='public.vq_general_premium_question_index_v1(uuid,integer)'::regprocedure
  EXCEPT SELECT * FROM fixture_security_before
 ) THEN RAISE EXCEPTION 'Function security attributes changed'; END IF;
 IF public.vq_general_premium_question_index_v1(NULL,5)->>'reason' IS DISTINCT FROM 'invalid_request'
 OR public.vq_general_premium_question_index_v1('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',NULL)->>'reason' IS DISTINCT FROM 'invalid_request'
 OR public.vq_general_premium_question_index_v1('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',0)->>'reason' IS DISTINCT FROM 'invalid_request'
 THEN RAISE EXCEPTION 'Invalid argument boundary changed'; END IF;
 PERFORM set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',true);
 IF public.vq_general_premium_question_index_v1('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',5)->>'reason' IS DISTINCT FROM 'server_only'
 THEN RAISE EXCEPTION 'Server-only guard changed'; END IF;
 PERFORM set_config('request.jwt.claim.sub','',true);
 RAISE NOTICE 'PASS: bilingual equality, duplicates/min, NULL/empty category, daily precedence, template normalization, pool exclusions, owner/ACL/security/search_path and server-only guard';
END $boundaries$;
ROLLBACK;

