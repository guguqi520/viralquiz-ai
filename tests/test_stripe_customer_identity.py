"""Offline checks for exact Stripe customer ownership DB constraints."""
from pathlib import Path
import unittest

SQL = (Path(__file__).resolve().parents[1] /
  "supabase/migrations/20261207_stripe_customer_identity_hardening.sql").read_text()

class StripeCustomerOwnershipTests(unittest.TestCase):
    def test_exact_customer_composite_foreign_key(self):
        self.assertIn("UNIQUE (user_id, stripe_customer_id, livemode)", SQL)
        self.assertIn("FOREIGN KEY (user_id,stripe_customer_id,livemode)", SQL)
        self.assertIn("(user_id,stripe_customer_id,livemode)", SQL)
        self.assertIn("ON UPDATE RESTRICT ON DELETE RESTRICT", SQL)
    def test_reject_existing_untrusted_mappings(self):
        self.assertIn("Untrusted customer/owner/mode mapping exists", SQL)
        self.assertIn("c.stripe_customer_id=s.stripe_customer_id", SQL)
        self.assertIn("c.livemode=s.livemode", SQL)
    def test_no_access_or_payment_grants(self):
        self.assertIn("enabled=false", SQL)
        self.assertNotIn("UPDATE premium_private.memberships", SQL)
        self.assertNotIn("UPDATE premium_private.release_control", SQL)
        self.assertNotIn("GRANT EXECUTE", SQL)

if __name__ == "__main__":
    unittest.main()
