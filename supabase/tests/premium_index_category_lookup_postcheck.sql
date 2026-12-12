-- Read-only post-deployment checks. Contains no account identifier.
WITH routine AS (
 SELECT p.*,pg_get_functiondef(p.oid) AS definition
 FROM pg_proc p WHERE p.oid='public.vq_general_premium_question_index_v1(uuid,integer)'::regprocedure
)
SELECT
 md5(definition)='34e06c97338119aea05a990d85cc370f' AS exact_optimized_definition,
 pg_get_userbyid(proowner)='postgres' AS owner_unchanged,
 prosecdef AS security_definer_unchanged,
 proconfig=ARRAY['search_path=pg_catalog'] AS search_path_unchanged,
 provolatile='v' AND proparallel='u' AS execution_attributes_unchanged,
 proacl::text='{postgres=X/postgres,service_role=X/postgres}' AS acl_unchanged,
 NOT has_function_privilege('anon',oid,'EXECUTE') AS anon_denied,
 NOT has_function_privilege('authenticated',oid,'EXECUTE') AS authenticated_denied,
 has_function_privilege('service_role',oid,'EXECUTE') AS service_allowed,
 EXISTS(
  SELECT 1 FROM pg_constraint c
  WHERE c.conrelid='general_content.daily_accepted_questions_v1'::regclass
   AND c.contype IN ('p','u') AND c.convalidated AND NOT c.condeferrable
   AND c.conkey=ARRAY[(SELECT a.attnum FROM pg_attribute a
    WHERE a.attrelid=c.conrelid AND a.attname='question_id' AND NOT a.attisdropped)]::smallint[]
 ) AS daily_identity_unique
FROM routine;
