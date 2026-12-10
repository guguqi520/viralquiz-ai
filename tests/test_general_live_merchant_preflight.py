"""Account flags, company verification and actual paid evidence are separate."""
import copy
import json
import unittest
from pathlib import Path
from general_live_merchant_preflight import evaluate_account_capabilities, load_report

ROOT = Path(__file__).resolve().parents[1]
P = json.loads((ROOT / "supabase/general-live-provider-observation.json").read_text())
G = json.loads((ROOT / "supabase/general-live-launch-gate.json").read_text())


def hypothetical_verified_company():
    """Synthetic fully-cleared baseline; the actual company still has 35 due fields."""
    result = copy.deepcopy(P)
    for key in ("requirements_currently_due_count", "requirements_past_due_count",
                "requirements_pending_verification_count"):
        result["merchant_capabilities"][key] = 0
    result["merchant_capabilities"]["requirements_categories"] = []
    return result


class MerchantCapabilityTests(unittest.TestCase):
    def test_enabled_account_flags_do_not_clear_remaining_company_requirements(self):
        report = load_report(ROOT)
        self.assertTrue(report["charge_and_payout_flags_enabled"])
        self.assertTrue(report["company_identity_matches_confirmed_entity"])
        self.assertFalse(report["company_verification_complete"])
        self.assertFalse(report["account_capabilities_verified"])
        self.assertFalse(report["live_checkout_authorized"])
        self.assertFalse(report["live_premium_payment_verified"])
        self.assertFalse(report["live_payout_success_verified"])
        self.assertFalse(report["premium_access_authorized"])
        self.assertEqual(report["blockers"], ["company_requirements_currently_due",
                                            "company_verification_incomplete",
                                            "live_merchant_capabilities_unverified"])
        self.assertEqual(P["merchant_capabilities"]["requirements_currently_due_count"], 35)
        self.assertEqual(P["merchant_capabilities"]["requirements_pending_verification_count"], 0)
        self.assertFalse(P["merchant_capabilities"]["company_registration_number_due"])
        self.assertEqual(G["status"], "blocked")
        self.assertFalse(G["checklist"]["live_account_payments_and_payouts_verified"])

    def test_hypothetical_cleared_requirements_only_verify_configuration(self):
        report = evaluate_account_capabilities(hypothetical_verified_company(), G)
        self.assertTrue(report["account_capabilities_verified"])
        self.assertTrue(report["company_verification_complete"])
        self.assertEqual(report["blockers"], [])
        self.assertFalse(report["live_checkout_authorized"])
        self.assertFalse(report["live_premium_payment_verified"])
        self.assertFalse(report["live_payout_success_verified"])
        self.assertFalse(report["premium_access_authorized"])

    def test_wrong_identity_and_missing_capabilities_fail_closed(self):
        baseline = hypothetical_verified_company()
        self.assertTrue(evaluate_account_capabilities(baseline, G)["account_capabilities_verified"])
        for key, value in [("account_matches_expected", False), ("charges_enabled", False),
                           ("payouts_enabled", False), ("card_payments", "inactive"),
                           ("requirements_currently_due_count", 1),
                           ("requirements_currently_due_count", False),
                           ("requirements_past_due_count", 1),
                           ("requirements_pending_verification_count", None),
                           ("requirements_disabled_reason", "requirements.past_due"),
                           ("business_type", "individual"), ("company_name", "Other Pty Ltd"),
                           ("company_tax_id_provided", False), ("transfers", "inactive")]:
            changed = copy.deepcopy(baseline)
            changed["merchant_capabilities"][key] = value
            with self.subTest(key=key, value=value):
                self.assertFalse(evaluate_account_capabilities(changed, G)["account_capabilities_verified"])

    def test_pending_verification_cannot_pass_when_due_counts_are_zero(self):
        changed = hypothetical_verified_company()
        changed["merchant_capabilities"]["requirements_pending_verification_count"] = 1
        report = evaluate_account_capabilities(changed, G)
        self.assertTrue(report["charge_and_payout_flags_enabled"])
        self.assertFalse(report["company_verification_complete"])
        self.assertFalse(report["account_capabilities_verified"])
        self.assertIn("company_verification_pending", report["blockers"])

    def test_observation_counts_are_not_real_payout_or_sale_acceptance(self):
        changed = hypothetical_verified_company()
        changed["merchant_capabilities"]["live_payment_intents_seen"] = 20
        changed["merchant_capabilities"]["live_payouts_seen"] = 10
        report = evaluate_account_capabilities(changed, G)
        self.assertFalse(report["live_payout_success_verified"])
        self.assertFalse(report["live_premium_payment_verified"])
        self.assertFalse(report["live_checkout_authorized"])

    def test_switch_or_live_price_tampering_is_rejected(self):
        baseline = hypothetical_verified_company()
        self.assertEqual(evaluate_account_capabilities(baseline, G)["blockers"], [])
        for key in ("live_checkout_enabled", "live_webhook_enabled", "live_entitlement_enabled"):
            gate = copy.deepcopy(G)
            gate[key] = True
            self.assertIn("unexpected_live_switch_" + key,
                          evaluate_account_capabilities(baseline, gate)["blockers"])
            self.assertFalse(evaluate_account_capabilities(baseline, gate)["live_checkout_authorized"])
        gate = copy.deepcopy(G)
        gate["live_prices"][0]["active"] = False
        self.assertIn("unexpected_inactive_premium_price",
                      evaluate_account_capabilities(baseline, gate)["blockers"])

    def test_missing_source_does_not_fake_capability(self):
        changed = hypothetical_verified_company()
        changed.pop("merchant_capabilities")
        self.assertFalse(evaluate_account_capabilities(changed, G)["account_capabilities_verified"])
        changed = hypothetical_verified_company()
        changed["livemode"] = False
        self.assertFalse(evaluate_account_capabilities(changed, G)["account_capabilities_verified"])


if __name__ == "__main__":
    unittest.main()
