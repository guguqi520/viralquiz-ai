"""Stage 32: TEST Checkout must reuse verified bound Stripe customer."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/stripe-premium-test-checkout/index.ts").read_text()
CUSTOMER=(ROOT/"supabase/functions/stripe-premium-test-checkout/test-customer.ts").read_text()
JS=(ROOT/"member-login.js").read_text()
HTML=(ROOT/"member-login.html").read_text()

class BoundCustomerCheckoutTests(unittest.TestCase):
    def test_no_unbound_checkout_customer(self):
        self.assertIn("getVerifiedBoundTestCustomer(",EDGE)
        self.assertIn("customer: boundCustomerId",EDGE)
        self.assertNotIn("customer_email: ctx.userClaims.email",EDGE)
        self.assertLess(EDGE.index("getVerifiedBoundTestCustomer("),
                        EDGE.index("stripe.checkout.sessions.create("))
        self.assertIn("test_customer_lookup(",CUSTOMER)
        self.assertIn("stripe.customers.retrieve(boundId)",CUSTOMER)
        self.assertIn('customer.metadata?.viralquiz_user_id !== trustedUserId',CUSTOMER)
        self.assertIn('customer.metadata?.environment !== "test"',CUSTOMER)
        self.assertIn('customer.livemode !== false',CUSTOMER)
        self.assertIn("TEST Customer is not yet bound",CUSTOMER)
        self.assertNotIn("stripe.customers.create(",CUSTOMER.split("export async function prepareTestCustomer(")[0])
    def test_one_shot_test_button(self):
        self.assertIn('id="prepare-test-customer"',HTML)
        self.assertIn('id="prepare-test-customer-result"',HTML)
        self.assertIn('data-zh="创建 Stripe 测试客户"',HTML)
        self.assertIn('confirm(loginLanguage==="zh"',JS)
        self.assertIn('{action:"prepare_test_customer"},token',JS)
        self.assertIn('btn.disabled=true',JS)
        self.assertIn('testCustomerPrepareState="refused"',JS)
        self.assertIn("No blind retries",JS) if "No blind retries" in JS else self.assertIn("no blind retries",JS.lower())
        self.assertIn('result?.checkout_created!==false',JS)
        self.assertIn('result?.premium_access_granted!==false',JS)
        self.assertNotIn("STRIPE_SECRET_KEY",JS)
    def test_guards_remain_off_by_default(self):
        self.assertIn('Deno.env.get("STRIPE_TEST_CUSTOMER_BINDING_ENABLED") !== "true"',EDGE)
        self.assertIn('if (!enabled)',EDGE)
        self.assertIn("isApprovedTestUser(ctx.userClaims.id)",EDGE)
        self.assertNotIn('location.assign(',JS)

if __name__=="__main__":
    unittest.main()
