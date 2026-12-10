"""LIVE renewal only fulfills after independently matching Stripe owner metadata.

Source-only contract to prevent a future implementation from treating
Checkout metadata or a saved DB ID as sufficient standalone authorization.
No live Stripe objects or payments touched.
"""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/general-live-webhook/index.ts").read_text()
CI=(ROOT/".github/workflows/general-billing-contract.yml").read_text()

class LiveSubscriptionOwnerCrosscheckTests(unittest.TestCase):
 def test_paid_renewal_checks_three_independent_proofs(self):
  for key in (
   'stripe.subscriptions.retrieve(subscription)',
   'stripe.customers.retrieve(customer as string)',
   'subscriptionObject.metadata?.viralquiz_user_id!==uid',
   'subscriptionObject.metadata?.viralquiz_plan_id!==plan',
   'customerObject.metadata?.viralquiz_user_id!==uid',
   'customerObject.livemode!==true',
   'subscriptionObject.livemode!==true',
   'customerObject.deleted===true',
   'content_bank:"general_content"',
   'environment:"live"',
   'adult_access:"false"',
   'Object.entries(scope).some',
   'Subscription or customer ownership not independently verified',
   'vq_live_pending_order_lookup_v1',
   'lookup.user_id!==original.client_reference_id',
   'vq_live_public_fulfill_subscription_v1',
  ):
   self.assertIn(key,EDGE)
  start=EDGE.index('const subscriptionObject=await stripe.subscriptions.retrieve(subscription)')
  cross=EDGE.index('return reply("Subscription or customer ownership not independently verified",503)',start)
  lookup=EDGE.index('const lookup=await rpc("vq_live_pending_order_lookup_v1"',start)
  fulfilled=EDGE.index('const done=await rpc("vq_live_public_fulfill_subscription_v1"',start)
  self.assertLess(start,cross)
  self.assertLess(cross,lookup)
  self.assertLess(lookup,fulfilled)
 def test_original_signature_and_release_checks_remain(self):
  for key in (
   'GENERAL_LIVE_WEBHOOK_DIAGNOSTICS_ENABLED',
   'launch.fulfillment_authorized!==true',
   'constructEventAsync(raw,sig,secret',
   'event.livemode!==true',
   'stripe.accounts.retrieve(null)',
  ):
   self.assertIn(key,EDGE)
  self.assertIn('tests.test_general_live_subscription_owner_crosscheck',CI)
  self.assertNotIn('stripe.checkout.sessions.create(',EDGE)
  self.assertNotIn('stripe.subscriptions.update(',EDGE)
if __name__=="__main__":unittest.main()
