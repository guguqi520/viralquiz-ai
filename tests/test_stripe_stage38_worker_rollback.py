"""Offline guards for real-worker Stage 38 rollback-only Stripe ledger test."""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/tests/20261207_stripe_stage38_worker_rollback.sql").read_text()
WRITER=(ROOT/"supabase/migrations/20261207_stripe_snapshot_writer.sql").read_text()
WORKER=(ROOT/"supabase/migrations/20261207_stripe_restricted_worker.sql").read_text()

class Stage38LedgerRuntimeGuards(unittest.TestCase):
 def test_true_worker_only_and_rollback(self):
  self.assertIn(r"\set ON_ERROR_STOP on",SQL)
  self.assertIn(r"\prompt 'Enter Supabase TEST user UUID (not a password): '",SQL)
  self.assertIn("BEGIN;",SQL)
  self.assertIn("SET LOCAL vq.stage38_uid",SQL)
  self.assertIn("session_user <> 'vq_stripe_test_worker'",SQL)
  self.assertIn("current_user <> 'vq_stripe_test_worker'",SQL)
  self.assertIn("premium_private.test_worker_readiness()",SQL)
  self.assertIn("premium_private.test_customer_lookup(v_user)",SQL)
  self.assertIn("ROLLBACK;",SQL)
  self.assertNotIn("COMMIT;",SQL)
  self.assertNotIn("SET ROLE",SQL)
  self.assertNotIn("GRANT ",SQL)
  self.assertNotIn("ALTER ROLE",SQL)
 def test_duplicate_and_retry_paths(self):
  self.assertIn("recorded_without_entitlement",SQL)
  self.assertIn("IS DISTINCT FROM 'duplicate'",SQL)
  self.assertIn("EXCEPTION WHEN raise_exception THEN",SQL)
  self.assertIn("VQ38_EXPECTED_INJECTED_FAILURE",SQL)
  self.assertIn("Stage38 failed write did not roll back for retry",SQL)
  self.assertIn("'past_due'",SQL)
  self.assertIn("'canceled'",SQL)
  self.assertIn("customer.subscription.deleted",SQL)
  self.assertIn("PASS: 5 DB-only checks complete; all synthetic writes rolled back",SQL)
  self.assertEqual(SQL.count("premium_private.test_record_snapshot("),6)
 def test_scope_cannot_touch_entitlements_or_live_keys(self):
  self.assertNotIn("UPDATE premium_private.memberships",SQL)
  self.assertNotIn("INSERT INTO premium_private.memberships",SQL)
  self.assertNotIn("UPDATE premium_private.release_control",SQL)
  self.assertNotIn("stripe.checkout.sessions",SQL)
  self.assertNotIn("sk_test_",SQL)
  self.assertNotIn("sk_live_",SQL)
  self.assertIn("CREATE OR REPLACE FUNCTION premium_private.record_verified_subscription_snapshot(",WRITER)
  self.assertIn("ON CONFLICT (stripe_event_id) DO NOTHING",WRITER)
  self.assertIn("CREATE OR REPLACE FUNCTION premium_private.test_record_snapshot(",WORKER)

if __name__=="__main__": unittest.main()
