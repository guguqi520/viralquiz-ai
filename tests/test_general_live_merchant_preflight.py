"""Independent merchant account flags must never be treated as paid evidence."""
import copy
import json
import unittest
from pathlib import Path
from general_live_merchant_preflight import evaluate_account_capabilities, load_report

ROOT = Path(__file__).resolve().parents[1]
P = json.loads((ROOT/"supabase/general-live-provider-observation.json").read_text())
G = json.loads((ROOT/"supabase/general-live-launch-gate.json").read_text())

class MerchantCapabilityTests(unittest.TestCase):
    def test_live_account_can_process_cards_but_no_billing_authorized(self):
        report = load_report(ROOT)
        self.assertTrue(report["account_capabilities_verified"])
        self.assertFalse(report["live_checkout_authorized"])
        self.assertFalse(report["live_premium_payment_verified"])
        self.assertFalse(report["live_payout_success_verified"])
        self.assertFalse(report["premium_access_authorized"])
        self.assertEqual(report["blockers"], [])
        self.assertEqual(G["status"],"blocked")
        self.assertFalse(G["checklist"]["live_account_payments_and_payouts_verified"])
    def test_wrong_account_and_missing_capabilities_fail_closed(self):
        for k,v in [
            ("account_matches_expected",False),
            ("charges_enabled",False),
            ("payouts_enabled",False),
            ("card_payments","inactive"),
            ("requirements_currently_due_count",1),
            ("requirements_currently_due_count",False),
            ("transfers","inactive"),
        ]:
            p=copy.deepcopy(P)
            p["merchant_capabilities"][k]=v
            with self.subTest(key=k,value=v):
                self.assertFalse(evaluate_account_capabilities(p,G)["account_capabilities_verified"])
    def test_observation_not_real_payout_or_live_sale(self):
        p=copy.deepcopy(P)
        p["merchant_capabilities"]["live_payment_intents_seen"]=20
        p["merchant_capabilities"]["live_payouts_seen"]=10
        r=evaluate_account_capabilities(p,G)
        self.assertFalse(r["live_payout_success_verified"])
        self.assertFalse(r["live_premium_payment_verified"])
        self.assertFalse(r["live_checkout_authorized"])
    def test_switch_or_live_price_tampering_is_rejected(self):
        for key in ("live_checkout_enabled","live_webhook_enabled","live_entitlement_enabled"):
            gate=copy.deepcopy(G)
            gate[key]=True
            self.assertTrue(evaluate_account_capabilities(P,gate)["blockers"])
            self.assertFalse(evaluate_account_capabilities(P,gate)["live_checkout_authorized"])
        gate=copy.deepcopy(G)
        gate["live_prices"][0]["active"]=False
        self.assertIn("unexpected_inactive_premium_price",
                      evaluate_account_capabilities(P,gate)["blockers"])
    def test_missing_source_does_not_fake_capability(self):
        p=copy.deepcopy(P)
        p.pop("merchant_capabilities")
        self.assertFalse(evaluate_account_capabilities(p,G)["account_capabilities_verified"])

if __name__=="__main__":
    unittest.main()
