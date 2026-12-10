"""Live provider evidence is diagnostic only, never a launch authorization."""
import json
import copy
import unittest
from pathlib import Path
from general_live_provider_audit import evaluate,local_report,CATALOG,REQUIRED_EVENTS
ROOT=Path(__file__).resolve().parents[1]
OBS=json.loads((ROOT/"supabase/general-live-provider-observation.json").read_text())
GATE=json.loads((ROOT/"supabase/general-live-launch-gate.json").read_text())

class LiveProviderAuditTests(unittest.TestCase):
 def test_catalog_and_webhook_config_verified_but_no_paid_acceptance(self):
  r=local_report(ROOT)
  self.assertEqual(r["decision"],"BLOCKED")
  self.assertFalse(r["permission_to_charge"])
  self.assertFalse(r["public_access_granted"])
  self.assertTrue(r["stripe_live_config_ready"])
  self.assertEqual(len(CATALOG),3)
  for plan in CATALOG:self.assertNotIn("live_price_inactive_"+plan,r["issues"])
  self.assertNotIn("live_webhook_disabled",r["issues"])
  self.assertNotIn("missing_required_webhook_events",r["issues"])
  self.assertEqual(len([x for x in r["issues"] if x.startswith("live_tax_behavior_requires_review_")]),0)
  self.assertTrue(all(x["tax_behavior"]=="inclusive" and x["active"] is True for x in OBS["prices"]))
  self.assertEqual(OBS["operator_tax_confirmation"]["gst_registered"],False)
  self.assertEqual(OBS["operator_tax_confirmation"]["customer_price_behavior"],"inclusive")
  self.assertEqual(OBS["stripe_tax_observation"]["registrations_count"],0)
  self.assertEqual(OBS["stripe_tax_observation"]["status"],"active")
  self.assertTrue(OBS["stripe_tax_observation"]["head_office_configured"])
  self.assertEqual(OBS["stripe_tax_observation"]["head_office"],{"country":"AU","operator_supplied":True})
  self.assertFalse(OBS["stripe_tax_observation"]["automatic_tax_enabled"])
  self.assertEqual(set(OBS["webhook"]["enabled_events"]),set(REQUIRED_EVENTS))
  probe=OBS["webhook"]["transport_probe_observation"]
  self.assertEqual(probe["event_type"],"customer.created")
  self.assertEqual(probe["signed_delivery_http_status"],200)
  self.assertIs(probe["payment_or_entitlement_granted"],False)
 def test_live_first_money_catalog_is_single_editor_canary_only(self):
  pilot=OBS["live_3day_canary"]
  self.assertTrue(pilot["shared_content_gate"])
  self.assertTrue(pilot["shared_billing_gate"])
  self.assertEqual(pilot["private_prepared_signed_questions"],1054)
  self.assertEqual(pilot["enabled_private_plan_ids"],["general_pass_3d"])
  self.assertFalse(pilot["recurring_plans_enabled"])
  self.assertFalse(pilot["public_checkout_enabled"])
  self.assertTrue(pilot["first_money_operator_only"])
  self.assertEqual(pilot["real_checkout_count"],0)
  self.assertEqual(pilot["real_paid_period_count"],0)
  self.assertEqual(local_report(ROOT)["decision"],"BLOCKED")
 def test_missing_or_wrong_sources_fail_closed(self):
  for bad in (None,[],{},{"source":"browser"}):
   r=evaluate(bad,GATE)
   self.assertEqual(r["decision"],"BLOCKED")
   self.assertFalse(r["permission_to_charge"])
 def test_invalid_price_amount_identity_and_mode_rejected(self):
  for key,value in (("price_id","price_test"),("unit_amount",300),("product_id","prod_other"),
                    ("currency","usd"),("livemode",False),("active",False)):
   o=copy.deepcopy(OBS);o["prices"][0][key]=value
   r=evaluate(o,GATE)
   self.assertFalse(r["stripe_live_config_ready"])
  o=copy.deepcopy(OBS);o["prices"][1]["plan_id"]=o["prices"][0]["plan_id"]
  self.assertIn("unknown_or_duplicate_plan",evaluate(o,GATE)["issues"])
 def test_webhook_does_not_gain_permission_if_enabled(self):
  o=copy.deepcopy(OBS);o["webhook"]["status"]="enabled"
  o["prices"]=[{**x,"active":True,"tax_behavior":"inclusive"} for x in o["prices"]]
  o["webhook"]["enabled_events"]=sorted(REQUIRED_EVENTS)
  r=evaluate(o,GATE)
  self.assertTrue(r["stripe_live_config_ready"])
  self.assertFalse(r["permission_to_charge"])
  self.assertFalse(r["public_access_granted"])
  self.assertEqual(r["decision"],"BLOCKED")
  for change in (
   {"enabled_events":["invoice.paid"]},
   {"url":"https://attacker.invalid/webhook"},
   {"livemode":False}
  ):
   altered=copy.deepcopy(o);altered["webhook"].update(change)
   self.assertFalse(evaluate(altered,GATE)["stripe_live_config_ready"])
 def test_all_required_events_in_snapshot(self):
  self.assertTrue(REQUIRED_EVENTS.issubset(set(OBS["webhook"]["enabled_events"])))
  o=copy.deepcopy(OBS);o["webhook"]["enabled_events"]=None
  self.assertIn("invalid_webhook_events",evaluate(o,GATE)["issues"])
 def test_illegal_launch_switch_remains_denied(self):
  o=copy.deepcopy(OBS);g=copy.deepcopy(GATE);g["live_checkout_enabled"]=True
  self.assertIn("unexpected_launch_switch_live_checkout_enabled",evaluate(o,g)["issues"])

if __name__=="__main__":unittest.main()
