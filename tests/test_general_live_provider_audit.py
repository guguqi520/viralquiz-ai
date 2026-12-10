"""Live provider evidence is diagnostic only, never a launch authorization."""
import copy
import json
import unittest
from pathlib import Path
from general_live_provider_audit import evaluate, local_report, CATALOG, REQUIRED_EVENTS

ROOT = Path(__file__).resolve().parents[1]
OBS = json.loads((ROOT / "supabase/general-live-provider-observation.json").read_text())
GATE = json.loads((ROOT / "supabase/general-live-launch-gate.json").read_text())


def hypothetical_verified_company():
    """Synthetic cleared-requirements baseline, never an observed provider fact."""
    result = copy.deepcopy(OBS)
    for key in ("requirements_currently_due_count", "requirements_past_due_count",
                "requirements_pending_verification_count"):
        result["merchant_capabilities"][key] = 0
    result["merchant_capabilities"]["requirements_categories"] = []
    return result


class LiveProviderAuditTests(unittest.TestCase):
    def test_current_tax_and_catalog_verified_company_requirements_still_open(self):
        report = local_report(ROOT)
        self.assertEqual(report["decision"], "BLOCKED")
        self.assertFalse(report["permission_to_charge"])
        self.assertFalse(report["public_access_granted"])
        self.assertTrue(report["catalog_and_webhook_config_verified"])
        self.assertTrue(report["stripe_tax_config_verified"])
        self.assertFalse(report["company_verification_complete"])
        self.assertFalse(report["stripe_live_config_ready"])
        self.assertIn("company_requirements_currently_due", report["issues"])
        self.assertEqual(len(CATALOG), 3)
        self.assertTrue(all(p["tax_behavior"] == "inclusive" and p["active"] is True
                            and p["product_tax_code"] == "txcd_10000000" for p in OBS["prices"]))
        operator = OBS["operator_tax_confirmation"]
        self.assertIs(operator["gst_registered"], True)
        self.assertEqual(operator["legal_entity"], "ROLY-POLIES PTY LTD")
        self.assertEqual(operator["abn"], "63619779378")
        self.assertEqual(operator["gst_registered_since"], "2021-02-01")
        tax = OBS["stripe_tax_observation"]
        self.assertEqual(tax["registrations_count"], 1)
        self.assertEqual(tax["registrations"][0]["country_options"], {"au": {"type": "standard"}})
        self.assertEqual(tax["head_office"], {"country": "AU", "operator_supplied": True})

    def test_observed_previews_preserve_gross_total_and_country_specific_tax(self):
        preview = OBS["stripe_tax_observation"]["invoice_preview_observation"]
        self.assertIs(preview["actual_invoice_created"], False)
        self.assertIs(preview["actual_payment_created"], False)
        rows = {(r["country"], r["plan_id"]): r for r in preview["rows"]}
        for plan, gross, tax, net in (("general_pass_3d", 299, 27, 272),
                                      ("general_premium_monthly", 999, 91, 908),
                                      ("general_premium_annual", 7999, 727, 7272)):
            row = rows[("AU", plan)]
            self.assertEqual((row["gross_total_minor"], row["tax_minor"], row["net_total_minor"]),
                             (gross, tax, net))
            self.assertEqual(row["invoice_subtotal_minor"], gross)
            self.assertEqual(row["line_subtotal_minor"], net)
            self.assertEqual(row["automatic_tax_status"], "complete")
        nz = rows[("NZ", "general_pass_3d")]
        self.assertEqual((nz["gross_total_minor"], nz["tax_minor"], nz["taxability_reason"]),
                         (299, 0, "not_collecting"))
        self.assertFalse(OBS["stripe_tax_observation"]["checkout_automatic_tax_deployment_verified_by_this_snapshot"])

    def test_original_nonbilling_probe_is_not_promoted_to_paid_evidence(self):
        self.assertEqual(set(OBS["webhook"]["enabled_events"]), set(REQUIRED_EVENTS))
        probe = OBS["webhook"]["transport_probe_observation"]
        self.assertEqual(probe["stripe_event_id"], "evt_1Ul6YB6Y3OnFo1tH4vLNRwua")
        self.assertEqual(probe["source_edge_log_timestamp"], "2026-12-10T12:34:21.589000Z")
        self.assertEqual(probe["event_type"], "customer.created")
        self.assertEqual(probe["signed_delivery_http_status"], 200)
        self.assertIs(probe["payment_or_entitlement_granted"], False)
        self.assertIn("paid_billing_webhook_delivery_and_fulfillment",
                      local_report(ROOT)["unverified_separate_requirements"])

    def test_earlier_canary_observation_remains_historical(self):
        pilot = OBS["live_3day_canary"]
        self.assertIn("Earlier same-day", pilot["snapshot_scope"])
        self.assertTrue(pilot["shared_content_gate"])
        self.assertTrue(pilot["shared_billing_gate"])
        self.assertEqual(pilot["private_prepared_signed_questions"], 1054)
        self.assertEqual(pilot["enabled_private_plan_ids"], ["general_pass_3d"])
        self.assertFalse(pilot["recurring_plans_enabled"])
        self.assertFalse(pilot["public_checkout_enabled"])
        self.assertTrue(pilot["first_money_operator_only"])
        self.assertEqual(pilot["real_checkout_count"], 0)
        self.assertEqual(pilot["real_paid_period_count"], 0)

    def test_support_is_separate_optional_no_benefit_payment(self):
        support = OBS["support_payment_observation"]
        self.assertEqual((support["unit_amount"], support["currency"], support["type"]),
                         (500, "aud", "one_time"))
        self.assertTrue(support["active"])
        self.assertFalse(support["automatic_tax_enabled"])
        self.assertFalse(support["goods_or_premium_benefits"])
        self.assertFalse(support["membership_granted"])
        self.assertFalse(support["actual_paid_support_confirmed"])

    def test_missing_or_wrong_sources_fail_closed(self):
        for bad in (None, [], {}, {"source": "browser"}):
            report = evaluate(bad, GATE)
            self.assertEqual(report["decision"], "BLOCKED")
            self.assertFalse(report["permission_to_charge"])
            self.assertFalse(report["stripe_live_config_ready"])

    def test_invalid_price_amount_identity_and_mode_rejected(self):
        baseline = hypothetical_verified_company()
        self.assertTrue(evaluate(baseline, GATE)["stripe_live_config_ready"])
        for key, value in (("price_id", "price_test"), ("unit_amount", 300),
                           ("product_id", "prod_other"), ("currency", "usd"),
                           ("livemode", False), ("active", False), ("product_active", False)):
            changed = copy.deepcopy(baseline)
            changed["prices"][0][key] = value
            with self.subTest(key=key):
                self.assertFalse(evaluate(changed, GATE)["stripe_live_config_ready"])
        changed = copy.deepcopy(baseline)
        changed["prices"][1]["plan_id"] = changed["prices"][0]["plan_id"]
        self.assertIn("unknown_or_duplicate_plan", evaluate(changed, GATE)["issues"])

    def test_tax_registration_code_and_inclusive_price_are_required(self):
        baseline = hypothetical_verified_company()
        self.assertTrue(evaluate(baseline, GATE)["stripe_live_config_ready"])
        for key, value in (("tax_behavior", "exclusive"), ("tax_behavior", "unspecified"),
                           ("product_tax_code", "txcd_10402000")):
            changed = copy.deepcopy(baseline)
            changed["prices"][0][key] = value
            self.assertFalse(evaluate(changed, GATE)["stripe_tax_config_verified"])
        changed = copy.deepcopy(baseline)
        changed["stripe_tax_observation"]["registrations"][0]["status"] = "expired"
        self.assertIn("au_standard_tax_registration_unverified", evaluate(changed, GATE)["issues"])
        changed = copy.deepcopy(baseline)
        changed["operator_tax_confirmation"]["gst_registered"] = False
        self.assertIn("confirmed_company_gst_evidence_missing", evaluate(changed, GATE)["issues"])
        changed = copy.deepcopy(baseline)
        changed["stripe_tax_observation"]["head_office"] = None
        self.assertIn("stripe_tax_settings_mismatch", evaluate(changed, GATE)["issues"])
        changed = copy.deepcopy(baseline)
        changed["prices"] = []
        self.assertIn("premium_product_tax_evidence_incomplete", evaluate(changed, GATE)["issues"])

    def test_preview_incomplete_wrong_gross_or_global_tax_cannot_pass(self):
        baseline = hypothetical_verified_company()
        self.assertTrue(evaluate(baseline, GATE)["stripe_live_config_ready"])
        for key, value in (("automatic_tax_status", "requires_location_inputs"),
                           ("automatic_tax_enabled", False), ("gross_total_minor", 329),
                           ("line_tax_minor", 0), ("line_subtotal_minor", 299),
                           ("discount_minor", 1), ("shipping_minor", 1), ("quantity", True)):
            changed = copy.deepcopy(baseline)
            changed["stripe_tax_observation"]["invoice_preview_observation"]["rows"][0][key] = value
            with self.subTest(key=key):
                self.assertFalse(evaluate(changed, GATE)["stripe_tax_config_verified"])
        changed = copy.deepcopy(baseline)
        changed["stripe_tax_observation"]["invoice_preview_observation"]["rows"][-1]["tax_minor"] = 27
        self.assertIn("invoice_preview_mismatch_NZ_general_pass_3d", evaluate(changed, GATE)["issues"])
        changed = copy.deepcopy(baseline)
        changed["stripe_tax_observation"]["invoice_preview_observation"]["actual_payment_created"] = True
        self.assertIn("invoice_preview_source_unverified", evaluate(changed, GATE)["issues"])

    def test_hypothetical_clear_configuration_still_cannot_authorize_money(self):
        baseline = hypothetical_verified_company()
        report = evaluate(baseline, GATE)
        self.assertTrue(report["stripe_live_config_ready"])
        self.assertFalse(report["permission_to_charge"])
        self.assertFalse(report["public_access_granted"])
        self.assertEqual(report["decision"], "BLOCKED")
        for change in ({"enabled_events": ["invoice.paid"]},
                       {"url": "https://attacker.invalid/webhook"}, {"livemode": False},
                       {"enabled_events": None}):
            changed = copy.deepcopy(baseline)
            changed["webhook"].update(change)
            self.assertFalse(evaluate(changed, GATE)["stripe_live_config_ready"])

    def test_illegal_launch_switch_remains_denied(self):
        changed = copy.deepcopy(GATE)
        changed["live_checkout_enabled"] = True
        self.assertIn("unexpected_launch_switch_live_checkout_enabled",
                      evaluate(hypothetical_verified_company(), changed)["issues"])


if __name__ == "__main__":
    unittest.main()
