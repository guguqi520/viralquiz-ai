"""Stage56 isolated-test planning gate: no reuse, no writes, no secrets."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/tests/20261207_stripe_stage56_isolated_fixture_preflight.sql").read_text()
WRITER=(ROOT/"supabase/migrations/20261207_stripe_test_exception_review_writer.sql").read_text()
INGEST=(ROOT/"supabase/functions/stripe-premium-webhook/ingest-test-invoice-exception.ts").read_text()

class Stage56IsolatedFixturePreflight(unittest.TestCase):
 def test_preflight_is_select_only(self):
  self.assertIn("WITH context AS",SQL)
  self.assertIn("SELECT *,",SQL)
  self.assertIn("FALSE AS separate_disposable_fixture_authorized",SQL)
  self.assertIn("original_baseline_intact",SQL)
  for forbidden in ("INSERT INTO ","UPDATE premium_private.",
   "DELETE FROM ","TRUNCATE ","ALTER TABLE ","CREATE ROLE ","GRANT EXECUTE ",
   "CREATE SUBSCRIPTION ","stripe trigger ","stripe invoices create",
   "sk_test_","sk_live_","whsec_"):
   self.assertNotIn(forbidden,SQL)
 def test_original_paid_fixture_not_accepted_as_separate(self):
  self.assertIn("original_canceled_subscription_count=1",SQL)
  self.assertIn("original_customer_mapping_count=1",SQL)
  self.assertIn("pending_test_receipts=0",SQL)
  self.assertIn("premium_course_release IS FALSE",SQL)
  self.assertIn("different approved, trusted",SQL)
 def test_writer_requires_prior_verified_binding(self):
  self.assertIn("FROM premium_private.stripe_customers",WRITER)
  self.assertIn("Unverified TEST subscription ownership",WRITER)
  self.assertIn("STRIPE_EXCEPTION_INGEST_ENABLED",INGEST)
  self.assertIn("stripe.invoices.retrieve(",INGEST)
  self.assertIn("stripe.subscriptions.retrieve(",INGEST)

if __name__=="__main__":
 unittest.main()
