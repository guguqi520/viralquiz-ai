"""Public launch supersedes the old editor-only pilot without fabricated E2E evidence."""
from pathlib import Path
import json
import unittest
ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/general-live-checkout/index.ts").read_text()
WEBHOOK=(ROOT/"supabase/functions/general-live-webhook/index.ts").read_text()
GATE=json.loads((ROOT/"supabase/general-live-launch-gate.json").read_text())

class AuthorizedPublicPaymentTests(unittest.TestCase):
 def test_recorded_public_launch_replaces_editor_and_canary_dependency(self):
  for removed in ('json.app_metadata?.premium_editor!==true','verified_editor_pilot_only',
   'initial_live_pilot_3day_only','GENERAL_LIVE_FULFILLMENT_VERIFIED',
   'GENERAL_LIVE_FIRST_MONEY_CANARY_AUTHORIZED','vq-first-live-three-day-'):
   self.assertNotIn(removed,EDGE)
  for required in ('"/auth/v1/user"','vq_live_public_launch_status_v1',
   'launch.operator_launch_authorized!==true','launch.checkout_authorized!==true',
   'launch.consumer_terms_approved!==true','vq_live_public_checkout_control_v1',
   'idempotencyKey:"vq-public-checkout-"+attempt',
   'consent_collection:{terms_of_service:"required"}'):
   self.assertIn(required,EDGE)
  self.assertEqual(EDGE.count('stripe.checkout.sessions.create('),1)
  self.assertLess(EDGE.index('launch.checkout_authorized!==true'),EDGE.index('stripe.checkout.sessions.create('))
 def test_real_payment_evidence_remains_separate_from_launch_permission(self):
  self.assertTrue(GATE["operator_launch_authorization"]["recorded_in_production"])
  self.assertEqual(GATE["operator_launch_authorization"]["status"],"authorized_with_live_e2e_deferred")
  self.assertFalse(GATE["production_observation"]["real_paid_member_acceptance_verified"])
  self.assertFalse(GATE["production_observation"]["tax_preview_is_real_payment_evidence"])
  self.assertEqual(len(GATE["live_prices"]),3)
  for required in ('stripe.webhooks.constructEventAsync(','GENERAL_LIVE_WEBHOOK_DIAGNOSTICS_ENABLED',
   'currentCheckoutPaymentVerified','verifiedInvoicePaymentProof',
   'vq_live_public_fulfill_3day_v1','vq_live_public_fulfill_subscription_v1',
   'launch.fulfillment_authorized!==true'):
   self.assertIn(required,WEBHOOK)
  self.assertNotIn('GENERAL_LIVE_FULFILLMENT_VERIFIED',WEBHOOK)
if __name__=="__main__":unittest.main()
