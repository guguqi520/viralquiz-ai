"""Offline checks for Android demo ad workflow triggers and evidence."""
import fnmatch
from pathlib import Path
import re
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
WF = ROOT / ".github" / "workflows"

def paths(workflow, event):
    content = (WF / workflow).read_text()
    body = re.search(r"(?ms)^  " + event + r":\n(.*?)(?=^  \w|^\w|\Z)", content).group(1)
    return re.findall(r"^      - '([^']+)'$", body, re.M)

def matched(patterns, path):
    selected = False
    for pattern in patterns:
        if fnmatch.fnmatchcase(path, pattern.removeprefix("!")):
            selected = not pattern.startswith("!")
    return selected

class AndroidAdWorkflowTests(unittest.TestCase):
    def test_ads_pr_targets_ads_while_display_requires_explicit_main_dispatch(self):
        workflow = "android-ads-compile.yml"
        rules = paths(workflow, "pull_request")
        for path in ("mobile/native/android/ViralQuizAdsPolicy.java",
                     "mobile/native/android/ViralQuizConsentPolicy.java",
                     "mobile/native/android/ViralQuizGmaAdsDriver.java",
                     "mobile/native/web/native-ad-policy.js", "mobile/run_android_ads_acceptance.py"):
            self.assertTrue(matched(rules, path), path)
        for path in ("community-copy.js", "mobile/native/ios/StoreKitPlugin.swift",
                     "mobile/native/android/ViralQuizSmokeTest.java", "mobile/README.md"):
            self.assertFalse(matched(rules, path), path)
        body = (WF / workflow).read_text()
        self.assertIn("sdk_display:", body)
        self.assertRegex(body, r"sdk_display:\n(?:.*\n){3}        default: false")
        self.assertIn("github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && inputs.sdk_display == true", body)
        self.assertIn('if [ "$VQ_RUN_SDK_DISPLAY" = "true" ]; then python mobile/run_android_ads_acceptance.py --lane sdk', body)
        # android-emulator-runner executes each script line in its own shell.
        # Every line must parse independently rather than rely on neighboring lines.
        step = body.split("      - name: Verify same APK startup;", 1)[1].split("      - name:", 1)[0]
        for command in step.split("          script: |\n", 1)[1].strip().splitlines():
            self.assertEqual(subprocess.run(["sh", "-n", "-c", command.strip()], capture_output=True).returncode, 0, command)
        self.assertIn("Demo SDK display NOT RUN", body)
        self.assertIn("-PviralquizEnableProductionAds=false", body)
        self.assertNotIn("continue-on-error", body)
        self.assertEqual(body.count("mobile/run_android_ads_acceptance.py --lane sdk"), 1)
        self.assertIn("VQ_TEST_ADS_API: ${{ (github.event_name == 'pull_request' || inputs.compare_api35 == true) && '35' || '37' }}", body)
        self.assertIn("VQ_RUN_SDK_DISPLAY: ${{ github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && inputs.sdk_display == true }}", body)
        self.assertEqual(body.count("VQ_RUN_SDK_DISPLAY:"), 1)
        self.assertIn('check_test_ads_launch.py --expected-api "$VQ_TEST_ADS_API"', body)
        self.assertIn("env.VQ_TEST_ADS_API == '35' && '35' || '37.0'", body)
        self.assertIn('tests/native_ad_experience_test.cjs', body)
        for path in ("mobile/native/android/ViralQuizNativeOrigin.java", "mobile/native/web/native-billing.js",
                     "app-names.json", "tests/native_ad_experience_test.cjs", "mobile/install_ads_share.py"):
            self.assertTrue(matched(rules, path), path)
