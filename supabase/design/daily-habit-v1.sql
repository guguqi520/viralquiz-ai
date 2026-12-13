-- DESIGN CANDIDATE ONLY. Not a migration, installation script or working API.
-- Intentionally ends in ROLLBACK. No existing schema, entitlement, billing,
-- publication, analytics or reminder setting is changed.
-- A future migration must be CLI-created after the gateway, importer and actual
-- PostgreSQL ownership/concurrency fixtures have been reviewed together.
-- Dependencies at that future point: auth.users and extensions.digest.
BEGIN;

CREATE SCHEMA daily_habit;
REVOKE ALL ON SCHEMA daily_habit FROM PUBLIC,anon,authenticated,service_role;

-- Provenance is not approval. Importing a public asset must not enable a pool.
CREATE TABLE daily_habit.import_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 source_commit text NOT NULL CHECK(source_commit ~ '^[a-f0-9]{40}$'),
 source_kind text NOT NULL CHECK(source_kind IN ('public-localized-v1','published-free-daily-v1')),
 source_path text NOT NULL,
 source_file_sha256 text NOT NULL CHECK(source_file_sha256 ~ '^[a-f0-9]{64}$'),
 manifest_sha256 text NOT NULL UNIQUE CHECK(manifest_sha256 ~ '^[a-f0-9]{64}$'),
 publication_day date,
 release_reference text,
 imported_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 revoked_at timestamptz,
 UNIQUE(id,source_kind),
 CHECK((source_kind='public-localized-v1' AND source_path='localized-questions.js'
     AND publication_day IS NULL AND release_reference IS NULL)
   OR (source_kind='published-free-daily-v1' AND publication_day IS NOT NULL
     AND source_path ~ '^free-daily-archive/[0-9]{4}-[0-9]{2}-[0-9]{2}\.json$'
     AND release_reference IS NOT NULL AND release_reference=source_commit)),
 CHECK(revoked_at IS NULL OR revoked_at>=imported_at)
);

-- Identity is a persisted source slot, shared by every locale and revision.
-- A category/slot edit needs an explicit identity mapping, not a new identity
-- inferred from translated wording or from the current display category.
CREATE TABLE daily_habit.questions (
 canonical_id text PRIMARY KEY,
 source_kind text NOT NULL CHECK(source_kind IN ('public-localized-v1','published-free-daily-v1')),
 category text NOT NULL CHECK(category IN ('logic','math','patterns','science','words','trivia')),
 mechanism text CHECK(mechanism ~ '^[a-z][a-z0-9_-]{0,80}$'),
 variant smallint CHECK(variant BETWEEN 0 AND 9999),
 free_only boolean NOT NULL DEFAULT true CHECK(free_only),
 UNIQUE(canonical_id,source_kind),
 CHECK((source_kind='public-localized-v1' AND mechanism IS NOT NULL AND variant IS NOT NULL
     AND canonical_id='free-local-v1:'||category||':'||mechanism||':'||variant::text)
   OR (source_kind='published-free-daily-v1' AND mechanism IS NULL AND variant IS NULL
     AND canonical_id ~ '^fq-auto-[a-f0-9]{32}$'))
);

