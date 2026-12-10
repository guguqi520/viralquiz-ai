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
 def test_current_stripe_has_three_disabled_prices_and_webhook(self):
  r=local_report(ROOT)
  self.assertEqual(r["decision"],"BLOCKED")
  self.assertFalse(r["permission_to_charge"])
  self.assertFalse(r["public_access_granted"])
  self.assertFalse(r["stripe_live_config_ready"])
  self.assertEqual(len(CATALOG),3)
  for plan in CATALOG:self.assertIn("live_price_inactive_"+plan,r["issues"])
  self.assertIn("live_webhook_disabled",r["issues"])
  self.assertEqual(len([x for x in r["issues"] if x.startswith("live_tax_behavior_requires_review_")]),0)
  self.assertTrue(all(x["tax_behavior"]=="inclusive" and x["active"] is False for x in OBS["prices"]))
  self.assertEqual(OBS["operator_tax_confirmation"]["gst_registered"],False)
  self.assertEqual(OBS["operator_tax_confirmation"]["customer_price_behavior"],"inclusive")
  self.assertEqual(OBS["stripe_tax_observation"]["registrations_count"],0)
  self.assertEqual(OBS["stripe_tax_observation"]["status"],"active")
  self.assertTrue(OBS["stripe_tax_observation"]["head_office_configured"])
  self.assertEqual(OBS["stripe_tax_observation"]["head_office"],{
   "line1":"1209 Hay Street","city":"West Perth","state":"WA",
   "postal_code":"6005","country":"AU"
  })
  self.assertFalse(OBS["stripe_tax_observation"]["automatic_tax_enabled"])
  self.assertNotIn("missing_required_webhook_events",r["issues"])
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
