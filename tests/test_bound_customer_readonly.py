"""Stage 34 read-only bound Customer reconciliation, with creation flags OFF."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/stripe-premium-test-checkout/index.ts").read_text()
CUSTOMER=(ROOT/"supabase/functions/stripe-premium-test-checkout/test-customer.ts").read_text()
HTML=(ROOT/"member-login.html").read_text()
JS=(ROOT/"member-login.js").read_text()

class BoundCustomerReadOnly(unittest.TestCase):
 def test_bound_lookup_independent_of_creation_switch(self):
  first=CUSTOMER.split('export async function prepareTestCustomer(')[0]
  self.assertIn('export async function getVerifiedBoundTestCustomer(',first)
  self.assertNotIn('Deno.env.get("STRIPE_TEST_CUSTOMER_BINDING_ENABLED")',first)
  self.assertIn('stripe.customers.retrieve(boundId)',first)
  self.assertIn('customer.metadata?.viralquiz_user_id !== trustedUserId',first)
  self.assertIn('customer.metadata?.environment !== "test"',first)
  self.assertNotIn('stripe.customers.create(',first)
 def test_read_only_auth_and_allowlist(self):
  branch=EDGE.index('.action === "verify_bound_test_customer"')
  self.assertLess(branch,EDGE.index('.action === "prepare_test_customer"'))
  part=EDGE[branch:EDGE.index('.action === "prepare_test_customer"')]
  self.assertIn('isApprovedTestUser(ctx.userClaims.id)',part)
  self.assertIn('key.startsWith("sk_test_")',part)
  self.assertIn('bound_customer_verified: true',part)
  self.assertIn('customer_created: false',part)
  self.assertIn('checkout_created: false',part)
  self.assertIn('premium_access_granted: false',part)
  self.assertIn('mode: "read_only"',part)
  self.assertNotIn('stripe.checkout.sessions.create(',part)
 def test_explicit_checkout_action_only(self):
  self.assertIn('action !== "start_test_checkout"',EDGE)
  self.assertLess(EDGE.index('action !== "start_test_checkout"'),
                  EDGE.index('stripe.checkout.sessions.create('))
  self.assertIn('customer: boundCustomerId',EDGE)
  self.assertNotIn('customer_email: ctx.userClaims.email',EDGE)
 def test_browser_display_only(self):
  self.assertIn('id="verify-bound-customer"',HTML)
  self.assertIn('id="bound-customer-result"',HTML)
  self.assertIn('{action:"verify_bound_test_customer"},token',JS)
  self.assertIn('result?.customer_created!==false',JS)
  self.assertIn('result?.checkout_created!==false',JS)
  self.assertNotIn('STRIPE_SHADOW_DB_URL',JS)
  self.assertNotIn('STRIPE_SECRET_KEY',JS)
if __name__=="__main__": unittest.main()
