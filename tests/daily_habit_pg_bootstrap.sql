-- Isolated fixture dependencies only; never execute against a hosted project.
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $$;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY,role text DEFAULT 'authenticated',email_confirmed_at timestamptz DEFAULT now(),
 is_anonymous boolean DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users ON DELETE CASCADE,not_after timestamptz);
CREATE SCHEMA player_insights;
CREATE TABLE player_insights.profiles(user_id uuid PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
 age_band text,age_declared_at timestamptz,age_policy_version text);
CREATE SCHEMA general_content;
CREATE TABLE general_content.daily_automation_policy_v1(singleton boolean PRIMARY KEY DEFAULT true,enabled boolean NOT NULL,starts_on date NOT NULL);
INSERT INTO general_content.daily_automation_policy_v1 VALUES(true,true,'2029-01-01');
CREATE TABLE general_content.daily_accepted_questions_v1(question_id text PRIMARY KEY,day date,tier text,payload_sha256 text,question_data jsonb,
 review_data jsonb,reasoning_key text,category text,difficulty text,accepted_at timestamptz,published_at timestamptz,release_ref text);
