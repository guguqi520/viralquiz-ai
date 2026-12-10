"""Public LIVE checkout keeps private ownership, persisted launch and exact prices."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/general-live-checkout/index.ts").read_text()
CFG=(ROOT/"supabase/config.toml").read_text()
WF=(ROOT/".github/workflows/general-billing-contract.yml").read_text()

class GeneralLiveCheckoutTests(unittest.TestCase):
 def test_signed_in_checkout_is_independently_gated(self):
  for token in (
   'npm:stripe@22.0.0','vq_live_public_launch_status_v1',
   'launch.operator_launch_authorized!==true','launch.checkout_authorized!==true',
   'launch.consumer_terms_approved!==true','general-live-webhook',
   'vq_live_public_checkout_control_v1','"/auth/v1/user"',
   'stripe.accounts.retrieve(null)','stripe.webhookEndpoints.list',
   'price.livemode','price.active','return answer(503,"live_checkout_not_released")',
   'metadata:{viralquiz_user_id:user.id','client_reference_id:user.id',
   'saved.reserved!==true','session.livemode===true','adultAccess:false',
   'checkout_order_binding_failed','merchant.company?.name!=="ROLY-POLIES PTY LTD"',
  ):self.assertIn(token,EDGE)
  for guard in ('launch.checkout_authorized!==true','merchant_billing_terms_not_approved',
                'stripe.webhookEndpoints.list','p_action:"bind_customer"'):
   self.assertLess(EDGE.index(guard),EDGE.index('stripe.checkout.sessions.create('))
  for obsolete in ('GENERAL_LIVE_FULFILLMENT_VERIFIED','GENERAL_LIVE_FIRST_MONEY_CANARY_AUTHORIZED',
                   'verified_editor_pilot_only'):
   self.assertNotIn(obsolete,EDGE)
 def test_only_one_creation_with_durable_attempt_and_provider_duplicate_guard(self):
  self.assertEqual(EDGE.count('stripe.checkout.sessions.create('),1)
  for forbidden in ('stripe.charges.create(','stripe.paymentIntents.create(',
   'stripe.refunds.create(','stripe.prices.create(','stripe.subscriptions.create(',
   'Deno.env.get("GENERAL_STRIPE_TEST_','UPDATE general_content.',
   'UPDATE general_billing.release_control','is_published=true'):
   self.assertNotIn(forbidden,EDGE)
  for token in ('const PRICES:Record<string,string>','general_pass_3d',
   'general_premium_monthly','general_premium_annual','p_action:"begin"',
   'p_action:"save"','p_action:"expire"','stripe.subscriptions.list',
   'idempotencyKey:"vq-public-checkout-"+attempt','viralquiz_attempt_id:attempt',
   'checkout_history_incomplete','subscription_history_incomplete'):
   self.assertIn(token,EDGE)
 def test_resources_have_independent_provenance(self):
  for token in (
   'const SCOPE={content_bank:"general_content",adult_access:"false",environment:"live"}',
   'const ownership={viralquiz_user_id:user.id,viralquiz_plan_id:plan,...scope}',
   'metadata:{viralquiz_user_id:user.id,...scope}',
   'metadata:{viralquiz_user_id:user.id,viralquiz_plan_id:plan,viralquiz_attempt_id:attempt,...scope}',
   'subscription_data:{metadata:ownership}','payment_intent_data:{metadata:ownership}',
   'scoped(existing.metadata,user.id)','scoped(customer.metadata,user.id)',
   'bound_customer_scope_mismatch','new_customer_scope_mismatch',
   'session.customer===customer','session.client_reference_id===user',
   'session.metadata?.viralquiz_attempt_id===attempt',
  ):self.assertIn(token,EDGE)
  self.assertLess(EDGE.index('bound_customer_scope_mismatch'),EDGE.index('stripe.checkout.sessions.create('))
 def test_deployment_and_ci_are_versioned(self):
  self.assertIn('[functions.general-live-checkout]\nverify_jwt = false',CFG)
  self.assertIn('deno check supabase/functions/general-live-checkout/index.ts',WF)
  self.assertIn('tests.test_general_live_checkout_source',WF)
  self.assertIn('tests/general_live_checkout_runtime_test.cjs',WF)
if __name__=="__main__":unittest.main()
