-- Synthetic acceptance records, not live question generation or review evidence.
WITH generated AS(SELECT n,jsonb_build_object('id','temporary','tier','free',
 'question',jsonb_build_array('Synthetic arithmetic fixture number '||n,'合成测试题目编号'||n),
 'options','[["Zero","零"],["One","一"],["Two","二"],["Three","三"]]'::jsonb,'correct',n%4,
 'explanation',jsonb_build_array('Synthetic answer explanation for fixture '||n,'本题为合成测试说明'||n),
 'category',(ARRAY['logic','math','patterns','science','words'])[(n%5)+1],
 'difficulty','easy','reasoning_key','synthetic-reasoning-'||n) q FROM generate_series(1,250)n),
hashed AS(SELECT n,q,daily_habit.sha((q-'id')::text) hash FROM generated)
INSERT INTO general_content.daily_accepted_questions_v1
SELECT 'fq-auto-'||left(hash,32),'2029-12-20'::date+(n/50),'free',hash,jsonb_set(q,'{id}',to_jsonb('fq-auto-'||left(hash,32))),
 jsonb_build_object('approval_source','ai_independent_review_v1','checks','{"structure":"PASS","answer":"PASS","translation":"PASS","source":"SELF_CONTAINED","safety":"PASS","play_value":"PASS","novelty":"PASS"}'::jsonb,
 'review_notes','Synthetic independent review fixture, not a live generation or approval.',
 'generation_request_id','synthetic-generation-'||n,'blind_request_id','synthetic-blind-'||n,'review_request_id','synthetic-review-'||n),
 'synthetic-reasoning-'||n,q->>'category','easy','2029-12-20','2029-12-21',repeat('a',40) FROM hashed;
