"""Evidence/credential boundary tests, never substitutes for a Google SDK run."""
import copy
import os
import subprocess
import unittest
from unittest.mock import patch

from mobile import run_android_ads_acceptance as runner


def phase(class_name="com.playviralquiz.mobile.ViralQuizAdPrivacyTest", method="memberFirstSessionPrivacy"):
    fields = f"INSTRUMENTATION_STATUS: class={class_name}\nINSTRUMENTATION_STATUS: test={method}\nINSTRUMENTATION_STATUS: numtests=1\n"
    return fields + "INSTRUMENTATION_STATUS_CODE: 1\n" + fields + "INSTRUMENTATION_STATUS_CODE: 0\nOK (1 test)\nINSTRUMENTATION_CODE: -1\n"


def member():
    common = {"ordinary_account_verified": True, "real_ad_free_entitlement": True,
              "entitlement_environment": "production", "entitlement_reason": "active_membership",
              "native_ad_calls_suppressed": True, "no_sales_offer": True, "privacy_entry_available": True,
              "ump_privacy_outcome": "not_required", "gma_not_initialized": True, "privacy_form_displayed": False,
              "production_ads_enabled": False, "new_purchase_tested": False, "second_account_tested": False}
    return ({**common, "phase": "first_session", "first_session_verified": True},
            {**common, "phase": "cold_start", "different_process": True, "same_account_restored": True,
             "normal_ui_signed_out": True, "signed_out_unknown_suppressed": True})


def ump_signals(observed=True):
    return {"scope": "sample_publisher_observation_only", "debug_geography_enabled": False,
            "production_admission_verified": False, "observation_status": "observed" if observed else "not_observed",
            "gdpr_signal_before": "MISSING", "gdpr_signal_after": "MISSING" if observed else "NOT_OBSERVED",
            "privacy_options_status": "NOT_REQUIRED" if observed else "NOT_OBSERVED",
            "can_request_ads": observed, "form_available": False, "tc_string_present": False,
            "purpose_consents_present": False, "vendor_consents_present": False,
            "gpp_signal_present": False, "gpp_signal_recognized": False,
            "us_privacy_signal_present": False, "us_privacy_signal_recognized": False,
            "product_consent_policy_allows": False}


def sdk():
    return {"scope": "google_demo_sdk_probe_only", "stage": "complete", "sdk_version": "25.5.0",
            "demo_app_id": runner.DEMO_APP_ID, "demo_unit_id": runner.DEMO_UNIT_ID,
            "shown_callback": True, "impression_callback": True, "test_ad_label_visible": True,
            "dismissed_callback": True, "ad_clicks": 0, "load_error_code": -1, "show_error_code": -1,
            "under_age_of_consent": True, "account_login_performed": False,
            "product_ad_journey_verified": False, "publisher_cmp_verified": False, "passed": True,
            "ump_update_succeeded": True, "ump_consent_status": 1, "ump_error_code": -1,
            "ump_signals": ump_signals()}


