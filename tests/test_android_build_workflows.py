"""Execute the workflows' real input and evidence checks without signing secrets."""
from pathlib import Path
import json
import os
import re
import subprocess
import sys
import tempfile
import textwrap
import unittest
import zipfile


ROOT = Path(__file__).resolve().parents[1]
WORKFLOWS = ROOT / ".github/workflows"
SIGNED = "android-signed-release.yml"
UNSIGNED = "android-debug-device-build.yml"


def step_python(workflow, step):
    content = (WORKFLOWS / workflow).read_text()
    body = content.split("- name: " + step + "\n", 1)[1]
    match = re.search(r"python - <<'PY'\n(.*?)^          PY$", body, re.M | re.S)
    if not match:
        raise AssertionError("Missing workflow validation code: " + step)
    return textwrap.dedent(match.group(1))


class AndroidBuildWorkflowTests(unittest.TestCase):
    def resolve(self, workflow, **overrides):
        step = "Resolve explicit signing mode and version" if workflow == SIGNED else "Resolve explicit build mode and version"
        with tempfile.TemporaryDirectory() as tmp:
            env = {**os.environ, "VQ_BUILD_EVENT": "workflow_dispatch", "VQ_BUILD_REF": "refs/heads/main",
                   "VQ_VERSION_CODE_INPUT": "10004", "VQ_LICENSE_TEST_INPUT": "false",
                   "VQ_PRODUCTION_INPUT": "false", "VQ_ADS_INPUT": "false",
                   "GITHUB_ENV": str(Path(tmp) / "env"), "GITHUB_OUTPUT": str(Path(tmp) / "output"),
                   **overrides}
            result = subprocess.run([sys.executable, "-c", step_python(workflow, step)],
                                    cwd=ROOT, env=env, capture_output=True, text=True)
            env_path = Path(env["GITHUB_ENV"])
            values = dict(line.split("=", 1) for line in env_path.read_text().splitlines()) if env_path.exists() else {}
            return result, values

    def test_explicit_test_mode_reaches_both_builds_with_identifiable_version(self):
        for workflow in (SIGNED, UNSIGNED):
            with self.subTest(workflow=workflow):
                result, values = self.resolve(workflow, VQ_LICENSE_TEST_INPUT="true")
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(values["VQ_LICENSE_TEST_PURCHASES"], "true")
                self.assertEqual(values["VQ_PRODUCTION_PURCHASES"], "false")
                self.assertEqual(values["VQ_BUILD_VARIANT"], "license-test")
                self.assertTrue(values["VQ_EXPECTED_VERSION_NAME"].endswith("-license-test"))
                self.assertEqual(values["VQ_ANDROID_VERSION_CODE"], "10004")
                self.assertIs(json.loads(result.stdout)["production_purchases_enabled"], False)
                self.assertEqual(json.loads(result.stdout)["supported_purchase_modes"], ["test"])

    def test_explicit_production_candidate_supports_approved_test_context_on_same_binary(self):
        for workflow in (SIGNED, UNSIGNED):
            result, values = self.resolve(workflow, VQ_PRODUCTION_INPUT="true")
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(values["VQ_LICENSE_TEST_PURCHASES"], "false")
            self.assertEqual(values["VQ_PRODUCTION_PURCHASES"], "true")
            self.assertEqual(values["VQ_BUILD_VARIANT"], "production-candidate")
            self.assertNotIn("license-test", values["VQ_EXPECTED_VERSION_NAME"])
            self.assertIn("production-candidate", values["VQ_ARTIFACT_PREFIX"])
            receipt = json.loads(result.stdout)
            self.assertTrue(receipt["production_purchases_enabled"])
            self.assertTrue(receipt["server_purchase_approval_required"])
            self.assertEqual(receipt["supported_purchase_modes"], ["production", "test"])

    def test_signed_ads_candidate_has_a_distinct_name(self):
        outcome, values = self.resolve(SIGNED, VQ_PRODUCTION_INPUT="true", VQ_ADS_INPUT="true")
        self.assertEqual(outcome.returncode, 0, outcome.stderr)
        self.assertEqual(values["VQ_BUILD_VARIANT"], "production-candidate-ads")
        self.assertIn("-production-candidate-ads-10004", values["VQ_ARTIFACT_PREFIX"])

    def test_default_mode_never_enables_purchases(self):
        for workflow in (SIGNED, UNSIGNED):
            result, values = self.resolve(workflow)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(values["VQ_LICENSE_TEST_PURCHASES"], "false")
            self.assertEqual(values["VQ_PRODUCTION_PURCHASES"], "false")
            self.assertEqual(values["VQ_BUILD_VARIANT"], "purchases-disabled")
            self.assertNotIn("license-test", values["VQ_EXPECTED_VERSION_NAME"])

    def test_automatic_builds_ignore_purchase_and_version_inputs(self):
        for event in ("pull_request", "push"):
            result, values = self.resolve(UNSIGNED, VQ_BUILD_EVENT=event, VQ_BUILD_REF="refs/pull/1/merge",
                                          VQ_LICENSE_TEST_INPUT="true", VQ_PRODUCTION_INPUT="true", VQ_VERSION_CODE_INPUT="10004")
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(values["VQ_LICENSE_TEST_PURCHASES"], "false")
            self.assertEqual(values["VQ_PRODUCTION_PURCHASES"], "false")
            self.assertEqual(json.loads(result.stdout)["supported_purchase_modes"], [])
            self.assertEqual(values["VQ_ANDROID_VERSION_CODE"], "10000")

    def test_invalid_inputs_fail_before_exporting_build_state(self):
        for workflow in (SIGNED, UNSIGNED):
            for overrides in ({"VQ_LICENSE_TEST_INPUT": "TRUE"}, {"VQ_LICENSE_TEST_INPUT": "1"},
                              {"VQ_PRODUCTION_INPUT": "TRUE"}, {"VQ_PRODUCTION_INPUT": "1"},
                              {"VQ_LICENSE_TEST_INPUT": "true", "VQ_PRODUCTION_INPUT": "true"},
                              {"VQ_PRODUCTION_INPUT": "true", "VQ_VERSION_CODE_INPUT": "10000"},
                              {"VQ_VERSION_CODE_INPUT": ""}, {"VQ_VERSION_CODE_INPUT": "1000000000"},
                              {"VQ_VERSION_CODE_INPUT": "10004\nVQ_LICENSE_TEST_PURCHASES=true"},
                              {"VQ_LICENSE_TEST_INPUT": "true", "VQ_VERSION_CODE_INPUT": "10000"},
                              {"VQ_BUILD_REF": "refs/heads/other"}):
                with self.subTest(workflow=workflow, overrides=overrides):
                    result, values = self.resolve(workflow, **overrides)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertEqual(values, {})
        result, values = self.resolve(SIGNED, VQ_BUILD_EVENT="pull_request")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(values, {})

    def test_signed_receipt_rejects_mode_mismatch_and_records_verified_candidate(self):
        script = step_python(SIGNED, "Verify signed identity and record selected purchase mode")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "mobile/android"
            root.mkdir(parents=True)
            (root / "release-manifest.xml").write_text('''<manifest xmlns:android="http://schemas.android.com/apk/res/android"
android:versionCode="10004" android:versionName="1.0.0-license-test">
<application android:usesCleartextTraffic="false" android:allowBackup="false" />
<uses-permission android:name="com.android.vending.BILLING" /></manifest>''')
            config = root / "app/build/generated/source/buildConfig/release/com/playviralquiz/mobile/BuildConfig.java"
            config.parent.mkdir(parents=True)
            config.write_text("boolean VQ_LICENSE_TEST_PURCHASES = false; boolean VQ_PRODUCTION_PURCHASES = false; int VERSION_CODE = 10004;")
            env = {**os.environ, "VQ_ANDROID_VERSION_CODE": "10004", "VQ_EXPECTED_VERSION_NAME": "1.0.0-license-test",
                   "VQ_LICENSE_TEST_PURCHASES": "true", "VQ_PRODUCTION_PURCHASES": "false"}
            result = subprocess.run([sys.executable, "-c", script], cwd=root, env=env,
                                    capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("Unexpected compiled license-test mode", result.stderr)
            self.assertFalse((Path(tmp) / "android-signed-artifacts").exists())

            # This fixture exercises receipt creation only. The actual workflow
            # separately runs strict jarsigner verification with the existing key.
            config.write_text("boolean VQ_LICENSE_TEST_PURCHASES = true; boolean VQ_PRODUCTION_PURCHASES = false; int VERSION_CODE = 10004;")
            bridge = root / "app/src/main/java/com/playviralquiz/mobile/ViralQuizBillingPlugin.java"
            bridge.parent.mkdir(parents=True)
            bridge.write_text("private static final boolean PURCHASES_ENABLED = BuildConfig.VQ_PRODUCTION_PURCHASES;")
            bundle = root / "app/build/outputs/bundle/release/app-release.aab"
            bundle.parent.mkdir(parents=True)
            with zipfile.ZipFile(bundle, "w") as fixture:
                fixture.writestr("META-INF/FIXTURE.RSA", b"fixture-only-not-a-signature")
                fixture.writestr("base/manifest/AndroidManifest.xml", b"fixture-manifest")
            (root / "viralquiz-build-info.json").write_text('{"application_id":"com.playviralquiz.mobile"}')
            env.update({"VQ_ARTIFACT_PREFIX": "viralquiz-1.0.0-license-test-10004", "VQ_BUILD_VARIANT": "license-test",
                        "VQ_SOURCE_SHA": "a" * 40, "VQ_BUILD_REF": "refs/heads/main",
                        "VQ_BUILD_EVENT": "workflow_dispatch", "VQ_BUILD_RUN_ID": "123"})
            result = subprocess.run([sys.executable, "-c", script], cwd=root, env=env,
                                    capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            artifacts = Path(tmp) / "android-signed-artifacts"
            receipt = json.loads((artifacts / "viralquiz-build-info.json").read_text())
            self.assertEqual(receipt["phase"], "verified_compiled_artifact")
            self.assertEqual(receipt["source_commit"], "a" * 40)
            self.assertEqual(receipt["purchase_mode"], "test")
            self.assertTrue(receipt["license_test_purchases_enabled"])
            self.assertEqual(receipt["supported_purchase_modes"], ["test"])
            self.assertTrue(receipt["server_approved_test_context_supported"])
            self.assertTrue(receipt["server_purchase_approval_required"])
            for gate in ("production_purchases_enabled", "store_uploaded", "store_submission_ready", "device_payment_acceptance_complete"):
                self.assertFalse(receipt[gate])
            self.assertEqual((artifacts / receipt["signed_bundle"]["name"]).read_bytes(), bundle.read_bytes())

    def test_production_evidence_checks_both_compiled_flags_without_claiming_acceptance(self):
        script = step_python(SIGNED, "Verify signed identity and record selected purchase mode")
        for compiled_test, compiled_production, expected_error in (
                ("false", "false", "Unexpected compiled production mode"),
                ("true", "true", "Unexpected compiled license-test mode"),
                ("false", "true", None)):
            with self.subTest(compiled_test=compiled_test, compiled_production=compiled_production), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp) / "mobile/android"
                root.mkdir(parents=True)
                (root / "release-manifest.xml").write_text('''<manifest xmlns:android="http://schemas.android.com/apk/res/android"
android:versionCode="10013" android:versionName="1.0.0">
<application android:usesCleartextTraffic="false" android:allowBackup="false" />
<uses-permission android:name="com.android.vending.BILLING" /></manifest>''')
                config = root / "app/build/generated/source/buildConfig/release/com/playviralquiz/mobile/BuildConfig.java"
                config.parent.mkdir(parents=True)
                config.write_text(f"boolean VQ_LICENSE_TEST_PURCHASES = {compiled_test}; boolean VQ_PRODUCTION_PURCHASES = {compiled_production}; int VERSION_CODE = 10013;")
                bridge = root / "app/src/main/java/com/playviralquiz/mobile/ViralQuizBillingPlugin.java"
                bridge.parent.mkdir(parents=True)
                bridge.write_text("private static final boolean PURCHASES_ENABLED = BuildConfig.VQ_PRODUCTION_PURCHASES;")
                bundle = root / "app/build/outputs/bundle/release/app-release.aab"
                bundle.parent.mkdir(parents=True)
                with zipfile.ZipFile(bundle, "w") as fixture:
                    fixture.writestr("META-INF/FIXTURE.RSA", b"fixture-only-not-a-signature")
                    fixture.writestr("base/manifest/AndroidManifest.xml", b"fixture-manifest")
                (root / "viralquiz-build-info.json").write_text('{"application_id":"com.playviralquiz.mobile"}')
                env = {**os.environ, "VQ_ANDROID_VERSION_CODE": "10013", "VQ_EXPECTED_VERSION_NAME": "1.0.0",
                       "VQ_LICENSE_TEST_PURCHASES": "false", "VQ_PRODUCTION_PURCHASES": "true",
                       "VQ_ARTIFACT_PREFIX": "viralquiz-1.0.0-production-candidate-10013", "VQ_BUILD_VARIANT": "production-candidate",
                       "VQ_SOURCE_SHA": "a" * 40, "VQ_BUILD_REF": "refs/heads/main",
                       "VQ_BUILD_EVENT": "workflow_dispatch", "VQ_BUILD_RUN_ID": "123"}
                result = subprocess.run([sys.executable, "-c", script], cwd=root, env=env, capture_output=True, text=True)
                artifacts = Path(tmp) / "android-signed-artifacts"
                if expected_error:
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn(expected_error, result.stderr)
                    self.assertFalse(artifacts.exists())
                    continue
                self.assertEqual(result.returncode, 0, result.stderr)
                receipt = json.loads((artifacts / "viralquiz-build-info.json").read_text())
                self.assertEqual(receipt["phase"], "verified_compiled_artifact")
                self.assertEqual(receipt["purchase_mode"], "production")
                self.assertTrue(receipt["production_purchases_enabled"])
                self.assertFalse(receipt["license_test_purchases_enabled"])
                self.assertEqual(receipt["supported_purchase_modes"], ["production", "test"])
                self.assertTrue(receipt["server_approved_test_context_supported"])
                self.assertTrue(receipt["server_purchase_approval_required"])
                for gate in ("store_uploaded", "store_submission_ready", "device_payment_acceptance_complete"):
                    self.assertFalse(receipt[gate])

    def test_signing_stays_manual_main_only_with_pinned_checkout_and_no_upload(self):
        source = (WORKFLOWS / SIGNED).read_text()
        self.assertIn("github.ref == 'refs/heads/main' && inputs.confirmation == 'SIGN_REVIEWED_BUNDLE'", source)
        self.assertIn("environment: android-release-signing", source)
        self.assertIn("ref: ${{ github.sha }}", source)
        self.assertIn("persist-credentials: false", source)
        self.assertIn('-PviralquizLicenseTestPurchases="$VQ_LICENSE_TEST_PURCHASES"', source)
        self.assertIn('-PviralquizProductionPurchases="$VQ_PRODUCTION_PURCHASES"', source)
        self.assertIn("jarsigner -verify -strict", source)
        self.assertIn("trap 'rm -f", source)
        self.assertNotRegex(source, r"(?m)^  (push|pull_request|pull_request_target):")
        self.assertNotRegex(source, r"(?i)(upload-google-play|supply --|publishBundle|keytool -genkey)")
        unsigned = (WORKFLOWS / UNSIGNED).read_text()
        self.assertIn("ref: ${{ github.sha }}", unsigned)
        self.assertIn("persist-credentials: false", unsigned)
        self.assertIn('test "$(git rev-parse HEAD)" = "$VQ_SOURCE_SHA"', unsigned)

    def test_unsigned_production_receipt_rejects_one_wrong_compiled_variant(self):
        script = step_python(UNSIGNED, "Inspect actual manifest, compiled mode and unsigned bundle")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "release-manifest.xml").write_text('''<manifest xmlns:android="http://schemas.android.com/apk/res/android"
android:versionCode="10013" android:versionName="1.0.0">
<application android:usesCleartextTraffic="false" android:allowBackup="false" />
<uses-permission android:name="com.android.vending.BILLING" /></manifest>''')
            configs = {}
            for kind, flag in (("debug", "false"), ("release", "true")):
                path = root / f"app/build/generated/source/buildConfig/{kind}/com/playviralquiz/mobile/BuildConfig.java"
                path.parent.mkdir(parents=True)
                path.write_text(f"boolean VQ_LICENSE_TEST_PURCHASES = false; boolean VQ_PRODUCTION_PURCHASES = {flag}; int VERSION_CODE = 10013;")
                configs[kind] = path
            bridge = root / "app/src/main/java/com/playviralquiz/mobile/ViralQuizBillingPlugin.java"
            bridge.parent.mkdir(parents=True)
            bridge.write_bytes((ROOT / "mobile/native/android/ViralQuizBillingPlugin.java").read_bytes())
            bundle = root / "app/build/outputs/bundle/release/app-release.aab"
            bundle.parent.mkdir(parents=True)
            with zipfile.ZipFile(bundle, "w") as fixture:
                fixture.writestr("base/manifest/AndroidManifest.xml", b"fixture-manifest")
            info_path = root / "viralquiz-build-info.json"
            info_path.write_text('{"application_id":"com.playviralquiz.mobile"}')
            env = {**os.environ, "VQ_ANDROID_VERSION_CODE": "10013", "VQ_EXPECTED_VERSION_NAME": "1.0.0",
                   "VQ_LICENSE_TEST_PURCHASES": "false", "VQ_PRODUCTION_PURCHASES": "true",
                   "VQ_BUILD_VARIANT": "production-candidate", "VQ_SOURCE_SHA": "b" * 40,
                   "VQ_BUILD_REF": "refs/heads/main", "VQ_BUILD_EVENT": "workflow_dispatch", "VQ_BUILD_RUN_ID": "456"}
            result = subprocess.run([sys.executable, "-c", script], cwd=root, env=env, capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("Unexpected compiled production flag", result.stderr)
            self.assertNotIn("purchase_mode", json.loads(info_path.read_text()))
            configs["debug"].write_text(configs["release"].read_text())
            result = subprocess.run([sys.executable, "-c", script], cwd=root, env=env, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            receipt = json.loads(info_path.read_text())
            self.assertEqual(receipt["phase"], "verified_compiled_artifact")
            self.assertEqual(receipt["purchase_mode"], "production")
            self.assertEqual(receipt["supported_purchase_modes"], ["production", "test"])
            self.assertEqual(set(receipt["generated_build_configs"]), {"debug", "release"})
            self.assertTrue(receipt["production_purchases_enabled"])
            self.assertFalse(receipt["license_test_purchases_enabled"])
            self.assertTrue(receipt["server_approved_test_context_supported"])
            self.assertTrue(receipt["server_purchase_approval_required"])
            self.assertFalse(receipt["device_payment_acceptance_complete"])
            self.assertFalse(receipt["store_submission_ready"])


if __name__ == "__main__":
    unittest.main()
