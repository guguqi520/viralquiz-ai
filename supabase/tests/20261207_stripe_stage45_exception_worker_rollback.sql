-- ViralQuiz Premium Stage 45 — rollback-only financial exception writer tests.
-- Run in Mac psql as the REAL vq_stripe_test_worker via Sydney Session pooler.
-- Do NOT run in Supabase SQL Editor, under postgres, or with SET ROLE.
-- Uses a previously bound TEST user and canceled TEST subscription.
-- Synthetic evt_ IDs are DB fixtures only; Stripe is never contacted.
-- The entire transaction is ROLLED BACK. On ANY unexpected ERROR,
-- stop and manually enter ROLLBACK; before exiting the psql session.
\set ON_ERROR_STOP on
\prompt 'Supabase TEST user UUID (not Stripe cus_ ID): ' vq45_user
\prompt 'Existing canceled Stripe TEST subscription ID (sub_...): ' vq45_subscription

BEGIN;
SET LOCAL vq.stage45_user = :'vq45_user';
SET LOCAL vq.stage45_subscription = :'vq45_subscription';

DO $vq45$
DECLARE
  v_user uuid;
  v_customer text;
  v_subscription text;
  v_event text;
  v_rolled_back text;
  v_unsupported text;
  v_result text;
  v_created timestamptz := clock_timestamp();
  v_seq text := pg_catalog.txid_current()::text;
  v_expected_failure boolean;
BEGIN
  IF session_user <> 'vq_stripe_test_worker'
     OR current_user <> 'vq_stripe_test_worker' THEN
    RAISE EXCEPTION 'Must log in directly as restricted TEST worker';
  END IF;
  IF premium_private.test_worker_readiness() IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'TEST worker readiness rejected';
  END IF;

  v_user := current_setting('vq.stage45_user')::uuid;
  v_subscription := current_setting('vq.stage45_subscription');
  IF v_subscription !~ '^sub_[A-Za-z0-9]+$' THEN
    RAISE EXCEPTION 'Expected existing canceled TEST sub_ ID';
  END IF;
  v_customer := premium_private.test_customer_lookup(v_user)->>'customer_id';
  IF v_customer IS NULL OR v_customer !~ '^cus_[A-Za-z0-9]+$' THEN
    RAISE EXCEPTION 'No verified TEST Customer for this user';
  END IF;
  v_event := 'evt_VQ45Review' || v_seq;
  v_rolled_back := 'evt_VQ45Retry' || v_seq;
  v_unsupported := 'evt_VQ45Unknown' || v_seq;

  v_result := premium_private.test_record_exception_review(
    v_event, 'invoice.payment_failed', v_created,
    v_customer, v_subscription
  );
  IF v_result IS DISTINCT FROM 'recorded_pending_review' THEN
    RAISE EXCEPTION 'Initial TEST review was not queued';
  END IF;
  RAISE NOTICE 'PASS 1: TEST exception queued for manual review (temporary)';

  v_result := premium_private.test_record_exception_review(
    v_event, 'invoice.payment_failed', v_created,
    v_customer, v_subscription
  );
  IF v_result IS DISTINCT FROM 'duplicate_pending_review' THEN
    RAISE EXCEPTION 'Identical Stripe event did not deduplicate';
  END IF;
  RAISE NOTICE 'PASS 2: duplicate event deduplicated';

  v_expected_failure := false;
  BEGIN
    PERFORM premium_private.test_record_exception_review(
      v_event, 'charge.refunded', v_created,
      v_customer, v_subscription
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_expected_failure := true;
  END;
  IF NOT v_expected_failure THEN
    RAISE EXCEPTION 'Conflicting event identity incorrectly accepted';
  END IF;
  RAISE NOTICE 'PASS 3: conflicting event identity rejected';

  v_expected_failure := false;
  BEGIN
    PERFORM premium_private.test_record_exception_review(
      v_unsupported, 'customer.subscription.created', v_created,
      v_customer, v_subscription
    );
  EXCEPTION WHEN invalid_parameter_value THEN
    v_expected_failure := true;
  END;
  IF NOT v_expected_failure THEN
    RAISE EXCEPTION 'Unsupported exception event incorrectly accepted';
  END IF;
  RAISE NOTICE 'PASS 4: unsupported event type rejected';

  -- Inject an error after a write. The inner PL/pgSQL exception block
  -- rolls back its subtransaction, including its receipt/review rows.
  BEGIN
    v_result := premium_private.test_record_exception_review(
      v_rolled_back, 'charge.dispute.created', v_created,
      v_customer, v_subscription
    );
    IF v_result IS DISTINCT FROM 'recorded_pending_review' THEN
      RAISE EXCEPTION 'Fault injection setup did not write';
    END IF;
    RAISE EXCEPTION 'VQ45_EXPECTED_ROLLBACK';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'VQ45_EXPECTED_ROLLBACK' THEN RAISE; END IF;
  END;

  v_result := premium_private.test_record_exception_review(
    v_rolled_back, 'charge.dispute.created', v_created,
    v_customer, v_subscription
  );
  IF v_result IS DISTINCT FROM 'recorded_pending_review' THEN
    RAISE EXCEPTION 'Failed write was not rolled back for retry';
  END IF;
  RAISE NOTICE 'PASS 5: simulated failure rolled back and retried safely';

  v_result := premium_private.test_record_exception_review(
    v_event, 'invoice.payment_failed', v_created,
    v_customer, v_subscription
  );
  IF v_result IS DISTINCT FROM 'duplicate_pending_review' THEN
    RAISE EXCEPTION 'Existing pending review lost its dedupe state';
  END IF;
  RAISE NOTICE 'PASS 6: review remains pending and deduplicated';

  RAISE NOTICE 'All Stage45 DB-only tests passed; ROLLBACK follows';
END;
$vq45$;

ROLLBACK;
SELECT 'PASS: 6 TEST exception checks; all synthetic rows rolled back'
 AS result;
