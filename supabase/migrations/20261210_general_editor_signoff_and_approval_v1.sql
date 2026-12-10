-- PRIVATE ordinary Premium: individually attributable final editorial approvals.
-- Does not preapprove any draft, publish any question, enable checkout,
-- grant a subscription, or expose content to anon/authenticated clients.
-- An actual editor must be assigned premium_editor=true in the SERVER-MANAGED
-- auth.users.raw_app_meta_data and independently review each approved item.
BEGIN;
DO $before$
BEGIN
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM false
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton=true) IS DISTINCT FROM false
 OR (SELECT enabled FROM premium_private.release_control WHERE singleton=true) IS DISTINCT FROM false THEN
  RAISE EXCEPTION 'Cannot install editorial signoffs while any release control is open';
 END IF;
 IF EXISTS (SELECT 1 FROM general_content.questions WHERE editorial_status='approved' OR is_published) THEN
  RAISE EXCEPTION 'Existing approvals require separate evidence reconciliation';
 END IF;
END $before$;

CREATE TABLE general_content.editorial_signoffs (
 question_id text NOT NULL REFERENCES general_content.questions(question_id) ON DELETE RESTRICT,
 question_snapshot_sha256 text NOT NULL
   CHECK (question_snapshot_sha256 ~ '^[a-f0-9]{64}$'),
 reviewer_auth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 fact_check text NOT NULL CHECK(fact_check='PASS'),
 translation_check text NOT NULL CHECK(translation_check='PASS'),
 answer_check text NOT NULL CHECK(answer_check='PASS'),
 source_check text NOT NULL CHECK(source_check='PASS'),
 play_value_check text NOT NULL CHECK(play_value_check='PASS'),
 review_notes text NOT NULL CHECK(length(btrim(review_notes)) BETWEEN 20 AND 2000),
 approval_source text NOT NULL DEFAULT 'authenticated_editor'
   CHECK(approval_source='authenticated_editor'),
 approved_at timestamptz NOT NULL,
 PRIMARY KEY (question_id,question_snapshot_sha256),
 CONSTRAINT editor_signoff_reviewer_question_unique UNIQUE (question_id,approved_at)
);
ALTER TABLE general_content.editorial_signoffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE general_content.editorial_signoffs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON general_content.editorial_signoffs FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION general_content.question_content_sha256_v1(q general_content.questions)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SECURITY INVOKER
SET search_path = pg_catalog
AS $fn$
 SELECT encode(extensions.digest(
  convert_to(
   jsonb_build_array(q.question_en,q.question_zh,q.options_en,q.options_zh,
     q.correct_index,q.explanation_en,q.explanation_zh,
     q.hints_en,q.hints_zh,q.source_urls)::text, 'UTF8'),
  'sha256'),'hex');
$fn$;
REVOKE ALL ON FUNCTION general_content.question_content_sha256_v1(general_content.questions)
FROM PUBLIC,anon,authenticated,service_role;

-- This is a hard database fence even for a stray direct SQL status UPDATE.
-- An approved/published row must have an exact reviewed snapshot and timestamp.
CREATE FUNCTION general_content.require_editorial_signoff_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog
AS $fn$
BEGIN
 IF NEW.editorial_status='approved' OR NEW.is_published=true THEN
  IF NEW.audience<>'general' OR NEW.reviewed_at IS NULL OR
     NOT EXISTS (
       SELECT 1 FROM general_content.editorial_signoffs s
       WHERE s.question_id=NEW.question_id
         AND s.question_snapshot_sha256=general_content.question_content_sha256_v1(NEW)
         AND s.approved_at=NEW.reviewed_at
     ) THEN
     RAISE EXCEPTION 'An exact authenticated editor signoff is required before approval';
  END IF;
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION general_content.require_editorial_signoff_v1()
FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER trg_general_require_editorial_signoff_v1
BEFORE INSERT OR UPDATE OF editorial_status,is_published,reviewed_at,
 question_en,question_zh,options_en,options_zh,correct_index,
 explanation_en,explanation_zh,hints_en,hints_zh,source_urls
ON general_content.questions
FOR EACH ROW EXECUTE FUNCTION general_content.require_editorial_signoff_v1();

