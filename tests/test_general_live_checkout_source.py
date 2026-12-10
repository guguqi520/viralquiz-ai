"""Regression for version-controlled, fail-closed Stripe LIVE checkout.

No real Stripe reads/writes or customer charges are performed.
"""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/general-live-checkout/index.ts").read_text()
CFG=(ROOT/"supabase/config.toml").read_text()
WF=(ROOT/".github/workflows/general-billing-contract.yml").read_text()

class GeneralLiveCheckoutTests(unittest.TestCase):
 def test_signed_in_checkout_is_independently_gated(self):
  for token in (
   'npm:stripe@22.0.0',
   'GENERAL_LIVE_CHECKOUT_CUTOVER_ENABLED',
   'GENERAL_LIVE_FULFILLMENT_VERIFIED',
   'general-live-webhook',
   'vq_live_checkout_control_v1',
   '"/auth/v1/user"',
   'stripe.accounts.retrieve(null)',
   'stripe.webhookEndpoints.list',
   'price.livemode',
   'price.active',
   'return answer(503,"live_checkout_not_released")',
   'return answer(503,"payment_fulfillment_not_verified")',
   'metadata:{viralquiz_user_id:user.id', 'client_reference_id:user.id',
   'saved.reserved!==true', 'session.livemode!==true',
   'adultAccess:false', 'checkout_order_binding_failed',
  ):
   self.assertIn(token,EDGE)
  self.assertLess(EDGE.index('GENERAL_LIVE_CHECKOUT_CUTOVER_ENABLED'),
                  EDGE.index('stripe.checkout.sessions.create('))
  self.assertLess(EDGE.index('GENERAL_LIVE_FULFILLMENT_VERIFIED'),
                  EDGE.index('stripe.checkout.sessions.create('))
  self.assertLess(EDGE.index('stripe.webhookEndpoints.list'),
                  EDGE.index('stripe.checkout.sessions.create('))
 def test_only_one_checkout_creation_with_stripe_bound_identity(self):
  self.assertEqual(EDGE.count('stripe.checkout.sessions.create('),1)
  for forbidden in ('stripe.charges.create(', 'stripe.paymentIntents.create(',
    'stripe.refunds.create(', 'stripe.prices.create(',
    'stripe.subscriptions.create(', 'Deno.env.get("GENERAL_STRIPE_TEST_',
    'UPDATE general_content.', 'UPDATE general_billing.release_control',
    'is_published=true'):
   self.assertNotIn(forbidden,EDGE)
  self.assertIn('const PRICES:Record<string,string>',EDGE)
  self.assertIn('general_pass_3d',EDGE)
  self.assertIn('general_premium_monthly',EDGE)
  self.assertIn('general_premium_annual',EDGE)
 def test_checkout_and_subscription_have_provenance_independently(self):
  # Session.metadata is NOT copied to Subscription or PaymentIntent by Stripe.
  for token in (
   'const scope={content_bank:"general_content",adult_access:"false",environment:"live"}',
   'const ownership={viralquiz_user_id:user.id,viralquiz_plan_id:data.plan_id,...scope}',
   'metadata:{viralquiz_user_id:user.id,...scope}',
   'metadata:{viralquiz_user_id:user.id,viralquiz_plan_id:data.plan_id,adult_access:"false",...scope}',
   'subscription_data:{metadata:ownership}',
   'payment_intent_data:{metadata:ownership}',
   'existing.metadata?.viralquiz_user_id!==user.id',
   'existing.metadata?.content_bank!==scope.content_bank',
   'existing.metadata?.environment!==scope.environment',
   'existing.metadata?.adult_access!==scope.adult_access',
   'customer.metadata?.viralquiz_user_id!==user.id',
   'bound_customer_scope_mismatch',
   'new_customer_scope_mismatch',
  ):self.assertIn(token,EDGE)
  self.assertLess(EDGE.index('GENERAL_LIVE_CHECKOUT_CUTOVER_ENABLED'),EDGE.index('const scope='))
  self.assertLess(EDGE.index('GENERAL_LIVE_FULFILLMENT_VERIFIED'),EDGE.index('const scope='))
  self.assertLess(EDGE.index('bound_customer_scope_mismatch'),EDGE.index('stripe.checkout.sessions.create('))
  self.assertEqual(EDGE.count('stripe.checkout.sessions.create('),1)
 def test_deployment_and_ci_are_versioned(self):
  self.assertIn('[functions.general-live-checkout]\nverify_jwt = false',CFG)
  self.assertIn('deno check supabase/functions/general-live-checkout/index.ts',WF)
  self.assertIn('tests.test_general_live_checkout_source',WF)

if __name__=="__main__":
 unittest.main()
