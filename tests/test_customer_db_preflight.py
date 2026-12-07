"""Read-only private billing database readiness probe, with no writes."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SERVER=(ROOT/"supabase/functions/stripe-premium-test-checkout/index.ts").read_text()
CHECK=(ROOT/"supabase/functions/stripe-premium-test-checkout/database-preflight.ts").read_text()
HTML=(ROOT/"member-login.html").read_text()
JS=(ROOT/"member-login.js").read_text()
class CustomerDatabasePreflight(unittest.TestCase):
 def test_strict_read_only_db_checks(self):
  self.assertIn("aws-0-ap-southeast-2.pooler.supabase.com",CHECK)
  self.assertIn('vq_stripe_test_worker.trfnodkchvztuomvvtkm',CHECK)
  self.assertIn("premium_private.test_worker_readiness()",CHECK)
  self.assertNotIn("FROM premium_private.stripe_customers",CHECK)
  self.assertNotIn("FROM premium_private.release_control",CHECK)
  for sql_write in ("INSERT INTO ", "UPDATE premium_private.", "DELETE FROM ", "stripe.customers.create("):
   self.assertNotIn(sql_write,CHECK)
 def test_authenticated_endpoint_has_no_grants(self):
  self.assertIn('auth: "user"',SERVER)
  self.assertIn('.action === "customer_database_preflight"',SERVER)
  self.assertIn("database_ready: ready",SERVER)
  self.assertIn("checkout_created: false",SERVER)
  self.assertIn("customer_created: false",SERVER)
  self.assertIn("premium_access_granted: false",SERVER)
  self.assertLess(SERVER.index('.action === "customer_database_preflight"'),SERVER.index('stripe.checkout.sessions.create('))
 def test_browser_requires_safe_result(self):
  self.assertIn('id="check-customer-db"',HTML)
  self.assertIn('{action:"customer_database_preflight"},token',JS)
  self.assertIn('response?.database_ready!==true',JS)
  self.assertIn('response?.customer_created!==false',JS)
  self.assertNotIn("STRIPE_SHADOW_DB_URL",JS)
if __name__=="__main__":
 unittest.main()
