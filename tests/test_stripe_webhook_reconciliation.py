"""Offline guards: classification is review-only, never member entitlement."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
CLASSIFIER = ROOT/"supabase/functions/stripe-premium-webhook/reconcile.ts"
WEBHOOK = ROOT/"supabase/functions/stripe-premium-webhook/index.ts"

class StripeReconcileGuards(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.code = CLASSIFIER.read_text()
        cls.webhook = WEBHOOK.read_text()
        cls.current = (ROOT/"supabase/functions/stripe-premium-webhook/current-state.ts").read_text()

    def test_all_subscription_lifecycle_events_in_scope(self):
        for event in (
            "customer.subscription.created",
            "customer.subscription.updated",
            "customer.subscription.deleted",
            "customer.subscription.paused",
            "customer.subscription.resumed",
            "invoice.paid",
            "invoice.payment_failed",
            "charge.refunded",
            "charge.dispute.created",
        ):
            with self.subTest(event=event):
                self.assertIn(event, self.code)

    def test_no_grant_or_db_mutation(self):
        self.assertIn("mayGrantAccess: false", self.code)
        self.assertIn("requiresFreshStripeFetch", self.code)
        self.assertIn("current.status !== \"active\"", self.code)
        for source in (self.code, self.webhook):
            self.assertNotIn("UPDATE premium_private.memberships", source)
            self.assertNotIn("service_role", source)
            self.assertNotIn("release_control.enabled=true", source)

    def test_price_and_ownership_are_checked(self):
        self.assertIn("price.unit_amount !== 999", self.code)
        self.assertIn('price.currency !== "aud"', self.code)
        self.assertIn('price.recurring?.interval !== "month"', self.code)
        self.assertIn("customerId !== trustedCustomerId", self.code)
        self.assertIn("item.current_period_end <= nowSeconds", self.code)
        self.assertIn("parent?.subscription_details?.subscription", self.code)

    def test_optional_test_mode_fresh_retrieval(self):
        self.assertIn("stripe.subscriptions.retrieve(subscriptionId", self.current)
        self.assertIn("subscriptionEligibility(", self.current)
        self.assertIn("PREMIUM_WEBHOOK_DRY_RUN", self.webhook)
        self.assertIn('secretKey?.startsWith("sk_test_")', self.webhook)
        self.assertIn("!event.livemode", self.webhook)
        self.assertNotIn("premium_private.memberships", self.current)

    def test_signed_webhook_still_fails_closed(self):
        self.assertIn("constructEventAsync", self.webhook)
        self.assertIn("classifyVerifiedEvent", self.webhook)
        self.assertIn("Staging only; entitlement handling not enabled", self.webhook)
        self.assertIn("status: 503", self.webhook)

if __name__ == "__main__":
    unittest.main()
