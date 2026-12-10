-- Execute only after 20261210_general_premium_solution_collision_warning.sql.
-- Transaction intentionally ROLLBACKs all synthetic private test rows.
BEGIN;
INSERT INTO general_content.editorial_candidates
 (batch_id,ordinal,question_data,review_state,audience,source_note)
SELECT 'premium_collision_probe_dec10',1,question_data,
 'pending_review','general','Rollback-only exact-solution collision probe'
FROM general_content.editorial_candidates
WHERE batch_id='premium_25mechanisms_dec10' AND ordinal=25;

INSERT INTO general_content.editorial_candidates
 (batch_id,ordinal,question_data,review_state,audience,source_note)
VALUES ('premium_collision_probe_dec10',2,
 jsonb_build_object(
   'question',jsonb_build_array('A synthetic distinctly worded QA fixture only.',
                              '仅用于回滚测试的不同题目。'),
   'options',jsonb_build_array(
     jsonb_build_array('first', '第一'),jsonb_build_array('second','第二'),
     jsonb_build_array('third','第三'),jsonb_build_array('fourth','第四')),
   'correct',1,'category','qa_only',
   'explanation',jsonb_build_array(
     'Synthetic unique reference explanation for the rollback-only database test.',
     '这是一段独特的中文测试解析，仅用于回滚的数据库测试。'),
   'sources',jsonb_build_array('https://example.org/not-public')
 ),'pending_review','general','Rollback-only distinct control fixture');

INSERT INTO general_content.independent_answer_checks
 (batch_id,ordinal,question_stem_sha256,algorithm,
  independent_answer_verified,editorial_duplicate_warning,
  human_approved,publication_authorized)
SELECT c.batch_id,c.ordinal,
 encode(digest(c.question_data #>> '{question,0}','sha256'),'hex'),
 'private_exact_solution_collision_probe',
 true,false,false,false
FROM general_content.editorial_candidates c
WHERE c.batch_id='premium_collision_probe_dec10'
ORDER BY c.ordinal;

DO $verify$
DECLARE warning_count int; clean_count int;
BEGIN
  SELECT count(*) FILTER (WHERE ordinal=1 AND editorial_duplicate_warning),
         count(*) FILTER (WHERE ordinal=2 AND NOT editorial_duplicate_warning)
    INTO warning_count,clean_count
  FROM general_content.independent_answer_checks
  WHERE batch_id='premium_collision_probe_dec10';
  IF warning_count<>1 OR clean_count<>1 THEN
    RAISE EXCEPTION 'Premium solution collision trigger failed: warnings %, clean %',
                    warning_count,clean_count;
  END IF;
  IF (SELECT count(*) FROM general_content.questions WHERE is_published)<>0 THEN
    RAISE EXCEPTION 'Unrelated Premium content became public';
  END IF;
END $verify$;
ROLLBACK;
