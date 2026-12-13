"""Test delivery gates and Android output parsing; these are not device results."""
from pathlib import Path
import importlib.util
import json
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("vq_test_ads_launch", ROOT / "mobile/check_test_ads_launch.py")
launch = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(launch)

FOREGROUND = "topResumedActivity=ActivityRecord{abc u0 com.playviralquiz.mobile/.MainActivity t12}"
PNG = b"\x89PNG\r\n\x1a\n" + b"fixture, not a screenshot" * 8


def checksums(root):
    paths = sorted(path for path in root.iterdir() if path.name != "SHA256SUMS.txt")
    (root / "SHA256SUMS.txt").write_text("".join(f"{launch.digest(path)}  {path.name}\n" for path in paths))


def fixture(root):
    root.mkdir()
    apk = root / launch.APK_NAME
    apk.write_bytes(b"unit fixture only; not an Android APK")
    receipt = {
        "phase": "verified_test_ads_debug_apk", "application_id": launch.APP_ID, "version_code": 10000,
        "source_commit": "a" * 40, "workflow_run_id": "1234", "workflow_run_attempt": 1,
        "installation_scope": "dedicated_emulator_only", "entitlement_verification_required": True,
        "compiled_debug_constants": {"VQ_ADS_MODE": "test", "VQ_ADS_ENABLED": True,
                                     "VQ_PRODUCTION_PURCHASES": False, "VQ_LICENSE_TEST_PURCHASES": False},
        "apk": {"name": launch.APK_NAME, "sha256": launch.digest(apk)},
    }
    for key in ("production_ads_enabled", "production_purchases_enabled", "license_test_purchases_enabled",
                "device_install_verified", "cold_start_verified", "ads_display_acceptance_complete",
                "membership_acceptance_complete", "store_submission_ready", "store_uploaded"):
        receipt[key] = False
    (root / launch.RECEIPT).write_text(json.dumps(receipt))
    checksums(root)
    return receipt


def evidence(root):
    root.mkdir()
    phases = []
    for index, name in enumerate(("first-cold-start", "second-cold-start")):
        for suffix in ("-start.txt", "-crash.txt", "-events.txt"):
            (root / (name + suffix)).write_text("fixture log\n")
        (root / (name + ".png")).write_bytes(PNG)
        phases.append({"phase": name, "pid": 1000 + index, "foreground_activity": FOREGROUND,
                       "stable_seconds": 10, "crash_free": True, "screenshot": name + ".png"})
    return phases


class TestAdsLaunchTests(unittest.TestCase):
    def test_artifact_requires_unchanged_apk_and_complete_checksums(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / "artifact"
            fixture(root)
            launch.read_artifact(root)
            (root / launch.APK_NAME).write_bytes(b"different APK")
            with self.assertRaisesRegex(ValueError, "checksum"):
                launch.read_artifact(root)
            checksums(root)
            with self.assertRaisesRegex(ValueError, "differs"):
                launch.read_artifact(root)

    def test_delivery_gate_cannot_preclaim_acceptance_or_enable_production(self):
        mutations = ({"device_install_verified": True}, {"cold_start_verified": True},
                     {"production_ads_enabled": True}, {"production_purchases_enabled": True},
                     {"license_test_purchases_enabled": True}, {"entitlement_verification_required": False},
                     {"ads_display_acceptance_complete": True}, {"membership_acceptance_complete": True},
                     {"installation_scope": "phone"})
        for mutation in mutations:
            with self.subTest(mutation=mutation), tempfile.TemporaryDirectory() as directory:
                root = Path(directory) / "artifact"
                receipt = fixture(root)
                receipt.update(mutation)
                (root / launch.RECEIPT).write_text(json.dumps(receipt))
                checksums(root)
                with self.assertRaises(ValueError):
                    launch.read_artifact(root)

    def test_foreground_is_resumed_activity_not_a_history_entry(self):
        self.assertEqual(launch.foreground_activity("    " + FOREGROUND), FOREGROUND)
        full = "mResumedActivity: ActivityRecord{abc u0 com.playviralquiz.mobile/com.playviralquiz.mobile.MainActivity t12}"
        self.assertEqual(launch.foreground_activity(full), full)
        for line in ("Hist #0: " + FOREGROUND, "mLastPausedActivity: " + FOREGROUND,
                     FOREGROUND.replace("/.MainActivity", "/.OtherActivity"),
                     FOREGROUND.replace("viralquiz.mobile", "other.mobile")):
            self.assertIsNone(launch.foreground_activity(line))

    def test_app_crash_native_crash_or_anr_rejects_but_unrelated_system_log_does_not(self):
        launch.check_crashes("Process: com.android.systemui", "am_proc_start: " + launch.APP_ID)
        for line in ("Process: " + launch.APP_ID, "Cmdline: " + launch.APP_ID,
                     ">>> " + launch.APP_ID + " <<<", "am_crash: [0,123," + launch.APP_ID + "]",
                     "am_anr: [0,123," + launch.APP_ID + "]"):
            with self.subTest(line=line), self.assertRaisesRegex(ValueError, "crash or ANR"):
                launch.check_crashes(line, "")

    def test_two_distinct_launches_and_installed_hash_are_required_before_delivery(self):
        for problem in ("same_pid", "one_phase", "different_apk", "missing_png"):
            with self.subTest(problem=problem), tempfile.TemporaryDirectory() as directory:
                root, diagnostic = Path(directory) / "artifact", Path(directory) / "diagnostics"
                receipt = fixture(root)
                phases = evidence(diagnostic)
                apk_hash = receipt["apk"]["sha256"]
                if problem == "same_pid":
                    phases[1]["pid"] = phases[0]["pid"]
                elif problem == "one_phase":
                    phases.pop()
                elif problem == "different_apk":
                    apk_hash = "b" * 64
                else:
                    (diagnostic / phases[0]["screenshot"]).unlink()
                with self.assertRaises(ValueError):
                    launch.finish_artifact(root, diagnostic, apk_hash, phases)
                self.assertFalse(json.loads((root / launch.RECEIPT).read_text())["device_install_verified"])

    def test_success_changes_only_install_startup_gates_and_rehashes_evidence(self):
        with tempfile.TemporaryDirectory() as directory:
            root, diagnostic = Path(directory) / "artifact", Path(directory) / "diagnostics"
            before = fixture(root)
            phases = evidence(diagnostic)
            launch.finish_artifact(root, diagnostic, before["apk"]["sha256"], phases)
            after = json.loads((root / launch.RECEIPT).read_text())
            self.assertTrue(after["device_install_verified"])
            self.assertTrue(after["cold_start_verified"])
            for key in ("production_ads_enabled", "production_purchases_enabled", "license_test_purchases_enabled",
                        "ads_display_acceptance_complete", "membership_acceptance_complete",
                        "store_submission_ready", "store_uploaded"):
                self.assertFalse(after[key])
            self.assertEqual(after["apk"]["sha256"], before["apk"]["sha256"])
            launch.check_checksums(root)
            self.assertTrue((root / after["startup_evidence"]).is_file())


if __name__ == "__main__":
    unittest.main()