-- PostgreSQL-admin-only invoker function; intentionally NOT reachable through
-- any public Edge handler or PostgREST RPC. It checks SERVER-MANAGED app_metadata
-- rather than user-editable metadata. Do not backfill editor roles automatically.
CREATE FUNCTION general_content.record_verified_editorial_approval_v1(
 p_question_id text,
 p_reviewer_auth_user_id uuid,
 p_expected_snapshot_sha256 text,
 p_checks jsonb,
 p_review_notes text
) RETURNS text
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog
AS $fn$
DECLARE q general_content.questions%ROWTYPE;
        checked_count integer;
        cross_duplicates integer;
        stamp timestamptz;
        fingerprint text;
BEGIN
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM false
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton=true) IS DISTINCT FROM false
 OR (SELECT enabled FROM premium_private.release_control WHERE singleton=true) IS DISTINCT FROM false THEN
  RAISE EXCEPTION 'Release controls changed; editorial approval refused';
 END IF;
 IF auth.uid() IS NOT NULL AND auth.uid() IS DISTINCT FROM p_reviewer_auth_user_id THEN
  RAISE EXCEPTION 'Authenticated reviewer identity mismatch';
 END IF;
 IF NOT EXISTS (
   SELECT 1 FROM auth.users u
   WHERE u.id=p_reviewer_auth_user_id
   AND u.raw_app_meta_data @> '{"premium_editor":true}'::jsonb
 ) THEN RAISE EXCEPTION 'Trusted authenticated editor role missing'; END IF;
 IF jsonb_typeof(p_checks) IS DISTINCT FROM 'object' OR
    p_checks->>'fact_check' IS DISTINCT FROM 'PASS' OR
    p_checks->>'translation_check' IS DISTINCT FROM 'PASS' OR
    p_checks->>'answer_check' IS DISTINCT FROM 'PASS' OR
    p_checks->>'source_check' IS DISTINCT FROM 'PASS' OR
    p_checks->>'play_value_check' IS DISTINCT FROM 'PASS' THEN
    RAISE EXCEPTION 'All five signed editorial checks are required'; END IF;
 IF p_review_notes IS NULL OR length(btrim(p_review_notes)) NOT BETWEEN 20 AND 2000 THEN
    RAISE EXCEPTION 'Substantive editorial notes are required'; END IF;
 SELECT * INTO q FROM general_content.questions
 WHERE question_id=p_question_id FOR UPDATE;
 IF NOT FOUND OR q.editorial_status<>'pending_review' OR q.is_published<>false OR
    q.reviewed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Question missing or no longer awaiting review';
 END IF;
 fingerprint:=general_content.question_content_sha256_v1(q);
 IF p_expected_snapshot_sha256 IS DISTINCT FROM fingerprint THEN
    RAISE EXCEPTION 'Question snapshot changed after editorial review';
 END IF;

 -- Lock machine QA against concurrent flag edits while attaching an approval.
 LOCK TABLE general_content.independent_answer_checks IN SHARE MODE;
 -- Every question field must match the source candidate and never mix 18+.
 SELECT count(*) INTO checked_count
 FROM general_content.editorial_candidates c
 JOIN general_content.independent_answer_checks v USING(batch_id,ordinal)
 WHERE q.question_en=c.question_data#>>'{question,0}'
   AND q.question_zh=c.question_data#>>'{question,1}'
   AND q.correct_index=(c.question_data->>'correct')::smallint
   AND q.options_en=(SELECT jsonb_agg(o.item->0) FROM jsonb_array_elements(c.question_data->'options') AS o(item))
   AND q.options_zh=(SELECT jsonb_agg(o.item->1) FROM jsonb_array_elements(c.question_data->'options') AS o(item))
   AND q.hints_en=(SELECT jsonb_agg(h.item->0) FROM jsonb_array_elements(c.question_data->'hints') AS h(item))
   AND q.hints_zh=(SELECT jsonb_agg(h.item->1) FROM jsonb_array_elements(c.question_data->'hints') AS h(item))
   AND q.explanation_en=c.question_data#>>'{explanation,0}'
   AND q.explanation_zh=c.question_data#>>'{explanation,1}'
   AND q.source_urls=c.question_data->'sources'
   AND c.review_state='pending_review'
   AND c.audience='general'
   AND c.question_data->>'audience_tag'='general'
   AND v.independent_answer_verified=true AND v.editorial_duplicate_warning=false
   AND v.question_stem_sha256=encode(extensions.digest(convert_to(q.question_en,'UTF8'),'sha256'),'hex');
 IF checked_count<>1 THEN
   RAISE EXCEPTION 'Machine QA or canonical candidate mismatch';
 END IF;
 -- Content-equivalent duplicates must be reviewed and rewritten, even if
 -- their question stems differ and older warning flags were omitted.
 SELECT count(*) INTO cross_duplicates
 FROM general_content.editorial_candidates source
 JOIN general_content.editorial_candidates dup
   ON (source.batch_id,source.ordinal)<>(dup.batch_id,dup.ordinal)
 WHERE source.question_data#>>'{question,0}'=q.question_en
   AND source.question_data->'options'=dup.question_data->'options'
   AND source.question_data->'explanation'=dup.question_data->'explanation'
   AND source.question_data->'correct'=dup.question_data->'correct';
 IF cross_duplicates<>0 THEN
   RAISE EXCEPTION 'Duplicate exact solution still exists in another candidate';
 END IF;
 stamp:=clock_timestamp();
 INSERT INTO general_content.editorial_signoffs
   (question_id,question_snapshot_sha256,reviewer_auth_user_id,
    fact_check,translation_check,answer_check,source_check,play_value_check,
    review_notes,approved_at)
 VALUES
   (q.question_id,fingerprint,p_reviewer_auth_user_id,'PASS','PASS','PASS','PASS','PASS',
    p_review_notes,stamp);
 UPDATE general_content.questions
    SET editorial_status='approved', reviewed_at=stamp, is_published=false
  WHERE question_id=p_question_id;
 RETURN 'approved_private_not_published';