-- Append new revisions. Do not change an approved payload in place. The future
-- importer must validate the full source descriptor and all per-locale content.
CREATE TABLE daily_habit.question_revisions (
 canonical_id text NOT NULL,
 source_kind text NOT NULL,
 source_question_id text NOT NULL CHECK(source_question_id ~ '^[A-Za-z0-9_:-]{1,200}$'),
 source_sha256 text NOT NULL CHECK(source_sha256 ~ '^[a-f0-9]{64}$'),
 import_id uuid NOT NULL,
 source_payload_canonical text NOT NULL CHECK(octet_length(source_payload_canonical) BETWEEN 2 AND 32000),
 approved_sha256 text,
 approved_at timestamptz,
 review_reference text CHECK(length(review_reference) BETWEEN 1 AND 200),
 enabled boolean NOT NULL DEFAULT false,
 revoked_at timestamptz,
 PRIMARY KEY(canonical_id,source_sha256),
 FOREIGN KEY(canonical_id,source_kind) REFERENCES daily_habit.questions(canonical_id,source_kind),
 FOREIGN KEY(import_id,source_kind) REFERENCES daily_habit.import_batches(id,source_kind),
 UNIQUE(source_kind,source_question_id,source_sha256),
 CHECK(source_sha256=encode(extensions.digest(convert_to(source_payload_canonical,'UTF8'),'sha256'),'hex')),
 CHECK(coalesce(jsonb_typeof(source_payload_canonical::jsonb)='object'
   AND CASE source_kind WHEN 'public-localized-v1' THEN
     source_payload_canonical::jsonb->>'canonical_id'=canonical_id
   WHEN 'published-free-daily-v1' THEN
     source_payload_canonical::jsonb->>'tier'='free'
     AND NOT (source_payload_canonical::jsonb ? 'id')
     AND source_question_id='fq-auto-'||left(source_sha256,32)
   ELSE false END,false)),
 CHECK((approved_at IS NULL)=(approved_sha256 IS NULL)),
 CHECK((approved_at IS NULL)=(review_reference IS NULL)),
 CHECK(approved_sha256 IS NULL OR approved_sha256=source_sha256),
 CHECK(NOT enabled OR (approved_at IS NOT NULL AND revoked_at IS NULL))
);
CREATE UNIQUE INDEX habit_one_enabled_revision ON daily_habit.question_revisions(canonical_id) WHERE enabled;
CREATE UNIQUE INDEX habit_generated_source_once ON daily_habit.question_revisions(source_question_id)
 WHERE source_kind='published-free-daily-v1';
CREATE INDEX habit_revision_import ON daily_habit.question_revisions(import_id);

-- Payload JSON includes canonical_id, source_sha256, locale, prompt, options,
-- correct_index and explanation. Exact UTF-8 bytes are the hashing contract;
-- an importer must not assume JavaScript JSON and jsonb::text have identical bytes.
CREATE TABLE daily_habit.question_locales (
 canonical_id text NOT NULL,
 source_sha256 text NOT NULL,
 locale text NOT NULL CHECK(locale IN ('en','zh-CN','es','pt-BR','ja','de','fr')),
 locale_sha256 text NOT NULL CHECK(locale_sha256 ~ '^[a-f0-9]{64}$'),
 payload_canonical text NOT NULL CHECK(octet_length(payload_canonical) BETWEEN 2 AND 32000),
 reviewed_sha256 text,
 reviewed_at timestamptz,
 review_reference text CHECK(length(review_reference) BETWEEN 1 AND 200),
 enabled boolean NOT NULL DEFAULT false,
 revoked_at timestamptz,
 PRIMARY KEY(canonical_id,source_sha256,locale,locale_sha256),
 FOREIGN KEY(canonical_id,source_sha256) REFERENCES daily_habit.question_revisions(canonical_id,source_sha256),
 CHECK(locale_sha256=encode(extensions.digest(convert_to(payload_canonical,'UTF8'),'sha256'),'hex')),
 CHECK(coalesce(jsonb_typeof(payload_canonical::jsonb)='object'
   AND payload_canonical::jsonb->>'canonical_id'=canonical_id
   AND payload_canonical::jsonb->>'source_sha256'=source_sha256
   AND payload_canonical::jsonb->>'locale'=locale,false)),
 CHECK((reviewed_at IS NULL)=(reviewed_sha256 IS NULL)),
 CHECK((reviewed_at IS NULL)=(review_reference IS NULL)),
 CHECK(reviewed_sha256 IS NULL OR reviewed_sha256=locale_sha256),
 CHECK(NOT enabled OR (reviewed_at IS NOT NULL AND revoked_at IS NULL))
);
CREATE UNIQUE INDEX habit_one_enabled_locale ON daily_habit.question_locales(canonical_id,source_sha256,locale) WHERE enabled;

CREATE TABLE daily_habit.accounts (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 -- Syntactic bound only. The gateway must resolve the saved IANA identifier
 -- against the server's timezone database. Never derive a day from IP/locale.
 timezone_name text NOT NULL CHECK(timezone_name ~ '^[A-Za-z][A-Za-z0-9_+./-]{0,63}$'),
 timezone_version integer NOT NULL DEFAULT 1 CHECK(timezone_version>0),
 timezone_saved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 current_streak integer NOT NULL DEFAULT 0 CHECK(current_streak>=0),
 best_streak integer NOT NULL DEFAULT 0 CHECK(best_streak>=current_streak),
 completed_days integer NOT NULL DEFAULT 0 CHECK(completed_days>=0),
 last_completed_day date,
 state_version bigint NOT NULL DEFAULT 0 CHECK(state_version>=0),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((completed_days=0)=(last_completed_day IS NULL))
);

