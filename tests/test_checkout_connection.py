"""Verify account connectivity probe remains read-only and bilingual."""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
JS=(ROOT/"member-login.js").read_text()
HTML=(ROOT/"member-login.html").read_text()
EDGE=(ROOT/"supabase/functions/stripe-premium-test-checkout/index.ts").read_text()

class CheckoutConnectionTests(unittest.TestCase):
    def test_signed_in_only_button(self):
        self.assertIn('id="check-checkout"', HTML)
        self.assertIn('id="checkout-check-status"', HTML)
        self.assertIn('data-zh="检查付款接口连接"', HTML)
        self.assertIn('if(!token){connectionState="sign_in"', JS)
        self.assertIn('"/functions/v1/stripe-premium-test-checkout"', JS)
        self.assertIn('{action:"connection_check"},token', JS)

    def test_probe_is_read_only_even_when_checkout_enabled(self):
        self.assertIn('.action === "connection_check"', EDGE)
        self.assertIn('checkout_created: false', EDGE)
        self.assertIn('premium_access_granted: false', EDGE)
        self.assertIn('mode: "read_only"', EDGE)
        self.assertLess(EDGE.index('.action === "connection_check"'),EDGE.index('if (!enabled)'))
        self.assertLess(EDGE.index('.action === "connection_check"'),EDGE.index('stripe.checkout.sessions.create('))

    def test_client_requires_positive_safe_response(self):
        self.assertIn('response?.connection_verified!==true', JS)
        self.assertIn('response?.checkout_created!==false', JS)
        self.assertIn('response?.premium_access_granted!==false', JS)
        self.assertIn('response?.mode!=="read_only"', JS)
        self.assertIn('"url" in response', JS)
        self.assertIn('connectionState="unavailable"', JS)
        self.assertNotIn("location.assign(", JS)

    def test_no_secrets_in_client(self):
        for needle in ("sk_test_", "sk_live_", "STRIPE_SECRET_KEY", "SUPABASE_DB_URL"):
            self.assertNotIn(needle, JS)
            self.assertNotIn(needle, HTML)

if __name__=="__main__":
    unittest.main()
