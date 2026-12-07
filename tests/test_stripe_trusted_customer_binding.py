"""Static safety checks for private immutable Stripe customer binder.

These do not connect to Supabase, authorize payment or mutate membership.
"""
import unittest
from pathlib import Path

SQL=(Path(__file__).resolve().parents[1]/
 "supabase/migrations/20261207_stripe_trusted_customer_binding.sql").read_text()

class TrustedCustomerBindingTests(unittest.TestCase):
    def test_not_public_or_invoker_bypass(self):
        self.assertIn("SECURITY INVOKER", SQL)
        self.assertIn("current_user <> 'postgres'", SQL)
        self.assertIn("FROM PUBLIC,anon,authenticated,service_role;", SQL)
        self.assertIn("REVOKE ALL ON SCHEMA premium_private",SQL)
    def test_prevents_reassignment_or_wrong_mode(self):
        self.assertIn("User already linked to another Stripe customer or mode", SQL)
        self.assertIn("existing.stripe_customer_id=p_stripe_customer_id",SQL)
        self.assertIn("existing.livemode=p_livemode", SQL)
        self.assertIn("FOR UPDATE",SQL)
        self.assertIn("already_bound", SQL)
    def test_no_membership_write_and_release_remains_off(self):
        self.assertIn("enabled=false", SQL)
        self.assertIn("bound_without_membership",SQL)
        self.assertNotIn("UPDATE premium_private.memberships", SQL)
        self.assertNotIn("INSERT INTO premium_private.memberships", SQL)
        self.assertNotIn("UPDATE premium_private.release_control", SQL)
    def test_only_existing_authenticated_project_user(self):
        self.assertIn("FROM auth.users WHERE id=p_user_id", SQL)
        self.assertIn("Supabase user does not exist", SQL)
        self.assertIn("^cus_[A-Za-z0-9]+$", SQL)

if __name__ == "__main__":
 unittest.main()
