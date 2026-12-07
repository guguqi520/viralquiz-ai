"""Offline invariants for private Stripe snapshot transaction. No live DB access."""
from pathlib import Path
import unittest

SQL=(Path(__file__).resolve().parents[1]/
     "supabase/migrations/20261207_stripe_snapshot_writer.sql").read_text()

class SnapshotWriterSafety(unittest.TestCase):
    def test_idempotent_receipts_and_atomic_write(self):
        self.assertIn("ON CONFLICT (stripe_event_id) DO NOTHING",SQL)
        self.assertIn("RETURN 'duplicate'",SQL)
        self.assertIn("INSERT INTO premium_private.stripe_subscriptions",SQL)
        self.assertIn("IF v_inserted<>1 THEN",SQL)
        self.assertIn("COMMIT;",SQL)
    def test_only_verified_existing_customer_mapping(self):
        self.assertIn("FROM premium_private.stripe_customers",SQL)
        self.assertIn("FOR UPDATE",SQL)
        self.assertIn("No verified Stripe customer mapping",SQL)
        self.assertIn("Subscription ownership mismatch",SQL)
    def test_not_executable_by_client_roles(self):
        self.assertIn("SECURITY INVOKER",SQL)
        self.assertIn("current_user <> 'postgres'",SQL)
        self.assertIn("FROM PUBLIC, anon, authenticated, service_role;",SQL)
    def test_no_access_grant_or_publication(self):
        self.assertIn("enabled=false",SQL)
        self.assertNotIn("UPDATE premium_private.memberships",SQL)
        self.assertNotIn("INSERT INTO premium_private.memberships",SQL)
        self.assertNotIn("UPDATE premium_private.release_control",SQL)

if __name__=="__main__":
    unittest.main()
