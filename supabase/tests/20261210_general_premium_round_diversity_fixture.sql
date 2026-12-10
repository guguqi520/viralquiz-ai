-- Offline, disposable PostgreSQL-only test.
-- No production DB, no Stripe keys, no member data and no launch toggles.
\set ON_ERROR_STOP on
BEGIN;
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

-- Use the exact versioned SQL that will be applied to the real project.
\ir ../migrations/20261210_general_premium_round_diversity.sql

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
ROLLBACK;
