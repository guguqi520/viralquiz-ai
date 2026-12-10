-- Operator-only rollback of the PRIVATE 3-day catalog canary.
-- Safe only until a real paying customer/order exists.
DO $rollback$
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'Owner only' USING ERRCODE='42501';END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(867541,20261210);
 IF (SELECT count(*) FROM general_billing.live_checkout_reservations)<>0
 OR (SELECT count(*) FROM general_billing.live_customer_bindings)<>0
 OR (SELECT count(*) FROM general_billing.live_membership_periods)<>0
 OR (SELECT count(*) FROM general_billing.live_webhook_receipts)<>0
 THEN RAISE EXCEPTION 'Cannot roll back after customer/payment activity without preserving member rights';END IF;
 IF (SELECT count(*) FROM general_billing.plan_catalog WHERE enabled)<>1
 OR NOT EXISTS(SELECT 1 FROM general_billing.plan_catalog
               WHERE plan_id='general_pass_3d' AND enabled=true)
 THEN RAISE EXCEPTION 'Unexpected plan catalog state';END IF;
 UPDATE general_billing.plan_catalog SET enabled=false
 WHERE plan_id='general_pass_3d' AND enabled=true;
 EXECUTE 'ALTER TABLE general_billing.plan_catalog DROP CONSTRAINT plan_catalog_canary_only_enabled_check';
 EXECUTE 'ALTER TABLE general_billing.plan_catalog ADD CONSTRAINT plan_catalog_enabled_check CHECK (enabled=false)';
END $rollback$;
