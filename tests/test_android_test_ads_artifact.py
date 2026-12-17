"""Reject unsafe/stale APK evidence before an emulator artifact is published.

These fixtures exercise the verifier, not Google SDK or device acceptance.
The PR workflow separately supplies real APK/DEX/signature tool output.
"""
from pathlib import Path
import hashlib
import importlib.util
import json
import tempfile
import unittest
from unittest.mock import patch
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("vq_test_ads_artifact", ROOT / "mobile/verify_test_ads_apk.py")
verify = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(verify)

JAVA = '''package com.playviralquiz.mobile;
public final class BuildConfig {
 public static final String APPLICATION_ID = "com.playviralquiz.mobile";
 public static final String BUILD_TYPE = "debug";
 public static final int VERSION_CODE = 10000;
 public static final String VERSION_NAME = "1.0.0";
 public static final boolean VQ_ADS_ENABLED = true;
 public static final String VQ_ADS_MODE = "test";
 public static final String VQ_ADMOB_INTERSTITIAL_ID = "ca-app-pub-3940256099942544/1033173712";
 public static final boolean VQ_LICENSE_TEST_PURCHASES = false;
 public static final boolean VQ_PRODUCTION_PURCHASES = false;
}
'''
DEX = '''.class public final Lcom/playviralquiz/mobile/BuildConfig;
.super Ljava/lang/Object;
.field public static final APPLICATION_ID:Ljava/lang/String; = "com.playviralquiz.mobile"
.field public static final BUILD_TYPE:Ljava/lang/String; = "debug"
.field public static final VERSION_CODE:I = 0x2710
.field public static final VERSION_NAME:Ljava/lang/String; = "1.0.0"
.field public static final VQ_ADS_ENABLED:Z = true
.field public static final VQ_ADS_MODE:Ljava/lang/String; = "test"
.field public static final VQ_ADMOB_INTERSTITIAL_ID:Ljava/lang/String; = "ca-app-pub-3940256099942544/1033173712"
.field public static final VQ_LICENSE_TEST_PURCHASES:Z = false
.field public static final VQ_PRODUCTION_PURCHASES:Z = false
'''
MANIFEST = '''<manifest xmlns:android="http://schemas.android.com/apk/res/android"
package="com.playviralquiz.mobile" android:versionCode="10000" android:versionName="1.0.0">
<uses-sdk android:minSdkVersion="26" android:targetSdkVersion="37" />
<uses-permission android:name="android.permission.INTERNET" />
<application android:debuggable="true" android:allowBackup="false" android:usesCleartextTraffic="false">
<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="ca-app-pub-3940256099942544~3347511713" />
<meta-data android:name="com.google.android.gms.ads.DELAY_APP_MEASUREMENT_INIT" android:value="true" />
</application></manifest>
'''
CERT = "a" * 64
SIGNATURE = f'''Verifies
Verified using v1 scheme (JAR signing): false
Verified using v2 scheme (APK Signature Scheme v2): true
Verified using v3 scheme (APK Signature Scheme v3): false
Number of signers: 1
Signer #1 certificate DN: C=US, O=Android, CN=Android Debug
Signer #1 certificate SHA-256 digest: {CERT}
'''
SIGNING_REPORT = '''> Task :app:signingReport
Variant: debug
Config: debug
Store: /runner/actual/android/config/debug.keystore
Alias: AndroidDebugKey
SHA-256: ''' + ":".join(["AA"] * 32) + '''
Valid until: Friday, 1 January 2055
----------
Variant: release
Config: null
Store: null
Alias: null
----------
Variant: debugAndroidTest
Config: debug
Store: /runner/actual/android/config/debug.keystore
Alias: AndroidDebugKey
SHA-256: ''' + ":".join(["BB"] * 32) + '''
----------
BUILD SUCCESSFUL in 2s
'''


