"""Fail-closed contract for resuming an existing Stripe TEST Checkout.
No network, Stripe writes, customer creation or privilege escalation."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261210_general_test_open_checkout_readonly.sql").read_text()
EDGE=(ROOT/"supabase/functions/general-test-checkout-resume/index.ts").read_text()
JS=(ROOT/"general-test-console.js").read_text()
HTML=(ROOT/"general-test-console.html").read_text()

class ResumeTests(unittest.TestCase):
 def test_db_only_exposes_readonly_service_role_entrypoint(self):
  s=SQL.lower()
  self.assertIn("security invoker",s)
  self.assertIn("revoke all on function",s)
  self.assertIn("from public, anon, authenticated",s)
  self.assertIn("to service_role;",s)
  self.assertIn("r.user_id=p_user_id",s)
  self.assertIn("r.state='recorded'",s)
  self.assertIn("b.livemode=false",s)
  self.assertIn("general_billing.test_customer_bindings",s)
  self.assertIn("general_billing.test_checkout_reservations",s)
  self.assertIn("cs_test_",s)
  for unsafe in ("insert into", "update general_billing", "delete from", "security definer"):
   self.assertNotIn(unsafe,s)

 def test_server_revalidates_owner_and_paid_state_in_stripe(self):
  for needle in (
    '"/auth/v1/user"', "const reservation=await readReservation(userId)",
    'startsWith("sk_test_")', "stripe.accounts.retrieve(null)",
    "stripe.checkout.sessions.retrieve(checkout)",
    "stripe.checkout.sessions.listLineItems(checkout",
    "session.client_reference_id!==userId", "session.customer!==customer",
    'session.payment_status!=="unpaid"', "session.livemode!==false",
    "session.amount_total!==299", "lines.data[0].price?.id!==PRICE",
    'url.hostname!=="checkout.stripe.com"', 'checkoutCreated:false',
    'entitlementGranted:false', 'productionAccessGranted:false',
  ):
   self.assertIn(needle,EDGE)
  self.assertNotIn('GENERAL_TEST_ALLOWED_USER_ID',EDGE,
    "Restore should use verified order ownership, not the allowlist used for creating a Checkout")
  self.assertLess(EDGE.index('"/auth/v1/user"'), EDGE.index('readReservation(userId);'))
  self.assertLess(EDGE.index('readReservation(userId);'),
                  EDGE.index('stripe.checkout.sessions.retrieve(checkout)'))
  self.assertIn('if(reservation.ok!==true)return reply(404,"no_existing_checkout")',EDGE)
  for unsafe in ("checkout.sessions.create(", "customers.create(",
                 "subscriptions.create(", "paymentIntents.create(",
                 "rpc/vq_live_", "stripe.charges.create("):
   self.assertNotIn(unsafe,EDGE)

 def test_ui_reuses_existing_session_and_requires_explicit_click(self):
  self.assertIn('id="resume-existing-checkout"',HTML)
  self.assertIn('id="resume-existing-checkout-link"',HTML)
  self.assertIn('general-test-checkout-resume',JS)
  self.assertIn('body:JSON.stringify({action:"resume"})',JS)
  self.assertIn('result.res.status===401',JS)
  self.assertIn('checkoutOpen!==true',JS)
  self.assertIn('link.rel="noopener noreferrer"',JS)
  self.assertIn('slot.replaceChildren(link)',JS)
  self.assertNotIn('checkout.sessions.create(',JS)

if __name__=="__main__":unittest.main()
