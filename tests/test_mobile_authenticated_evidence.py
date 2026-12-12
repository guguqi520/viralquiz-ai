"""Run the real artifact curator against synthetic, non-credential receipts."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
MARKER = 'python - "$vq_private" "$vq_test_result" <<\'PY\'\n'
CURATOR = (ROOT / "mobile/run_android_authenticated.sh").read_text().split(MARKER, 1)[1].rsplit("\nPY", 1)[0]
CLASS = "com.playviralquiz.mobile.ViralQuizAuthenticatedTest"
TEST = "normalLoginFreeRoundAndMembershipRead"
COLD_TEST = "coldStartAndRestoreRead"
CANARY = "private-receipt-content-must-not-be-published"


def receipt(premium):
    result = {
        "normal_password_login": True,
        "ordinary_account_verified": True,
        "free_questions_completed": 5,
        "free_score": 2,
        "membership_check": "real_premium_read" if premium else "real_entitlement_denial",
        "normal_ui_signed_out": True,
        "locale": "en",
        "cold_start": {"different_process": True, "stored_session_restored": True,
                       "same_ordinary_account_verified": True, "membership_presentation_verified": True},
        "account_controls": {"profile_matches_server": True, "teen_marketing_disabled": True,
                             "unknown_marketing_disabled": True, "adult_not_auto_subscribed": True,
                             "unsaved_profile_unchanged": True, "age_or_marketing_writes": 0,
                             "training_clear_confirmation_cancelled": True, "training_reset_requests": 0},
        "manual_restore": {"control_completed": True, "post_control_server_read": True,
                           "presentation_matches_server": True, "play_receipt_restoration": "not_tested"},
    }
    if premium:
        result["training"] = {
            "locales": ["en", "zh-CN"],
            "guided_rounds_completed": 2,
            "ongoing_rounds_completed": 2,
            "questions_answered": 20,
            "hints_verified": 4,
            "resumes_verified": 4,
            "saved_results_verified": 4,
        }
    return result


class AndroidAuthenticatedEvidenceTests(unittest.TestCase):
    def run_curator(self, payload, premium, failure=None, missing_phase=None, unexpected_phase=False, duplicate_phase=False):
        with tempfile.TemporaryDirectory(prefix="vq-auth-curator-") as temporary:
            root = Path(temporary)
            private = root / "private"
            evidence = private / "evidence"
            evidence.mkdir(parents=True)
            (evidence / "result.json").write_text(json.dumps(payload))
            for name in ("free-question-en.png", "free-feedback-en.png", "free-result-en.png",
                         "premium-question-en.png", "member-paywall-en.png"):
                # The curator's PNG header check is separate from device image
                # capture; these tests need no real screen or account data.
                (evidence / name).write_bytes(b"\x89PNG\r\n\x1a\nsynthetic-fixture")
            java = root / "mobile/native/android/ViralQuizAuthenticatedTest.java"
            java.parent.mkdir(parents=True)
            java.write_text((ROOT / "mobile/native/android/ViralQuizAuthenticatedTest.java").read_text())
            for phase, method in (("login", TEST), ("cold-start", COLD_TEST)):
                if phase == missing_phase:
                    continue
                junit = private / "junit" / phase / "test.xml"
                junit.parent.mkdir(parents=True)
                suite = ET.Element("testsuite")
                case = ET.SubElement(suite, "testcase", {"classname": CLASS,
                                     "name": TEST if phase == "cold-start" and unexpected_phase else method, "time": "1.2"})
                if failure and phase == "login":
                    ET.SubElement(case, "failure").text = failure
                if duplicate_phase and phase == "cold-start":
                    ET.SubElement(suite, "testcase", {"classname": CLASS, "name": method})
                ET.ElementTree(suite).write(junit)
            result = subprocess.run(
                [sys.executable, "-", str(private), "0"], input=CURATOR, text=True,
                capture_output=True, cwd=root,
                env={"VQ_QA_REQUIRE_PREMIUM": str(premium).lower(), "GITHUB_SHA": "a" * 40},
                timeout=10,
            )
            output = {p.name: p.read_bytes() for p in (root / "android-authenticated-evidence").iterdir()}
            combined = result.stdout.encode() + result.stderr.encode() + b"".join(output.values())
            self.assertNotIn(CANARY.encode(), combined)
            return result, json.loads(output["acceptance.json"]), output

    def test_free_account_receipt_remains_compatible(self):
        result, report, output = self.run_curator(receipt(False), False)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(report["passed"])
        self.assertNotIn("training", report)
        self.assertIn("member-paywall-en.png", output)
        self.assertNotIn("premium-question-en.png", output)
        self.assertFalse(report["play_purchase_tested"])
        self.assertFalse(report["play_purchase_restore_tested"])
        self.assertFalse(report["live_age_declaration_saved"])
        self.assertFalse(report["live_training_records_cleared"])
        self.assertFalse(report["live_account_deletion_fulfilled"])
        self.assertTrue(report["cold_start"]["different_process"])
        self.assertEqual(report["account_controls"]["training_reset_requests"], 0)

    def test_premium_requires_all_real_training_checks(self):
        result, report, output = self.run_curator(receipt(True), True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(report["passed"])
        self.assertEqual(report["training"]["questions_answered"], 20)
        self.assertIn("premium-question-en.png", output)
        self.assertNotIn("member-paywall-en.png", output)
        self.assertFalse(report["play_install_tested"])
        self.assertFalse(report["play_purchase_tested"])

    def test_missing_or_incomplete_training_fails_without_images(self):
        candidates = []
        missing = receipt(True)
        del missing["training"]
        candidates.append(missing)
        for field in ("guided_rounds_completed", "ongoing_rounds_completed", "questions_answered",
                      "hints_verified", "resumes_verified", "saved_results_verified"):
            invalid = receipt(True)
            invalid["training"][field] -= 1
            candidates.append(invalid)
        boolean_count = receipt(True)
        boolean_count["training"]["guided_rounds_completed"] = True
        candidates.append(boolean_count)
        one_locale = receipt(True)
        one_locale["training"]["locales"] = ["en"]
        candidates.append(one_locale)
        for candidate in candidates:
            with self.subTest(candidate=candidate):
                result, report, output = self.run_curator(candidate, True)
                self.assertEqual(result.returncode, 1)
                self.assertEqual(report["failure_code"], "VQ_QA_EVIDENCE_INVALID")
                self.assertEqual(set(output), {"acceptance.json", "junit.xml"})
                self.assertNotIn("training", report)

    def test_unexpected_private_fields_are_not_published(self):
        extra_root = receipt(True)
        extra_root["private"] = CANARY
        extra_nested = receipt(True)
        extra_nested["training"]["session_id"] = CANARY
        unexpected_on_free = receipt(False)
        unexpected_on_free["training"] = {"private": CANARY}
        candidates = [(extra_root, True), (extra_nested, True), (unexpected_on_free, False)]
        for section in ("cold_start", "account_controls", "manual_restore"):
            extra_section = receipt(False)
            extra_section[section]["private"] = CANARY
            candidates.append((extra_section, False))
        for candidate, premium in candidates:
            result, report, output = self.run_curator(candidate, premium)
            self.assertEqual(result.returncode, 1)
            self.assertEqual(report["failure_code"], "VQ_QA_EVIDENCE_INVALID")
            self.assertEqual(set(output), {"acceptance.json", "junit.xml"})

    def test_cold_start_requires_both_distinct_real_junit_phases(self):
        cases = (({"missing_phase": "login"}, "VQ_QA_JUNIT_MISSING"),
                 ({"missing_phase": "cold-start"}, "VQ_QA_JUNIT_MISSING"),
                 ({"unexpected_phase": True}, "VQ_QA_JUNIT_UNEXPECTED_PHASE"),
                 ({"duplicate_phase": True}, "VQ_QA_JUNIT_AMBIGUOUS"))
        for options, failure in cases:
            with self.subTest(options=options):
                result, report, output = self.run_curator(receipt(False), False, **options)
                self.assertEqual(result.returncode, 1)
                self.assertEqual(report["failure_code"], failure)
                self.assertEqual(set(output), {"acceptance.json", "junit.xml"})

    def test_missing_scope_or_mutation_cannot_be_certified_as_read_only(self):
        cases = []
        for section in ("cold_start", "account_controls", "manual_restore"):
            missing = receipt(False)
            del missing[section]
            cases.append(missing)
            for field, value in receipt(False)[section].items():
                candidate = receipt(False)
                candidate[section][field] = False if value is True else 1 if type(value) is int else "restored"
                cases.append(candidate)
        boolean_count = receipt(False)
        boolean_count["account_controls"]["training_reset_requests"] = False
        cases.append(boolean_count)
        for candidate in cases:
            result, report, output = self.run_curator(candidate, False)
            self.assertEqual(result.returncode, 1)
            self.assertEqual(report["failure_code"], "VQ_QA_EVIDENCE_INVALID")
            self.assertEqual(set(output), {"acceptance.json", "junit.xml"})

    def test_training_failure_exports_only_its_fixed_tag(self):
        result, report, output = self.run_curator(
            receipt(True), True, CANARY + ": VQ_QA_TRAINING_SAVED_RESULT\n" + CANARY)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(report["failure_code"], "VQ_QA_TRAINING_SAVED_RESULT")
        self.assertEqual(set(output), {"acceptance.json", "junit.xml"})


if __name__ == "__main__":
    unittest.main()
