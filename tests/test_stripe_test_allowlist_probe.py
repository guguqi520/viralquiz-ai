"""Verify Stripe TEST allowlist probe stays authenticated and side-effect free."""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/stripe-premium-test-checkout/index.ts").read_text()
JS=(ROOT/"member-login.js").read_text()
HTML=(ROOT/"member-login.html").read_text()

class TestStripeAllowlistProbe(unittest.TestCase):
    def test_read_only_action_before_any_remote_creations(self):
        idx=EDGE.index('.action === "check_test_user_access"')
        self.assertLess(idx,EDGE.index('.action === "prepare_test_customer"'))
        self.assertLess(idx,EDGE.index('stripe.checkout.sessions.create('))
        self.assertIn('const approved = isApprovedTestUser(ctx.userClaims.id)',EDGE)
        self.assertIn('test_user_allowed: approved',EDGE)
        self.assertIn('customer_created: false',EDGE)
        self.assertIn('checkout_created: false',EDGE)
        self.assertIn('premium_access_granted: false',EDGE)
        self.assertIn('mode: "read_only"',EDGE)
        self.assertIn('auth: "user"',EDGE)

    def test_member_check_is_signed_in_and_does_not_redirect(self):
        self.assertIn('id="check-test-user-access"',HTML)
        self.assertIn('id="test-user-access-result"',HTML)
        self.assertIn('data-zh="检查测试客户权限"',HTML)
        self.assertIn('if(!token){testAllowlistState="sign_in"',JS)
        self.assertIn('{action:"check_test_user_access"},token',JS)
        self.assertIn('typeof response?.test_user_allowed!=="boolean"',JS)
        self.assertIn('response?.checkout_created!==false',JS)
        self.assertIn('response?.customer_created!==false',JS)
        self.assertIn('"url" in response',JS)
        self.assertNotIn('location.assign(',JS)

    def test_no_test_uuid_or_secret_names_exposed(self):
        for public in (JS,HTML):
            self.assertNotIn("STRIPE_TEST_ALLOWED_USER_ID",public)
            self.assertNotIn("STRIPE_SHADOW_DB_URL",public)
            self.assertNotIn("sk_test_",public)
            self.assertNotIn("sk_live_",public)

if __name__=="__main__":
    unittest.main()
