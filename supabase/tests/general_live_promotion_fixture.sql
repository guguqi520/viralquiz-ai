\set ON_ERROR_STOP on
-- Run after the existing real ledger/public-launch fixtures in this disposable DB.
DO $guard$
BEGIN
 IF current_database()<>'vq_live_staging_fixture' OR current_user<>'postgres'
 THEN RAISE EXCEPTION 'Disposable local ledger only'; END IF;
END $guard$;
\ir ../migrations/20261213032806_general_live_promotion_binding_v1.sql

BEGIN;
INSERT INTO auth.users(id,email_confirmed_at) VALUES
 ('00000000-0000-4000-8000-000000000051',statement_timestamp()),
 ('00000000-0000-4000-8000-000000000052',statement_timestamp()),
 ('00000000-0000-4000-8000-000000000053',statement_timestamp());
DO $tests$
DECLARE
 u uuid:='00000000-0000-4000-8000-000000000051';
 other_user uuid:='00000000-0000-4000-8000-000000000052';
 third_user uuid:='00000000-0000-4000-8000-000000000053';
 a uuid; b uuid; c uuid; r jsonb; n integer;
 choice jsonb:=jsonb_build_object('version',1,'promotion_id','promo_fixture','coupon_id','fixture_coupon',
  'code_fingerprint',repeat('a',64),'gross',299,'kind','amount','value',100,'duration','once','duration_months',NULL);
