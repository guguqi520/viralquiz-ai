"""Stage 43 financial review ledger must fail closed and grant no worker access."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261207_stripe_test_exception_review_ledger.sql").read_text()

class FinancialExceptionLedgerSafety(unittest.TestCase):
    def test_schema_and_dedupe(self):
        self.assertIn("CREATE TABLE IF NOT EXISTS premium_private.stripe_test_exception_reviews", SQL)
        self.assertIn("stripe_event_id text PRIMARY KEY", SQL)
        self.assertIn("CHECK (livemode=false)", SQL)
        self.assertIn("DEFAULT 'pending_review'", SQL)
        self.assertIn("retry_count BETWEEN 0 AND 20", SQL)
        for event in ("invoice.payment_failed","invoice.finalization_failed",
                      "invoice.marked_uncollectible","invoice.voided",
                      "charge.refunded","refund.created","refund.updated",
                      "charge.dispute.created","charge.dispute.updated",
                      "charge.dispute.closed"):
            self.assertIn("'"+event+"'",SQL)
        for state in ("pending_review","needs_reconciliation","resolved","ignored"):
            self.assertIn("'"+state+"'",SQL)

    def test_worker_and_browser_denied(self):
        self.assertIn("ENABLE ROW LEVEL SECURITY",SQL)
        self.assertIn("FORCE ROW LEVEL SECURITY",SQL)
        self.assertIn("FROM PUBLIC, anon, authenticated, service_role, vq_stripe_test_worker",SQL)
        self.assertNotIn("GRANT EXECUTE",SQL)
        self.assertNotIn("GRANT INSERT",SQL)
        self.assertNotIn("GRANT SELECT",SQL)
        self.assertNotIn("SECURITY DEFINER",SQL)
        self.assertNotIn("CREATE POLICY",SQL)

    def test_no_entitlement_or_remote_write(self):
        self.assertIn("enabled=false",SQL)
        self.assertIn("IF current_user <> 'postgres'",SQL)
        for bad in ("UPDATE premium_private.memberships",
                    "INSERT INTO premium_private.memberships",
                    "UPDATE premium_private.release_control",
                    "INSERT INTO premium_private.stripe_subscriptions",
                    "DELETE FROM premium_private.stripe_webhook_receipts",
                    "sk_test_","sk_live_","whsec_"):
            self.assertNotIn(bad,SQL)
        self.assertIn("exception_reviews",SQL)
        self.assertIn("course_release_enabled",SQL)

if __name__=="__main__":
    unittest.main()