END $fn$;
REVOKE ALL ON FUNCTION general_content.record_verified_editorial_approval_v1(
 text,uuid,text,jsonb,text)
FROM PUBLIC,anon,authenticated,service_role;

-- For 1000-question publication, an authenticated editor's completed private
-- review packet can be applied in cohorts of up to 100 in ONE atomic
-- transaction. A failed item aborts the entire batch (no partial signoffs).
CREATE FUNCTION general_content.record_verified_editorial_approvals_batch_v1(
 p_reviewer_auth_user_id uuid,
 p_reviews jsonb
) RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog
AS $fn$
DECLARE one_review jsonb;
        total integer:=0;
BEGIN
 IF jsonb_typeof(p_reviews) IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'Expected a JSON array of individual reviewed items';
 END IF;
 IF jsonb_array_length(p_reviews) NOT BETWEEN 1 AND 100 THEN
  RAISE EXCEPTION 'Batch must contain 1 to 100 reviewed questions';
 END IF;
 FOR one_review IN SELECT value FROM jsonb_array_elements(p_reviews) AS item(value) LOOP
   IF jsonb_typeof(one_review) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Every editorial record must be an object';
   END IF;
   PERFORM general_content.record_verified_editorial_approval_v1(
     one_review->>'question_id',
     p_reviewer_auth_user_id,
     one_review->>'content_sha256',
     one_review->'checks',
     one_review->>'review_notes'
   );
   total:=total+1;
 END LOOP;
 RETURN total;
END $fn$;
REVOKE ALL ON FUNCTION general_content.record_verified_editorial_approvals_batch_v1(uuid,jsonb)
FROM PUBLIC,anon,authenticated,service_role;


-- Dashboard-only private queue. No questions, answers, hints or sources leak
-- through this projection. Security INVOKER ensures view cannot bypass RLS.
CREATE VIEW general_content.editorial_review_queue_v1
 WITH (security_invoker=true) AS
 SELECT
  q.question_id, c.batch_id, c.ordinal,
  q.editorial_status,
  general_content.question_content_sha256_v1(q) AS current_snapshot_sha256,
  v.independent_answer_verified,
  v.editorial_duplicate_warning,
  (q.editorial_status='pending_review'
   AND q.is_published=false
   AND q.reviewed_at IS NULL
   AND v.independent_answer_verified=true
   AND v.editorial_duplicate_warning=false
   AND c.audience='general'
   AND q.audience='general'
   AND NOT EXISTS(
    SELECT 1 FROM general_content.editorial_candidates other
    WHERE (other.batch_id,other.ordinal)<>(c.batch_id,c.ordinal)
      AND other.question_data->'options'=c.question_data->'options'
      AND other.question_data->'explanation'=c.question_data->'explanation'
      AND other.question_data->'correct'=c.question_data->'correct'
   )
  ) AS machine_preflight_clear
 FROM general_content.questions q
 JOIN general_content.editorial_candidates c
    ON q.question_en=c.question_data#>>'{question,0}'
   AND q.question_zh=c.question_data#>>'{question,1}'
 JOIN general_content.independent_answer_checks v USING(batch_id,ordinal);
REVOKE ALL ON general_content.editorial_review_queue_v1
FROM PUBLIC,anon,authenticated,service_role;

COMMIT;
