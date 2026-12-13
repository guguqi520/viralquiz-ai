-- Account-owned Free five-question journeys. No existing entitlement, payment,
-- generation scheduler, budget, publication switch or notification is changed.
-- Content is projected only from reviewed public manifests / published Free
-- acceptance rows. Static imports remain an explicit operator-reviewed step.
BEGIN;
CREATE SCHEMA daily_habit;
REVOKE ALL ON SCHEMA daily_habit FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION daily_habit.sha(p_text text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$
 SELECT encode(extensions.digest(convert_to(p_text,'UTF8'),'sha256'),'hex');
$$;
CREATE FUNCTION daily_habit.locale_valid(p_locale text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT coalesce(p_locale IN ('en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'),false);
$$;
CREATE FUNCTION daily_habit.iso(p_stamp timestamptz) RETURNS text
LANGUAGE sql STABLE STRICT SET search_path='' AS $$
 SELECT to_char(p_stamp AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
$$;
CREATE FUNCTION daily_habit.locale_payload_valid(p jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE n integer; one jsonb;
BEGIN
 IF jsonb_typeof(p) IS DISTINCT FROM 'object'
  OR NOT(p ?& ARRAY['canonical_id','source_sha256','locale','prompt','options','correct_index','explanation'])
  OR EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k<>ALL(ARRAY['canonical_id','source_sha256','locale','prompt','options','correct_index','explanation']))
  OR jsonb_typeof(p->'prompt') IS DISTINCT FROM 'string' OR length(btrim(p->>'prompt')) NOT BETWEEN 1 AND 1000
  OR jsonb_typeof(p->'explanation') IS DISTINCT FROM 'string' OR length(p->>'explanation')>2000
  OR jsonb_typeof(p->'options') IS DISTINCT FROM 'array'
  OR jsonb_typeof(p->'correct_index') IS DISTINCT FROM 'number' OR p->>'correct_index' !~ '^[0-9]{1,2}$'
  OR NOT daily_habit.locale_valid(p->>'locale') THEN RETURN false; END IF;
 n:=jsonb_array_length(p->'options');
 IF n NOT BETWEEN 2 AND 16 OR (p->>'correct_index')::integer>=n THEN RETURN false; END IF;
 FOR one IN SELECT value FROM jsonb_array_elements(p->'options') LOOP
  IF jsonb_typeof(one) IS DISTINCT FROM 'string' OR length(btrim(one#>>'{}')) NOT BETWEEN 1 AND 350 THEN RETURN false; END IF;
 END LOOP;
 -- Visual odd-one-out grids legitimately repeat wrong symbols. The correct
 -- option must be unique; its positional index remains server-owned.
 RETURN (SELECT count(*)=1 FROM jsonb_array_elements(p->'options') choices(value)
  WHERE choices.value=p->'options'->((p->>'correct_index')::integer));
EXCEPTION WHEN OTHERS THEN RETURN false;
END;
$$;
CREATE FUNCTION daily_habit.permutation_valid(p smallint[]) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT coalesce(array_ndims(p)=1 AND array_lower(p,1)=1 AND cardinality(p) BETWEEN 2 AND 16
  AND (SELECT count(DISTINCT x)=cardinality(p) AND min(x)=0 AND max(x)=cardinality(p)-1 FROM unnest(p) x),false);
$$;

CREATE TABLE daily_habit.static_manifests (
 manifest_sha256 text PRIMARY KEY CHECK(manifest_sha256 ~ '^[a-f0-9]{64}$'),
 manifest_canonical text NOT NULL CHECK(octet_length(manifest_canonical) BETWEEN 2 AND 524288),
 source_commit text NOT NULL CHECK(source_commit ~ '^[a-f0-9]{40}$'),
 review_reference text NOT NULL CHECK(length(review_reference) BETWEEN 8 AND 200),
 approved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 enabled boolean NOT NULL DEFAULT false,
 CHECK(manifest_sha256=daily_habit.sha(manifest_canonical))
);
CREATE TABLE daily_habit.static_chunks (
 manifest_sha256 text NOT NULL REFERENCES daily_habit.static_manifests(manifest_sha256),
 chunk_index integer NOT NULL CHECK(chunk_index BETWEEN 0 AND 1999),
 chunk_sha256 text NOT NULL CHECK(chunk_sha256 ~ '^[a-f0-9]{64}$'),
 question_count integer NOT NULL CHECK(question_count BETWEEN 1 AND 50),
 imported_at timestamptz,
 PRIMARY KEY(manifest_sha256,chunk_index)
);
CREATE TABLE daily_habit.questions (
 canonical_id text PRIMARY KEY CHECK(length(canonical_id)<=159),
 source_kind text NOT NULL CHECK(source_kind IN ('public-catalog-v1','public-localized-v1','published-free-daily-v1')),
 category text NOT NULL CHECK(category ~ '^[a-z][a-z0-9_-]{0,40}$'),
 free_only boolean NOT NULL DEFAULT true CHECK(free_only),
 UNIQUE(canonical_id,source_kind),
 CHECK((source_kind='public-catalog-v1' AND canonical_id ~ '^free-catalog-v1:[a-f0-9]{64}$')
  OR (source_kind='public-localized-v1' AND canonical_id ~ '^free-local-v1:[a-z][a-z0-9_-]*:[a-zA-Z][a-zA-Z0-9_-]*:[0-9]{1,5}$')
  OR (source_kind='published-free-daily-v1' AND canonical_id ~ '^fq-auto-[a-f0-9]{32}$'))
);
CREATE TABLE daily_habit.question_revisions (
 canonical_id text NOT NULL,
 source_kind text NOT NULL,
 source_question_id text NOT NULL CHECK(source_question_id ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$'),
 source_sha256 text NOT NULL CHECK(source_sha256 ~ '^[a-f0-9]{64}$'),
 source_payload_canonical text NOT NULL CHECK(octet_length(source_payload_canonical) BETWEEN 2 AND 32768),
 manifest_sha256 text REFERENCES daily_habit.static_manifests(manifest_sha256),
 approved_sha256 text NOT NULL,
 approved_at timestamptz NOT NULL,
 review_reference text NOT NULL CHECK(length(review_reference) BETWEEN 8 AND 200),
 enabled boolean NOT NULL DEFAULT false,
 revoked_at timestamptz,
 PRIMARY KEY(canonical_id,source_sha256),
 FOREIGN KEY(canonical_id,source_kind) REFERENCES daily_habit.questions(canonical_id,source_kind),
 CHECK(source_sha256=daily_habit.sha(source_payload_canonical) AND approved_sha256=source_sha256),
 CHECK(coalesce(jsonb_typeof(source_payload_canonical::jsonb)='object'
  AND source_payload_canonical::jsonb->>'tier'='free',false)),
 CHECK((source_kind='published-free-daily-v1' AND manifest_sha256 IS NULL
     AND source_question_id='fq-auto-'||left(source_sha256,32))
  OR (source_kind<>'published-free-daily-v1' AND manifest_sha256 IS NOT NULL
     AND source_payload_canonical::jsonb->>'canonical_id'=canonical_id)),
 CHECK(NOT enabled OR revoked_at IS NULL)
);
CREATE UNIQUE INDEX habit_enabled_source ON daily_habit.question_revisions(canonical_id) WHERE enabled;
CREATE UNIQUE INDEX habit_generated_source_once ON daily_habit.question_revisions(source_question_id)
 WHERE source_kind='published-free-daily-v1';
CREATE INDEX habit_revision_manifest ON daily_habit.question_revisions(manifest_sha256);
CREATE TABLE daily_habit.question_locales (
 canonical_id text NOT NULL,
 source_sha256 text NOT NULL,
 locale text NOT NULL CHECK(daily_habit.locale_valid(locale)),
 locale_sha256 text NOT NULL CHECK(locale_sha256 ~ '^[a-f0-9]{64}$'),
 payload_canonical text NOT NULL CHECK(octet_length(payload_canonical) BETWEEN 2 AND 32768),
 reviewed_sha256 text NOT NULL,
 reviewed_at timestamptz NOT NULL,
 enabled boolean NOT NULL DEFAULT false,
 revoked_at timestamptz,
 PRIMARY KEY(canonical_id,source_sha256,locale,locale_sha256),
 FOREIGN KEY(canonical_id,source_sha256) REFERENCES daily_habit.question_revisions(canonical_id,source_sha256),
 CHECK(locale_sha256=daily_habit.sha(payload_canonical) AND reviewed_sha256=locale_sha256),
 CHECK(daily_habit.locale_payload_valid(payload_canonical::jsonb)),
 CHECK(coalesce(payload_canonical::jsonb->>'canonical_id'=canonical_id
   AND payload_canonical::jsonb->>'source_sha256'=source_sha256 AND payload_canonical::jsonb->>'locale'=locale,false)),
 CHECK(NOT enabled OR revoked_at IS NULL)
);
CREATE UNIQUE INDEX habit_enabled_locale ON daily_habit.question_locales(canonical_id,source_sha256,locale) WHERE enabled;

CREATE TABLE daily_habit.accounts (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 timezone_name text NOT NULL CHECK(timezone_name ~ '^[A-Za-z][A-Za-z0-9_+/-]{0,99}$'),
 timezone_saved_at timestamptz NOT NULL,
 run_length integer NOT NULL DEFAULT 0 CHECK(run_length>=0),
 best_streak integer NOT NULL DEFAULT 0 CHECK(best_streak>=run_length),
 completed_days integer NOT NULL DEFAULT 0 CHECK(completed_days>=best_streak),
 last_completed_day date,
 last_completed_at timestamptz,
 state_version bigint NOT NULL DEFAULT 0 CHECK(state_version>=0),
 CHECK((completed_days=0)=(last_completed_day IS NULL)),
 CHECK((completed_days=0)=(last_completed_at IS NULL)),
 CHECK(completed_days=0 OR run_length>=1)
);
CREATE TABLE daily_habit.sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES daily_habit.accounts(user_id) ON DELETE CASCADE,
 request_id uuid NOT NULL,
 started_day date NOT NULL,
 completed_day date,
 locale text NOT NULL CHECK(daily_habit.locale_valid(locale)),
 rule_version text NOT NULL DEFAULT 'daily-habit-v1' CHECK(rule_version='daily-habit-v1'),
 state text NOT NULL DEFAULT 'open' CHECK(state IN ('open','complete','expired','withdrawn')),
 created_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL,
 completed_at timestamptz,
 credited boolean NOT NULL DEFAULT false,
 completion_reason text CHECK(completion_reason IN ('counted','already_completed_date','older_event_ignored')),
 new_reward_keys text[] NOT NULL DEFAULT '{}',
 UNIQUE(user_id,request_id),
 UNIQUE(user_id,id,locale),
 UNIQUE(user_id,id,completed_day,state),
 CHECK(expires_at>created_at),
 CHECK((state='complete')=(completed_at IS NOT NULL)),
 CHECK((state='complete')=(completed_day IS NOT NULL)),
 CHECK((state='complete')=(completion_reason IS NOT NULL)),
 CHECK(completed_at IS NULL OR (completed_at>=created_at AND completed_at<=expires_at)),
 CHECK(NOT credited OR completion_reason='counted'),
 CHECK(new_reward_keys <@ ARRAY['daily_habit_3','daily_habit_7','daily_habit_14','daily_habit_30']::text[])
);
CREATE UNIQUE INDEX habit_one_open_session ON daily_habit.sessions(user_id) WHERE state='open';
CREATE INDEX habit_session_day ON daily_habit.sessions(user_id,started_day,created_at DESC);
CREATE TABLE daily_habit.session_items (
 user_id uuid NOT NULL,
 session_id uuid NOT NULL,
 locale text NOT NULL,
 position smallint NOT NULL CHECK(position BETWEEN 1 AND 5),
 canonical_id text NOT NULL,
 source_sha256 text NOT NULL,
 locale_sha256 text NOT NULL,
 option_order smallint[] NOT NULL CHECK(daily_habit.permutation_valid(option_order)),
 issued_at timestamptz,
 answer_request_id uuid,
 selected_display_index smallint CHECK(selected_display_index BETWEEN 0 AND 15),
 selected_original_index smallint CHECK(selected_original_index BETWEEN 0 AND 15),
 correct_display_index smallint CHECK(correct_display_index BETWEEN 0 AND 15),
 explanation text CHECK(length(explanation)<=2000),
 is_correct boolean,
 answered_at timestamptz,
 PRIMARY KEY(session_id,position),
 UNIQUE(session_id,canonical_id),
 UNIQUE(user_id,answer_request_id),
 UNIQUE(user_id,session_id,position,canonical_id),
 FOREIGN KEY(user_id,session_id,locale) REFERENCES daily_habit.sessions(user_id,id,locale) ON DELETE CASCADE,
 FOREIGN KEY(canonical_id,source_sha256,locale,locale_sha256)
  REFERENCES daily_habit.question_locales(canonical_id,source_sha256,locale,locale_sha256),
 CHECK((answered_at IS NULL)=(answer_request_id IS NULL)),
 CHECK((answered_at IS NULL)=(selected_display_index IS NULL)),
 CHECK((answered_at IS NULL)=(selected_original_index IS NULL)),
 CHECK((answered_at IS NULL)=(correct_display_index IS NULL)),
 CHECK((answered_at IS NULL)=(explanation IS NULL)),
 CHECK((answered_at IS NULL)=(is_correct IS NULL)),
 CHECK(answered_at IS NULL OR (issued_at IS NOT NULL AND answered_at>=issued_at)),
 CHECK(selected_display_index IS NULL OR (selected_display_index<cardinality(option_order)
   AND selected_original_index=option_order[selected_display_index+1] AND correct_display_index<cardinality(option_order)))
);
CREATE INDEX habit_item_revision ON daily_habit.session_items(canonical_id,source_sha256,locale,locale_sha256);
CREATE TABLE daily_habit.canonical_exposures (
 user_id uuid NOT NULL REFERENCES daily_habit.accounts(user_id) ON DELETE CASCADE,
 canonical_id text NOT NULL REFERENCES daily_habit.questions(canonical_id),
 session_id uuid NOT NULL,
 position smallint NOT NULL,
 reserved_at timestamptz NOT NULL,
 PRIMARY KEY(user_id,canonical_id),
 FOREIGN KEY(user_id,session_id,position,canonical_id)
  REFERENCES daily_habit.session_items(user_id,session_id,position,canonical_id)
);
CREATE INDEX habit_exposure_session ON daily_habit.canonical_exposures(session_id);
CREATE TABLE daily_habit.completed_days (
 user_id uuid NOT NULL REFERENCES daily_habit.accounts(user_id) ON DELETE CASCADE,
 completed_day date NOT NULL,
 session_id uuid NOT NULL UNIQUE,
 session_state text NOT NULL DEFAULT 'complete' CHECK(session_state='complete'),
 completed_at timestamptz NOT NULL,
 PRIMARY KEY(user_id,completed_day),
 FOREIGN KEY(user_id,session_id,completed_day,session_state)
  REFERENCES daily_habit.sessions(user_id,id,completed_day,state)
);
CREATE TABLE daily_habit.rewards (
 user_id uuid NOT NULL REFERENCES daily_habit.accounts(user_id) ON DELETE CASCADE,
 reward_key text NOT NULL CHECK(reward_key IN ('daily_habit_3','daily_habit_7','daily_habit_14','daily_habit_30')),
 earned_day date NOT NULL,
 earned_at timestamptz NOT NULL,
 PRIMARY KEY(user_id,reward_key),
 FOREIGN KEY(user_id,earned_day) REFERENCES daily_habit.completed_days(user_id,completed_day)
);
CREATE TABLE daily_habit.request_limits (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 window_at timestamptz NOT NULL,
 calls integer NOT NULL CHECK(calls BETWEEN 1 AND 120)
);

CREATE FUNCTION daily_habit.content_immutable() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF (to_jsonb(NEW)-ARRAY['enabled','revoked_at']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['enabled','revoked_at']) THEN
  RAISE EXCEPTION 'Approved habit content is immutable; import a reviewed revision' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER habit_source_immutable BEFORE UPDATE ON daily_habit.question_revisions
 FOR EACH ROW EXECUTE FUNCTION daily_habit.content_immutable();
CREATE TRIGGER habit_locale_immutable BEFORE UPDATE ON daily_habit.question_locales
 FOR EACH ROW EXECUTE FUNCTION daily_habit.content_immutable();
CREATE FUNCTION daily_habit.account_timezone_immutable() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.timezone_name IS DISTINCT FROM OLD.timezone_name OR NEW.timezone_saved_at IS DISTINCT FROM OLD.timezone_saved_at THEN
  RAISE EXCEPTION 'Habit v1 timezone is fixed at enrollment' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER habit_timezone_immutable BEFORE UPDATE ON daily_habit.accounts
 FOR EACH ROW EXECUTE FUNCTION daily_habit.account_timezone_immutable();

-- Operator-only imports: these functions receive no EXECUTE grant, including
-- service_role. The player Edge cannot approve a manifest or import a payload.
CREATE FUNCTION daily_habit.register_static_manifest_v1(p_canonical text,p_sha256 text,p_review_reference text,p_confirmation text)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE m jsonb; c jsonb; seen integer:=0; stamp timestamptz:=clock_timestamp();
BEGIN
 IF p_confirmation IS DISTINCT FROM 'IMPORT_REVIEWED_PUBLIC_FREE' OR p_canonical IS NULL
  OR octet_length(p_canonical)>524288 OR daily_habit.sha(p_canonical) IS DISTINCT FROM p_sha256
  OR length(p_review_reference) NOT BETWEEN 8 AND 200 THEN RAISE EXCEPTION 'Invalid reviewed manifest'; END IF;
 m:=p_canonical::jsonb;
 IF jsonb_typeof(m) IS DISTINCT FROM 'object' OR m->>'schema_version' IS DISTINCT FROM '1'
  OR m->>'audience' IS DISTINCT FROM 'free' OR m->>'source_commit' !~ '^[a-f0-9]{40}$'
  OR jsonb_typeof(m->'chunks') IS DISTINCT FROM 'array' OR jsonb_array_length(m->'chunks') NOT BETWEEN 1 AND 2000
 THEN RAISE EXCEPTION 'Invalid public manifest shape'; END IF;
 INSERT INTO daily_habit.static_manifests(manifest_sha256,manifest_canonical,source_commit,review_reference,approved_at,enabled)
  VALUES(p_sha256,p_canonical,m->>'source_commit',p_review_reference,stamp,true) ON CONFLICT DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM daily_habit.static_manifests WHERE manifest_sha256=p_sha256 AND manifest_canonical=p_canonical AND enabled)
 THEN RAISE EXCEPTION 'Manifest disabled or changed'; END IF;
 FOR c IN SELECT value FROM jsonb_array_elements(m->'chunks') LOOP
  IF c->>'index' IS DISTINCT FROM seen::text OR c->>'sha256' !~ '^[a-f0-9]{64}$'
   OR c->>'question_count' !~ '^[0-9]{1,2}$' OR (c->>'question_count')::integer NOT BETWEEN 1 AND 50
  THEN RAISE EXCEPTION 'Invalid manifest chunk'; END IF;
  INSERT INTO daily_habit.static_chunks(manifest_sha256,chunk_index,chunk_sha256,question_count)
   VALUES(p_sha256,seen,c->>'sha256',(c->>'question_count')::integer) ON CONFLICT DO NOTHING;
  seen:=seen+1;
 END LOOP;
 RETURN jsonb_build_object('ok',true,'manifest_sha256',p_sha256,'chunks',seen);
END;
$$;

CREATE FUNCTION daily_habit.import_static_chunk_v1(p_manifest_sha256 text,p_index integer,p_canonical text)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE chunk daily_habit.static_chunks%ROWTYPE; manifest daily_habit.static_manifests%ROWTYPE;
 rows jsonb; q jsonb; loc jsonb; descriptor jsonb; stamp timestamptz:=clock_timestamp(); n integer:=0; inserted integer;
BEGIN
 SELECT * INTO manifest FROM daily_habit.static_manifests WHERE manifest_sha256=p_manifest_sha256 FOR SHARE;
 IF NOT FOUND OR NOT manifest.enabled THEN RAISE EXCEPTION 'Reviewed manifest required'; END IF;
 SELECT * INTO chunk FROM daily_habit.static_chunks WHERE manifest_sha256=p_manifest_sha256 AND chunk_index=p_index FOR UPDATE;
 IF NOT FOUND OR p_canonical IS NULL OR octet_length(p_canonical)>1048576
  OR daily_habit.sha(p_canonical) IS DISTINCT FROM chunk.chunk_sha256 THEN RAISE EXCEPTION 'Exact reviewed chunk required'; END IF;
 IF chunk.imported_at IS NOT NULL THEN RETURN jsonb_build_object('ok',true,'duplicate',true,'questions',chunk.question_count); END IF;
 rows:=p_canonical::jsonb;
 IF jsonb_typeof(rows) IS DISTINCT FROM 'array' OR jsonb_array_length(rows)<>chunk.question_count
 THEN RAISE EXCEPTION 'Chunk count mismatch'; END IF;
 FOR q IN SELECT value FROM jsonb_array_elements(rows) LOOP
  IF q->>'source_kind' NOT IN ('public-catalog-v1','public-localized-v1') OR q->>'source_kind' IS NULL
   OR q->>'canonical_id' IS NULL OR q->>'source_payload_canonical' IS NULL
   OR jsonb_typeof(q->'locales') IS DISTINCT FROM 'array' OR jsonb_array_length(q->'locales') NOT BETWEEN 1 AND 10
  THEN RAISE EXCEPTION 'Free static source required'; END IF;
  descriptor:=(q->>'source_payload_canonical')::jsonb;
  IF descriptor->>'tier' IS DISTINCT FROM 'free' OR descriptor->>'canonical_id' IS DISTINCT FROM q->>'canonical_id'
   OR daily_habit.sha(q->>'source_payload_canonical') IS DISTINCT FROM q->>'source_sha256'
  THEN RAISE EXCEPTION 'Static source binding mismatch'; END IF;
  IF EXISTS(SELECT 1 FROM daily_habit.question_revisions r WHERE r.canonical_id=q->>'canonical_id' AND r.enabled
    AND r.source_sha256<>q->>'source_sha256') THEN RAISE EXCEPTION 'Existing source revision requires explicit replacement review'; END IF;
  INSERT INTO daily_habit.questions(canonical_id,source_kind,category)
   VALUES(q->>'canonical_id',q->>'source_kind',q->>'category') ON CONFLICT DO NOTHING;
  INSERT INTO daily_habit.question_revisions(canonical_id,source_kind,source_question_id,source_sha256,source_payload_canonical,
    manifest_sha256,approved_sha256,approved_at,review_reference,enabled)
   VALUES(q->>'canonical_id',q->>'source_kind',q->>'source_question_id',q->>'source_sha256',q->>'source_payload_canonical',
    p_manifest_sha256,q->>'source_sha256',stamp,manifest.review_reference,true) ON CONFLICT DO NOTHING;
  IF (SELECT count(DISTINCT value->>'locale') FROM jsonb_array_elements(q->'locales'))<>jsonb_array_length(q->'locales')
  THEN RAISE EXCEPTION 'Duplicate locale in static source'; END IF;
  FOR loc IN SELECT value FROM jsonb_array_elements(q->'locales') LOOP
   IF EXISTS(SELECT 1 FROM daily_habit.question_locales l WHERE l.canonical_id=q->>'canonical_id'
     AND l.source_sha256=q->>'source_sha256' AND l.locale=loc->>'locale' AND l.enabled AND l.locale_sha256<>loc->>'locale_sha256')
   THEN RAISE EXCEPTION 'Existing locale revision requires explicit replacement review'; END IF;
   INSERT INTO daily_habit.question_locales(canonical_id,source_sha256,locale,locale_sha256,payload_canonical,reviewed_sha256,reviewed_at,enabled)
    VALUES(q->>'canonical_id',q->>'source_sha256',loc->>'locale',loc->>'locale_sha256',loc->>'payload_canonical',
      loc->>'locale_sha256',stamp,true) ON CONFLICT DO NOTHING;
  END LOOP;
  n:=n+1;
 END LOOP;
 UPDATE daily_habit.static_chunks SET imported_at=stamp WHERE manifest_sha256=p_manifest_sha256 AND chunk_index=p_index;
 RETURN jsonb_build_object('ok',true,'duplicate',false,'questions',n);
END;
$$;

CREATE FUNCTION daily_habit.accepted_free_valid(a general_content.daily_accepted_questions_v1)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(a.tier='free' AND a.question_id ~ '^fq-auto-[a-f0-9]{32}$'
  AND a.published_at IS NOT NULL AND a.release_ref ~ '^[a-f0-9]{40}$'
  AND a.question_data->>'id'=a.question_id AND a.question_data->>'tier'='free'
  AND a.payload_sha256=daily_habit.sha((a.question_data-'id')::text)
  AND a.question_id='fq-auto-'||left(a.payload_sha256,32)
  AND general_content.daily_candidate_shape_valid_v1(a.question_data,'free')
  AND a.review_data->>'approval_source'='ai_independent_review_v1'
  AND a.review_data->'checks'='{"structure":"PASS","answer":"PASS","translation":"PASS","source":"SELF_CONTAINED","safety":"PASS","play_value":"PASS","novelty":"PASS"}'::jsonb
  AND length(a.review_data->>'review_notes') BETWEEN 20 AND 2000
  AND length(a.review_data->>'generation_request_id') BETWEEN 8 AND 200
  AND length(a.review_data->>'blind_request_id') BETWEEN 8 AND 200
  AND length(a.review_data->>'review_request_id') BETWEEN 8 AND 200
  AND a.review_data->>'generation_request_id'<>a.review_data->>'blind_request_id'
  AND a.review_data->>'generation_request_id'<>a.review_data->>'review_request_id'
  AND a.review_data->>'blind_request_id'<>a.review_data->>'review_request_id',false);
$$;

-- A bounded lazy projection of already published Free content. It makes no
-- generator/network call. The try-lock never delays gameplay behind another
-- importer; subsequent requests catch up without a new scheduler.
CREATE FUNCTION daily_habit.sync_published_free_v1(p_stamp timestamptz)
RETURNS integer LANGUAGE plpgsql SET search_path='' AS $$
DECLARE a general_content.daily_accepted_questions_v1%ROWTYPE; loc text; lang integer; payload text; n integer:=0;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended('vq-habit-published-free-import',0)) THEN RETURN 0; END IF;
 FOR a IN SELECT d.* FROM general_content.daily_accepted_questions_v1 d
   WHERE d.tier='free' AND d.published_at IS NOT NULL AND d.published_at<=p_stamp
    AND daily_habit.accepted_free_valid(d)
    AND NOT EXISTS(SELECT 1 FROM daily_habit.questions q WHERE q.canonical_id=d.question_id)
   ORDER BY d.accepted_at,d.question_id LIMIT 50 FOR SHARE
 LOOP
  IF NOT daily_habit.accepted_free_valid(a) THEN CONTINUE; END IF;
  INSERT INTO daily_habit.questions(canonical_id,source_kind,category) VALUES(a.question_id,'published-free-daily-v1',a.category);
  INSERT INTO daily_habit.question_revisions(canonical_id,source_kind,source_question_id,source_sha256,source_payload_canonical,
    approved_sha256,approved_at,review_reference,enabled)
   VALUES(a.question_id,'published-free-daily-v1',a.question_id,a.payload_sha256,(a.question_data-'id')::text,
    a.payload_sha256,a.accepted_at,'published-free:'||a.release_ref,true);
  FOR lang IN 0..1 LOOP
   loc:=CASE lang WHEN 0 THEN 'en' ELSE 'zh-CN' END;
   payload:=jsonb_build_object('canonical_id',a.question_id,'source_sha256',a.payload_sha256,'locale',loc,
    'prompt',a.question_data->'question'->lang,'options',(SELECT jsonb_agg(v->lang ORDER BY ord) FROM jsonb_array_elements(a.question_data->'options') WITH ORDINALITY o(v,ord)),
    'correct_index',a.question_data->'correct','explanation',a.question_data->'explanation'->lang)::text;
   INSERT INTO daily_habit.question_locales(canonical_id,source_sha256,locale,locale_sha256,payload_canonical,reviewed_sha256,reviewed_at,enabled)
    VALUES(a.question_id,a.payload_sha256,loc,daily_habit.sha(payload),payload,daily_habit.sha(payload),a.accepted_at,true);
  END LOOP;
  n:=n+1;
 END LOOP;
 RETURN n;
END;
$$;

CREATE FUNCTION daily_habit.source_live(r daily_habit.question_revisions,p_stamp timestamptz)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT r.enabled AND r.revoked_at IS NULL AND r.approved_at<=p_stamp AND r.approved_sha256=r.source_sha256
  AND CASE WHEN r.source_kind='published-free-daily-v1' THEN
   EXISTS(SELECT 1 FROM general_content.daily_accepted_questions_v1 a
    WHERE a.question_id=r.source_question_id AND a.tier='free' AND a.payload_sha256=r.source_sha256
      AND a.published_at<=p_stamp AND daily_habit.accepted_free_valid(a))
  ELSE EXISTS(SELECT 1 FROM daily_habit.static_manifests m WHERE m.manifest_sha256=r.manifest_sha256 AND m.enabled AND m.approved_at<=p_stamp) END;
$$;
CREATE FUNCTION daily_habit.eligible(p_locale text,p_stamp timestamptz)
RETURNS TABLE(canonical_id text,source_sha256 text,locale_sha256 text,category text)
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT q.canonical_id,r.source_sha256,l.locale_sha256,q.category
 FROM daily_habit.questions q JOIN daily_habit.question_revisions r USING(canonical_id,source_kind)
 JOIN daily_habit.question_locales l ON l.canonical_id=r.canonical_id AND l.source_sha256=r.source_sha256
 WHERE q.free_only AND l.locale=p_locale AND l.enabled AND l.revoked_at IS NULL
  AND l.reviewed_at<=p_stamp AND l.reviewed_sha256=l.locale_sha256 AND daily_habit.source_live(r,p_stamp);
$$;

CREATE FUNCTION daily_habit.assignment_current(p_session_id uuid,p_stamp timestamptz)
RETURNS boolean LANGUAGE plpgsql SET search_path='' AS $$
DECLARE item daily_habit.session_items%ROWTYPE; src daily_habit.question_revisions%ROWTYPE;
 loc daily_habit.question_locales%ROWTYPE; n integer:=0;
BEGIN
 FOR item IN SELECT * FROM daily_habit.session_items WHERE session_id=p_session_id ORDER BY position LOOP
  SELECT * INTO src FROM daily_habit.question_revisions r
   WHERE r.canonical_id=item.canonical_id AND r.source_sha256=item.source_sha256 FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF src.source_kind='published-free-daily-v1' THEN
   PERFORM 1 FROM general_content.daily_accepted_questions_v1 a
    WHERE a.question_id=src.source_question_id AND a.tier='free' FOR SHARE;
  ELSE
   PERFORM 1 FROM daily_habit.static_manifests m WHERE m.manifest_sha256=src.manifest_sha256 FOR SHARE;
  END IF;
  IF NOT daily_habit.source_live(src,p_stamp) THEN RETURN false; END IF;
  SELECT * INTO loc FROM daily_habit.question_locales l WHERE l.canonical_id=item.canonical_id
   AND l.source_sha256=item.source_sha256 AND l.locale=item.locale AND l.locale_sha256=item.locale_sha256 FOR SHARE;
  IF NOT FOUND OR NOT loc.enabled OR loc.revoked_at IS NOT NULL OR loc.reviewed_at>p_stamp
    OR loc.reviewed_sha256 IS DISTINCT FROM item.locale_sha256 THEN RETURN false; END IF;
  IF cardinality(item.option_order)<>jsonb_array_length(loc.payload_canonical::jsonb->'options') THEN RETURN false; END IF;
  n:=n+1;
 END LOOP;
 RETURN n=5;
END;
$$;

CREATE FUNCTION daily_habit.milestones() RETURNS TABLE(id text,milestone integer,kind text)
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 VALUES('daily_habit_3',3,'badge'),('daily_habit_7',7,'frame'),('daily_habit_14',14,'theme'),('daily_habit_30',30,'frame');
$$;
CREATE FUNCTION daily_habit.progress(a daily_habit.accounts,p_stamp timestamptz) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 WITH dates AS(SELECT (p_stamp AT TIME ZONE a.timezone_name)::date AS today),
 current_value AS(SELECT today,CASE WHEN a.last_completed_day IS NULL OR today-a.last_completed_day>=3 THEN 0 ELSE a.run_length END AS current FROM dates)
 SELECT jsonb_build_object('current',c.current,'best',a.best_streak,'lifetimeCompletedDays',a.completed_days,
  'completedDate',a.last_completed_day,'today',c.today,'completedToday',coalesce(a.last_completed_day=c.today,false),
  'missedFullDays',CASE WHEN a.last_completed_day IS NULL THEN 0 ELSE greatest(0,c.today-a.last_completed_day-1) END,
  'resetOnDate',a.last_completed_day+3,'timeZone',a.timezone_name,
  'nextMilestone',(SELECT jsonb_build_object('id',m.id,'milestone',m.milestone,'kind',m.kind,'remainingCompletions',greatest(0,m.milestone-c.current))
    FROM daily_habit.milestones() m WHERE m.milestone>a.best_streak ORDER BY m.milestone LIMIT 1),
  'achievements',(SELECT jsonb_agg(jsonb_build_object('id',m.id,'milestone',m.milestone,'kind',m.kind,'earned',a.best_streak>=m.milestone,
    'claimed',EXISTS(SELECT 1 FROM daily_habit.rewards r WHERE r.user_id=a.user_id AND r.reward_key=m.id)) ORDER BY m.milestone)
    FROM daily_habit.milestones() m)) FROM current_value c;
$$;
CREATE FUNCTION daily_habit.supply(p_stamp timestamptz) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce((SELECT jsonb_build_object(
  'state',CASE WHEN NOT p.enabled THEN 'paused' WHEN p.starts_on>(p_stamp AT TIME ZONE 'Australia/Perth')::date THEN 'scheduled' ELSE 'active' END,
  'enabled',p.enabled,'starts_on',p.starts_on,
  'next_content_at',CASE WHEN p.enabled AND p.starts_on>(p_stamp AT TIME ZONE 'Australia/Perth')::date
    THEN daily_habit.iso(p.starts_on::timestamp AT TIME ZONE 'Australia/Perth') END,
  'next_content_at_kind',CASE WHEN p.enabled AND p.starts_on>(p_stamp AT TIME ZONE 'Australia/Perth')::date THEN 'earliest_generation_start' END)
 FROM general_content.daily_automation_policy_v1 p WHERE p.singleton),
 jsonb_build_object('state','unknown','enabled',NULL,'starts_on',NULL,'next_content_at',NULL,'next_content_at_kind',NULL));
$$;
CREATE FUNCTION daily_habit.session_json(p_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('id',s.id,'locale',s.locale,'state',s.state,'question_count',5,
  'answered_count',(SELECT count(*) FROM daily_habit.session_items i WHERE i.session_id=s.id AND i.answered_at IS NOT NULL),
  'correct_count',(SELECT count(*) FROM daily_habit.session_items i WHERE i.session_id=s.id AND i.is_correct),
  'started_at',daily_habit.iso(s.created_at),'expires_at',daily_habit.iso(s.expires_at),'started_day',s.started_day,
  'completed_at',daily_habit.iso(s.completed_at),'completed_day',s.completed_day)
 FROM daily_habit.sessions s WHERE s.id=p_id;
$$;
CREATE FUNCTION daily_habit.completion_json(p_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT CASE WHEN s.state='complete' THEN jsonb_build_object('credited',s.credited,'reason',s.completion_reason,
  'newlyEarned',coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id,'milestone',m.milestone,'kind',m.kind) ORDER BY m.milestone)
   FROM daily_habit.milestones() m WHERE m.id=ANY(s.new_reward_keys)),'[]'::jsonb)) END
 FROM daily_habit.sessions s WHERE s.id=p_id;
$$;
CREATE FUNCTION daily_habit.common(p_user_id uuid,p_stamp timestamptz,p_session_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('ok',true,'account_id',p_user_id,'enrolled',a.user_id IS NOT NULL,
  'time_zone',a.timezone_name,'server_now',daily_habit.iso(p_stamp),
  'today',CASE WHEN a.user_id IS NOT NULL THEN (p_stamp AT TIME ZONE a.timezone_name)::date END,
  'completed_today',coalesce(a.last_completed_day=(p_stamp AT TIME ZONE a.timezone_name)::date,false),
  'age_eligible',EXISTS(SELECT 1 FROM player_insights.profiles p WHERE p.user_id=p_user_id AND p.age_band IN ('13_17','18_or_over')
    AND p.age_declared_at IS NOT NULL AND p.age_policy_version='2026-12-12'),
  'history_scope','daily_habit_since_enrollment','progress',CASE WHEN a.user_id IS NOT NULL THEN daily_habit.progress(a,p_stamp) END,
  'session',daily_habit.session_json(p_session_id),'supply',daily_habit.supply(p_stamp),'premium_availability',NULL)
 FROM (VALUES(p_user_id)) u(id) LEFT JOIN daily_habit.accounts a ON a.user_id=u.id;
$$;
CREATE FUNCTION daily_habit.question_json(p_session_id uuid,p_stamp timestamptz) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE item daily_habit.session_items%ROWTYPE; payload jsonb;
BEGIN
 SELECT * INTO item FROM daily_habit.session_items WHERE session_id=p_session_id AND answered_at IS NULL ORDER BY position LIMIT 1;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT l.payload_canonical::jsonb INTO payload FROM daily_habit.question_locales l
  WHERE l.canonical_id=item.canonical_id AND l.source_sha256=item.source_sha256 AND l.locale=item.locale AND l.locale_sha256=item.locale_sha256;
 UPDATE daily_habit.session_items SET issued_at=coalesce(issued_at,p_stamp) WHERE session_id=p_session_id AND position=item.position;
 RETURN jsonb_build_object('position',item.position,'canonical_id',item.canonical_id,'prompt',payload->>'prompt',
  'options',(SELECT jsonb_agg(payload->'options'->ord ORDER BY seq) FROM unnest(item.option_order) WITH ORDINALITY p(ord,seq)));
END;
$$;
CREATE FUNCTION daily_habit.answer_json(i daily_habit.session_items) RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT jsonb_build_object('session_id',i.session_id,'position',i.position,'request_id',i.answer_request_id,
  'selected_index',i.selected_display_index,'correct_index',i.correct_display_index,'is_correct',i.is_correct,'explanation',i.explanation);
$$;

-- Private, ungranted implementation. p_clock is supplied only by owner-run SQL
-- fixtures; the public service wrapper always passes NULL for the server clock.
CREATE FUNCTION daily_habit.action_at_v1(p_user_id uuid,p_auth_session_id uuid,p_action text,p_payload jsonb,p_clock timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE stamp timestamptz; a daily_habit.accounts%ROWTYPE; s daily_habit.sessions%ROWTYPE;
 item daily_habit.session_items%ROWTYPE; limits daily_habit.request_limits%ROWTYPE;
 v_locale text; zone text; req uuid; sid uuid; pos integer; selected integer; payload jsonb;
 n integer; available integer; total integer; picked jsonb; q jsonb; order_options smallint[];
 current_day date; gap integer; next_run integer; reward_keys text[]; inserted_day integer;
 result jsonb; supply_info jsonb; reason text; duplicate boolean:=false;
BEGIN
 IF p_user_id IS NULL OR p_auth_session_id IS NULL OR p_action IS NULL
  OR p_action NOT IN ('status','enroll','start','resume','answer') OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object'
 THEN RETURN jsonb_build_object('ok',false,'error','invalid_request'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('vq-daily-habit:'||p_user_id::text,0));
 stamp:=coalesce(p_clock,clock_timestamp());
 IF NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_user_id AND u.role='authenticated' AND u.email_confirmed_at IS NOT NULL
  AND u.is_anonymous IS FALSE AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=stamp))
 THEN RETURN jsonb_build_object('ok',false,'error','verified_email_required'); END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.sessions se WHERE se.id=p_auth_session_id AND se.user_id=p_user_id AND (se.not_after IS NULL OR se.not_after>stamp))
 THEN RETURN jsonb_build_object('ok',false,'error','session_expired'); END IF;
 IF p_action='status' THEN
  IF (SELECT count(*) FROM jsonb_object_keys(p_payload))<>1 OR NOT daily_habit.locale_valid(p_payload->>'locale')
   THEN RETURN jsonb_build_object('ok',false,'error','invalid_request'); END IF;
  v_locale:=p_payload->>'locale';
 ELSIF p_action='enroll' THEN
  IF (SELECT count(*) FROM jsonb_object_keys(p_payload))<>1 OR jsonb_typeof(p_payload->'time_zone') IS DISTINCT FROM 'string'
   THEN RETURN jsonb_build_object('ok',false,'error','invalid_request'); END IF;
  zone:=p_payload->>'time_zone';
  IF zone !~ '^[A-Za-z][A-Za-z0-9_+/-]{0,99}$' OR NOT EXISTS(SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name=zone)
   THEN RETURN jsonb_build_object('ok',false,'error','invalid_time_zone'); END IF;
 ELSIF p_action='start' THEN
  IF (SELECT count(*) FROM jsonb_object_keys(p_payload))<>2 OR NOT daily_habit.locale_valid(p_payload->>'locale')
   OR jsonb_typeof(p_payload->'request_id') IS DISTINCT FROM 'string' OR p_payload->>'request_id' !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
   THEN RETURN jsonb_build_object('ok',false,'error','invalid_request'); END IF;
  v_locale:=p_payload->>'locale';req:=(p_payload->>'request_id')::uuid;
 ELSE
  IF jsonb_typeof(p_payload->'session_id') IS DISTINCT FROM 'string' OR p_payload->>'session_id' !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
   THEN RETURN jsonb_build_object('ok',false,'error','invalid_request'); END IF;
  sid:=(p_payload->>'session_id')::uuid;
  IF p_action='resume' AND (SELECT count(*) FROM jsonb_object_keys(p_payload))<>1
   THEN RETURN jsonb_build_object('ok',false,'error','invalid_request'); END IF;
  IF p_action='answer' THEN
   IF (SELECT count(*) FROM jsonb_object_keys(p_payload))<>4 OR jsonb_typeof(p_payload->'request_id') IS DISTINCT FROM 'string'
    OR p_payload->>'request_id' !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
    OR jsonb_typeof(p_payload->'position') IS DISTINCT FROM 'number' OR p_payload->>'position' !~ '^[1-5]$'
    OR jsonb_typeof(p_payload->'selected_index') IS DISTINCT FROM 'number' OR p_payload->>'selected_index' !~ '^[0-9]{1,2}$'
    OR (p_payload->>'selected_index')::integer>15 THEN RETURN jsonb_build_object('ok',false,'error','invalid_request'); END IF;
   req:=(p_payload->>'request_id')::uuid;pos:=(p_payload->>'position')::integer;selected:=(p_payload->>'selected_index')::integer;
  END IF;
 END IF;
 INSERT INTO daily_habit.request_limits(user_id,window_at,calls) VALUES(p_user_id,stamp,1) ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS inserted_day=ROW_COUNT;
 SELECT * INTO limits FROM daily_habit.request_limits WHERE user_id=p_user_id FOR UPDATE;
 IF inserted_day=1 THEN NULL;
 ELSIF limits.window_at<stamp-interval '5 minutes' THEN
  UPDATE daily_habit.request_limits SET window_at=stamp,calls=1 WHERE user_id=p_user_id;
 ELSIF limits.calls>=120 THEN RETURN jsonb_build_object('ok',false,'error','rate_limited');
 ELSE UPDATE daily_habit.request_limits SET calls=calls+1 WHERE user_id=p_user_id; END IF;
 SELECT * INTO a FROM daily_habit.accounts WHERE user_id=p_user_id FOR UPDATE;
 UPDATE daily_habit.sessions SET state='expired' WHERE user_id=p_user_id AND state='open' AND expires_at<=stamp;
 IF p_action='status' THEN
  PERFORM daily_habit.sync_published_free_v1(stamp);
  SELECT count(*),count(*) FILTER(WHERE NOT EXISTS(SELECT 1 FROM daily_habit.canonical_exposures x WHERE x.user_id=p_user_id AND x.canonical_id=e.canonical_id))
   INTO total,available FROM daily_habit.eligible(v_locale,stamp) e;
  SELECT id INTO sid FROM daily_habit.sessions WHERE user_id=p_user_id AND state='open';
  supply_info:=daily_habit.supply(stamp);
  reason:=CASE WHEN available>=5 THEN NULL WHEN total>=5 THEN 'pool_exhausted'
   WHEN total=0 AND EXISTS(SELECT 1 FROM daily_habit.question_locales l WHERE l.enabled AND l.locale<>v_locale) THEN 'locale_unavailable'
   WHEN supply_info->>'state'='scheduled' THEN 'publication_not_started' ELSE 'content_unavailable' END;
  RETURN daily_habit.common(p_user_id,stamp,sid)||jsonb_build_object('availability',
   jsonb_build_object('locale',v_locale,'available_count',available,'published_count',total,'ready',available>=5,'reason',reason));
 END IF;
 IF NOT EXISTS(SELECT 1 FROM player_insights.profiles p WHERE p.user_id=p_user_id AND p.age_band IN ('13_17','18_or_over')
   AND p.age_declared_at IS NOT NULL AND p.age_policy_version='2026-12-12')
 THEN RETURN jsonb_build_object('ok',false,'error','age_confirmation_required'); END IF;
 IF p_action='enroll' THEN
  IF a.user_id IS NOT NULL AND a.timezone_name<>zone THEN RETURN jsonb_build_object('ok',false,'error','time_zone_locked'); END IF;
  INSERT INTO daily_habit.accounts(user_id,timezone_name,timezone_saved_at) VALUES(p_user_id,zone,stamp) ON CONFLICT DO NOTHING;
  SELECT id INTO sid FROM daily_habit.sessions WHERE user_id=p_user_id AND state='open';
  RETURN daily_habit.common(p_user_id,stamp,sid);
 END IF;
 IF a.user_id IS NULL THEN RETURN jsonb_build_object('ok',false,'error','enrollment_required'); END IF;
 current_day:=(stamp AT TIME ZONE a.timezone_name)::date;

 IF p_action='start' THEN
  SELECT * INTO s FROM daily_habit.sessions WHERE user_id=p_user_id AND request_id=req;
  IF FOUND THEN
   IF s.locale<>v_locale THEN RETURN jsonb_build_object('ok',false,'error','request_conflict'); END IF;
   duplicate:=true;
  ELSE
   SELECT se.* INTO s FROM daily_habit.completed_days d JOIN daily_habit.sessions se ON se.id=d.session_id
    WHERE d.user_id=p_user_id AND d.completed_day=current_day;
   IF FOUND THEN RETURN daily_habit.common(p_user_id,stamp,s.id)||jsonb_build_object('question',NULL,'already_completed',true,'resumed',false,'completion',daily_habit.completion_json(s.id)); END IF;
   SELECT * INTO s FROM daily_habit.sessions WHERE user_id=p_user_id AND state='open';
   IF FOUND THEN
    IF s.locale<>v_locale THEN RETURN jsonb_build_object('ok',false,'error','session_locale_locked','session',daily_habit.session_json(s.id)); END IF;
    duplicate:=true;
   ELSE
    PERFORM daily_habit.sync_published_free_v1(stamp);
    WITH fresh AS MATERIALIZED(SELECT e.* FROM daily_habit.eligible(v_locale,stamp) e
     WHERE NOT EXISTS(SELECT 1 FROM daily_habit.canonical_exposures x WHERE x.user_id=p_user_id AND x.canonical_id=e.canonical_id)),
    ranked AS(SELECT *,row_number() OVER(PARTITION BY category ORDER BY random()) AS category_rank,random() AS draw FROM fresh),
    chosen AS(SELECT * FROM ranked ORDER BY category_rank,draw,canonical_id LIMIT 5)
    SELECT (SELECT count(*) FROM fresh),coalesce(jsonb_agg(to_jsonb(chosen) ORDER BY category_rank,draw,canonical_id),'[]'::jsonb) INTO available,picked FROM chosen;
    IF available<5 OR jsonb_array_length(picked)<>5 THEN RETURN jsonb_build_object('ok',false,'error','content_unavailable','locale',v_locale,'available_count',available,'required',5); END IF;
    INSERT INTO daily_habit.sessions(user_id,request_id,started_day,locale,created_at,expires_at)
     VALUES(p_user_id,req,current_day,v_locale,stamp,stamp+interval '24 hours') RETURNING * INTO s;
    n:=0;
    FOR q IN SELECT value FROM jsonb_array_elements(picked) LOOP
     n:=n+1;
     SELECT l.payload_canonical::jsonb INTO payload FROM daily_habit.question_locales l WHERE l.canonical_id=q->>'canonical_id'
      AND l.source_sha256=q->>'source_sha256' AND l.locale=v_locale AND l.locale_sha256=q->>'locale_sha256';
     SELECT array_agg(i::smallint ORDER BY random()) INTO order_options FROM generate_series(0,jsonb_array_length(payload->'options')-1) i;
     INSERT INTO daily_habit.session_items(user_id,session_id,locale,position,canonical_id,source_sha256,locale_sha256,option_order)
      VALUES(p_user_id,s.id,v_locale,n,q->>'canonical_id',q->>'source_sha256',q->>'locale_sha256',order_options);
     INSERT INTO daily_habit.canonical_exposures(user_id,canonical_id,session_id,position,reserved_at) VALUES(p_user_id,q->>'canonical_id',s.id,n,stamp);
    END LOOP;
   END IF;
  END IF;
  sid:=s.id;
 ELSE
  SELECT * INTO s FROM daily_habit.sessions WHERE id=sid AND user_id=p_user_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'error','session_not_found'); END IF;
 END IF;
 IF s.state IN ('expired','withdrawn') THEN RETURN jsonb_build_object('ok',false,'error','session_closed','session',daily_habit.session_json(s.id)); END IF;
 IF s.state='open' AND NOT daily_habit.assignment_current(s.id,stamp) THEN
  UPDATE daily_habit.sessions SET state='withdrawn' WHERE id=s.id;
  RETURN jsonb_build_object('ok',false,'error','content_changed','session',daily_habit.session_json(s.id));
 END IF;
 IF p_action IN ('start','resume') THEN
  RETURN daily_habit.common(p_user_id,stamp,s.id)||jsonb_build_object(
   'question',CASE WHEN s.state='open' THEN daily_habit.question_json(s.id,stamp) END,'resumed',duplicate OR p_action='resume',
   'already_completed',s.state='complete','completion',daily_habit.completion_json(s.id));
 END IF;
 SELECT * INTO item FROM daily_habit.session_items WHERE session_id=s.id AND position=pos FOR UPDATE;
 IF NOT FOUND OR selected>=cardinality(item.option_order) THEN RETURN jsonb_build_object('ok',false,'error','invalid_request'); END IF;
 IF item.answered_at IS NOT NULL THEN
  IF item.answer_request_id<>req OR item.selected_display_index<>selected THEN RETURN jsonb_build_object('ok',false,'error','answer_conflict'); END IF;
  RETURN daily_habit.common(p_user_id,stamp,s.id)||jsonb_build_object('answer',daily_habit.answer_json(item),'duplicate',true,
   'next_question',CASE WHEN s.state='open' THEN daily_habit.question_json(s.id,stamp) END,'completion',daily_habit.completion_json(s.id));
 END IF;
 IF s.state<>'open' THEN RETURN jsonb_build_object('ok',false,'error','session_closed'); END IF;
 IF EXISTS(SELECT 1 FROM daily_habit.session_items i WHERE i.user_id=p_user_id AND i.answer_request_id=req)
 THEN RETURN jsonb_build_object('ok',false,'error','request_conflict'); END IF;
 IF item.issued_at IS NULL OR EXISTS(SELECT 1 FROM daily_habit.session_items i WHERE i.session_id=s.id AND i.position<pos AND i.answered_at IS NULL)
 THEN RETURN jsonb_build_object('ok',false,'error','question_order'); END IF;
 -- The accepted answer/completion instant is read after content/auth locks,
 -- not supplied by the player or inherited from the start of the round.
 stamp:=coalesce(p_clock,clock_timestamp());
 IF s.expires_at<=stamp THEN
  UPDATE daily_habit.sessions SET state='expired' WHERE id=s.id;
  RETURN jsonb_build_object('ok',false,'error','session_closed'); END IF;
 SELECT l.payload_canonical::jsonb INTO payload FROM daily_habit.question_locales l WHERE l.canonical_id=item.canonical_id
  AND l.source_sha256=item.source_sha256 AND l.locale=item.locale AND l.locale_sha256=item.locale_sha256;
 UPDATE daily_habit.session_items SET answer_request_id=req,selected_display_index=selected,
  selected_original_index=option_order[selected+1],correct_display_index=array_position(option_order,(payload->>'correct_index')::smallint)-1,
  is_correct=option_order[selected+1]=(payload->>'correct_index')::integer,explanation=payload->>'explanation',answered_at=stamp
  WHERE session_id=s.id AND position=pos RETURNING * INTO item;
 SELECT count(*) INTO n FROM daily_habit.session_items i WHERE i.session_id=s.id AND i.answered_at IS NOT NULL;
 IF n=5 THEN
  current_day:=(stamp AT TIME ZONE a.timezone_name)::date;
  gap:=current_day-a.last_completed_day;
  reason:=CASE WHEN gap=0 THEN 'already_completed_date' WHEN gap<0 THEN 'older_event_ignored' ELSE 'counted' END;
  UPDATE daily_habit.sessions SET state='complete',completed_at=stamp,completed_day=current_day,completion_reason=reason WHERE id=s.id;
  IF reason='counted' THEN
   INSERT INTO daily_habit.completed_days(user_id,completed_day,session_id,completed_at) VALUES(p_user_id,current_day,s.id,stamp) ON CONFLICT(user_id,completed_day) DO NOTHING;
   GET DIAGNOSTICS inserted_day=ROW_COUNT;
   IF inserted_day=1 THEN
    next_run:=CASE WHEN gap BETWEEN 1 AND 2 THEN a.run_length+1 ELSE 1 END;
    UPDATE daily_habit.accounts SET run_length=next_run,best_streak=greatest(best_streak,next_run),
      completed_days=completed_days+1,last_completed_day=current_day,last_completed_at=stamp,state_version=state_version+1
      WHERE user_id=p_user_id RETURNING * INTO a;
    WITH new_awards AS(INSERT INTO daily_habit.rewards(user_id,reward_key,earned_day,earned_at)
     SELECT p_user_id,m.id,current_day,stamp FROM daily_habit.milestones() m WHERE m.milestone<=a.best_streak
     ON CONFLICT DO NOTHING RETURNING reward_key)
    SELECT coalesce(array_agg(reward_key),'{}'::text[]) INTO reward_keys FROM new_awards;
    UPDATE daily_habit.sessions SET credited=true,new_reward_keys=reward_keys WHERE id=s.id;
   ELSE UPDATE daily_habit.sessions SET completion_reason='already_completed_date' WHERE id=s.id; END IF;
  END IF;
 END IF;
 RETURN daily_habit.common(p_user_id,stamp,s.id)||jsonb_build_object('answer',daily_habit.answer_json(item),'duplicate',false,
  'next_question',CASE WHEN n<5 THEN daily_habit.question_json(s.id,stamp) END,'completion',daily_habit.completion_json(s.id));
