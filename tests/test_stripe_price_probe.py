"""Read-only live Stripe API test-price probe safety checks.

Source inspection only; does not call the Stripe API.
"""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/stripe-premium-test-checkout/index.ts").read_text()
HTML=(ROOT/"member-login.html").read_text()
JS=(ROOT/"member-login.js").read_text()

class StripePriceProbeTests(unittest.TestCase):
    def test_read_only_server_probe_is_before_checkout_flag(self):
        self.assertIn('.action === "verify_test_price"',EDGE)
        self.assertIn('stripeReadOnly.prices.retrieve(APPROVED_TEST_PRICE_ID)',EDGE)
        self.assertLess(EDGE.index('.action === "verify_test_price"'),EDGE.index('if (!enabled)'))
        self.assertLess(EDGE.index('.action === "verify_test_price"'),EDGE.index('stripe.checkout.sessions.create('))
        self.assertIn('key.startsWith("sk_test_")',EDGE)
        self.assertIn('testPrice !== APPROVED_TEST_PRICE_ID',EDGE)
        self.assertIn('price.livemode === false',EDGE)
        self.assertIn('price.unit_amount === 999',EDGE)
        self.assertIn('price.recurring?.interval === "month"',EDGE)
        self.assertIn('checkout_created: false',EDGE)
        self.assertIn('premium_access_granted: false',EDGE)
    def test_button_requires_real_signed_in_session(self):
        self.assertIn('id="verify-test-price"',HTML)
        self.assertIn('id="stripe-price-result"',HTML)
        self.assertIn('data-zh="核验 Stripe 测试价格"',HTML)
        self.assertIn('if(!token){testPriceState="sign_in"',JS)
        self.assertIn('{action:"verify_test_price"},token',JS)
        self.assertIn('response?.price_verified!==true',JS)
        self.assertIn('response?.checkout_created!==false',JS)
        self.assertIn('response?.premium_access_granted!==false',JS)
        self.assertNotIn('location.assign(',JS)
    def test_no_stripe_secrets_in_public_client(self):
        for secret in ('sk_test_', 'sk_live_', 'STRIPE_SECRET_KEY','SUPABASE_DB_URL'):
            self.assertNotIn(secret,HTML)
            self.assertNotIn(secret,JS)
if __name__=="__main__":
    unittest.main()
