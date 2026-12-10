\set ON_ERROR_STOP on
-- Disposable PostgreSQL only: no credentials, network, payments or real users.
DO $roles$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $roles$;
CREATE SCHEMA auth;
CREATE SCHEMA general_content;
CREATE SCHEMA general_billing;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email_confirmed_at timestamptz,raw_app_meta_data jsonb);
INSERT INTO auth.users VALUES('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',now(),'{"premium_editor":true}');
INSERT INTO auth.users VALUES('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',now(),'{}');
CREATE TABLE general_content.release_control(singleton boolean PRIMARY KEY,enabled boolean);
CREATE TABLE general_billing.release_control(singleton boolean PRIMARY KEY,enabled boolean);
INSERT INTO general_content.release_control VALUES(true,true);
INSERT INTO general_billing.release_control VALUES(true,true);
CREATE TABLE general_billing.plan_catalog(plan_id text,enabled boolean);
INSERT INTO general_billing.plan_catalog VALUES('general_pass_3d',true),('general_premium_monthly',false),('general_premium_annual',false);
CREATE TABLE general_content.questions(
 question_id text PRIMARY KEY,audience text,editorial_status text,
 is_published boolean,reviewed_at timestamptz,published_at timestamptz
);
CREATE TABLE general_content.editorial_signoffs(
 question_id text PRIMARY KEY,question_snapshot_sha256 text,reviewer_auth_user_id uuid,
 approved_at timestamptz,approval_source text,fact_check text,translation_check text,
 answer_check text,source_check text,play_value_check text
);
CREATE TABLE general_content.editorial_review_queue_v1(
 question_id text PRIMARY KEY,current_snapshot_sha256 text,
 independent_answer_verified boolean,editorial_duplicate_warning boolean,
 machine_preflight_clear boolean,editorial_status text
);
CREATE TABLE general_content.premium_release_staging_v1(
 question_id text PRIMARY KEY,snapshot_sha256 text,reviewer_auth_user_id uuid,signed_at timestamptz
);
CREATE TABLE general_billing.live_webhook_receipts(
 stripe_event_id text,subject_user_id uuid,event_type text,provider_object_id text,
 verified_livemode boolean,processing_state text,evidence_sha256 text
);
CREATE TABLE general_billing.live_membership_periods(
 user_id uuid,payment_verified boolean,access_eligible boolean,
 stripe_invoice_id text,stripe_checkout_id text,stripe_customer_id text
);
CREATE TABLE general_billing.live_fulfillment_attestations(
 stripe_event_id text,kind text,user_id uuid,stripe_customer_id text,
 evidence_sha256 text,stripe_invoice_id text,stripe_checkout_id text
);
INSERT INTO general_content.questions
SELECT 'gq-fixture-'||n,'general','approved',true,now(),now()
FROM generate_series(1,1000) n;
INSERT INTO general_content.editorial_signoffs
SELECT question_id,md5(question_id),'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'::uuid,
 reviewed_at,'authenticated_editor','PASS','PASS','PASS','PASS','PASS'
FROM general_content.questions;
INSERT INTO general_content.editorial_review_queue_v1
SELECT question_id,md5(question_id),true,false,true,'approved'
FROM general_content.questions;
INSERT INTO general_content.premium_release_staging_v1
SELECT question_id,md5(question_id),'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'::uuid,reviewed_at
FROM general_content.questions;
CREATE FUNCTION general_billing.live_general_entitlement_check_v1(uuid)
RETURNS boolean LANGUAGE sql AS $f$ SELECT false $f$;
CREATE FUNCTION public.vq_general_premium_question_read_v1(p_user_id uuid,p_question_id text)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $f$
 SELECT jsonb_build_object('ok',general_billing.live_general_entitlement_check_v1(p_user_id))
 FROM general_content.questions q WHERE q.is_published IS TRUE AND q.question_id=p_question_id
