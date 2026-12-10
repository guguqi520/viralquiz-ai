"""Strict negative-event matching before any Live refund/dispute suppression.

No remote Stripe calls. Checks main deployed handler keeps both signed snapshot
and independent current-state evidence before selecting a member to suppress.
"""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/general-live-webhook/index.ts").read_text()
CI=(ROOT/".github/workflows/general-billing-contract.yml").read_text()
class LiveChargeSnapshotGuard(unittest.TestCase):
 def test_refund_matches_signed_snapshot_to_current_charge(self):
  self.assertIn('import {matchingRefundSnapshot} from "./refund-snapshot.ts"',EDGE)
  self.assertIn('matchingRefundSnapshot(source,charge)',EDGE)
  self.assertIn('Refund event or settled charge does not match',EDGE)
  s=(ROOT/"supabase/functions/general-live-webhook/refund-snapshot.ts").read_text()
  for needle in ('s.id!==c.id','sc!==cc','si!==ci',
                 'b<a||b>total||a>total',
                 's.refunded===(a===total)','c.refunded===(b===total)'):
   self.assertIn(needle,s)
 def test_dispute_is_current_confirmed_transaction_not_stale_event(self):
  for needle in (
   'const dispute=await stripe.disputes.retrieve(disputeId)',
   'source.object!=="dispute"',
   'id(source.charge,"ch_")!==chargeId',
   'id(dispute.charge,"ch_")!==chargeId',
   'id(dispute.payment_intent,"pi_")!==id(charge.payment_intent,"pi_")',
   '["needs_response","under_review","lost"].includes(dispute.status)',
   'dispute.currency!=="aud"',
   'dispute.amount>charge.amount||charge.disputed!==true',
   'Dispute not independently confirmed or already resolved',
  ):self.assertIn(needle,EDGE)
  start=EDGE.index('if(event.type==="charge.refunded"||event.type==="charge.dispute.created")')
  check=EDGE.index('const dispute=await stripe.disputes.retrieve(disputeId)',start)
  staging=EDGE.index('const result=await rpc("vq_live_staging_gateway_v1"',start)
  self.assertLess(check,staging)
 def test_signature_owner_and_release_gates_still_apply(self):
  for needle in ('constructEventAsync(raw,sig,secret','directLiveEvent(event)',
                'GENERAL_LIVE_WEBHOOK_DIAGNOSTICS_ENABLED',
                'vq_live_order_binding_lookup_v1','launch.fulfillment_authorized!==true'):
   self.assertIn(needle,EDGE)
  self.assertIn('tests.test_general_live_charge_snapshot_guard',CI)
  for denied in ('stripe.refunds.create(','stripe.charges.create(','stripe.subscriptions.update('):
   self.assertNotIn(denied,EDGE)
if __name__=="__main__":unittest.main()