CREATE TABLE daily_habit.sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES daily_habit.accounts(user_id) ON DELETE CASCADE,
 request_id uuid NOT NULL,
 started_day date NOT NULL,
 -- Set only by the completion transaction, using its trusted server instant
 -- and the account's saved IANA zone. A start before midnight is not backdated.
 completed_day date,
 timezone_name text NOT NULL CHECK(timezone_name ~ '^[A-Za-z][A-Za-z0-9_+./-]{0,63}$'),
 timezone_version integer NOT NULL CHECK(timezone_version>0),
 locale text NOT NULL CHECK(locale IN ('en','zh-CN','es','pt-BR','ja','de','fr')),
 rule_version text NOT NULL CHECK(rule_version ~ '^[a-z0-9][a-z0-9._-]{0,63}$'),
 question_count smallint NOT NULL DEFAULT 5 CHECK(question_count=5),
 state text NOT NULL DEFAULT 'open' CHECK(state IN ('open','complete','expired','withdrawn')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL,
 completed_at timestamptz,
 UNIQUE(user_id,request_id),
 UNIQUE(user_id,id,locale),
 UNIQUE(user_id,id,completed_day,state),
 CHECK(expires_at>created_at),
 CHECK((state='complete')=(completed_at IS NOT NULL)),
 CHECK((state='complete')=(completed_day IS NOT NULL)),
 CHECK(completed_at IS NULL OR (completed_at>=created_at AND completed_at<=expires_at))
);
CREATE UNIQUE INDEX habit_one_open_session ON daily_habit.sessions(user_id) WHERE state='open';
CREATE INDEX habit_session_day ON daily_habit.sessions(user_id,started_day,created_at DESC);

-- Exactly five rows and their review eligibility are transaction invariants,
-- not implied by question_count=5. There is intentionally no callable writer.
CREATE TABLE daily_habit.session_items (
 user_id uuid NOT NULL,
 session_id uuid NOT NULL,
 locale text NOT NULL,
 position smallint NOT NULL CHECK(position BETWEEN 1 AND 5),
 canonical_id text NOT NULL,
 source_sha256 text NOT NULL,
 locale_sha256 text NOT NULL,
 option_order smallint[] NOT NULL,
 issued_at timestamptz,
 answer_request_id uuid,
 selected_display_index smallint CHECK(selected_display_index BETWEEN 0 AND 3),
 selected_original_index smallint CHECK(selected_original_index BETWEEN 0 AND 3),
 is_correct boolean,
 answered_at timestamptz,
 PRIMARY KEY(session_id,position),
 UNIQUE(session_id,canonical_id),
 UNIQUE(user_id,answer_request_id),
 UNIQUE(user_id,session_id,position,canonical_id),
 FOREIGN KEY(user_id,session_id,locale) REFERENCES daily_habit.sessions(user_id,id,locale) ON DELETE CASCADE,
 FOREIGN KEY(canonical_id,source_sha256,locale,locale_sha256)
   REFERENCES daily_habit.question_locales(canonical_id,source_sha256,locale,locale_sha256),
 CHECK(array_ndims(option_order)=1 AND array_lower(option_order,1)=1
   AND cardinality(option_order)=4 AND option_order @> ARRAY[0,1,2,3]::smallint[]),
 CHECK((answered_at IS NULL)=(answer_request_id IS NULL)),
 CHECK((answered_at IS NULL)=(selected_display_index IS NULL)),
 CHECK((answered_at IS NULL)=(selected_original_index IS NULL)),
 CHECK((answered_at IS NULL)=(is_correct IS NULL)),
 CHECK(answered_at IS NULL OR (issued_at IS NOT NULL AND answered_at>=issued_at)),
 CHECK(selected_display_index IS NULL OR selected_original_index=option_order[selected_display_index+1])
);
CREATE INDEX habit_item_revision ON daily_habit.session_items(canonical_id,source_sha256,locale,locale_sha256);

