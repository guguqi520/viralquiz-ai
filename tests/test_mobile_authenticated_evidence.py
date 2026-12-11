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
    def run_curator(self, payload, premium, failure=None):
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
            junit = root / "mobile/android/app/build/outputs/androidTest-results/connected/test.xml"
            junit.parent.mkdir(parents=True)
            suite = ET.Element("testsuite")
            case = ET.SubElement(suite, "testcase", {"classname": CLASS, "name": TEST, "time": "1.2"})
            if failure:
                ET.SubElement(case, "failure").text = failure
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
        for candidate, premium in ((extra_root, True), (extra_nested, True), (unexpected_on_free, False)):
            result, report, output = self.run_curator(candidate, premium)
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
