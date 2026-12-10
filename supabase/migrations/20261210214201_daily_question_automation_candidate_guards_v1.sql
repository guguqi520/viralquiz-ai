BEGIN;
CREATE FUNCTION general_content.prevent_daily_content_rewrite_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
BEGIN
 IF (to_jsonb(NEW)-ARRAY['published_at','release_ref']) IS DISTINCT FROM
    (to_jsonb(OLD)-ARRAY['published_at','release_ref']) THEN
  RAISE EXCEPTION 'Accepted content is immutable; new content requires fresh review' USING ERRCODE='23514';
 END IF;
 IF OLD.published_at IS NOT NULL AND NEW.published_at IS DISTINCT FROM OLD.published_at THEN
  RAISE EXCEPTION 'Publication timestamp is immutable' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $fn$;
CREATE TRIGGER trg_daily_content_immutable_v1 BEFORE UPDATE
 ON general_content.daily_accepted_questions_v1 FOR EACH ROW
 EXECUTE FUNCTION general_content.prevent_daily_content_rewrite_v1();

CREATE FUNCTION general_content.daily_candidate_shape_valid_v1(p jsonb,tier text)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
DECLARE one jsonb; lang integer; step integer; minimum integer;
BEGIN
 IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR tier IS NULL OR tier NOT IN ('free','premium')
 OR NOT (p ?& ARRAY['id','tier','question','options','correct','explanation','category','difficulty','reasoning_key'])
 OR EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k<>ALL(ARRAY['id','tier','question','options','correct','explanation','category','difficulty','reasoning_key','hints']))
 OR p->>'tier' IS DISTINCT FROM tier
 OR jsonb_typeof(p->'id') IS DISTINCT FROM 'string' OR length(p->>'id') NOT BETWEEN 1 AND 200
 OR jsonb_typeof(p->'category') IS DISTINCT FROM 'string' OR p->>'category' NOT IN ('logic','math','patterns','science','words','trivia')
 OR jsonb_typeof(p->'difficulty') IS DISTINCT FROM 'string' OR p->>'difficulty' NOT IN ('easy','medium','hard')
 OR jsonb_typeof(p->'reasoning_key') IS DISTINCT FROM 'string' OR length(btrim(p->>'reasoning_key')) NOT BETWEEN 6 AND 200
 OR jsonb_typeof(p->'correct') IS DISTINCT FROM 'number' OR (p->>'correct') !~ '^[0-3]$'
 THEN RETURN false; END IF;
 IF jsonb_typeof(p->'question') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'question')<>2
 OR jsonb_typeof(p->'explanation') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'explanation')<>2
 OR jsonb_typeof(p->'options') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'options')<>4
 THEN RETURN false; END IF;
 FOR lang IN 0..1 LOOP
  IF jsonb_typeof(p->'question'->lang) IS DISTINCT FROM 'string'
    OR length(btrim(p->'question'->>lang)) NOT BETWEEN (CASE lang WHEN 0 THEN 12 ELSE 3 END) AND 350
    OR jsonb_typeof(p->'explanation'->lang) IS DISTINCT FROM 'string'
    OR length(btrim(p->'explanation'->>lang)) NOT BETWEEN
       (CASE WHEN tier='premium' THEN CASE lang WHEN 0 THEN 120 ELSE 45 END ELSE CASE lang WHEN 0 THEN 12 ELSE 3 END END) AND 900
  THEN RETURN false; END IF;
  FOR one IN SELECT value FROM jsonb_array_elements(p->'options') LOOP
   IF jsonb_typeof(one) IS DISTINCT FROM 'array' OR jsonb_array_length(one)<>2
     OR jsonb_typeof(one->lang) IS DISTINCT FROM 'string'
     OR length(btrim(one->>lang)) NOT BETWEEN 1 AND 200 THEN RETURN false; END IF;
  END LOOP;
  IF (SELECT count(DISTINCT lower(btrim(value->>lang))) FROM jsonb_array_elements(p->'options'))<>4 THEN RETURN false; END IF;
 END LOOP;
 IF tier='premium' THEN
  IF jsonb_typeof(p->'hints') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'hints')<>3 THEN RETURN false; END IF;
  FOR step IN 0..2 LOOP
   one:=p->'hints'->step;
   IF jsonb_typeof(one) IS DISTINCT FROM 'array' OR jsonb_array_length(one)<>2 THEN RETURN false; END IF;
   FOR lang IN 0..1 LOOP
    minimum:=CASE lang WHEN 0 THEN (ARRAY[14,19,24])[step+1] ELSE (ARRAY[6,9,12])[step+1] END;
    IF jsonb_typeof(one->lang) IS DISTINCT FROM 'string' OR length(btrim(one->>lang)) NOT BETWEEN minimum AND 500
      OR lower(btrim(one->>lang))=lower(btrim(p->'options'->((p->>'correct')::integer)->>lang))
    THEN RETURN false; END IF;
   END LOOP;
  END LOOP;
  FOR lang IN 0..1 LOOP
   IF (SELECT count(DISTINCT lower(btrim(value->>lang))) FROM jsonb_array_elements(p->'hints'))<>3 THEN RETURN false; END IF;
  END LOOP;
 ELSIF p ? 'hints' AND p->'hints'<>'[]'::jsonb THEN RETURN false;
 END IF;
 RETURN true;
EXCEPTION WHEN OTHERS THEN RETURN false;
END $fn$;
REVOKE ALL ON FUNCTION general_content.prevent_daily_content_rewrite_v1(),general_content.daily_candidate_shape_valid_v1(jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON TABLE general_content.machine_approvals_v1 IS
 'Machine-only, three independent API responses plus strict structural checks. Never attributed to a human editor.';
COMMENT ON TABLE general_content.daily_api_calls_v1 IS
 'Durable spend reservations: unknown/lost responses retain their maximum liability; settled costs are immutable.';
COMMIT;