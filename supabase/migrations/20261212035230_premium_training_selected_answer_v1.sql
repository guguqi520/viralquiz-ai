-- Return the recorded choice with an authorized, already graded answer.
-- No grading, persistence, content selection, ownership or entitlement change.
BEGIN;

DO $selected_answer_v1$
DECLARE
 gateway_oid oid:=to_regprocedure('public.vq_premium_training_gateway_v1(uuid,text,jsonb)');
 before_row pg_proc%ROWTYPE;
 after_row pg_proc%ROWTYPE;
 definition text;
 old_fragment constant text:='''is_correct'',item.is_correct,''correct_index'',grade->''correct_index''';
 new_fragment constant text:='''is_correct'',item.is_correct,''selected_index'',item.selected_index,''correct_index'',grade->''correct_index''';
BEGIN
 SELECT * INTO STRICT before_row FROM pg_proc WHERE oid=gateway_oid;
 IF encode(extensions.digest(convert_to(before_row.prosrc,'UTF8'),'sha256'),'hex')
    IS DISTINCT FROM '2c694c0294c593940e0701a6d19f3c841f98a0c79fba461cadeadb52a1d5df9c'
  OR before_row.prosecdef IS DISTINCT FROM true
  OR before_row.proconfig IS DISTINCT FROM ARRAY['search_path=pg_catalog']::text[]
  OR pg_get_userbyid(before_row.proowner) IS DISTINCT FROM 'postgres'
  OR before_row.proacl::text IS DISTINCT FROM '{postgres=X/postgres,service_role=X/postgres}'
 THEN RAISE EXCEPTION 'Unexpected training gateway source or security metadata; selected-answer update aborted'; END IF;

 definition:=pg_get_functiondef(gateway_oid);
 IF (length(before_row.prosrc)-length(replace(before_row.prosrc,old_fragment,'')))/length(old_fragment)<>2
 THEN RAISE EXCEPTION 'Expected exactly two graded-answer response builders'; END IF;
 EXECUTE replace(definition,old_fragment,new_fragment);

 SELECT * INTO STRICT after_row FROM pg_proc WHERE oid=gateway_oid;
 IF encode(extensions.digest(convert_to(after_row.prosrc,'UTF8'),'sha256'),'hex')
    IS DISTINCT FROM '159f439396ffc3f4c221afa04b6ea0bfa99cc0f15fe0397c09b8adc178715c34'
  OR (to_jsonb(after_row)-'prosrc') IS DISTINCT FROM (to_jsonb(before_row)-'prosrc')
 THEN RAISE EXCEPTION 'Training gateway response update or metadata preservation failed'; END IF;
END $selected_answer_v1$;

COMMIT;
