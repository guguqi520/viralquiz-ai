-- Synthetic preflight for the Premium ONLINE EDITOR gateway.
-- Existing live DB contains 81 normal Premium questions. This file never
-- changes real questions, authenticates a reviewer, or grants access.
BEGIN;
DO $verify$
DECLARE out_status jsonb; out_rows jsonb; n integer;
BEGIN
 IF has_function_privilege('anon',
   'public.vq_premium_editor_gateway_v1(uuid,text,jsonb)','EXECUTE')
 OR has_function_privilege('authenticated',
   'public.vq_premium_editor_gateway_v1(uuid,text,jsonb)','EXECUTE')
 OR NOT has_function_privilege('service_role',
   'public.vq_premium_editor_gateway_v1(uuid,text,jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'The editor gateway is not service-role only'; END IF;

 out_status:=public.vq_premium_editor_gateway_v1(
   '0ad0e1c7-6713-4b9d-bf88-0f8ffc2de244'::uuid,'status','{}'::jsonb);
 IF (out_status->>'ok')::boolean IS DISTINCT FROM true OR
    (out_status->'stats'->>'total')::int<1
 THEN RAISE EXCEPTION 'Authorized editor cannot inspect private catalog stats'; END IF;

 out_rows:=public.vq_premium_editor_gateway_v1(
   '0ad0e1c7-6713-4b9d-bf88-0f8ffc2de244'::uuid,
   'list','{"filter":"ready","limit":2,"offset":0}'::jsonb);
 IF jsonb_array_length(out_rows->'items')<>2 OR
    (out_rows->'items'->0->>'question_en') IS NULL OR
    (out_rows->'items'->0->>'snapshot_sha256') IS NULL
 THEN RAISE EXCEPTION 'Private editor review page shape is invalid'; END IF;

 BEGIN
  PERFORM public.vq_premium_editor_gateway_v1(
    '00000000-0000-4000-8000-000000000001'::uuid,'list','{}'::jsonb);
  RAISE EXCEPTION 'Untrusted user became an editor';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM NOT LIKE '%Editor account not authorized%' THEN RAISE; END IF;
 END;

 BEGIN
  PERFORM public.vq_premium_editor_gateway_v1(
    '0ad0e1c7-6713-4b9d-bf88-0f8ffc2de244'::uuid,'approve',
    '{"reviews":[]}'::jsonb);
  RAISE EXCEPTION 'Empty approval list was accepted';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM NOT LIKE '%Batch must contain 1 to 100 reviewed questions%'
    THEN RAISE; END IF;
 END;

 BEGIN
  PERFORM public.vq_premium_editor_gateway_v1(
    '0ad0e1c7-6713-4b9d-bf88-0f8ffc2de244'::uuid,'reject',
    '{"question_id":"gq-invalid-000000000000","snapshot_sha256":"bad",
    "review_notes":"This is a synthetic denial test, not a review."}'::jsonb);
  RAISE EXCEPTION 'Invalid question hash was accepted';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM NOT LIKE '%valid snapshot and substantive review reason%'
    THEN RAISE; END IF;
 END;

 SELECT count(*) INTO n FROM general_content.editorial_signoffs;
 IF n<>0 THEN RAISE EXCEPTION 'An editorial signoff appeared unexpectedly'; END IF;
 SELECT count(*) INTO n FROM general_content.editorial_rejections_v1;
 IF n<>0 THEN RAISE EXCEPTION 'A review rejection appeared unexpectedly'; END IF;
 IF (SELECT count(*) FROM general_content.questions WHERE is_published)>0
 THEN RAISE EXCEPTION 'Unreviewed Premium content was published'; END IF;
END $verify$;
ROLLBACK;
