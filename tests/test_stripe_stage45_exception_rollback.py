"""Stage45 psql-only exception writer runbook regression checks.
Static checks: this test never contacts Stripe or changes member access.
"""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
TEST=(ROOT/"supabase/tests/20261207_stripe_stage45_exception_worker_rollback.sql").read_text()
WRITER=(ROOT/"supabase/migrations/20261207_stripe_test_exception_review_writer.sql").read_text()
WEBHOOK=(ROOT/"supabase/functions/stripe-premium-webhook/index.ts").read_text()

class Stage45RollbackSafety(unittest.TestCase):
 def test_real_worker_only_and_rollback(self):
  self.assertIn(r"\set ON_ERROR_STOP on",TEST)
  self.assertIn(r"\prompt 'Supabase TEST user UUID",TEST)
  self.assertIn("BEGIN;",TEST)
  self.assertIn("ROLLBACK;",TEST)
  self.assertNotIn("COMMIT;",TEST)
  self.assertIn("session_user <> 'vq_stripe_test_worker'",TEST)
  self.assertIn("current_user <> 'vq_stripe_test_worker'",TEST)
  self.assertIn("premium_private.test_worker_readiness()",TEST)
  self.assertIn("premium_private.test_customer_lookup(v_user)",TEST)
  self.assertIn("END;\n$vq45$;",TEST)
  self.assertNotIn("\nSET ROLE ",TEST)
  self.assertNotIn("\nSET LOCAL ROLE ",TEST)

 def test_exception_cases(self):
  self.assertIn("'recorded_pending_review'",TEST)
  self.assertIn("'duplicate_pending_review'",TEST)
  self.assertIn("EXCEPTION WHEN insufficient_privilege",TEST)
  self.assertIn("EXCEPTION WHEN invalid_parameter_value",TEST)
  self.assertIn("VQ45_EXPECTED_ROLLBACK",TEST)
  self.assertIn("'invoice.payment_failed'",TEST)
  self.assertIn("'charge.refunded'",TEST)
  self.assertIn("'charge.dispute.created'",TEST)
  self.assertIn("PASS: 6 TEST exception checks; all synthetic rows rolled back",TEST)
  self.assertIn("RETURN 'duplicate_pending_review'",WRITER)
  self.assertIn("RETURN 'recorded_pending_review'",WRITER)

 def test_no_privilege_grants_or_entitlement_mutations(self):
  for forbidden in ("GRANT EXECUTE ", "ALTER ROLE ","CREATE ROLE ",
    "UPDATE premium_private.memberships", "INSERT INTO premium_private.memberships",
    "UPDATE premium_private.release_control", "stripe.checkout.sessions.create(",
    "sk_live_", "sk_test_", "whsec_"):
   self.assertNotIn(forbidden,TEST)
  self.assertNotIn("test_record_exception_review(",WEBHOOK)
  self.assertIn("No verified TEST Customer",TEST)

if __name__=="__main__":
 unittest.main()
