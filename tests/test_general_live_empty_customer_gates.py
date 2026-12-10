"""Stage shared member entitlement switches only when no customer can be charged."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261210_general_live_empty_customer_gate_enable.sql").read_text()
ROLL=(ROOT/"supabase/design/general-live-empty-customer-gates-rollback.sql").read_text()
POSTGRES=(ROOT/".github/workflows/general-live-atomic-staging.yml").read_text()
BILLING=(ROOT/".github/workflows/general-billing-contract.yml").read_text()
class MemberGateCanarySafetyTest(unittest.TestCase):
 def test_atomic_release_checks_require_empty_sale_and_membership_state(self):
  for term in (
   "pg_catalog.pg_advisory_xact_lock(867541,20261210)",
   "general_content.release_control WHERE singleton=true",
   "general_billing.release_control WHERE singleton=true",
   "general_billing.plan_catalog WHERE enabled",
   "general_billing.live_checkout_reservations",
   "general_billing.live_customer_bindings",
   "general_billing.live_membership_periods",
   "general_billing.live_webhook_receipts",
   "general_billing.live_fulfillment_attestations",
   "general_content.editorial_signoffs",
   "general_content.editorial_review_queue_v1",
   "general_content.premium_release_staging_v1",
   "general_content.question_content_sha256_v1(q)",
   "rq.editorial_duplicate_warning=false",
   "n_appr<1000", "n_ok<>n_staged",
   "has_table_privilege('anon'",
   "has_function_privilege('authenticated'",
   "UPDATE general_content.release_control SET enabled=true",
   "UPDATE general_billing.release_control SET enabled=true",
  ):self.assertIn(term,SQL)
  self.assertEqual(SQL.count("SET enabled=true"),2)
  self.assertNotIn("UPDATE general_billing.plan_catalog",SQL)
  self.assertNotIn("UPDATE general_content.questions",SQL)
  self.assertNotIn("stripe.",SQL.lower())
 def test_no_existing_payments_rollback_and_no_webhook_mutation(self):
  self.assertIn("Paid canary started",ROLL)
  self.assertIn("general_billing.live_membership_periods",ROLL)
  self.assertIn("UPDATE general_content.release_control SET enabled=false",ROLL)
  self.assertIn("UPDATE general_billing.release_control SET enabled=false",ROLL)
  self.assertNotIn("UPDATE general_billing.plan_catalog",ROLL)
 def test_fixture_and_ci_are_versioned(self):
  self.assertIn("20261210_general_live_empty_customer_gate_fixture.sql",POSTGRES)
  self.assertIn("tests.test_general_live_empty_customer_gates",BILLING)
if __name__=="__main__":
 unittest.main()
