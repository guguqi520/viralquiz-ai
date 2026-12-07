-- ViralQuiz Premium Stage 38: rollback-only DB reconciliation exercise.
-- Run ONLY via the Mac psql client authenticated as vq_stripe_test_worker
-- to the Sydney Session pooler. NOT in the Supabase SQL Editor.
-- This DOES issue temporary DB writes inside a transaction, but ends with
-- ROLLBACK; it never contacts Stripe and never creates a real subscription.
-- Do not run just a selection of lines. In case of any ERROR:
-- do NOT retry; execute ROLLBACK; in psql and report the error.
\set ON_ERROR_STOP on
\prompt 'Enter Supabase TEST user UUID (not a password): ' vq_stage38_uid

BEGIN;
SET LOCAL vq.stage38_uid = :'vq_stage38_uid';

DO $vq38$
DECLARE
  v_user uuid;
  v_customer text;
  v_subscription text;
  v_event_one text;
  v_event_retry text;
  v_event_late text;
  v_event_cancel text;
  v_outcome text;
  v_now timestamptz := clock_timestamp();
  v_end timestamptz := clock_timestamp() + interval '31 days';
  v_n integer;
BEGIN
  IF session_user <> 'vq_stripe_test_worker'
     OR current_user <> 'vq_stripe_test_worker' THEN
    RAISE EXCEPTION 'Run as the real restricted TEST worker, not an admin';
  END IF;
  IF premium_private.test_worker_readiness() IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'TEST worker readiness failed; no tests executed';
  END IF;

  v_user := current_setting('vq.stage38_uid')::uuid;
  v_customer := premium_private.test_customer_lookup(v_user)->>'customer_id';
  IF v_customer IS NULL OR v_customer !~ '^cus_[A-Za-z0-9]+$' THEN
    RAISE EXCEPTION 'No pre-existing TEST Customer mapping';
  END IF;

  -- Unique synthetic identifiers; do NOT correspond to real Stripe events.
  -- All transient snapshot/receipt rows are rolled back at script end.
  v_n := pg_catalog.txid_current()::integer;
  v_subscription := 'sub_VQ38DBOnly' || v_n::text;
  v_event_one    := 'evt_VQ38One' || v_n::text;
  v_event_retry  := 'evt_VQ38Retry' || v_n::text;
  v_event_late   := 'evt_VQ38Late' || v_n::text;
  v_event_cancel := 'evt_VQ38Cancel' || v_n::text;

  -- First synthetic snapshot returns recorded_without_entitlement.
  v_outcome := premium_private.test_record_snapshot(
    v_event_one, 'customer.subscription.created', v_now,
    v_customer, v_subscription, 'active', v_end, false);
  IF v_outcome IS DISTINCT FROM 'recorded_without_entitlement' THEN
    RAISE EXCEPTION 'Stage38 first snapshot failed';
  END IF;
  RAISE NOTICE 'PASS 1: synthetic event written within rollback transaction';

  -- Exact same event ID is idempotent.
  v_outcome := premium_private.test_record_snapshot(
    v_event_one, 'customer.subscription.created', v_now,
    v_customer, v_subscription, 'active', v_end, false);
  IF v_outcome IS DISTINCT FROM 'duplicate' THEN
    RAISE EXCEPTION 'Stage38 duplicate event was not deduplicated';
  END IF;
  RAISE NOTICE 'PASS 2: duplicate event rejected';

  -- Inject an application failure after a successful private writer call.
  -- PL/pgSQL EXCEPTION creates a subtransaction and rolls back its writes,
  -- so the same event ID MUST be accepted when retried below.
  BEGIN
    v_outcome := premium_private.test_record_snapshot(
      v_event_retry, 'customer.subscription.updated', v_now,
      v_customer, v_subscription, 'active', v_end, false);
    IF v_outcome IS DISTINCT FROM 'recorded_without_entitlement' THEN
      RAISE EXCEPTION 'Stage38 fault setup failed';
    END IF;
    RAISE EXCEPTION 'VQ38_EXPECTED_INJECTED_FAILURE';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'VQ38_EXPECTED_INJECTED_FAILURE' THEN
      RAISE;
    END IF;
  END;

  v_outcome := premium_private.test_record_snapshot(
    v_event_retry, 'customer.subscription.updated', v_now,
    v_customer, v_subscription, 'active', v_end, false);
  IF v_outcome IS DISTINCT FROM 'recorded_without_entitlement' THEN
    RAISE EXCEPTION 'Stage38 failed write did not roll back for retry';
  END IF;
  RAISE NOTICE 'PASS 3: injected transaction failure allowed clean retry';

  -- Distinct signed-event-shaped IDs may update an EXISTING snapshot.
  -- These are DB-only simulations, not authenticated Stripe webhooks.
  v_outcome := premium_private.test_record_snapshot(
    v_event_late, 'customer.subscription.updated', v_now,
    v_customer, v_subscription, 'past_due', v_end, false);
  IF v_outcome IS DISTINCT FROM 'recorded_without_entitlement' THEN
    RAISE EXCEPTION 'Stage38 past_due update failed';
  END IF;
  RAISE NOTICE 'PASS 4: past_due snapshot accepted within transaction';

  v_outcome := premium_private.test_record_snapshot(
    v_event_cancel, 'customer.subscription.deleted', v_now,
    v_customer, v_subscription, 'canceled', v_end, true);
  IF v_outcome IS DISTINCT FROM 'recorded_without_entitlement' THEN
    RAISE EXCEPTION 'Stage38 canceled update failed';
  END IF;
  RAISE NOTICE 'PASS 5: canceled snapshot accepted within transaction';

  -- No membership, course release or external Stripe API is touched here.
  RAISE NOTICE 'Stage38 TEST database calls passed; full transaction rollback follows';
END;
$vq38$;

ROLLBACK;

-- This only prints after ALL five assertions complete and rollback executes.
SELECT 'PASS: 5 DB-only checks complete; all synthetic writes rolled back'
  AS result;
