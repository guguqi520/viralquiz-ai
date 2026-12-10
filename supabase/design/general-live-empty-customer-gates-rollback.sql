-- OPERATOR ROLLBACK for the no-saleable-plan, zero-customer canary
-- only. Never automatically run against legitimate existing paying members.
DO $rollback$
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'Owner only' USING ERRCODE='42501';END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(867541,20261210);
 IF (SELECT count(*) FROM general_billing.plan_catalog WHERE enabled)<>0
 OR (SELECT count(*) FROM general_billing.live_checkout_reservations)<>0
 OR (SELECT count(*) FROM general_billing.live_customer_bindings)<>0
 OR (SELECT count(*) FROM general_billing.live_membership_periods)<>0
 OR (SELECT count(*) FROM general_billing.live_webhook_receipts)<>0
 THEN RAISE EXCEPTION 'Paid canary started; do not reset gates without reconciling member rights';END IF;
 IF (SELECT enabled FROM general_content.release_control WHERE singleton=true) IS DISTINCT FROM true
 OR (SELECT enabled FROM general_billing.release_control WHERE singleton=true) IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'Unexpected gate state';END IF;
 UPDATE general_content.release_control SET enabled=false,updated_at=statement_timestamp()
 WHERE singleton=true AND enabled=true;
 UPDATE general_billing.release_control SET enabled=false,updated_at=statement_timestamp()
 WHERE singleton=true AND enabled=true;
END $rollback$;
