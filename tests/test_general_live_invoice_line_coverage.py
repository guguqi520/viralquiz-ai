"""LIVE paid subscription requires a complete one-item invoice.

Static regression of production Webhook source. No network, Stripe credential,
transaction, entitlement grant or release flag.
"""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/general-live-webhook/index.ts").read_text()
WORKFLOW=(ROOT/".github/workflows/general-billing-contract.yml").read_text()
class LiveInvoiceLineCoverageTests(unittest.TestCase):
 def test_exact_one_line_and_fully_paid_amount(self):
  required=[
   "paid.lines?.has_more!==false",
   "lines.length!==1",
   "lines[0].quantity!==1",
   'lines[0].currency!=="aud"',
   "lines[0].amount<=0",
   'paid.currency!=="aud"',
   "paid.amount_remaining!==0",
   "paid.amount_paid!==paidAmount",
   "paid.total!==paidAmount",
   "lines[0].amount!==exactAmount",
   "const paidAmount=await invoicePaidCents",
   "paidAmount===null",
   "Invoice evidence incomplete or amount adjusted",
   "Invoice line coverage or paid amount not independently verified",
   "verifiedInvoice.amount_paid!==expectedAmount",
  ]
  for x in required:self.assertIn(x,EDGE)
  start=EDGE.index('if(event.type==="invoice.paid"){')
  guard=EDGE.index('paid.lines?.has_more!==false',start)
  fulfil=EDGE.index('const done=await rpc("vq_live_public_fulfill_subscription_v1"',start)
  self.assertLess(start,guard)
  self.assertLess(guard,fulfil)
 def test_signed_live_identity_and_release_guards_unchanged(self):
  for x in (
   "constructEventAsync(raw,sig,secret",
   "GENERAL_LIVE_WEBHOOK_DIAGNOSTICS_ENABLED",
   "launch.fulfillment_authorized!==true",
   'event.livemode!==true',
   "subscriptionObject.metadata?.viralquiz_plan_id!==plan",
   "vq_live_pending_order_lookup_v1",
  ):self.assertIn(x,EDGE)
  self.assertIn("tests.test_general_live_invoice_line_coverage",WORKFLOW)
  self.assertNotIn("stripe.checkout.sessions.create(",EDGE)
  self.assertNotIn("stripe.refunds.create(",EDGE)
if __name__=="__main__":unittest.main()
