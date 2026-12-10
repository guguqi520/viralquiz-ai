"""Live invoice paid event cannot authorize without independently captured money."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
MAIN=(ROOT/"supabase/functions/general-live-webhook/index.ts").read_text()
CHECK=(ROOT/"supabase/functions/general-live-webhook/invoice-payment-proof.ts").read_text()
WF=(ROOT/".github/workflows/general-billing-contract.yml").read_text()
class CapturedInvoiceProofTests(unittest.TestCase):
 def test_real_stripe_payment_is_validated_before_member_grant(self):
  for v in (
   "stripe.invoicePayments.list({invoice,limit:3})",
   "stripe.paymentIntents.retrieve(paymentIntentId)",
   "stripe.charges.retrieve(chargeId)",
   "verifiedInvoicePaymentProof(verifiedInvoice",
   "Independent successful invoice payment proof failed"
  ):self.assertIn(v,MAIN)
  self.assertLess(MAIN.index("verifiedInvoicePaymentProof(verifiedInvoice"),
    MAIN.index('const done=await rpc("vq_live_public_fulfill_subscription_v1"'))
  for v in (
   "v.paid_out_of_band!==true", 'v.collection_method==="charge_automatically"',
   'v.billing_reason==="subscription_create"', 'v.billing_reason==="subscription_cycle"',
   'pi.status==="succeeded"', "ch.captured===true",
   "pay.amount_paid===expectedCents", "pi.amount_received===expectedCents",
   "ch.amount_captured===expectedCents"
  ):self.assertIn(v,CHECK)
 def test_no_payment_or_release_mutations(self):
  self.assertIn("launch.fulfillment_authorized!==true",MAIN)
  self.assertIn("constructEventAsync(raw,sig,secret",MAIN)
  for s in ("stripe.checkout.sessions.create(","stripe.refunds.create("):
   self.assertNotIn(s,MAIN)
  self.assertIn("invoice-payment-proof_test.ts",WF)
if __name__=="__main__":unittest.main()
