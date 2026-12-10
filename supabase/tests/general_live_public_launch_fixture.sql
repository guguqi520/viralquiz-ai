\set ON_ERROR_STOP on
-- Run after the six actual ledger fixtures in the disposable CI database.
-- Uses synthetic references and the real ledger/fulfillment functions only.
DO $guard$
BEGIN
 IF current_database()<>'vq_live_staging_fixture' OR current_user<>'postgres'
 OR EXISTS(SELECT 1 FROM auth.users)
 OR EXISTS(SELECT 1 FROM general_billing.live_checkout_reservations)
 OR EXISTS(SELECT 1 FROM general_billing.live_membership_periods)
 OR EXISTS(SELECT 1 FROM general_billing.live_webhook_receipts)
 THEN RAISE EXCEPTION 'Disposable empty ledger fixture required'; END IF;
END $guard$;
-- Refresh the exact current production helper: the older staging fixture is
-- intentionally closed-gate only, whereas production permits matching open gates.
CREATE OR REPLACE FUNCTION general_billing.stage_live_subscription_binding(p_event text, p_created timestamp with time zone, p_user uuid, p_customer text, p_plan text, p_price text, p_checkout text, p_subscription text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r general_billing.live_checkout_reservations%rowtype;
begin
 if current_user<>'postgres' then raise exception 'Owner only' using errcode='42501'; end if;
 -- Same global lock as stage_live_reconciled_event.
 perform pg_catalog.pg_advisory_xact_lock(867541,20261210);
 perform 1 from general_billing.release_control where singleton for share;
 perform 1 from general_content.release_control where singleton for share;
 perform true;
 if false is distinct from false
 or (select enabled from general_billing.release_control where singleton=true)
    is distinct from (select enabled from general_content.release_control where singleton=true)
 then raise exception 'Ordinary release gates inconsistent or adult release open' using errcode='42501'; end if;
 if p_event is null or p_event !~ '^evt_[A-Za-z0-9]+$'
 or p_created is null or not pg_catalog.isfinite(p_created) or p_created>pg_catalog.clock_timestamp()
 or p_user is null or p_customer is null or p_customer !~ '^cus_[A-Za-z0-9]+$'
 or p_checkout is null or p_checkout !~ '^cs_live_[A-Za-z0-9]+$'
 or p_subscription is null or p_subscription !~ '^sub_[A-Za-z0-9]+$'
 or p_plan is null or p_price is null or not (
 (p_plan='general_premium_monthly' and p_price='price_1Ukjbn6Y3OnFo1tHtILgD77t')
 or (p_plan='general_premium_annual' and p_price='price_1Ukjbp6Y3OnFo1tHLn93KS8w'))
 then raise exception 'Invalid binding evidence' using errcode='22023'; end if;
 perform 1 from general_billing.plan_catalog where plan_id=p_plan and enabled=(select enabled from general_billing.release_control where singleton=true)
 and currency='AUD' and grants_adult_access=false;
 if not found then raise exception 'Disabled ordinary plan required'; end if;
 select * into r from general_billing.live_checkout_reservations
 where stripe_checkout_id=p_checkout for update;
 if not found or r.user_id is distinct from p_user or r.stripe_customer_id is distinct from p_customer
 or r.plan_id is distinct from p_plan or r.stripe_price_id is distinct from p_price
 or p_created<r.created_at-interval '2 minutes'
 then raise exception 'Original reservation mismatch' using errcode='22023'; end if;
 if r.stripe_subscription_id is not null then
  if r.stripe_subscription_id=p_subscription and r.binding_event_id=p_event
  and r.binding_event_created_at=p_created then return 'already_bound_no_access'; end if;
  raise exception 'Immutable subscription binding conflict' using errcode='23505';
 end if;
 update general_billing.live_checkout_reservations set stripe_subscription_id=p_subscription,
 binding_event_id=p_event,binding_event_created_at=p_created
 where reservation_id=r.reservation_id;
 return 'binding_staged_no_access';
end$function$;
ALTER TABLE auth.users ADD COLUMN email_confirmed_at timestamptz;
ALTER TABLE general_billing.plan_catalog ADD COLUMN amount_minor integer;
UPDATE general_billing.plan_catalog SET amount_minor=CASE plan_id
 WHEN 'general_pass_3d' THEN 299 WHEN 'general_premium_monthly' THEN 999 ELSE 7999 END;
UPDATE general_billing.plan_catalog SET enabled=true WHERE plan_id='general_pass_3d';
ALTER TABLE general_billing.plan_catalog ADD CONSTRAINT plan_catalog_canary_only_enabled_check
 CHECK (enabled=false OR plan_id='general_pass_3d');
UPDATE general_content.release_control SET enabled=true WHERE singleton;
UPDATE general_billing.release_control SET enabled=true WHERE singleton;
CREATE TABLE general_billing.launch_authorizations_v1(
 authorization_ref text PRIMARY KEY,authorization_source text NOT NULL,
 authorization_scope text NOT NULL,authorization_status text NOT NULL,
 deferred_checks jsonb NOT NULL,recorded_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 revoked_at timestamptz
);
INSERT INTO general_billing.launch_authorizations_v1 VALUES(
 'operator_chat_20261210','explicit_user_instruction','ordinary_premium_production_launch',
 'authorized_with_live_e2e_deferred','["no_verified_live_payment_event","paid_member_content_reader_e2e_not_verified","refund_and_expiration_revocation_not_end_to_end_verified"]',
 statement_timestamp(),NULL);
\ir ../design/general-live-public-launch-reviewed.sql

BEGIN;
INSERT INTO auth.users(id,email_confirmed_at) VALUES
 ('00000000-0000-4000-8000-000000000031',statement_timestamp()),
 ('00000000-0000-4000-8000-000000000032',statement_timestamp()),
 ('00000000-0000-4000-8000-000000000033',NULL),
 ('00000000-0000-4000-8000-000000000034',statement_timestamp());
DO $tests$
DECLARE
 u uuid:='00000000-0000-4000-8000-000000000031';
 other_user uuid:='00000000-0000-4000-8000-000000000032';
 monthly_user uuid:='00000000-0000-4000-8000-000000000034';
 first_attempt uuid; second_attempt uuid; other_attempt uuid; monthly_attempt uuid;
 -- A single DO statement shares statement_timestamp() with nested RPCs.
 -- Attempts use whole-second creation times; model Stripe's earliest possible
 -- signed paid event in that same second, never before the attempt exists.
 r jsonb; same jsonb; t timestamptz:=date_trunc('second',statement_timestamp());
BEGIN
 r:=public.vq_live_public_launch_status_v1();
 IF r->>'checkout_authorized'<>'true' OR r->>'fulfillment_authorized'<>'true'
 OR r->>'customer_self_service_authorized'<>'true' OR r->>'live_e2e_verified'<>'false'
 OR r->>'terms_url'<>'https://playviralquiz.com/premium-billing-terms.html'
 OR (SELECT count(*) FROM general_billing.plan_catalog WHERE enabled)<>3
 THEN RAISE EXCEPTION 'Wrong launch status or plan catalog: %',r; END IF;
 IF EXISTS(SELECT 1 FROM general_billing.live_membership_periods)
 OR EXISTS(SELECT 1 FROM general_billing.live_fulfillment_attestations)
 THEN RAISE EXCEPTION 'Launch fabricated payment evidence'; END IF;
 IF pg_catalog.has_function_privilege('anon','public.vq_live_public_checkout_control_v1(uuid,text,text,uuid,text,text)','EXECUTE')
 OR pg_catalog.has_function_privilege('authenticated','public.vq_live_public_checkout_control_v1(uuid,text,text,uuid,text,text)','EXECUTE')
 OR NOT pg_catalog.has_function_privilege('service_role','public.vq_live_public_checkout_control_v1(uuid,text,text,uuid,text,text)','EXECUTE')
 OR pg_catalog.has_function_privilege('service_role','public.vq_live_fulfill_3day_v2(text,timestamptz,uuid,text,text,timestamptz,text)','EXECUTE')
 OR pg_catalog.has_function_privilege('service_role','public.vq_live_fulfill_subscription_v1(text,timestamptz,uuid,text,text,text,text,text,text,timestamptz,timestamptz)','EXECUTE')
 OR pg_catalog.has_table_privilege('service_role','general_billing.public_launch_control_v1','UPDATE')
 OR pg_catalog.has_table_privilege('authenticated','general_billing.live_checkout_attempts_v1','SELECT')
 THEN RAISE EXCEPTION 'Public launch privilege boundary failed'; END IF;
 r:=public.vq_live_public_checkout_control_v1('00000000-0000-4000-8000-000000000033','general_pass_3d');
 IF r->>'reason'<>'verified_user_required' THEN RAISE EXCEPTION 'Unconfirmed user can reserve'; END IF;
 r:=public.vq_live_public_checkout_control_v1(u,'invalid_plan');
 IF r->>'reason'<>'plan_not_available' THEN RAISE EXCEPTION 'Unknown plan can reserve'; END IF;

 r:=public.vq_live_public_checkout_control_v1(u,'general_pass_3d');
 first_attempt:=(r->>'attempt_id')::uuid;
 same:=public.vq_live_public_checkout_control_v1(u,'general_pass_3d');
 IF first_attempt IS NULL OR same->>'attempt_id'<>r->>'attempt_id'
 OR same->>'expires_at'<>r->>'expires_at'
 THEN RAISE EXCEPTION 'Same-plan retry not idempotent'; END IF;
 r:=public.vq_live_public_checkout_control_v1(u,'general_premium_monthly');
 IF r->>'reason'<>'pending_checkout' THEN RAISE EXCEPTION 'Concurrent different plan can reserve'; END IF;
 r:=public.vq_live_public_checkout_control_v1(u,'general_pass_3d','expire',first_attempt);
 IF r->>'reason'<>'checkout_not_expired' THEN RAISE EXCEPTION 'Unsaved checkout rotated before recovery window'; END IF;
 r:=public.vq_live_public_checkout_control_v1(u,'general_pass_3d','save',first_attempt,'cus_PublicOne','cs_live_PublicOne');
 IF r->>'ok'<>'false' THEN RAISE EXCEPTION 'Checkout saved before customer binding'; END IF;
 r:=public.vq_live_public_checkout_control_v1(u,'general_pass_3d','bind_customer',first_attempt,'cus_PublicOne');
 IF r->>'bound_customer_id'<>'cus_PublicOne' THEN RAISE EXCEPTION 'Customer binding not durable'; END IF;
 r:=public.vq_live_public_checkout_control_v1(other_user,'general_pass_3d');
 other_attempt:=(r->>'attempt_id')::uuid;
 BEGIN
  PERFORM public.vq_live_public_checkout_control_v1(other_user,'general_pass_3d','bind_customer',other_attempt,'cus_PublicOne');
  RAISE EXCEPTION 'Cross-owner customer accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 r:=public.vq_live_public_checkout_control_v1(other_user,'general_pass_3d','save',first_attempt,'cus_PublicOne','cs_live_PublicOne');
 IF r->>'reason'<>'attempt_not_found' THEN RAISE EXCEPTION 'Another user can mutate attempt'; END IF;
 r:=public.vq_live_public_checkout_control_v1(u,'general_pass_3d','save',first_attempt,'cus_PublicOne','cs_live_PublicOne');
 same:=public.vq_live_public_checkout_control_v1(u,'general_pass_3d','save',first_attempt,'cus_PublicOne','cs_live_PublicOne');
 IF r->>'ok'<>'true' OR same->>'ok'<>'true'
 OR (SELECT count(*) FROM general_billing.live_checkout_reservations WHERE user_id=u)<>1
 OR EXISTS(SELECT 1 FROM general_billing.live_checkout_reservations WHERE customer_charge_authorized)
 OR EXISTS(SELECT 1 FROM general_billing.live_membership_periods)
 THEN RAISE EXCEPTION 'Reservation is not idempotent or grants unpaid access'; END IF;
 BEGIN
  PERFORM public.vq_live_public_checkout_control_v1(u,'general_pass_3d','save',first_attempt,'cus_PublicOne','cs_live_PublicOther');
  RAISE EXCEPTION 'Attempt checkout ID changed';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 -- Cancel/back repeats the exact durable owned checkout, not another session.
 r:=public.vq_live_public_checkout_control_v1(u,'general_pass_3d');
 IF r->>'checkout_id'<>'cs_live_PublicOne' THEN RAISE EXCEPTION 'Resume lost existing session'; END IF;
 r:=public.vq_live_public_checkout_control_v1(u,'general_pass_3d','expire',first_attempt,NULL,'cs_live_Wrong');
 IF r->>'reason'<>'checkout_not_expired' THEN RAISE EXCEPTION 'Wrong session can clear attempt'; END IF;
 -- Represents an Edge-verified expired session, without any payment.
 r:=public.vq_live_public_checkout_control_v1(u,'general_pass_3d','expire',first_attempt,NULL,'cs_live_PublicOne');
 IF r->>'attempt_state'<>'expired' THEN RAISE EXCEPTION 'Verified expired session cannot clear'; END IF;
 r:=public.vq_live_public_checkout_control_v1(u,'general_pass_3d');
 second_attempt:=(r->>'attempt_id')::uuid;
 IF second_attempt=first_attempt OR r->>'bound_customer_id'<>'cus_PublicOne'
 THEN RAISE EXCEPTION 'Expired session did not permit fresh intent with same customer'; END IF;
 PERFORM public.vq_live_public_checkout_control_v1(u,'general_pass_3d','save',second_attempt,'cus_PublicOne','cs_live_PublicPaid');

 -- Pausing new sales leaves paid fulfillment and customer cancellation active.
 UPDATE general_billing.public_launch_control_v1 SET checkout_enabled=false;
 r:=public.vq_live_public_launch_status_v1();
 IF r->>'checkout_authorized'<>'false' OR r->>'fulfillment_authorized'<>'true'
 OR r->>'customer_self_service_authorized'<>'true' THEN RAISE EXCEPTION 'Sales pause blocks existing customers'; END IF;
 BEGIN
  PERFORM public.vq_live_public_checkout_control_v1(other_user,'general_pass_3d');
  RAISE EXCEPTION 'Sales pause bypassed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 r:=public.vq_live_public_fulfill_3day_v1('evt_PublicPaid',t,u,'cus_PublicOne','cs_live_PublicPaid',t,'checkout.session.completed');
 IF r->>'fulfilled'<>'true' OR NOT general_billing.live_general_entitlement_check_v1(u)
 THEN RAISE EXCEPTION 'Paid grant blocked by new-sales pause'; END IF;
 PERFORM public.vq_live_public_fulfill_3day_v1('evt_PublicPaid',t,u,'cus_PublicOne','cs_live_PublicPaid',t,'checkout.session.completed');
 IF (SELECT count(*) FROM general_billing.live_membership_periods WHERE user_id=u)<>1
 THEN RAISE EXCEPTION 'Signed event replay duplicated paid period'; END IF;
 UPDATE general_billing.public_launch_control_v1 SET checkout_enabled=true;
 r:=public.vq_live_public_checkout_control_v1(u,'general_premium_annual');
 IF r->>'reason'<>'existing_membership' THEN RAISE EXCEPTION 'Active member offered duplicate purchase'; END IF;
 -- Simulate time passage only in disposable rows; no production clock or data.
 UPDATE general_billing.live_membership_periods SET period_start=period_start-interval '4 days',period_end=period_end-interval '4 days'
 WHERE user_id=u;
 r:=public.vq_live_public_checkout_control_v1(u,'general_pass_3d');
 IF r->>'ok'<>'true' OR (r->>'attempt_id')::uuid=second_attempt
 THEN RAISE EXCEPTION 'Expired paid pass cannot be purchased again'; END IF;

 -- Auth revocation blocks positive grants atomically without editing receipts.
 UPDATE general_billing.launch_authorizations_v1 SET revoked_at=statement_timestamp();
 r:=public.vq_live_public_launch_status_v1();
 IF r->>'operator_launch_authorized'<>'false' OR r->>'fulfillment_authorized'<>'false'
 OR r->>'customer_self_service_authorized'<>'true'
 THEN RAISE EXCEPTION 'Revoked launch still authorized or portal blocked'; END IF;
 BEGIN
  PERFORM public.vq_live_public_fulfill_3day_v1('evt_PublicRevoked',t,u,'cus_PublicOne','cs_live_PublicPaid',t,'checkout.session.completed');
  RAISE EXCEPTION 'Revoked launch granted access';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF EXISTS(SELECT 1 FROM general_billing.live_webhook_receipts WHERE stripe_event_id='evt_PublicRevoked')
 THEN RAISE EXCEPTION 'Revoked authorization left partial receipt'; END IF;
 UPDATE general_billing.launch_authorizations_v1 SET revoked_at=NULL;

 -- Monthly initial invoice and renewal use unchanged paid evidence functions.
 r:=public.vq_live_public_checkout_control_v1(monthly_user,'general_premium_monthly');
 monthly_attempt:=(r->>'attempt_id')::uuid;
 PERFORM public.vq_live_public_checkout_control_v1(monthly_user,'general_premium_monthly','bind_customer',monthly_attempt,'cus_PublicMonth');
 PERFORM public.vq_live_public_checkout_control_v1(monthly_user,'general_premium_monthly','save',monthly_attempt,'cus_PublicMonth','cs_live_PublicMonth');
 IF EXISTS(SELECT 1 FROM general_billing.live_checkout_reservations
  WHERE stripe_checkout_id='cs_live_PublicMonth' AND created_at>t)
 THEN RAISE EXCEPTION 'Fixture paid event predates its checkout attempt'; END IF;
 r:=public.vq_live_public_fulfill_subscription_v1('evt_PublicMonth',t,monthly_user,'cus_PublicMonth','cs_live_PublicMonth',
  'sub_PublicMonth','in_PublicMonth','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',t,t+interval '1 month');
 IF r->>'fulfilled'<>'true' OR NOT general_billing.live_general_entitlement_check_v1(monthly_user)
 THEN RAISE EXCEPTION 'Public monthly invoice not fulfilled'; END IF;
 UPDATE general_billing.public_launch_control_v1 SET fulfillment_enabled=false;
 r:=public.vq_live_public_launch_status_v1();
 IF r->>'checkout_authorized'<>'false' OR r->>'fulfillment_authorized'<>'false'
 OR r->>'customer_self_service_authorized'<>'true'
 THEN RAISE EXCEPTION 'Fulfillment pause permits new sales or blocks portal'; END IF;
 BEGIN
  PERFORM public.vq_live_public_checkout_control_v1(other_user,'general_pass_3d');
  RAISE EXCEPTION 'Atomic checkout assertion bypassed fulfillment pause';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.vq_live_public_fulfill_subscription_v1('evt_PublicMonthRenew',t,monthly_user,'cus_PublicMonth','cs_live_PublicMonth',
   'sub_PublicMonth','in_PublicMonthRenew','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',t+interval '1 month',t+interval '2 months');
  RAISE EXCEPTION 'Fulfillment pause bypassed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE general_billing.public_launch_control_v1 SET fulfillment_enabled=true;
 PERFORM public.vq_live_public_fulfill_subscription_v1('evt_PublicMonthRenew',t,monthly_user,'cus_PublicMonth','cs_live_PublicMonth',
  'sub_PublicMonth','in_PublicMonthRenew','general_premium_monthly','price_1Ukjbn6Y3OnFo1tHtILgD77t',t+interval '1 month',t+interval '2 months');
 -- Scheduled cancellation creates no suppression until Stripe's actual deleted
 -- event at period end. Negative processing remains independent of sales pause.
 UPDATE general_billing.public_launch_control_v1 SET checkout_enabled=false,fulfillment_enabled=false;
 PERFORM general_billing.stage_live_reconciled_event('evt_PublicRefund','charge.refunded',t,monthly_user,'cus_PublicMonth',
  NULL,NULL,NULL,NULL,'in_PublicMonth',NULL,NULL,'refund');
 IF general_billing.live_general_entitlement_check_v1(monthly_user)
 THEN RAISE EXCEPTION 'Refunded current invoice retained access'; END IF;
 IF NOT EXISTS(SELECT 1 FROM general_billing.live_membership_periods
  WHERE stripe_invoice_id='in_PublicMonthRenew' AND payment_verified AND access_eligible)
 THEN RAISE EXCEPTION 'Invoice-scoped refund poisoned separate renewal'; END IF;
 IF (SELECT deferred_checks FROM general_billing.launch_authorizations_v1)
  <> '["no_verified_live_payment_event","paid_member_content_reader_e2e_not_verified","refund_and_expiration_revocation_not_end_to_end_verified"]'::jsonb
 THEN RAISE EXCEPTION 'Deferred E2E evidence was rewritten'; END IF;
 RAISE NOTICE 'PASS: plans, private controls, durable intents, ownership, resume, expiry, renewal, revocation, refunds, role boundaries';
END $tests$;
ROLLBACK;

-- Retained only in this disposable database for separate-process concurrency.
INSERT INTO auth.users(id,email_confirmed_at)
 VALUES('00000000-0000-4000-8000-000000000039',statement_timestamp());
SELECT 'PASS: public launch SQL regression; no production connection or real payment' AS result;
