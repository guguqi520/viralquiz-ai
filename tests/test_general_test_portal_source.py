"""Source security regression: private Stripe TEST portal cannot create Live charges."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
GATEWAY=(ROOT/"supabase/functions/general-test-customer-portal/index.ts").read_text()
POLICY=(ROOT/"supabase/functions/general-test-customer-portal/portal-policy.ts").read_text()
CFG=(ROOT/"supabase/config.toml").read_text()
WF=(ROOT/".github/workflows/general-billing-contract.yml").read_text()

class TestCustomerPortalSecurity(unittest.TestCase):
 def test_test_only_server_binding_and_verification(self):
  for needle in (
   "GENERAL_STRIPE_TEST_SECRET_KEY","GENERAL_TEST_ALLOWED_USER_ID",
   '"/auth/v1/user"','"/rest/v1/rpc/general_test_customer_lookup"',
   "verifiedPortalCustomer","verifiedPortalConfig",
   "verifiedPortalSubscriptions","verifiedPortalSessionUrl",
   "stripe.billingPortal.sessions.create(",
   "stripe.accounts.retrieve(null)",
   "testMode:true","entitlementGranted:false",
   "checkoutCreated:false","subscriptionCreated:false",
   "parseAction(req)",
  ):self.assertIn(needle,GATEWAY)
  self.assertEqual(GATEWAY.count("stripe.billingPortal.sessions.create("),1)
  self.assertNotIn('Deno.env.get("GENERAL_STRIPE_LIVE_SECRET_KEY")',GATEWAY)
  self.assertNotIn("stripe.checkout.sessions.create(",GATEWAY)
  self.assertNotIn("stripe.paymentIntents.create(",GATEWAY)
  self.assertNotIn("stripe.subscriptions.create(",GATEWAY)
  self.assertNotIn("stripe.refunds.create(",GATEWAY)
  self.assertNotIn("UPDATE general_billing.",GATEWAY)
  self.assertNotIn("UPDATE general_content.",GATEWAY)
 def test_policy_locks_end_of_term_and_rejects_live(self):
  self.assertIn('mode==="at_period_end"',POLICY)
  self.assertIn('c.livemode===false',POLICY)
  self.assertIn('s.livemode!==false',POLICY)
  self.assertIn('sub.livemode!==false',POLICY)
  self.assertIn('url.hostname!=="billing.stripe.com"',POLICY)
  self.assertIn("row(f.subscription_update).enabled===false",POLICY)
 def test_ci_and_deployment_are_versioned(self):
  self.assertIn("[functions.general-test-customer-portal]\nverify_jwt = false",CFG)
  self.assertIn("deno check supabase/functions/general-test-customer-portal/index.ts",WF)
  self.assertIn("deno test --no-remote supabase/functions/general-test-customer-portal/portal-policy_test.ts",WF)
if __name__=="__main__":
 unittest.main()
