"""Synthetic local records only. Never sign a build or request an ad."""
import contextlib
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("preflight", ROOT / "tools/verify_android_admob_candidate.py")
check = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(check)

PUBLISHER = "1" * 16
APP = "ca-app-pub-" + PUBLISHER + "~" + "2" * 10
UNIT = "ca-app-pub-" + PUBLISHER + "/" + "3" * 10
PRODUCTION = {"viralquizAdsMode": "production", "viralquizEnableProductionAds": True,
              "viralquizAdMobAppId": APP, "viralquizAdMobInterstitialId": UNIT}
COMMIT = "a" * 40
BUNDLE = "viralquiz-1.0.0-10002-signed.aab"


def sha(data):
    return hashlib.sha256(data).hexdigest()


class AndroidAdMobCandidate(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.sellers = Path(tmp.name) / "app-ads.txt"
        self.sellers.write_text(f"google.com, pub-{PUBLISHER}, DIRECT, f08c47fec0942fa0\n")
        self.zip = Path(tmp.name) / "candidate.zip"

    def verify(self, plan=None, *args, valid=False):
        raw = plan if isinstance(plan, str) else json.dumps(plan)
        flags = ["--plan-stdin"] if plan is not None else []
        output = io.StringIO()
        with patch("sys.stdin", io.StringIO(raw)), contextlib.redirect_stdout(output):
            result = check.main([*flags, "--app-ads", str(self.sellers), *args])
        self.assertNotIn(PUBLISHER, output.getvalue())
        self.assertNotIn("ca-app-pub-", output.getvalue())
        self.assertNotIn(str(self.sellers), output.getvalue())
        report = json.loads(output.getvalue())
        self.assertEqual(result, 0 if valid else 1, report)
        self.assertIs(report["match"], valid)
        return report

    def test_disabled_is_default_and_never_infers_production(self):
        self.assertEqual(self.verify(valid=True)["expected_mode"], "disabled")
        self.verify({"viralquizAdsMode": "test"})
        self.verify({"viralquizEnableProductionAds": True})
        self.verify({"viralquizAdMobAppId": APP})
        self.verify('{"viralquizAdsMode":"production","viralquizAdsMode":"disabled"}')

    def test_malformed_input_cannot_echo_identifiers(self):
        self.verify(APP)
        err = io.StringIO()
        with self.assertRaises(SystemExit), contextlib.redirect_stderr(err):
            check.main(["--unknown", UNIT])
        self.assertNotIn(PUBLISHER, err.getvalue())

    def test_explicit_review_required(self):
        self.assertEqual(self.verify(PRODUCTION, valid=True)["scope"], "plan_only")
        for key in PRODUCTION:
            self.verify({k: v for k, v in PRODUCTION.items() if k != key})
        for value in (False, 1, "true", None):
            self.verify(dict(PRODUCTION, viralquizEnableProductionAds=value))

    def test_real_format_and_same_direct_seller(self):
        for app, unit in [(APP, UNIT.replace(PUBLISHER, "9"*16)), (APP, APP), (UNIT, UNIT),
                          (APP[:-1], UNIT), (APP, UNIT + "\n"), (APP, UNIT[:-1] + "３"),
                          (APP.replace(PUBLISHER, check.DEMO), UNIT.replace(PUBLISHER, check.DEMO))]:
            self.verify(dict(PRODUCTION, viralquizAdMobAppId=app, viralquizAdMobInterstitialId=unit))
        line = self.sellers.read_text()
        for bad in ("#" + line, line.replace(PUBLISHER, "7"*16), line.replace("DIRECT", "RESELLER"), ""):
            self.sellers.write_text(bad)
            self.verify(PRODUCTION)

    def artifact(self, enabled=False, *, modify=None, bad_sums=False, **changes):
        mode, app, unit = ("production", APP, UNIT) if enabled else ("disabled", "", "")
        config = f'''package com.playviralquiz.mobile;
public final class BuildConfig {{
  public static final boolean DEBUG = false;
  public static final String APPLICATION_ID = "com.playviralquiz.mobile";
  public static final String BUILD_TYPE = "release";
  public static final int VERSION_CODE = 10002;
  public static final String VERSION_NAME = "1.0.0";
  public static final boolean VQ_ADS_ENABLED = {json.dumps(enabled)};
  public static final String VQ_ADS_MODE = "{mode}";
  public static final String VQ_ADMOB_INTERSTITIAL_ID = "{unit}";
}}'''
        xml = f'''<manifest xmlns:android="http://schemas.android.com/apk/res/android"
 package="com.playviralquiz.mobile" android:versionCode="10002" android:versionName="1.0.0">
 <application android:allowBackup="false" android:usesCleartextTraffic="false">
  <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="{app}"/>
  <meta-data android:name="com.google.android.gms.ads.DELAY_APP_MEASUREMENT_INIT" android:value="true"/>
 </application></manifest>'''
        bundle = b"synthetic fixture only"
        info = {"source_commit": COMMIT, "source_ref": "refs/heads/main",
                "application_id": "com.playviralquiz.mobile", "version_code": 10002, "version_name": "1.0.0",
                "phase": "verified_compiled_artifact", "workflow_event": "workflow_dispatch",
                "signing": "signed-existing-upload-key", "store_submission_ready": False,
                "store_uploaded": False, "signed_bundle": {"name": BUNDLE, "sha256": sha(bundle),
                                                         "size_bytes": len(bundle)}, **changes}
        files = {check.INFO: json.dumps(info).encode(), BUNDLE: bundle,
                 check.MANIFEST: xml.encode(), check.CONFIG: config.encode()}
        if modify:
            key, old, new = modify
            self.assertIn(old.encode(), files[key])
            files[key] = files[key].replace(old.encode(), new.encode())
        sums = "".join(f"{sha(data)}  {name}\n" for name, data in files.items())
        with zipfile.ZipFile(self.zip, "w") as z:
            for name, data in files.items():
                z.writestr(name, data)
            z.writestr(check.SUMS, sums[1:] if bad_sums else sums)
        return ["--candidate", str(self.zip), "--artifact-sha256", sha(self.zip.read_bytes()), "--commit", COMMIT]

    def test_artifact_scopes_and_production_must_match(self):
        for enabled in (False, True):
            args = self.artifact(enabled)
            result = self.verify(PRODUCTION if enabled else None, *args, valid=True)
            self.assertEqual(result["scope"], "candidate_metadata")
            self.assertFalse(result["release_approved_by_tool"])
            self.assertFalse(result["live_ads_verified"])
            self.verify(None if enabled else PRODUCTION, *args)

    def test_reject_unbound_or_stale_artifacts(self):
        args = self.artifact()
        self.verify(None, *args[:2])
        self.verify(None, *args[:-1], "c"*40)
        self.verify(None, *args[:3], "f"*64, *args[4:])
        for change in ({"source_ref": "refs/heads/dev"}, {"store_uploaded": True}, {"bad_sums": True},
                       {"version_code": 10003}, {"signed_bundle": {}}, {"workflow_event": "pull_request"},
                       {"modify": (BUNDLE, "fixture", "changed")}):
            self.verify(None, *self.artifact(**change))

    def test_reject_ad_permission_or_mismatched_literal_even_with_fresh_digest(self):
        for change in [
            (check.MANIFEST, APP, APP[:-1] + "4"),
            (check.MANIFEST, 'android:value="true"', 'android:value="false"'),
            (check.MANIFEST, "<application", '<uses-permission-sdk-23 android:name="com.google.android.gms.permission.AD_ID"/><application'),
            (check.MANIFEST, "</application>", f'<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="{APP}"/></application>'),
            (check.CONFIG, UNIT, UNIT[:-1] + "5"),
            (check.CONFIG, "DEBUG = false", "DEBUG = true"),
            (check.CONFIG, "VQ_ADS_ENABLED = true", "VQ_ADS_ENABLED = false"),
            (check.CONFIG, "production", "test"),
            (check.CONFIG, "}", 'public static final boolean VQ_ADS_ENABLED = true;\n}'),
        ]:
            self.verify(PRODUCTION, *self.artifact(True, modify=change))


if __name__ == "__main__":
    unittest.main()