END;
$$;

CREATE FUNCTION public.vq_daily_habit_gateway_v1(p_user_id uuid,p_auth_session_id uuid,p_action text,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_user_id IS NULL OR p_auth_session_id IS NULL THEN RETURN jsonb_build_object('ok',false,'error','invalid_request'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('vq-daily-habit:'||p_user_id::text,0));
 -- Lock current Auth rows before reading the authoritative clock. Concurrent
 -- deletion/revocation cannot replace ownership partway through this operation.
 PERFORM 1 FROM auth.users WHERE id=p_user_id FOR SHARE;
 PERFORM 1 FROM auth.sessions WHERE id=p_auth_session_id AND user_id=p_user_id FOR SHARE;
 RETURN daily_habit.action_at_v1(p_user_id,p_auth_session_id,p_action,p_payload,NULL);
END;
$$;
DO $private$
DECLARE t regclass;
BEGIN
 FOR t IN SELECT c.oid::regclass FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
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
REVOKE ALL ON FUNCTION public.vq_daily_habit_gateway_v1(uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.vq_daily_habit_gateway_v1(uuid,uuid,text,jsonb) TO service_role;
COMMENT ON FUNCTION public.vq_daily_habit_gateway_v1(uuid,uuid,text,jsonb) IS
 'Free daily journey only. Edge verifies the token; matching fresh Auth account/session own each request. Five server assignments/answers produce one account-day completion. No billing, generation or notifications.';
COMMIT;
