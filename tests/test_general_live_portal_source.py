"""Live subscription self-service must remain independently gated and owner-only."""
from pathlib import Path
import json
import unittest
ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/general-live-customer-portal/index.ts").read_text()
POLICY=(ROOT/"supabase/functions/general-live-customer-portal/policy.ts").read_text()
MIGRATION=(ROOT/"supabase/migrations/20261210_general_live_portal_owner_lookup_v1.sql").read_text()
WF=(ROOT/".github/workflows/general-billing-contract.yml").read_text()
CFG=(ROOT/"supabase/config.toml").read_text()
OBS=json.loads((ROOT/"supabase/general-live-provider-observation.json").read_text())

class LivePortalNoChargeTests(unittest.TestCase):
 def test_independent_db_control_and_strict_identity_check(self):
  for fragment in (
   "vq_live_public_launch_status_v1",
   "v.customer_self_service_authorized===true",
   "subscription_management_not_released",
   'const PORTAL_CONFIG="bpc_1Ul6FD6Y3OnFo1tHbZFVvrke";',
   "const configId=PORTAL_CONFIG;",
   'GENERAL_STRIPE_LIVE_SECRET_KEY',
   '"/auth/v1/user"',
   "/rest/v1/rpc/vq_general_live_portal_customer_lookup_v1",
   "verifyUser(token)",
   "validOwnerCustomer(customer,customerId,user)",
   "validOwnerSubscriptions(subscriptions,customerId,user)",
   "validPortalConfig(config,configId)",
   "validPortalUrl(session,customerId,configId)",
   "stripe.billingPortal.sessions.create(",
  ):self.assertIn(fragment,EDGE)
  self.assertLess(EDGE.index('await selfServiceReleased()'),
                  EDGE.index('stripe.billingPortal.sessions.create('))
  self.assertNotIn('GENERAL_LIVE_CUSTOMER_PORTAL_ENABLED',EDGE)
  self.assertNotIn('GENERAL_LIVE_CHECKOUT_CUTOVER_ENABLED',EDGE)
  self.assertNotIn('GENERAL_LIVE_FULFILLMENT_VERIFIED',EDGE)
  self.assertNotIn("stripe.checkout.sessions.create(",EDGE)
  self.assertNotIn("stripe.customers.create(",EDGE)
  self.assertNotIn("stripe.paymentIntents.create(",EDGE)
  self.assertNotIn("stripe.subscriptions.create(",EDGE)
  self.assertNotIn("stripe.refunds.create(",EDGE)
  self.assertEqual(EDGE.count("stripe.billingPortal.sessions.create("),1)
 def test_stripe_live_subscription_scope_uses_exact_catalog(self):
  self.assertIn('row(f.subscription_update).enabled===false',POLICY)
  self.assertIn('c.default_return_url===ORIGIN+"/member-login.html"',POLICY)
  self.assertIn('row(c.business_profile).privacy_policy_url===ORIGIN+"/privacy.html"',POLICY)
  self.assertIn('row(c.business_profile).terms_of_service_url===ORIGIN+"/premium-billing-terms.html"',POLICY)
  self.assertIn('cancel.mode==="at_period_end"',POLICY)
  self.assertIn('c.livemode===true',POLICY)
  self.assertIn('sub.livemode!==true',POLICY)
  self.assertIn('u.hostname!=="billing.stripe.com"',POLICY)
  self.assertIn('u.pathname.startsWith("/p/session/live_")',POLICY)
  self.assertIn('price_1Ukjbn6Y3OnFo1tHtILgD77t',POLICY)
  self.assertIn('price_1Ukjbp6Y3OnFo1tHLn93KS8w',POLICY)
 def test_server_only_owner_lookup_preserves_release_switches(self):
  for fragment in (
   'SECURITY DEFINER',
   'general_billing.live_customer_bindings',
   'general_billing.live_checkout_reservations',
   'general_billing.live_membership_periods',
   'p.payment_verified IS TRUE',
   'b.provider_verified IS TRUE',
   'FROM PUBLIC,anon,authenticated',
   'TO service_role',
  ):self.assertIn(fragment,MIGRATION)
  for forbidden in (
   'UPDATE general_content','UPDATE general_billing','INSERT INTO',
   'DELETE FROM','GRANT EXECUTE ON FUNCTION public.vq_general_live_portal_customer_lookup_v1(uuid)\n TO anon'
  ):self.assertNotIn(forbidden,MIGRATION)
  # A previous paying member must be able to cancel if new sales are paused.
  self.assertNotIn('general_billing.release_control',MIGRATION)
  self.assertNotIn('general_content.release_control',MIGRATION)
 def test_live_portal_is_independently_observed_and_cannot_launch_payments(self):
  portal=OBS["portal_config"]
  self.assertEqual(OBS["environment"],"live")
  self.assertEqual(portal["portal_configuration_id"],"bpc_1Ul6FD6Y3OnFo1tHbZFVvrke")
  self.assertTrue(portal["active"])
  self.assertTrue(portal["livemode"])
  self.assertTrue(portal["invoice_history"])
  self.assertTrue(portal["payment_method_update"])
  self.assertTrue(portal["subscription_cancel"])
  self.assertEqual(portal["subscription_cancel_mode"],"at_period_end")
  self.assertFalse(portal["subscription_update"])
  self.assertFalse(portal["customer_update"])
  self.assertTrue(portal["final_terms_link_configured"])
  self.assertEqual(portal["terms_of_service_url"],"https://playviralquiz.com/premium-billing-terms.html")
  self.assertIn("v.customer_self_service_authorized===true",EDGE)
  self.assertNotIn("stripe.checkout.sessions.create(",EDGE)
 def test_ci_entry_and_deno_source(self):
  self.assertIn('[functions.general-live-customer-portal]\nverify_jwt = false',CFG)
  self.assertIn('deno check supabase/functions/general-live-customer-portal/index.ts',WF)
  self.assertIn('deno test --no-remote supabase/functions/general-live-customer-portal/policy_test.ts',WF)
if __name__=="__main__":
 unittest.main()