BEGIN
 IF (public.vq_live_checkout_promotion_v1('status')->>'enabled')<>'false'
 THEN RAISE EXCEPTION 'Migration must never enable promotions'; END IF;
 IF has_function_privilege('anon','public.vq_live_checkout_promotion_v1(text,uuid,text,uuid,text,jsonb,uuid)','EXECUTE')
 OR has_function_privilege('authenticated','public.vq_live_promotion_lookup_v1(text,text)','EXECUTE')
 OR has_table_privilege('service_role','general_billing.live_promotion_control_v1','UPDATE')
 OR has_table_privilege('authenticated','general_billing.live_checkout_promotions_v1','SELECT')
 THEN RAISE EXCEPTION 'Promotion state must stay private and owner-controlled'; END IF;
 a:=(public.vq_live_public_checkout_control_v1(u,'general_pass_3d')->>'attempt_id')::uuid;
 PERFORM public.vq_live_public_checkout_control_v1(u,'general_pass_3d','bind_customer',a,'cus_promoA');
 b:=(public.vq_live_public_checkout_control_v1(other_user,'general_pass_3d')->>'attempt_id')::uuid;
 PERFORM public.vq_live_public_checkout_control_v1(other_user,'general_pass_3d','bind_customer',b,'cus_promoB');
 c:=(public.vq_live_public_checkout_control_v1(third_user,'general_pass_3d')->>'attempt_id')::uuid;
 PERFORM public.vq_live_public_checkout_control_v1(third_user,'general_pass_3d','bind_customer',c,'cus_promoC');
 r:=public.vq_live_checkout_promotion_v1('reserve',u,'general_pass_3d',a,'cus_promoA',choice);
 IF r->>'reason'<>'promotion_code_unavailable' THEN RAISE EXCEPTION 'Closed promotion gate failed'; END IF;
 r:=public.vq_live_checkout_promotion_v1('reserve',other_user,'general_pass_3d',b,'cus_promoB',NULL);
 IF r->>'bound'<>'true' THEN RAISE EXCEPTION 'Full-price choice not frozen'; END IF;
 -- Only this rolled-back fixture enables its private test row.
 UPDATE general_billing.live_promotion_control_v1 SET enabled=true,installed_at=statement_timestamp()-interval '1 minute';
 r:=public.vq_live_checkout_promotion_v1('reserve',u,'general_pass_3d',a,'cus_promoA',choice);
 IF r->'selection' IS DISTINCT FROM choice THEN RAISE EXCEPTION 'Provider selection not bound'; END IF;
 r:=public.vq_live_checkout_promotion_v1('reserve',u,'general_pass_3d',a,'cus_promoA',choice);
 IF r->'selection' IS DISTINCT FROM choice THEN RAISE EXCEPTION 'Retry changed selection'; END IF;
 r:=public.vq_live_checkout_promotion_v1('reserve',u,'general_pass_3d',a,'cus_promoA',choice||'{"value":101}');
 IF r->>'reason'<>'promotion_code_conflict' THEN RAISE EXCEPTION 'Code replacement accepted'; END IF;
 r:=public.vq_live_checkout_promotion_v1('reserve',other_user,'general_pass_3d',b,'cus_promoB',choice);
 IF r->>'reason'<>'promotion_code_conflict' THEN RAISE EXCEPTION 'Full-price attempt changed to a discount'; END IF;
 r:=public.vq_live_checkout_promotion_v1('read',other_user,'general_pass_3d',a,'cus_promoA');
 IF r->>'reason'<>'promotion_code_conflict' THEN RAISE EXCEPTION 'Other account read accepted'; END IF;
 r:=public.vq_live_checkout_promotion_v1('reserve',third_user,'general_pass_3d',c,'cus_promoC',choice||'{"value":299}');
 IF r->>'reason'<>'promotion_code_invalid' THEN RAISE EXCEPTION 'Zero-payment code accepted'; END IF;
 r:=public.vq_live_checkout_promotion_v1('reserve',third_user,'general_pass_3d',c,'cus_promoC',choice||'{"value":250}');
 IF r->>'reason' IS DISTINCT FROM 'promotion_code_invalid' THEN RAISE EXCEPTION 'Sub-minimum AUD amount accepted'; END IF;
 r:=public.vq_live_checkout_promotion_v1('reserve',third_user,'general_pass_3d',c,'cus_promoC',choice||'{"kind":"percent","value":0.1}');
 IF r->>'reason' IS DISTINCT FROM 'promotion_code_invalid' THEN RAISE EXCEPTION 'Zero-rounding percentage accepted'; END IF;
 r:=public.vq_live_checkout_promotion_v1('reserve',third_user,'general_pass_3d',c,'cus_promoC',choice||'{"kind":"percent","value":84}');
 IF r->>'reason' IS DISTINCT FROM 'promotion_code_invalid' THEN RAISE EXCEPTION 'Sub-minimum percentage accepted'; END IF;
 UPDATE general_billing.live_promotion_control_v1 SET installed_at=statement_timestamp()+interval '1 minute';
 r:=public.vq_live_checkout_promotion_v1('reserve',third_user,'general_pass_3d',c,'cus_promoC',choice);
 IF r->>'reason'<>'promotion_code_conflict' THEN RAISE EXCEPTION 'Legacy uncertain attempt received a new code'; END IF;
 UPDATE general_billing.live_promotion_control_v1 SET installed_at=statement_timestamp()-interval '1 minute';
 r:=public.vq_live_checkout_promotion_v1('reserve',third_user,'general_pass_3d',c,'cus_promoC',choice||'{"value":249}');
 IF r->>'bound' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION '50-cent selection rejected'; END IF;
 r:=public.vq_live_checkout_promotion_v1('claim',third_user,'general_pass_3d',c,'cus_promoC',NULL,'00000000-0000-4000-8000-000000000061');
 IF r->>'claimed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Creation claim missing'; END IF;
 r:=public.vq_live_checkout_promotion_v1('claim',third_user,'general_pass_3d',c,'cus_promoC',NULL,'00000000-0000-4000-8000-000000000062');
 IF r->>'reason' IS DISTINCT FROM 'promotion_code_pending' THEN RAISE EXCEPTION 'Second provider creator accepted'; END IF;
 r:=public.vq_live_checkout_promotion_v1('reject',third_user,'general_pass_3d',c,'cus_promoC',NULL,'00000000-0000-4000-8000-000000000062');
 IF r->>'reason' IS DISTINCT FROM 'promotion_code_conflict' THEN RAISE EXCEPTION 'Different creator released an attempt'; END IF;
 r:=public.vq_live_checkout_promotion_v1('reject',third_user,'general_pass_3d',c,'cus_promoC',NULL,'00000000-0000-4000-8000-000000000061');
 IF r->>'released' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Definite rejection could not close attempt'; END IF;
 IF (SELECT attempt_state FROM general_billing.live_checkout_attempts_v1 WHERE attempt_id=c) IS DISTINCT FROM 'expired'
 THEN RAISE EXCEPTION 'Rejected attempt remained active'; END IF;
 PERFORM public.vq_live_public_checkout_control_v1(u,'general_pass_3d','save',a,'cus_promoA','cs_live_promoA');
 r:=public.vq_live_promotion_lookup_v1('cus_promoA','cs_live_promoA');
 IF r->'selection' IS DISTINCT FROM choice OR r->>'user_id'<>u::text
 THEN RAISE EXCEPTION 'Private Checkout lookup lost owner or selection'; END IF;
 UPDATE general_billing.live_promotion_control_v1 SET enabled=false;
 r:=public.vq_live_checkout_promotion_v1('claim',u,'general_pass_3d',a,'cus_promoA',NULL,'00000000-0000-4000-8000-000000000063');
 IF r->>'claimed'='true' THEN RAISE EXCEPTION 'Saved checkout was recreated'; END IF;
 IF public.vq_live_promotion_lookup_v1('cus_promoA','cs_live_promoA')->'selection' IS DISTINCT FROM choice
 THEN RAISE EXCEPTION 'Pausing new codes destroyed historical verification'; END IF;
 IF public.vq_live_promotion_lookup_v1('cus_promoB','cs_live_promoA') IS NOT NULL
 THEN RAISE EXCEPTION 'Cross-customer lookup succeeded'; END IF;
 SELECT count(*) INTO n FROM general_billing.live_checkout_promotions_v1 WHERE attempt_id IN(a,b,c);
 IF n<>3 THEN RAISE EXCEPTION 'Selection audit trail changed'; END IF;
END $tests$;
ROLLBACK;

-- Rows reserved only for the isolated concurrent-service-role test.
INSERT INTO auth.users(id,email_confirmed_at)
 VALUES('00000000-0000-4000-8000-000000000054',statement_timestamp()),
 ('00000000-0000-4000-8000-000000000055',statement_timestamp());
