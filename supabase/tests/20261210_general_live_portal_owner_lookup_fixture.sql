-- Disposable PostgreSQL only; no Live Stripe network, keys or customer data.
\set ON_ERROR_STOP on
BEGIN;
DO $roles$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $roles$;
CREATE SCHEMA general_billing;
CREATE TABLE general_billing.live_customer_bindings (
 user_id uuid PRIMARY KEY,stripe_customer_id text,stripe_account_id text,provider_verified boolean
);
CREATE TABLE general_billing.live_checkout_reservations(
 user_id uuid,stripe_customer_id text,stripe_subscription_id text,
 stripe_checkout_id text,plan_id text,stripe_price_id text,adult_access boolean
);
CREATE TABLE general_billing.live_membership_periods(
 user_id uuid,stripe_customer_id text,stripe_subscription_id text,
 plan_id text,payment_verified boolean,adult_access boolean
);
\ir ../migrations/20261210_general_live_portal_owner_lookup_v1.sql
DO $tests$
DECLARE
 v uuid:='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
 stranger uuid:='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
 response jsonb;
BEGIN
 response:=public.vq_general_live_portal_customer_lookup_v1(v);
 IF response->>'reason' IS DISTINCT FROM 'verified_subscription_not_found' THEN
   RAISE EXCEPTION 'Unbound customer should be denied: %',response;
 END IF;
 INSERT INTO general_billing.live_customer_bindings VALUES(
   v,'cus_TestOwner123','acct_1Ujciy6Y3OnFo1tH',false);
 INSERT INTO general_billing.live_checkout_reservations VALUES(
   v,'cus_TestOwner123','sub_TestOwned123','cs_live_Abc123',
   'general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',false);
 INSERT INTO general_billing.live_membership_periods VALUES(
   v,'cus_TestOwner123','sub_TestOwned123','general_premium_monthly',true,false);
 response:=public.vq_general_live_portal_customer_lookup_v1(v);
 IF response->>'ok' IS DISTINCT FROM 'false' THEN
   IF response->>'reason' IS DISTINCT FROM 'verified_subscription_not_found' THEN
     RAISE EXCEPTION 'Unverified customer incorrectly exposed';
   END IF;
 END IF;
 UPDATE general_billing.live_customer_bindings SET provider_verified=true;
 response:=public.vq_general_live_portal_customer_lookup_v1(v);
 IF response->>'ok' IS DISTINCT FROM 'true' OR response->>'customer_id' IS DISTINCT FROM 'cus_TestOwner123'
 THEN RAISE EXCEPTION 'Verified paid subscription must be manageable: %',response;END IF;
 response:=public.vq_general_live_portal_customer_lookup_v1(stranger);
 IF response->>'reason' IS DISTINCT FROM 'verified_subscription_not_found'
 THEN RAISE EXCEPTION 'Cross-user customer leak'; END IF;
 UPDATE general_billing.live_membership_periods SET payment_verified=false;
 response:=public.vq_general_live_portal_customer_lookup_v1(v);
 IF response->>'reason' IS DISTINCT FROM 'verified_subscription_not_found'
 THEN RAISE EXCEPTION 'No verified payment cannot authorize lookup';END IF;
 UPDATE general_billing.live_membership_periods SET payment_verified=true;
 UPDATE general_billing.live_checkout_reservations SET stripe_price_id='price_WRONG123';
 response:=public.vq_general_live_portal_customer_lookup_v1(v);
 IF response->>'reason' IS DISTINCT FROM 'verified_subscription_not_found'
 THEN RAISE EXCEPTION 'Unsupported catalog should be denied';END IF;
 UPDATE general_billing.live_checkout_reservations
 SET plan_id='general_pass_3d',stripe_price_id='price_1Ukjbl6Y3OnFo1tHua6zVpMY';
 UPDATE general_billing.live_membership_periods SET plan_id='general_pass_3d';
 response:=public.vq_general_live_portal_customer_lookup_v1(v);
 IF response->>'reason' IS DISTINCT FROM 'verified_subscription_not_found'
 THEN RAISE EXCEPTION 'One-time pass cannot open subscription management'; END IF;
 IF pg_catalog.has_function_privilege('anon',
    'public.vq_general_live_portal_customer_lookup_v1(uuid)','EXECUTE')
 OR pg_catalog.has_function_privilege('authenticated',
    'public.vq_general_live_portal_customer_lookup_v1(uuid)','EXECUTE')
 OR NOT pg_catalog.has_function_privilege('service_role',
    'public.vq_general_live_portal_customer_lookup_v1(uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'Privileged function permissions changed';END IF;
 RAISE NOTICE 'PASS: paid owner only, provider match, cross-user isolation, nonrecurring denial, service-role-only';
END $tests$;
ROLLBACK;
