-- DESIGN-ONLY. DO NOT APPLY AUTOMATICALLY.
-- Independent general-audience private Premium question foundation.
-- Requires a separate reviewed deployment and explicit user approval.
-- Never reuse premium_private adult/age/membership tables.
BEGIN;
-- Fresh install only: refuse existing schemas/objects rather than silently
-- inheriting unknown grants, RLS policies, triggers, or content.
CREATE SCHEMA general_content;
REVOKE ALL ON SCHEMA general_content FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE general_content.questions (
  question_id text PRIMARY KEY
    CHECK (question_id ~ '^gq-[a-z0-9][a-z0-9-]{6,63}$'),
  audience text NOT NULL DEFAULT 'general'
    CHECK (audience = 'general'),
  question_en text NOT NULL CHECK (length(btrim(question_en)) BETWEEN 12 AND 350),
  question_zh text NOT NULL CHECK (length(btrim(question_zh)) BETWEEN 3 AND 350),
  options_en jsonb NOT NULL
    CHECK (jsonb_typeof(options_en) = 'array' AND jsonb_array_length(options_en) = 4),
  options_zh jsonb NOT NULL
    CHECK (jsonb_typeof(options_zh) = 'array' AND jsonb_array_length(options_zh) = 4),
  correct_index smallint NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
  explanation_en text NOT NULL CHECK (length(btrim(explanation_en)) BETWEEN 12 AND 900),
  explanation_zh text NOT NULL CHECK (length(btrim(explanation_zh)) BETWEEN 3 AND 900),
  editorial_status text NOT NULL DEFAULT 'pending_review'
    CHECK (editorial_status IN ('pending_review', 'approved', 'rejected')),
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  published_at timestamptz,
  CONSTRAINT general_publication_review_gate CHECK (
    NOT is_published OR
    (editorial_status = 'approved' AND reviewed_at IS NOT NULL AND published_at IS NOT NULL)
  )
);
CREATE UNIQUE INDEX general_questions_stem_en_unique
  ON general_content.questions (lower(btrim(question_en)));
CREATE UNIQUE INDEX general_questions_stem_zh_unique
  ON general_content.questions (lower(btrim(question_zh)));
CREATE TABLE general_content.release_control (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false CHECK (enabled = false),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO general_content.release_control(singleton, enabled)
  VALUES (true,false);
ALTER TABLE general_content.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_content.questions FORCE ROW LEVEL SECURITY;
ALTER TABLE general_content.release_control ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_content.release_control FORCE ROW LEVEL SECURITY;
-- No policies and no direct grants. Content remains invisible to browsers.
-- Only separately approved administrative operations can alter these tables.
-- This installation does not grant a member API permission or publish a question.
REVOKE ALL ON ALL TABLES IN SCHEMA general_content FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA general_content FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SCHEMA general_content FROM service_role;
-- Future approved server-only RPC must validate user via GoTrue and check
-- independently verified ordinary entitlement plus this OFF switch.
-- It MUST NOT query premium_private or introduce an adult access path.
COMMIT;