$f$;
REVOKE ALL ON FUNCTION public.vq_general_premium_question_read_v1(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vq_general_premium_question_read_v1(uuid,text) TO service_role;
\ir ../migrations/20261210_general_live_private_signed_preflight_v4.sql
CREATE TEMP TABLE before_report AS
SELECT public.vq_premium_release_preflight_v1('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa') AS report;
\ir ../design/general-launch-authorization-reviewed.sql
DO $assert$
DECLARE before_value jsonb; after_value jsonb; unauthorized boolean:=false;
BEGIN
 SELECT report INTO before_value FROM before_report;
 after_value:=public.vq_premium_release_preflight_v1('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa');
 IF before_value->>'release_blocker_count'<>'5'
 OR after_value->>'release_blocker_count'<>'4' THEN
  RAISE EXCEPTION 'Expected exactly five blockers before and four after';
 END IF;
 IF (before_value->'blockers') - 'separate_production_launch_authorization_not_recorded'
    IS DISTINCT FROM after_value->'blockers' THEN
  RAISE EXCEPTION 'Any blocker other than missing operator authority changed';
 END IF;
 IF after_value->>'operator_launch_authorized'<>'true'
 OR after_value #>> '{launch_authorization,reference}'<>'operator_chat_20261210'
 OR after_value #>> '{launch_authorization,status}'<>'authorized_with_live_e2e_deferred' THEN
  RAISE EXCEPTION 'Existing operator authorization not represented accurately';
 END IF;
 IF (after_value - ARRAY['operator_launch_authorized','launch_authorization','blockers','release_blocker_count'])
    IS DISTINCT FROM
    (before_value - ARRAY['blockers','release_blocker_count']) THEN
  RAISE EXCEPTION 'Readiness or verification evidence changed during authorization recording';
 END IF;
 IF after_value->>'verified_live_payment_events'<>'0'
 OR after_value->>'member_reader_verified'<>'false'
 OR after_value->>'revocation_test_verified'<>'false'
 OR after_value->>'live_checkout_verified'<>'false'
 OR after_value->>'can_publish'<>'false'
 OR after_value->>'publication_executed'<>'false' THEN
  RAISE EXCEPTION 'Operator authorization was misrepresented as technical acceptance';
 END IF;
 IF EXISTS(SELECT 1 FROM general_billing.live_membership_periods)
 OR EXISTS(SELECT 1 FROM general_billing.live_webhook_receipts)
 OR EXISTS(SELECT 1 FROM general_billing.live_fulfillment_attestations)
 OR (SELECT count(*) FROM general_billing.plan_catalog WHERE enabled)<>1
 OR (SELECT count(*) FROM general_content.questions WHERE is_published)<>1000
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton) IS DISTINCT FROM true
 OR (SELECT enabled FROM general_content.release_control WHERE singleton) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Payment, content, plans or release switches changed';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role')
   AND (has_table_privilege(r.rolname,'general_billing.launch_authorizations_v1','SELECT')
     OR has_table_privilege(r.rolname,'general_billing.launch_authorizations_v1','INSERT')
     OR has_table_privilege(r.rolname,'general_billing.launch_authorizations_v1','UPDATE')
     OR has_table_privilege(r.rolname,'general_billing.launch_authorizations_v1','DELETE'))) THEN
  RAISE EXCEPTION 'Client/server API role received direct authorization-ledger privileges';
 END IF;
 IF NOT (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class
   WHERE oid='general_billing.launch_authorizations_v1'::regclass)
 OR has_function_privilege('anon','public.vq_premium_release_preflight_v1(uuid)','EXECUTE')
 OR has_function_privilege('authenticated','public.vq_premium_release_preflight_v1(uuid)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.vq_premium_release_preflight_v1(uuid)','EXECUTE') THEN
  RAISE EXCEPTION 'Authorization report security boundary changed';
 END IF;
 BEGIN
  PERFORM public.vq_premium_release_preflight_v1('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb');
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM='Editor account not authorized' THEN unauthorized:=true; ELSE RAISE; END IF;
 END;
 IF NOT unauthorized THEN RAISE EXCEPTION 'Non-editor accessed the report'; END IF;
 -- Revocation restores the exact missing-authorization blocker.
 UPDATE general_billing.launch_authorizations_v1 SET revoked_at=clock_timestamp();
 after_value:=public.vq_premium_release_preflight_v1('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa');
 IF after_value->>'operator_launch_authorized'<>'false'
 OR after_value->>'release_blocker_count'<>'5'
 OR NOT (after_value->'blockers' ? 'separate_production_launch_authorization_not_recorded') THEN
  RAISE EXCEPTION 'Revoked authorization was still accepted';
 END IF;
 RAISE NOTICE 'PASS: authorization recorded, exactly one blocker removed, E2E remains pending, grants and gates unchanged, RLS/ACL and revocation enforced';
END $assert$;
