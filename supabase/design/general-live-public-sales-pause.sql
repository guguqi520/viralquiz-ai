-- Owner-only operational rollback: stop new sales while honoring already-paid
-- orders and keeping subscription cancellation available. No ledger mutation.
BEGIN;
DO $pause$
BEGIN
 IF current_user<>'postgres' THEN RAISE EXCEPTION 'Database owner only' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(867541,20261210);
 PERFORM 1 FROM general_billing.public_launch_control_v1 WHERE singleton FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Public launch control missing'; END IF;
 -- Do not silently reverse a separate emergency fulfillment or portal pause.
 IF NOT EXISTS(SELECT 1 FROM general_billing.public_launch_control_v1
  WHERE singleton AND fulfillment_enabled AND portal_enabled)
 THEN RAISE EXCEPTION 'Independent fulfillment/portal pause requires review'; END IF;
 UPDATE general_billing.public_launch_control_v1
 SET checkout_enabled=false,updated_at=statement_timestamp() WHERE singleton;
 IF NOT EXISTS(SELECT 1 FROM general_billing.public_launch_control_v1
  WHERE singleton AND NOT checkout_enabled AND fulfillment_enabled AND portal_enabled)
 THEN RAISE EXCEPTION 'Sales-only pause not applied'; END IF;
END $pause$;
COMMIT;
SELECT public.vq_live_public_launch_status_v1() AS launch_status;
