"""Stage 23 least-privilege Stripe test worker safety invariants."""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
MIGRATION=(ROOT/"supabase/migrations/20261207_stripe_restricted_worker.sql").read_text()
CUSTOMER=(ROOT/"supabase/functions/stripe-premium-test-checkout/test-customer.ts").read_text()
PREFLIGHT=(ROOT/"supabase/functions/stripe-premium-test-checkout/database-preflight.ts").read_text()
SYNC=(ROOT/"supabase/functions/stripe-premium-webhook/sync-test.ts").read_text()

class RestrictedWorkerTests(unittest.TestCase):
    def test_do_block_has_matching_delimiters(self):
        self.assertIn("DO $vq_role$\\nBEGIN",MIGRATION)
        self.assertIn("END $vq_role$;",MIGRATION)
        self.assertNotIn("DO $\\n",MIGRATION)

    def test_created_without_login_or_password(self):
        self.assertIn("CREATE ROLE vq_stripe_test_worker NOLOGIN NOINHERIT",MIGRATION)
        self.assertNotIn(" PASSWORD ",MIGRATION)
        self.assertNotIn("ALTER ROLE vq_stripe_test_worker LOGIN",MIGRATION)
        self.assertIn("worker_login_disabled",MIGRATION)
    def test_no_private_table_access(self):
        self.assertIn("REVOKE ALL ON ALL TABLES IN SCHEMA premium_private",MIGRATION)
        self.assertIn("direct_customer_select_granted",MIGRATION)
        self.assertIn("GRANT USAGE ON SCHEMA premium_private TO vq_stripe_test_worker",MIGRATION)
        self.assertNotIn("GRANT SELECT ON premium_private.",MIGRATION)
        self.assertNotIn("GRANT INSERT ON premium_private.",MIGRATION)
        self.assertNotIn("GRANT UPDATE ON premium_private.",MIGRATION)
    def test_only_private_granted_functions(self):
        self.assertIn("SECURITY DEFINER",MIGRATION)
        self.assertIn("test_customer_lookup",MIGRATION)
        self.assertIn("test_worker_readiness",MIGRATION)
        self.assertIn("session_user <> 'vq_stripe_test_worker'",MIGRATION)
        self.assertIn("test_bind_customer",MIGRATION)
        self.assertIn("test_record_snapshot",MIGRATION)
        self.assertIn("price_1UjrzR6Y3OnFo1tHqECFKaAc",MIGRATION)
        self.assertNotIn("GRANT EXECUTE ON FUNCTION premium_private.bind_verified_stripe_customer",MIGRATION)
        self.assertNotIn("GRANT EXECUTE ON FUNCTION premium_private.record_verified_subscription_snapshot",MIGRATION)
        self.assertIn("record_verified_subscription_snapshot",MIGRATION)
    def test_all_network_callers_reject_admin_login(self):
        user="vq_stripe_test_worker.trfnodkchvztuomvvtkm"
        for source in (CUSTOMER,PREFLIGHT,SYNC):
            self.assertIn(user,source)
            self.assertNotIn('url.username !== "postgres.trfnodkchvztuomvvtkm"',source)
        self.assertIn("test_customer_lookup(", CUSTOMER)
        self.assertIn("test_worker_readiness()", PREFLIGHT)
        self.assertNotIn("FROM premium_private.stripe_customers",CUSTOMER)
        self.assertNotIn("FROM premium_private.release_control",PREFLIGHT)
    def test_no_membership_changes(self):
        for source in (MIGRATION,CUSTOMER,PREFLIGHT,SYNC):
            self.assertNotIn("UPDATE premium_private.memberships",source)
            self.assertNotIn("UPDATE premium_private.release_control",source)
            self.assertNotIn("INSERT INTO premium_private.memberships",source)

if __name__=="__main__":
    unittest.main()
