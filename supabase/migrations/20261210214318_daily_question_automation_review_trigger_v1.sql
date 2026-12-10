BEGIN;
CREATE OR REPLACE FUNCTION general_content.require_editorial_signoff_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
BEGIN
 IF NEW.editorial_status='approved' OR NEW.is_published THEN
  IF NOT general_content.is_current_review_approved_v1(NEW) THEN
   RAISE EXCEPTION 'An exact current review is required before approval' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $fn$;
CREATE OR REPLACE TRIGGER trg_general_require_editorial_signoff_v1
 BEFORE INSERT OR UPDATE OF editorial_status,is_published,reviewed_at,published_at,
 question_en,question_zh,options_en,options_zh,correct_index,
 explanation_en,explanation_zh,hints_en,hints_zh,source_urls,source_mode
 ON general_content.questions FOR EACH ROW
 EXECUTE FUNCTION general_content.require_editorial_signoff_v1();
REVOKE ALL ON FUNCTION general_content.require_editorial_signoff_v1() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;