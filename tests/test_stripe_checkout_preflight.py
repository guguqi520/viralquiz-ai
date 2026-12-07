"""Checkout preflight must never charge or claim payment access.

Source-level guards only. CI does not make payment requests.
"""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
PRE=(ROOT/"supabase/functions/stripe-premium-checkout-preflight/index.ts").read_text()
CONFIG=(ROOT/"supabase/config.toml").read_text()

class CheckoutPreflightSafety(unittest.TestCase):
    def test_authentication_is_authoritative(self):
        self.assertIn('/auth/v1/user', PRE)
        self.assertIn('userResponse.ok', PRE)
        self.assertIn('checkout_enabled: false', PRE)
        self.assertIn('authenticated: true', PRE)
        self.assertIn('[functions.stripe-premium-checkout-preflight]\nverify_jwt = true', CONFIG)

    def test_subscription_quoted_but_price_unverified(self):
        self.assertIn("price_1Ujr3R6Y3OnFo1tHArDBJBKA", PRE)
        self.assertIn('amount_minor: 999', PRE)
        self.assertIn('interval: "month"', PRE)
        self.assertIn('price_verified_with_stripe: false', PRE)

    def test_no_payment_or_entitlement_actions(self):
        for forbidden in (
            'checkout.sessions.create(', 'stripe.customers.create(',
            'premium_private.memberships', 'premium_private.release_control',
            'sk_live_', 'service_role', 'stripe.checkout.sessions'
        ):
            self.assertNotIn(forbidden, PRE)
        self.assertIn('No payment was created.', PRE)
        self.assertIn('refund_and_cancellation_tests', PRE)
        self.assertIn('clinical_content_review', PRE)

    def test_origin_restricted_and_no_cache(self):
        self.assertIn('request.headers.get("origin") !== SITE_ORIGIN', PRE)
        self.assertIn('"Cache-Control": "no-store, private"', PRE)
        self.assertIn('request.method === "OPTIONS"', PRE)

if __name__ == "__main__":
    unittest.main()
