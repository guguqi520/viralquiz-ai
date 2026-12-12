-- DISPOSABLE EMPTY DATABASE ONLY. Includes every previous training SQL fixture.
\set ON_ERROR_STOP on
\ir premium_training_practice_db_fixture.sql

CREATE TEMP TABLE selected_answer_before(
 session_id uuid,question_id text,question_ids jsonb,selected_index integer,correct_index integer,
 fresh_answer jsonb,saved_answer jsonb,item_json jsonb,queue_json jsonb,function_metadata jsonb);

-- Record a wrong answer through the previous gateway to model an existing install.
DO $before_update$
DECLARE
 member constant uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
 started jsonb; loaded jsonb; answered jsonb; sid uuid; qid text; answer_key integer; wrong integer;
BEGIN
 started:=public.vq_premium_training_gateway_v1(member,'start',jsonb_build_object(
  'track','logic','unit_id','logic-ordering','mode','learn','locale','en','request_id',gen_random_uuid()));
 PERFORM public.all_tracks_assert(started->>'ok'='true','selected-answer fixture starts owned guided session');
 sid:=(started#>>'{session,id}')::uuid;qid:=started#>>'{session,question_ids,0}';
 SELECT correct_index INTO STRICT answer_key FROM general_content.questions WHERE question_id=qid;
 wrong:=(answer_key+1)%4;
 loaded:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',sid,'question_id',qid));
 PERFORM public.all_tracks_assert(loaded->>'ok'='true' AND loaded->'answer'='null'::jsonb,'new question has no saved grade');
 answered:=public.vq_premium_training_gateway_v1(member,'answer',jsonb_build_object(
  'session_id',sid,'question_id',qid,'selected_index',wrong,'confidence','sure'));
 loaded:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',sid,'question_id',qid));
 PERFORM public.all_tracks_assert(answered->>'ok'='true' AND answered->>'is_correct'='false'
  AND NOT answered ? 'selected_index' AND NOT (loaded->'answer') ? 'selected_index',
  'baseline reproduces missing selected choice for fresh and saved wrong answers');
 INSERT INTO selected_answer_before SELECT sid,qid,started#>'{session,question_ids}',wrong,answer_key,
  answered,loaded->'answer',to_jsonb(i),to_jsonb(q),
  (SELECT to_jsonb(p)-'prosrc' FROM pg_proc p WHERE p.oid='public.vq_premium_training_gateway_v1(uuid,text,jsonb)'::regprocedure)
  FROM premium_learning.items i JOIN premium_learning.review_queue q ON q.user_id=member AND q.question_id=i.question_id
  WHERE i.session_id=sid AND i.question_id=qid;
END $before_update$;

\ir ../supabase/design/premium-training-selected-answer-v1.sql

DO $after_update$
DECLARE
 member constant uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
 other_member constant uuid:='dddddddd-dddd-4ddd-dddd-dddddddddddd';
 outsider constant uuid:='cccccccc-cccc-4ccc-cccc-cccccccccccc';
 old selected_answer_before%ROWTYPE; loaded jsonb; answered jsonb; denied jsonb;
 qid text; answer_key integer; chosen integer; position integer; action text;
BEGIN
 SELECT * INTO STRICT old FROM selected_answer_before;
 loaded:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',old.session_id,'question_id',old.question_id));
 PERFORM public.all_tracks_assert(loaded->>'ok'='true'
  AND (loaded#>>'{answer,selected_index}')::integer=old.selected_index
  AND (loaded#>>'{answer,correct_index}')::integer=old.correct_index
  AND loaded#>>'{answer,is_correct}'='false'
  AND ((loaded->'answer')-'selected_index')=old.saved_answer,
  'reopening a pre-update wrong answer returns the original choice with all other grade fields unchanged');

 answered:=public.vq_premium_training_gateway_v1(member,'answer',jsonb_build_object(
  'session_id',old.session_id,'question_id',old.question_id,'selected_index',old.selected_index,'confidence','sure'));
 PERFORM public.all_tracks_assert(answered->>'ok'='true'
  AND (answered->>'selected_index')::integer=old.selected_index
  AND (answered-'selected_index')=old.fresh_answer,
  'idempotent retry adds the recorded choice and preserves the original answer response');
 answered:=public.vq_premium_training_gateway_v1(member,'answer',jsonb_build_object(
  'session_id',old.session_id,'question_id',old.question_id,'selected_index',old.correct_index,'confidence','sure'));
 PERFORM public.all_tracks_assert(answered->>'reason'='answer_conflict' AND NOT answered ? 'selected_index',
  'changing an already recorded wrong answer remains a conflict');
 PERFORM public.all_tracks_assert((SELECT to_jsonb(i)=old.item_json FROM premium_learning.items i
  WHERE i.session_id=old.session_id AND i.question_id=old.question_id)
  AND (SELECT to_jsonb(q)=old.queue_json FROM premium_learning.review_queue q
   WHERE q.user_id=member AND q.question_id=old.question_id),
  'migration, saved read, retry and conflict leave persisted grade and review progress unchanged');

 FOREACH action IN ARRAY ARRAY['get','answer'] LOOP
  denied:=public.vq_premium_training_gateway_v1(other_member,action,
   jsonb_build_object('session_id',old.session_id,'question_id',old.question_id)
   ||CASE WHEN action='answer' THEN jsonb_build_object('selected_index',old.selected_index,'confidence','sure') ELSE '{}'::jsonb END);
  PERFORM public.all_tracks_assert(denied=jsonb_build_object('ok',false,'reason','session_not_available'),
   'other member cannot read or answer the owned session');
  denied:=public.vq_premium_training_gateway_v1(outsider,action,
   jsonb_build_object('session_id',old.session_id,'question_id',old.question_id)
   ||CASE WHEN action='answer' THEN jsonb_build_object('selected_index',old.selected_index,'confidence','sure') ELSE '{}'::jsonb END);
  PERFORM public.all_tracks_assert(denied=jsonb_build_object('ok',false,'reason','entitlement_not_available'),
   'entitlement denial exposes no selected answer');
 END LOOP;

 -- Exercise fresh wrong and correct submissions after the update.
 FOR position IN 1..2 LOOP
  qid:=old.question_ids->>position;
  SELECT correct_index INTO STRICT answer_key FROM general_content.questions WHERE question_id=qid;
  chosen:=CASE WHEN position=1 THEN (answer_key+1)%4 ELSE answer_key END;
  loaded:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',old.session_id,'question_id',qid));
  PERFORM public.all_tracks_assert(loaded->>'ok'='true' AND loaded->'answer'='null'::jsonb
   AND NOT (loaded->'question') ?| ARRAY['selected_index','correct_index','is_correct']
   AND NOT loaded ?| ARRAY['selected_index','correct_index','is_correct'],
   'unanswered question exposes neither a selected choice nor an answer key');
  answered:=public.vq_premium_training_gateway_v1(member,'answer',jsonb_build_object(
   'session_id',old.session_id,'question_id',qid,'selected_index',chosen,'confidence','sure'));
  PERFORM public.all_tracks_assert(answered->>'ok'='true' AND (answered->>'selected_index')::integer=chosen
   AND (answered->>'correct_index')::integer=answer_key AND (answered->>'is_correct')::boolean=(position=2),
   'fresh answer returns the persisted choice and unchanged correctness');
  loaded:=public.vq_premium_training_gateway_v1(member,'get',jsonb_build_object('session_id',old.session_id,'question_id',qid));
  PERFORM public.all_tracks_assert((loaded#>>'{answer,selected_index}')::integer=chosen
   AND (loaded#>>'{answer,is_correct}')::boolean=(position=2),
   'fresh wrong and correct answers retain their selected choice after reload');
 END LOOP;
 PERFORM public.all_tracks_assert((SELECT (to_jsonb(p)-'prosrc')=old.function_metadata FROM pg_proc p
  WHERE p.oid='public.vq_premium_training_gateway_v1(uuid,text,jsonb)'::regprocedure),
  'function identity, signature, owner, privileges and security settings are preserved');
END $after_update$;

SELECT 'selected-answer upgrade and response regression checks passed' AS result;
