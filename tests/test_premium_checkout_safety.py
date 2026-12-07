"""Offline checks for the test-mode-only premium Checkout staging files.

No Stripe calls, database writes, or checkout sessions are created.
"""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class PremiumCheckoutSafetyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.checkout = (ROOT / "supabase/functions/stripe-premium-test-checkout/index.ts").read_text()
        cls.webhook = (ROOT / "supabase/functions/stripe-premium-webhook/index.ts").read_text()
        cls.config = (ROOT / "supabase/config.toml").read_text()
        cls.page = (ROOT / "premium-test.html").read_text()
        cls.client = (ROOT / "premium-test.js").read_text()

    def test_only_stripe_test_secret_allowed(self):
        self.assertIn('key.startsWith("sk_test_")', self.checkout)
        self.assertIn("price.livemode", self.checkout)
        self.assertIn('price.currency !== "aud"', self.checkout)
        self.assertIn("price.unit_amount !== 999", self.checkout)
        self.assertIn("STRIPE_PREMIUM_TEST_PRICE_ID", self.checkout)
        self.assertIn("price_1UjrzR6Y3OnFo1tHqECFKaAc", self.checkout)
        self.assertIn("testPrice !== APPROVED_TEST_PRICE_ID", self.checkout)
        self.assertNotIn("price_1Ujr3R6Y3OnFo1tHArDBJBKA", self.checkout)
        self.assertIn('price.recurring?.interval !== "month"', self.checkout)

    def test_disabled_until_explicit_owner_toggle(self):
        self.assertIn('PREMIUM_TEST_CHECKOUT_ENABLED', self.checkout)
        self.assertIn('if (!enabled)', self.checkout)

    def test_options_preflight_is_handled_before_auth(self):
        self.assertIn('req.method === "OPTIONS"', self.checkout)
        self.assertIn('return checkout(req)', self.checkout)
        self.assertIn("Access-Control-Allow-Headers", self.checkout)

    def test_checkout_uses_authenticated_user(self):
        self.assertIn('auth: "user"', self.checkout)
        self.assertIn("ctx.userClaims?.id", self.checkout)
        self.assertIn("client_reference_id: ctx.userClaims.id", self.checkout)

    def test_signed_webhook_and_separate_platform_auth(self):
        self.assertIn("constructEventAsync", self.webhook)
        self.assertIn("Staging only; entitlement handling not enabled", self.webhook)
        self.assertIn("[functions.stripe-premium-webhook]\nverify_jwt = false", self.config)
        self.assertIn("[functions.stripe-premium-test-checkout]\nverify_jwt = true", self.config)

    def test_client_does_not_store_keys_or_unlock(self):
        self.assertIn("TEST MODE", self.page)
        self.assertIn("does not provide paid course access", self.page.lower())
        self.assertIn("test_mode", self.client)
        for source in (self.page, self.client):
            self.assertNotIn("sk_test_", source)
            self.assertNotIn("sk_live_", source)
            self.assertNotIn("STRIPE_WEBHOOK_SECRET", source)

    def test_browser_uses_explicit_test_checkout_action(self):
        # Prevent the past mismatch: browser sent {} while backend required
        # start_test_checkout. An empty body silently returns HTTP 400.
        self.assertIn('body:JSON.stringify({action:"start_test_checkout"})', self.client)
        self.assertIn('(payload as { action?: unknown }).action !== "start_test_checkout"', self.checkout)
        self.assertNotIn('body:"{}"', self.client)
        self.assertIn('if (!enabled)', self.checkout)
        self.assertIn('if (!isApprovedTestUser(ctx.userClaims.id))', self.checkout)

    def test_private_content_release_untouched(self):
        self.assertNotIn("premium_private.memberships", self.checkout)
        self.assertNotIn("release_control", self.checkout)
        self.assertNotIn("premium_private.memberships", self.webhook)


if __name__ == "__main__":
    unittest.main()
