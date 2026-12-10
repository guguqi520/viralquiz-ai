"""Initial LIVE payment must be a single operator-owned, verified 3-day canary.

No network, Stripe sessions, real charges or Supabase mutations.
"""
from pathlib import Path
import json
import unittest

ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/general-live-checkout/index.ts").read_text()
WEBHOOK=(ROOT/"supabase/functions/general-live-webhook/index.ts").read_text()
GATE=json.loads((ROOT/"supabase/general-live-launch-gate.json").read_text())

class FirstLivePaymentPilotTests(unittest.TestCase):
 def test_only_verified_editor_can_attempt_one_time_pilot(self):
  self.assertIn('json.app_metadata?.premium_editor!==true',EDGE)
  self.assertIn('return answer(403,"verified_editor_pilot_only")',EDGE)
  self.assertIn('data.plan_id!=="general_pass_3d"',EDGE)
  self.assertIn('return answer(403,"initial_live_pilot_3day_only")',EDGE)
  self.assertIn('"/auth/v1/user"',EDGE)
  self.assertNotIn('json.user_metadata?.premium_editor',EDGE)
  self.assertLess(EDGE.index('verified_editor_pilot_only'),
                  EDGE.index('GENERAL_LIVE_CHECKOUT_CUTOVER_ENABLED'))
  self.assertLess(EDGE.index('initial_live_pilot_3day_only'),
                  EDGE.index('stripe.checkout.sessions.create('))
  self.assertLess(EDGE.index('GENERAL_LIVE_CONSUMER_TERMS_APPROVED'),
                  EDGE.index('stripe.checkout.sessions.create('))
  self.assertIn('GENERAL_LIVE_FULFILLMENT_VERIFIED',EDGE)
  self.assertIn('GENERAL_LIVE_FIRST_MONEY_CANARY_AUTHORIZED',EDGE)
  self.assertIn('if(!independentFulfillmentVerified&&!firstMoneyCanary)',EDGE)
  self.assertIn('return answer(503,"payment_fulfillment_not_verified")',EDGE)
  self.assertIn('idempotencyKey:"vq-first-live-three-day-"+user.id',EDGE)
  self.assertLess(EDGE.index('verified_editor_pilot_only'),
                  EDGE.index('GENERAL_LIVE_FIRST_MONEY_CANARY_AUTHORIZED'))
  self.assertLess(EDGE.index('merchant_billing_terms_not_approved'),
                  EDGE.index('GENERAL_LIVE_FIRST_MONEY_CANARY_AUTHORIZED'))
  self.assertLess(EDGE.index('GENERAL_LIVE_FIRST_MONEY_CANARY_AUTHORIZED'),
                  EDGE.index('stripe.checkout.sessions.create('))
  self.assertEqual(EDGE.count('stripe.checkout.sessions.create('),1)
  self.assertIn('live_webhook_not_ready',EDGE)
  self.assertIn('consent_collection:{terms_of_service:"required"}',EDGE)
 def test_public_renewals_stay_closed_with_no_fake_paid_attestations(self):
  self.assertEqual(GATE["status"],"blocked")
  self.assertIs(GATE["launch_approved"],False)
  self.assertIs(GATE["live_checkout_enabled"],False)
  self.assertIs(GATE["live_entitlement_enabled"],False)
  self.assertEqual(len(GATE["live_prices"]),3)
  self.assertTrue(all(p["active"] is True for p in GATE["live_prices"]))
  self.assertIn('stripe.webhooks.constructEventAsync(',WEBHOOK)
  self.assertIn('GENERAL_LIVE_WEBHOOK_DIAGNOSTICS_ENABLED',WEBHOOK)

if __name__=="__main__":
 unittest.main()