-- This is a conservative reservation ledger: allocated does not mean viewed.
-- Reserve all five in the same transaction as session creation. Locale and
-- content revision are intentionally absent from this primary key.
CREATE TABLE daily_habit.canonical_exposures (
 user_id uuid NOT NULL REFERENCES daily_habit.accounts(user_id) ON DELETE CASCADE,
 canonical_id text NOT NULL REFERENCES daily_habit.questions(canonical_id),
 session_id uuid NOT NULL,
 position smallint NOT NULL,
 reserved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(user_id,canonical_id),
 FOREIGN KEY(user_id,session_id,position,canonical_id)
   REFERENCES daily_habit.session_items(user_id,session_id,position,canonical_id)
);
CREATE INDEX habit_exposure_session ON daily_habit.canonical_exposures(session_id);

-- The FK proves owner/day/closed-session agreement. It does not prove five
-- answers, the current IANA date or streak arithmetic: the future RPC must.
CREATE TABLE daily_habit.completed_days (
 user_id uuid NOT NULL REFERENCES daily_habit.accounts(user_id) ON DELETE CASCADE,
 completed_day date NOT NULL,
 session_id uuid NOT NULL UNIQUE,
 session_state text NOT NULL DEFAULT 'complete' CHECK(session_state='complete'),
 rule_version text NOT NULL CHECK(rule_version ~ '^[a-z0-9][a-z0-9._-]{0,63}$'),
 completed_at timestamptz NOT NULL,
 PRIMARY KEY(user_id,completed_day),
 FOREIGN KEY(user_id,session_id,completed_day,session_state)
   REFERENCES daily_habit.sessions(user_id,id,completed_day,state)
);

-- Cosmetic recognition only. This table grants no membership, currency,
-- discount, checkout capability or access to a private question.
-- rule_version is provenance, not part of the uniqueness key: changing a rule
-- version must not issue the same reward again or delete an earlier reward.
CREATE TABLE daily_habit.rewards (
 user_id uuid NOT NULL REFERENCES daily_habit.accounts(user_id) ON DELETE CASCADE,
 reward_key text NOT NULL CHECK(reward_key ~ '^[a-z0-9][a-z0-9._-]{0,80}$'),
 earned_day date NOT NULL,
 rule_version text NOT NULL CHECK(rule_version ~ '^[a-z0-9][a-z0-9._-]{0,63}$'),
 earned_at timestamptz NOT NULL,
 PRIMARY KEY(user_id,reward_key),
 FOREIGN KEY(user_id,earned_day) REFERENCES daily_habit.completed_days(user_id,completed_day)
);

DO $private$
DECLARE t regclass;
BEGIN
 FOR t IN SELECT c.oid::regclass FROM pg_catalog.pg_class c
   JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='daily_habit' AND c.relkind='r'
 LOOP
  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY',t);
 END LOOP;
END;
$private$;
REVOKE ALL ON ALL TABLES IN SCHEMA daily_habit FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA daily_habit FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA daily_habit FROM PUBLIC,anon,authenticated,service_role;

-- No client policies, table grants, public RPC, Edge function, importer or
-- enable switch is installed. A future narrow SECURITY DEFINER RPC must:
-- 1. accept identity only from an Edge GET /auth/v1/user verification; also
--    recheck auth.users and existing age policy, never client-supplied owner IDs;
-- 2. lock pg_advisory_xact_lock(hashtextextended('vq-daily-habit:'||uid,0)), then
--    use server clock_timestamp(), SELECT accounts FOR UPDATE and rate limits;
-- 3. derive the day from the saved validated IANA zone; implement the reviewed
--    timezone-change/midnight policy before enabling the service;
-- 4. check import/revision/locale approval + exact hashes under row locks on
--    start AND every get/resume/answer; reject withdrawn/missing/changed data;
-- 5. select five unseen canonicals, insert exactly five items and reservations
--    atomically, return/resume the same owned session, and never silently loop;
-- 6. validate sequential, issued item + original index, preserve the first
--    answer, and make identical retry idempotent without regrading/rewarding;
-- 7. finish only after five recorded answers; compute completed_day from this
--    server completion instant and saved IANA zone (not started_day), close the
--    session, insert one daily completion, run the reviewed rules, and insert
--    unique rewards. current resets must preserve best and existing rewards;
-- 8. grant EXECUTE only on that reviewed public wrapper to service_role, with
--    explicit PUBLIC/anon/authenticated revocation and search_path=''.
-- RLS never replaces the gateway's ownership checks; BYPASSRLS roles still
-- exist. The client must not receive this schema or its answer-key payloads.
ROLLBACK;
