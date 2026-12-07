"""Offline guards: an unresolved Stripe customer creation cannot be retried."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261207_stripe_test_customer_reservations.sql").read_text()
WORKER=(ROOT/"supabase/functions/stripe-premium-test-checkout/test-customer.ts").read_text()
INDEX=(ROOT/"supabase/functions/stripe-premium-test-checkout/index.ts").read_text()

class CustomerRecoverySafety(unittest.TestCase):
 def test_sql_dollar_quoted_blocks_close_cleanly(self):
  for tag in ("vq_stage28","vq_reserve","vq_complete","vq_ready_v2"):
   self.assertIn(f"END;\\n${tag}$;",SQL)
   self.assertIn(f"${tag}$",SQL)
 def test_durable_reservation_before_remote_create(self):
  self.assertIn("CREATE TABLE IF NOT EXISTS premium_private.stripe_test_customer_attempts",SQL)
  self.assertIn("user_id uuid PRIMARY KEY",SQL)
  self.assertIn("ON CONFLICT (user_id) DO NOTHING",SQL)
  self.assertIn("RETURN 'manual_reconciliation_required'",SQL)
  self.assertIn('reservation[0]?.outcome !== "reserved"',WORKER)
  self.assertLess(WORKER.index('test_reserve_customer_creation('),
                  WORKER.index('stripe.customers.create('))
  self.assertNotIn("DELETE FROM premium_private.stripe_test_customer_attempts",SQL)
 def test_immutable_test_binding_and_transaction(self):
  self.assertIn("test_complete_customer_creation",SQL)
  self.assertIn("c.livemode=false",SQL)
  self.assertIn("state='pending'",SQL)
  self.assertIn("premium_private.test_bind_customer(",WORKER)
  self.assertIn("premium_private.test_complete_customer_creation(",WORKER)
  self.assertIn("await sql.begin(async tx =>",WORKER)
  self.assertLess(WORKER.index('test_bind_customer('),
                  WORKER.index('test_complete_customer_creation('))
  self.assertIn("STRIPE_TEST_CUSTOMER_BINDING_ENABLED",INDEX)
 def test_no_billing_entitlement_or_secret_in_sql(self):
  for forbidden in (
   "INSERT INTO premium_private.memberships",
   "UPDATE premium_private.memberships",
   "UPDATE premium_private.release_control",
   "GRANT SELECT ON premium_private",
   "GRANT UPDATE ON premium_private",
   "sk_test_", "sk_live_"):
   self.assertNotIn(forbidden,SQL)
  self.assertIn("premium_private.test_worker_readiness()",SQL)
  self.assertIn("test_reserve_customer_creation(uuid)",SQL)
  self.assertIn("test_complete_customer_creation(uuid,text)",SQL)
 def test_fail_closed_without_second_customer_create(self):
  self.assertIn("Customer creation requires manual reconciliation",WORKER)
  self.assertIn("if (existingId)",WORKER)
  self.assertIn("stripe.customers.retrieve(existingId)",WORKER)
  self.assertEqual(WORKER.count("stripe.customers.create("),1)
  self.assertNotIn("stripe.customers.del(",WORKER)
  self.assertNotIn("stripe.checkout.sessions.create(",WORKER)

if __name__=="__main__":
 unittest.main()
