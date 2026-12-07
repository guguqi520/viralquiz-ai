"""Static safeguards for a server-only single-user Stripe test allowlist."""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/stripe-premium-test-checkout/index.ts").read_text()
CUSTOMER=(ROOT/"supabase/functions/stripe-premium-test-checkout/test-customer.ts").read_text()
HTML=(ROOT/"member-login.html").read_text()
JS=(ROOT/"member-login.js").read_text()

class StripeTestAllowlist(unittest.TestCase):
    def test_user_is_jwt_bound_not_supplied_in_body(self):
        self.assertIn('STRIPE_TEST_ALLOWED_USER_ID',EDGE)
        self.assertIn('ctx.userClaims.id',EDGE)
        self.assertIn('isApprovedTestUser(ctx.userClaims.id)',EDGE)
        self.assertIn('AUTH_UUID.test(TEST_USER_UUID)',EDGE)
        self.assertNotIn('payload.user_id',EDGE)
        self.assertNotIn('payload.email',EDGE)

    def test_both_creation_branches_restricted(self):
        customer_branch=EDGE.index('.action === "prepare_test_customer"')
        binding_gate=EDGE.index('if (!isApprovedTestUser(ctx.userClaims.id))',customer_branch)
        actual_customer_call=EDGE.index('await prepareTestCustomer(',customer_branch)
        self.assertLess(customer_branch,binding_gate)
        self.assertLess(binding_gate,actual_customer_call)
        checkout_flag=EDGE.index('if (!enabled)',actual_customer_call)
        checkout_guard=EDGE.index('if (!isApprovedTestUser(ctx.userClaims.id))',checkout_flag)
        create_session=EDGE.index('stripe.checkout.sessions.create(',checkout_guard)
        self.assertLess(checkout_flag,checkout_guard)
        self.assertLess(checkout_guard,create_session)
        self.assertIn('Deno.env.get("STRIPE_TEST_CUSTOMER_BINDING_ENABLED")',EDGE)
        self.assertIn('Deno.env.get("PREMIUM_TEST_CHECKOUT_ENABLED")',EDGE)

    def test_read_only_actions_stay_unrestricted_to_signed_in_users(self):
        self.assertLess(EDGE.index('.action === "connection_check"'),
                        EDGE.index('.action === "prepare_test_customer"'))
        self.assertLess(EDGE.index('.action === "verify_test_price"'),
                        EDGE.index('.action === "prepare_test_customer"'))
        self.assertLess(EDGE.index('.action === "customer_database_preflight"'),
                        EDGE.index('.action === "prepare_test_customer"'))

    def test_no_secret_or_allowlisted_uuid_in_browser(self):
        for public in (HTML,JS):
            self.assertNotIn("STRIPE_TEST_ALLOWED_USER_ID",public)
            self.assertNotIn("STRIPE_TEST_CUSTOMER_BINDING_ENABLED",public)
            self.assertNotIn("sk_test_",public)
            self.assertNotIn("sk_live_",public)
        self.assertNotIn("STRIPE_TEST_ALLOWED_USER_ID",CUSTOMER)

if __name__=="__main__":
    unittest.main()
