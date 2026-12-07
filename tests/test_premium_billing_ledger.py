"""Read-only structural tests for the Stripe billing schema foundation."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]

class BillingLedgerSafetyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sql = (ROOT/"supabase/migrations/20261207_stripe_billing_ledger.sql").read_text()
        cls.audit = (ROOT/"supabase/tests/20261207_stripe_billing_ledger_audit.sql").read_text()
    def test_release_is_required_to_stay_off(self):
        self.assertIn("enabled = false", self.sql)
        self.assertIn("Refusing billing schema installation", self.sql)
        self.assertNotIn("UPDATE premium_private.release_control", self.sql)
    def test_private_ledgers_not_publicly_readable(self):
        for table in ("stripe_customers","stripe_subscriptions","stripe_webhook_receipts"):
            self.assertIn("CREATE TABLE IF NOT EXISTS premium_private."+table, self.sql)
            self.assertIn("ALTER TABLE premium_private."+table+" ENABLE ROW LEVEL SECURITY", self.sql)
            self.assertIn("REVOKE ALL ON premium_private."+table+" FROM PUBLIC, anon, authenticated", self.sql)
    def test_no_purchases_or_premium_grants(self):
        self.assertNotIn("UPDATE premium_private.memberships", self.sql)
        self.assertNotIn("INSERT INTO premium_private.memberships", self.sql)
        self.assertNotIn("GRANT SELECT", self.sql)
        self.assertIn("SELECT count(*) FROM premium_private.stripe_webhook_receipts", self.audit)

if __name__ == "__main__":
    unittest.main()
