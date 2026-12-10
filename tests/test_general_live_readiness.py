"""No standalone code or stale signoff can turn on general LIVE billing."""
import copy
import json
from pathlib import Path
import unittest

from general_go_live_readiness import (
    PLANS, LEGACY_LIVE_PRICES, LEGACY_LIVE_PRODUCTS,
    evaluate_live_readiness, load_local_report,
)

ROOT = Path(__file__).resolve().parents[1]
GATE = json.loads((ROOT / "supabase/general-live-launch-gate.json").read_text())
GENERAL = json.loads((ROOT / "general-plans.json").read_text())
TEST = json.loads((ROOT / "supabase/general-test-catalog.json").read_text())


def review(gate=None, plans=None, catalog=None):
    return evaluate_live_readiness(
        gate if gate is not None else copy.deepcopy(GATE),
        plans if plans is not None else copy.deepcopy(GENERAL),
        catalog if catalog is not None else copy.deepcopy(TEST),
    )


class GeneralLiveReadinessTests(unittest.TestCase):
    def test_offline_acceptance_does_not_claim_live_deployment_or_paid_acceptance(self):
        result = load_local_report(ROOT)
        self.assertEqual(result["environment"], "live")
        self.assertEqual(result["decision"], "BLOCKED")
        self.assertEqual(result["report_scope"], "retained_offline_transaction_acceptance_evidence")
        self.assertFalse(result["production_deployment_evaluated"])
        self.assertTrue(result["public_catalog_advertises_purchase"])
        self.assertTrue(result["recorded_operator_authorization"])
        self.assertIs(result["live_checkout_authorized"], False)
        self.assertIs(result["premium_access_authorized"], False)
        self.assertIs(result["adult_access_authorized"], False)
        self.assertGreater(result["blocker_count"], 8)
        self.assertEqual(len(GATE["live_prices"]), 3)
        self.assertTrue(all(p.get("active") is True and p.get("adult_access") is False
                            and p.get("livemode") is True for p in GATE["live_prices"]))
        self.assertNotIn("three_new_live_prices_not_configured", result["blockers"])
        self.assertIs(GATE["checklist"]["live_separate_prices_configured"], True)
        self.assertNotIn("pending_live_separate_prices_configured", result["blockers"])
        self.assertIn("pending_live_separate_webhook_verified", result["blockers"])
        self.assertFalse(result["live_checkout_authorized"])
        for required in (
            "pending_test_three_day_paid_and_expired",
            "pending_test_monthly_paid_and_renewed",
            "pending_test_annual_paid_and_renewed",
            "pending_ordinary_entitlement_grant_and_revoke_tested",
            "pending_live_separate_webhook_verified",
            "production_deployment_not_evaluated_by_offline_report",
        ):
            self.assertIn(required, result["blockers"])

    def test_public_catalog_cannot_substitute_for_operator_authorization(self):
        gate = copy.deepcopy(GATE)
        gate.pop("operator_launch_authorization")
        result = review(gate)
        self.assertIn("public_catalog_missing_recorded_operator_authorization", result["blockers"])
        self.assertFalse(result["live_checkout_authorized"])
        plans = copy.deepcopy(GENERAL)
        plans["production_billing_enabled"] = False
        self.assertIn("invalid_public_catalog_configuration", review(plans=plans)["blockers"])

    def test_legacy_live_support_and_premium_prices_can_never_be_auto_reused(self):
        for id_ in LEGACY_LIVE_PRICES:
            live = copy.deepcopy(GATE)
            live["live_prices"] = [{
                "plan_id": "general_premium_monthly",
                "product_id": "prod_NEWTEST",
                "price_id": id_,
                "amount_minor": 999, "currency": "aud", "interval": "month",
                "billing": "recurring", "adult_access": False,
                "livemode": True,
            }]
            result = review(live)
            self.assertIn("live_must_use_new_nonlegacy_production_ids", result["blockers"])
        for id_ in LEGACY_LIVE_PRODUCTS:
            live = copy.deepcopy(GATE)
            live["live_prices"] = [{
                "plan_id": "general_premium_monthly",
                "product_id": id_,
                "price_id": "price_NEWTEST",
                "amount_minor": 999, "currency": "aud", "interval": "month",
                "billing": "recurring", "adult_access": False,
                "livemode": True,
            }]
            self.assertIn("live_must_use_new_nonlegacy_production_ids",
                          review(live)["blockers"])

    def test_test_prices_are_never_accepted_as_live_prices(self):
        row = TEST["plans"][0]
        live = copy.deepcopy(GATE)
        live["live_prices"] = [{
            "plan_id": "general_pass_3d",
            "product_id": row["product_id"],
            "price_id": row["price_id"],
            "amount_minor": 299,
            "currency": "aud", "billing": "one_time",
            "adult_access": False, "livemode": True,
        }]
        self.assertIn("live_must_use_new_nonlegacy_production_ids",
                      review(live)["blockers"])

    def test_active_live_switches_are_configuration_violations(self):
        for setting in ("live_checkout_enabled", "live_webhook_enabled",
                        "live_entitlement_enabled", "adult_access_enabled"):
            gate = copy.deepcopy(GATE)
            gate[setting] = True
            result = review(gate)
            self.assertIn("unsafe_live_flag_" + setting, result["blockers"])
            self.assertIs(result["live_checkout_authorized"], False)

    def test_checklist_is_strict_but_not_approval(self):
        gate = copy.deepcopy(GATE)
        gate["checklist"] = dict.fromkeys(gate["checklist"], True)
        self.assertEqual(len(gate["checklist"]), 13)
        r = review(gate)
        self.assertNotIn("pending_test_three_day_paid_and_expired", r["blockers"])
        self.assertIn("production_deployment_not_evaluated_by_offline_report", r["blockers"])
        self.assertEqual(r["decision"], "BLOCKED")
        gate["launch_approved"] = True
        self.assertIn("explicit_launch_approval_missing_or_unexpected",
                      review(gate)["blockers"])

    def test_malformed_live_prices_fail_closed_without_type_error(self):
        for bad in ([{"plan_id": ["invalid"], "product_id": [],
                      "price_id": []}],
                    [{"plan_id": "general_premium_monthly",
                      "product_id": [], "price_id": []}],
                    [None]):
            gate = copy.deepcopy(GATE)
            gate["live_prices"] = bad
            result = review(gate)
            self.assertEqual(result["decision"], "BLOCKED")

    def test_malformed_public_plan_identifier_returns_blocked_report(self):
        for invalid in ([], {}, None, True):
            with self.subTest(invalid=invalid):
                plans = copy.deepcopy(GENERAL)
                plans["plans"][0]["id"] = invalid
                result = review(plans=plans)
                self.assertIn("malformed_general_plan_id", result["blockers"])
                self.assertIs(result["live_checkout_authorized"], False)

    def test_malformed_test_catalog_returns_blocked_report(self):
        for invalid in (None, 1, {}, "invalid", []):
            with self.subTest(invalid=invalid):
                catalog = copy.deepcopy(TEST)
                catalog["plans"] = invalid
                result = review(catalog=catalog)
                self.assertIn("malformed_test_catalog_plans", result["blockers"])
                self.assertEqual(result["decision"], "BLOCKED")
        for invalid in ([], {}, None, True, "invalid"):
            with self.subTest(identifier=invalid):
                catalog = copy.deepcopy(TEST)
                catalog["plans"][0]["product_id"] = invalid
                result = review(catalog=catalog)
                self.assertIn("malformed_test_catalog_identifier", result["blockers"])
                self.assertIs(result["premium_access_authorized"], False)
        catalog = copy.deepcopy(TEST)
        catalog["plans"][1] = None
        self.assertIn("malformed_test_catalog_plan", review(catalog=catalog)["blockers"])
        catalog = copy.deepcopy(TEST)
        catalog["plans"][1]["price_id"] = catalog["plans"][0]["price_id"]
        self.assertIn("malformed_test_catalog_identifier", review(catalog=catalog)["blockers"])

    def test_three_current_plan_contracts_and_adult_isolation(self):
        self.assertEqual(len(PLANS), 3)
        self.assertEqual({p["id"]: p["amount_minor"] for p in GENERAL["plans"]},
                         {k: v[1] for k, v in PLANS.items()})
        for item in GENERAL["plans"]:
            self.assertIs(item["adult_access"], False)
        self.assertIs(GENERAL["production_billing_enabled"], True)
        self.assertIs(GENERAL["checkout_enabled"], True)
        self.assertIs(GATE["adult_access_enabled"], False)


if __name__ == "__main__":
    unittest.main()