class TestAdsArtifactTests(unittest.TestCase):
    def test_accepts_matching_generated_and_packaged_test_constants(self):
        generated = verify.check_constants(JAVA, "debug", "1.0.0")
        packaged = verify.check_constants(DEX, "debug", "1.0.0", dex=True)
        self.assertEqual(generated, packaged)
        self.assertFalse(packaged["VQ_PRODUCTION_PURCHASES"])
        self.assertFalse(packaged["VQ_LICENSE_TEST_PURCHASES"])
        verify.check_constants(JAVA.replace('"debug"', '"release"'), "release", "1.0.0")

    def test_rejects_unsafe_flags_real_ids_missing_fields_and_wrong_identity(self):
        replacements = (
            ('"test"', '"production"'),
            ("VQ_ADS_ENABLED:Z = true", "VQ_ADS_ENABLED:Z = false"),
            ("VQ_PRODUCTION_PURCHASES:Z = false", "VQ_PRODUCTION_PURCHASES:Z = true"),
            ("VQ_LICENSE_TEST_PURCHASES:Z = false", "VQ_LICENSE_TEST_PURCHASES:Z = true"),
            ("3940256099942544/1033173712", "1111111111111111/2222222222"),
            ('"com.playviralquiz.mobile"', '"com.playviralquiz.other"'),
            ("VERSION_CODE:I = 0x2710", "VERSION_CODE:I = 10020"),
            ("VQ_ADS_MODE:", "MISSING_MODE:"),
        )
        for before, after in replacements:
            with self.subTest(before=before), self.assertRaises(ValueError):
                verify.check_constants(DEX.replace(before, after), "debug", "1.0.0", dex=True)
        with self.assertRaisesRegex(ValueError, "duplicate"):
            verify.check_constants(DEX + '.field public static final VQ_ADS_MODE:Ljava/lang/String; = "test"\n',
                                   "debug", "1.0.0", dex=True)
        with self.assertRaisesRegex(ValueError, "VQ_PRODUCTION_PURCHASES"):
            verify.check_constants(JAVA.replace("VQ_PRODUCTION_PURCHASES = false", "VQ_PRODUCTION_PURCHASES = true"),
                                   "debug", "1.0.0")

    def test_dex_omitted_trailing_false_values_are_still_false(self):
        defaults = DEX.replace("VQ_LICENSE_TEST_PURCHASES:Z = false", "VQ_LICENSE_TEST_PURCHASES:Z").replace(
            "VQ_PRODUCTION_PURCHASES:Z = false", "VQ_PRODUCTION_PURCHASES:Z")
        result = verify.check_constants(defaults, "debug", "1.0.0", dex=True)
        self.assertFalse(result["VQ_LICENSE_TEST_PURCHASES"])
        self.assertFalse(result["VQ_PRODUCTION_PURCHASES"])
        with self.assertRaisesRegex(ValueError, "non-default"):
            verify.check_constants(defaults.replace("VQ_ADS_ENABLED:Z = true", "VQ_ADS_ENABLED:Z"),
                                   "debug", "1.0.0", dex=True)

    def test_dex_default_cannot_hide_an_executable_flag_write(self):
        for initialization in (" = false", ""):
            modified = DEX.replace("VQ_PRODUCTION_PURCHASES:Z = false", "VQ_PRODUCTION_PURCHASES:Z" + initialization)
            modified += '''.method static constructor <clinit>()V
    .registers 1
    const/4 v0, 0x1
    sput-boolean v0, Lcom/playviralquiz/mobile/BuildConfig;->VQ_PRODUCTION_PURCHASES:Z
    return-void
.end method
'''
            with self.subTest(initialization=initialization), self.assertRaisesRegex(ValueError, "executable"):
                verify.check_constants(modified, "debug", "1.0.0", dex=True)

    def test_manifest_rejects_real_app_id_permission_and_unexpected_release(self):
        self.assertEqual(verify.check_manifest(MANIFEST, "1.0.0"), ["android.permission.INTERNET"])
        replacements = (
            ("3940256099942544~3347511713", "1111111111111111~2222222222"),
            ('android:debuggable="true"', 'android:debuggable="false"'),
            ('android:allowBackup="false"', 'android:allowBackup="true"'),
            ('android:usesCleartextTraffic="false"', 'android:usesCleartextTraffic="true"'),
            ('android:targetSdkVersion="37"', 'android:targetSdkVersion="36"'),
            ('android:versionCode="10000"', 'android:versionCode="10020"'),
            ('package="com.playviralquiz.mobile"', 'package="com.playviralquiz.other"'),
        )
        for before, after in replacements:
            with self.subTest(before=before), self.assertRaises(ValueError):
                verify.check_manifest(MANIFEST.replace(before, after), "1.0.0")
        for permission in verify.FORBIDDEN_PERMISSIONS:
            for tag in ("uses-permission", "uses-permission-sdk-23"):
                extra = f'<{tag} android:name="{permission}" />'
                with self.subTest(permission=permission, tag=tag), self.assertRaisesRegex(ValueError, "permission"):
                    verify.check_manifest(MANIFEST.replace("</manifest>", extra + "</manifest>"), "1.0.0")

    def test_signature_must_match_this_runner_debug_key_and_verify(self):
        self.assertEqual(verify.check_signature(SIGNATURE, CERT)["certificate_sha256"], CERT)
        for before, after in (
            ("Verifies\n", "DOES NOT VERIFY\n"),
            ("Scheme v2): true", "Scheme v2): false"),
            ("Number of signers: 1", "Number of signers: 2"),
            ("C=US, O=Android, CN=Android Debug", " "),
            (CERT, "b" * 64),
        ):
            with self.subTest(before=before), self.assertRaises(ValueError):
                verify.check_signature(SIGNATURE.replace(before, after), CERT)
        with self.assertRaises(ValueError):
            verify.check_signature(SIGNATURE + f"Signer #2 certificate SHA-256 digest: {CERT}\n", CERT)
        changed_subject = SIGNATURE.replace("C=US, O=Android, CN=Android Debug", "CN=Runner development certificate")
        self.assertEqual(verify.check_signature(changed_subject, CERT)["certificate_subject"], "CN=Runner development certificate")
        with self.assertRaises(ValueError):
            verify.check_signature(changed_subject, "b" * 64)
        diagnostic = verify.public_signature_diagnostic(changed_subject)
        self.assertIn("CN=Runner development certificate", diagnostic)
        self.assertIn(CERT, diagnostic)

    def test_uses_actual_app_debug_certificate_not_assumed_home_or_test_variant(self):
        actual = verify.check_signing_report(SIGNING_REPORT)
        self.assertEqual(actual["store"], "/runner/actual/android/config/debug.keystore")
        self.assertEqual(actual["certificate_sha256"], CERT)
        self.assertEqual(verify.check_signature(SIGNATURE, actual["certificate_sha256"])["certificate_sha256"], CERT)

    def test_sdk37_v2_certificate_format_stays_bound_to_one_matching_signer(self):
        # Reproduced with official build-tools_r37_linux.zip's apksigner 0.9
        # against an existing debug APK and the AOSP v2-only RSA2048 fixture.
        modern = SIGNATURE.replace("Signer #1 certificate", "V2 Signer: certificate")
        self.assertEqual(verify.check_signature(modern, CERT)["certificate_sha256"], CERT)
        self.assertIn("V2 Signer: certificate DN:", verify.public_signature_diagnostic(modern))
        for candidate in (
            modern.replace("V2 Signer: certificate DN:", "Signer #1 certificate DN:"),
            modern.replace("V2 Signer:", "V3 Signer:"),
            modern.replace(CERT, "b" * 64),
            modern + f"Signer #2 certificate SHA-256 digest: {CERT}\n",
            modern + f"V2 Signer: certificate SHA-256 digest: {CERT}\n",
            modern + "Signer #2 certificate SHA-256 digest: malformed\n",
            modern + "V2 Signer: certificate DN: duplicate\n",
        ):
            with self.subTest(candidate=candidate), self.assertRaises(ValueError):
                verify.check_signature(candidate, CERT)
        raw = "Future signer label: certificate DN: diagnostic only\n" + "x" * 12000
        self.assertEqual(verify.public_signature_diagnostic(raw), raw[:8000])

    def test_signing_report_rejects_missing_wrong_or_ambiguous_debug_configuration(self):
        for before, after in (
            (":app:signingReport", ":capacitor-android:signingReport"),
            ("Variant: debug\n", "Variant: releaseOnly\n"),
            ("Config: debug", "Config: release"),
            ("Alias: AndroidDebugKey", "Alias: upload"),
            ("/runner/actual/android/config/debug.keystore", "/runner/release.keystore"),
            (":".join(["AA"] * 32), "missing"),
            ("Variant: debugAndroidTest", "Variant: debug"),
        ):
            with self.subTest(before=before), self.assertRaises(ValueError):
                verify.check_signing_report(SIGNING_REPORT.replace(before, after))

    def test_failed_tool_keeps_bounded_diagnostics_instead_of_hiding_the_error(self):
        result = SimpleNamespace(returncode=1, stdout=b"", stderr=b"fixture SDK path missing")
        with patch.object(verify.subprocess, "run", return_value=result):
            with self.assertRaisesRegex(ValueError, "fixture SDK path missing"):
                verify.command(["/sdk/apkanalyzer", "manifest", "print", "fixture.apk"])

    def test_provenance_requires_exact_checkout_and_unambiguous_attempt(self):
        sha, head = "a" * 40, "b" * 40
        result = verify.check_provenance(sha, head, "12345", "2", sha)
        self.assertEqual(result["pull_request_head"], head)
        self.assertEqual(result["workflow_run_attempt"], 2)
        for args in ((sha, head, "12345", "2", head), ("main", head, "12345", "2", sha),
                     (sha, "main", "12345", "2", sha), (sha, head, "12345", "0", sha),
                     (sha, head, "12345\nextra", "2", sha)):
            with self.subTest(args=args), self.assertRaises(ValueError):
                verify.check_provenance(*args)

    def test_manual_provenance_is_not_a_pull_request(self):
        sha = "a" * 40
        result = verify.check_provenance(sha, "", "12345", "1", sha, "workflow_dispatch")
        self.assertEqual(result["source_event"], "workflow_dispatch")
        self.assertIsNone(result["pull_request_head"])
        for head, event in ((sha, "workflow_dispatch"), ("", "pull_request"), ("", "push")):
            with self.subTest(head=head, event=event), self.assertRaises(ValueError):
                verify.check_provenance(sha, head, "12345", "1", sha, event)

    def test_collector_hashes_exact_apk_and_refuses_to_mix_attempts(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            apk = root / "fixture.apk"
            apk.write_bytes(b"fixture only; not a valid Android APK")
            output = root / "artifact"
            receipt = {"phase": "unit_test_fixture", "device_install_verified": False,
                       "store_uploaded": False, "workflow_run_attempt": 2}
            verify.write_artifact(output, apk, {"fixture.txt": "fixture evidence\n"}, receipt)
            saved = json.loads((output / "test-ads-build-receipt.json").read_text())
            self.assertEqual(saved["apk"]["sha256"], hashlib.sha256(apk.read_bytes()).hexdigest())
            self.assertFalse(saved["device_install_verified"])
            self.assertFalse(saved["store_uploaded"])
            self.assertEqual((output / verify.APK_NAME).read_bytes(), apk.read_bytes())
            for line in (output / "SHA256SUMS.txt").read_text().splitlines():
                digest, name = line.split("  ", 1)
                self.assertEqual(digest, hashlib.sha256((output / name).read_bytes()).hexdigest())
            with self.assertRaisesRegex(ValueError, "previous attempt"):
                verify.write_artifact(output, apk, {}, receipt)


if __name__ == "__main__":
    unittest.main()
