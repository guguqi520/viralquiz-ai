"""Offline static security checks for TEST-only Stripe shadow reconciliation.

Does not connect to Stripe, call Supabase, or use secret values.
"""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
WORKER=(ROOT/"supabase/functions/stripe-premium-webhook/index.ts").read_text()
SYNC=(ROOT/"supabase/functions/stripe-premium-webhook/sync-test.ts").read_text()
SQL=(ROOT/"supabase/migrations/20261207_stripe_snapshot_writer.sql").read_text()

class TestShadowWebhook(unittest.TestCase):
    def test_test_only_enabling_and_no_live_secret(self):
        for text in (WORKER,SYNC):
            self.assertIn("STRIPE_SHADOW_SYNC_ENABLED", text)
            self.assertIn("sk_test_", text)
            self.assertIn("event.livemode", text)
        self.assertNotIn("sk_live_",SYNC)
        self.assertIn("price_1UjrzR6Y3OnFo1tHqECFKaAc", SYNC)
        self.assertIn("testPrice !== APPROVED_TEST_PRICE_ID", SYNC)
        self.assertIn('classified.type === "subscription_refresh"', WORKER)

    def test_authoritative_fresh_subscription_and_price(self):
        self.assertIn("stripe.subscriptions.retrieve(obj.id",SYNC)
        self.assertIn('expand: ["items.data.price"]',SYNC)
        self.assertIn('price.currency !== "aud"',SYNC)
        self.assertIn('price.unit_amount !== 999',SYNC)
        self.assertIn('price.recurring?.interval !== "month"',SYNC)
        self.assertIn("current.livemode",SYNC)

    def test_private_db_write_requires_existing_trusted_mapping(self):
        self.assertIn("record_verified_subscription_snapshot(",SYNC)
        self.assertIn("STRIPE_SHADOW_DB_URL",SYNC)
        self.assertIn("premium_private.stripe_customers",SQL)
        self.assertIn("No verified Stripe customer mapping",SQL)
        self.assertIn("ON CONFLICT (stripe_event_id) DO NOTHING",SQL)
        self.assertIn("RETURN 'duplicate'",SQL)

    def test_no_membership_or_course_release(self):
        for text in (WORKER,SYNC):
            self.assertNotIn("INSERT INTO premium_private.memberships",text)
            self.assertNotIn("UPDATE premium_private.memberships",text)
            self.assertNotIn("UPDATE premium_private.release_control",text)
            self.assertNotIn("checkout.sessions.create(",text)
        self.assertIn("no access granted",WORKER)
        self.assertIn('return new Response("Staging only; entitlement handling not enabled", { status: 503 });',WORKER)

    def test_only_successful_atomic_db_write_acks(self):
        self.assertIn('outcome !== "recorded_without_entitlement"',SYNC)
        self.assertIn('outcome !== "duplicate"',SYNC)
        self.assertIn('return new Response("Test shadow ledger received; no access granted", { status: 200 });',WORKER)
        self.assertIn('"NOT_RECORDED"',WORKER)

if __name__=="__main__":
    unittest.main()
