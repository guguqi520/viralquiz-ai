"""General-only test customer ownership constraints, without Stripe calls."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
MIGRATION = (ROOT / "supabase/migrations/20261208_general_test_customer_binding.sql").read_text()

class TestGeneralBindingSchema(unittest.TestCase):
    def test_private_customer_is_bound_to_exact_user_and_stripe_account(self):
        self.assertIn("CREATE TABLE general_billing.test_customer_bindings", MIGRATION)
        self.assertIn("REFERENCES auth.users(id)", MIGRATION)
        self.assertIn("PRIMARY KEY (user_id, stripe_account_id)", MIGRATION)
        self.assertIn("UNIQUE (stripe_account_id, stripe_customer_id)", MIGRATION)
        self.assertIn("(user_id, stripe_account_id, stripe_customer_id)", MIGRATION)
        self.assertIn("FOREIGN KEY (user_id, stripe_account_id, provider_customer_id)", MIGRATION)

    def test_stripe_test_mode_and_independent_verification_recorded(self):
        self.assertIn("CHECK (livemode = false)", MIGRATION)
        self.assertIn("verified_source = 'stripe_test_api_independent_lookup'", MIGRATION)
        self.assertIn("verified_at timestamptz NOT NULL", MIGRATION)
        self.assertIn("ADD COLUMN stripe_account_id text NOT NULL", MIGRATION)
        self.assertIn("ADD COLUMN livemode boolean NOT NULL DEFAULT false", MIGRATION)

    def test_no_public_permissions_no_grants_no_entitlement_release(self):
        self.assertIn("ENABLE ROW LEVEL SECURITY", MIGRATION)
        self.assertIn("REVOKE ALL ON general_billing.test_customer_bindings FROM PUBLIC, anon, authenticated", MIGRATION)
        upper = "\n".join(line.split("--", 1)[0] for line in MIGRATION.splitlines()).upper()
        for forbidden in (
            "GRANT EXECUTE", "GRANT SELECT", "GRANT INSERT", "SECURITY DEFINER",
            "UPDATE GENERAL_BILLING.RELEASE_CONTROL",
            "UPDATE PREMIUM_PRIVATE.RELEASE_CONTROL",
            "UPDATE PREMIUM_PRIVATE.MEMBERSHIPS",
            "STRIPE_SECRET_KEY",
        ):
            self.assertNotIn(forbidden, upper)
        self.assertNotIn("adult_access", MIGRATION)

if __name__ == "__main__":
    unittest.main()
