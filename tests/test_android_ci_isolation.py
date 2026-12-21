"""Guard Android CI path and acceptance isolation without credentials or devices."""
import fnmatch
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET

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

class AndroidCIIsolationTests(unittest.TestCase):
    def test_pr_and_main_ignore_ios_private_docs_and_store_listing(self):
        for workflow in ("android-emulator-smoke.yml", "android-debug-device-build.yml"):
            for event in ("pull_request", "push"):
                rules = paths(workflow, event)
                for path in ("mobile/native/ios/StoreKitPlugin.swift", "mobile/prepare_ios.py",
                             "mobile/README.md", "mobile/store-listing/ios-en.json",
                             ".github/workflows/ios-device-archive.yml"):
                    self.assertFalse(matched(rules, path), (workflow, event, path))
                for path in ("mobile/native/android/ViralQuizNavigation.java",
                             "mobile/native/web/native-shell.js", "mobile/native/ios/community-entry.js",
                             "mobile/prepare_app.py", "mobile/install_android_release.py"):
                    self.assertTrue(matched(rules, path), (workflow, event, path))

    def test_smoke_runs_for_test_harness_and_language_or_contact_changes(self):
        for event in ("pull_request", "push"):
            rules = paths("android-emulator-smoke.yml", event)
            for path in ("mobile/native/android/ViralQuizSmokeTest.java", "mobile/run_android_smoke.sh",
                         "i18n-core.js", "locales/ko.json", "community-copy.js", "contact.html"):
                self.assertTrue(matched(rules, path), (event, path))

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

    def test_junit_summary_rejects_missing_navigation_cases_or_skips(self):
        runner = (ROOT / "mobile/run_android_smoke.sh").read_text()
        code = runner.split("python - <<'PY' || vq_summary_result=$?\n", 1)[1].split("\nPY\n", 1)[0]
        names = ("compactTabsNavigateRealPagesAndPreserveLanguageWithoutSigningIn",
                 "packagedHomepageRendersAllTenLanguagesWithoutOverflow",
                 "optionalCommunityLinksStayLocalUntilPlayerChoosesAProfile",
                 "guestReportsUseVisibleFieldsAndReturnAReceiptInAllTenLanguages",
                 "publicSkillPathExampleWorksAndMemberPracticeRequiresSignInInAllLanguages")
        smoke = "com.playviralquiz.mobile.ViralQuizSmokeTest"
        reminder = "com.playviralquiz.mobile.ViralQuizReminderTest"
        with tempfile.TemporaryDirectory() as folder:
            folder = Path(folder)
            reports = folder / "mobile/android/app/build/outputs/androidTest-results"
            reports.mkdir(parents=True)
            (folder / "android-emulator-screenshots").mkdir()
            env = dict(os.environ, VQ_EFFECTIVE_SMOKE_SCOPE="all", VQ_SMOKE_RUNNER_SELECTION="fixture")
            def verify(selected, include_reminder=True, skip=False):
                cases = [(smoke, name) for name in selected]
                if include_reminder:
                    cases.append((reminder, "fixtureReminder"))
                suite = ET.Element("testsuite", tests=str(len(cases)), failures="0", errors="0", skipped=str(int(skip)))
                for idx, (cls, name) in enumerate(cases):
                    case = ET.SubElement(suite, "testcase", classname=cls, name=name)
                    if skip and idx == 0:
                        ET.SubElement(case, "skipped")
                ET.ElementTree(suite).write(reports / "TEST-fixture.xml")
                return subprocess.run([sys.executable, "-c", code], cwd=folder, env=env, capture_output=True).returncode
            self.assertEqual(verify(names), 0)
            self.assertNotEqual(verify(names[:-1]), 0)
            self.assertNotEqual(verify(names, include_reminder=False), 0)
            self.assertNotEqual(verify(names, skip=True), 0)

if __name__ == "__main__":
    unittest.main()