class AndroidAdAcceptanceTests(unittest.TestCase):
    def test_one_exact_completed_phase_is_required(self):
        cls, method = "com.playviralquiz.mobile.ViralQuizAdPrivacyTest", "memberFirstSessionPrivacy"
        runner.phase_result(phase(cls, method), cls, method, set())
        invalid = ["", phase().replace("INSTRUMENTATION_STATUS_CODE: 0", "INSTRUMENTATION_STATUS_CODE: -3"),
                   phase().replace("numtests=1", "numtests=0"), phase().replace("OK (1 test)", "OK (0 tests)"),
                   phase().replace("INSTRUMENTATION_CODE: -1", "INSTRUMENTATION_CODE: 0"),
                   phase(method="memberColdStartAndSignout"), phase() + phase()]
        for value in invalid:
            with self.subTest(value=value[-70:]), self.assertRaises(runner.CheckFailed):
                runner.phase_result(value, cls, method, set())

    def test_failure_export_contains_only_a_source_defined_tag(self):
        raw = phase().replace("INSTRUMENTATION_STATUS_CODE: 0", "INSTRUMENTATION_STATUS_CODE: -2")
        raw += "private@invalid.test token-canary VQ_AD_QA_NOT_ALLOWED VQ_AD_QA_REAL_AD_FREE_REQUIRED"
        with self.assertRaises(runner.CheckFailed) as caught:
            runner.phase_result(raw, "com.playviralquiz.mobile.ViralQuizAdPrivacyTest", "memberFirstSessionPrivacy",
                                {"VQ_AD_QA_REAL_AD_FREE_REQUIRED"})
        self.assertEqual(str(caught.exception), "VQ_AD_QA_REAL_AD_FREE_REQUIRED")

    def test_member_evidence_requires_both_processes_and_actual_protected_state(self):
        first, cold = member()
        self.assertEqual(runner.member_evidence(first, cold)["cold_start"], cold)
        changes = [("real_ad_free_entitlement", False), ("entitlement_reason", "none"),
                   ("entitlement_environment", "test"), ("normal_ui_signed_out", False),
                   ("different_process", False), ("same_account_restored", False),
                   ("gma_not_initialized", False), ("privacy_form_displayed", True),
                   ("second_account_tested", True), ("account_email", "private@invalid.test")]
        for key, value in changes:
            altered = {**cold, key: value}
            with self.subTest(key=key), self.assertRaises(runner.CheckFailed):
                runner.member_evidence(first, altered)
        with self.assertRaises(runner.CheckFailed):
            runner.member_evidence(first, {})
        with self.assertRaises(runner.CheckFailed):
            runner.member_evidence(first, {**cold, "entitlement_reason": "permanent_monthly"})

    def test_sdk_proof_needs_real_show_impression_label_and_dismissal(self):
        value = sdk()
        self.assertEqual(runner.sdk_evidence(value), value)
        for key in ("shown_callback", "impression_callback", "test_ad_label_visible", "dismissed_callback"):
            with self.subTest(key=key), self.assertRaises(runner.CheckFailed):
                runner.sdk_evidence({**value, key: False})
        for key, altered in [("ad_clicks", 1), ("sdk_version", "fake"), ("demo_app_id", "ca-app-pub-real"),
                             ("product_ad_journey_verified", True), ("publisher_cmp_verified", True),
                             ("account_login_performed", True), ("shown_callback", 1), ("private_token", "canary")]:
            with self.subTest(key=key), self.assertRaises(runner.CheckFailed):
                runner.sdk_evidence({**value, key: altered})

    def test_sample_app_ump_failure_is_not_upgraded_to_publisher_acceptance(self):
        value = {**sdk(), "ump_update_succeeded": False, "ump_consent_status": -1, "ump_error_code": 3,
                 "ump_signals": ump_signals(False)}
        result = runner.sdk_evidence(value)
        self.assertFalse(result["ump_update_succeeded"])
        self.assertFalse(result["publisher_cmp_verified"])
        self.assertFalse(result["product_ad_journey_verified"])
        with self.assertRaises(runner.CheckFailed):
            runner.sdk_evidence({**value, "ump_update_succeeded": True})

    def test_ump_observations_preserve_missing_without_changing_sdk_acceptance(self):
        value = sdk()
        for signal in ("MISSING", "ZERO", "ONE", "INVALID"):
            for allowed in (False, True):
                observed = {**value["ump_signals"], "gdpr_signal_after": signal,
                            "product_consent_policy_allows": allowed}
                result = runner.sdk_evidence({**value, "ump_signals": observed})
                self.assertEqual(result["ump_signals"], observed)
                self.assertFalse(result["product_ad_journey_verified"])
                self.assertFalse(result["publisher_cmp_verified"])
        # Failure to read preference diagnostics must not become a privacy grant
        # or an added demo-SDK eligibility requirement.
        unreadable = {**ump_signals(False), "observation_status": "read_failed"}
        self.assertEqual(runner.sdk_evidence({**value, "ump_signals": unreadable})["ump_signals"], unreadable)
        for code in (-1, 3):  # timeout and actual provider error are both unobserved
            pending = {**value, "ump_update_succeeded": False, "ump_consent_status": -1,
                       "ump_error_code": code, "ump_signals": ump_signals(False)}
            self.assertEqual(runner.sdk_evidence(pending)["ump_signals"]["gdpr_signal_after"], "NOT_OBSERVED")

    def test_ump_signal_schema_rejects_raw_data_and_unsupported_claims(self):
        value = sdk()
        for key, altered in [("raw_tcf", "private-canary"), ("region", "private-canary"),
                             ("gdpr_signal_after", 0), ("gdpr_signal_before", "unset-default-zero"),
                             ("privacy_options_status", "private-canary"), ("can_request_ads", 1),
                             ("product_consent_policy_allows", "true"), ("gpp_signal_recognized", True),
                             ("us_privacy_signal_recognized", True), ("debug_geography_enabled", True),
                             ("production_admission_verified", True), ("observation_status", "assumed")]:
            with self.subTest(key=key), self.assertRaises(runner.CheckFailed):
                runner.sdk_evidence({**value, "ump_signals": {**value["ump_signals"], key: altered}})
        missing = copy.deepcopy(value)
        del missing["ump_signals"]["gdpr_signal_before"]
        with self.assertRaises(runner.CheckFailed):
            runner.sdk_evidence(missing)
        with self.assertRaises(runner.CheckFailed):
            runner.sdk_evidence({**value, "ump_update_succeeded": False})
        for observed_flag in ("can_request_ads", "product_consent_policy_allows"):
            false_claim = {**ump_signals(False), observed_flag: True}
            with self.assertRaises(runner.CheckFailed):
                runner.ump_signal_evidence(false_claim, False)

    def test_private_input_uses_stdin_and_is_not_in_child_environment(self):
        payload = b'{"email":"private-canary","password":"password-canary"}'
        completed = subprocess.CompletedProcess([], 0, stdout=b"ok")
        with patch.dict(os.environ, {"VQ_QA_EMAIL": "private-canary", "VQ_QA_PASSWORD": "password-canary"}), \
                patch.object(runner.subprocess, "run", return_value=completed) as call:
            runner.command(["adb", "shell", "private-input"], payload=payload)
        args, kwargs = call.call_args
        self.assertNotIn("canary", str(args))
        self.assertNotIn("VQ_QA_EMAIL", kwargs["env"])
        self.assertNotIn("VQ_QA_PASSWORD", kwargs["env"])
        self.assertEqual(kwargs["input"], payload)


if __name__ == "__main__":
    unittest.main()
