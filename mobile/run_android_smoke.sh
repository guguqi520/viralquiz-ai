#!/usr/bin/env bash
# Run from the repository root while the emulator is alive. Preserve Gradle's
# failure status, but always collect the real device evidence before shutdown.
set -uo pipefail

# Automatic checks always run both complete test classes. A manual choice is
# mapped to a fixed runner filter; arbitrary class names are never accepted.
vq_smoke_scope=all
if [ "${GITHUB_EVENT_NAME:-}" = "workflow_dispatch" ]; then
  vq_smoke_scope="${VQ_SMOKE_SCOPE:-all}"
fi
case "$vq_smoke_scope" in
  all)
    vq_runner_selection=com.playviralquiz.mobile.ViralQuizSmokeTest,com.playviralquiz.mobile.ViralQuizReminderTest
    ;;
  skill-path)
    vq_runner_selection=com.playviralquiz.mobile.ViralQuizSmokeTest#publicSkillPathExampleWorksAndMemberPracticeRequiresSignInInAllLanguages
    ;;
  *)
    printf '%s\n' 'Invalid manual Android smoke scope' >&2
    exit 2
    ;;
esac
export VQ_EFFECTIVE_SMOKE_SCOPE="$vq_smoke_scope"
export VQ_SMOKE_RUNNER_SELECTION="$vq_runner_selection"

vq_test_result=0
# AGP otherwise uninstalls the app and removes its screenshots before adb can
# pull them. The ephemeral CI emulator is terminated after evidence collection.
mobile/android/gradlew --no-daemon -p mobile/android :app:connectedDebugAndroidTest \
  -Pandroid.testInstrumentationRunnerArguments.class="$vq_runner_selection" \
  -Pandroid.injected.androidTest.leaveApksInstalledAfterRun=true \
  || vq_test_result=$?

mkdir -p android-emulator-screenshots
vq_evidence_result=0
adb pull /sdcard/Android/data/com.playviralquiz.mobile/files/. android-emulator-screenshots/ \
  || vq_evidence_result=$?
adb exec-out screencap -p > android-emulator-screenshots/final-device-state.png || true

# Keep a small, public-only diagnostic in the job log as well as the artifact.
# This smoke class has no authenticated account or purchase credentials.
vq_summary_result=0
python - <<'PY' || vq_summary_result=$?
import json
import os
from pathlib import Path
import xml.etree.ElementTree as ET

files = sorted(Path('mobile/android/app/build/outputs/androidTest-results').rglob('TEST-*.xml'))
suites = [ET.parse(path).getroot() for path in files]
summary = {'stage': 'android_smoke_junit', 'report_files': len(files),
           'scope': os.environ['VQ_EFFECTIVE_SMOKE_SCOPE'],
           'runner_filter': os.environ['VQ_SMOKE_RUNNER_SELECTION'],
           'source_commit': os.environ.get('GITHUB_SHA'),
           'tests': sum(int(root.get('tests', '0')) for root in suites),
           'failures': sum(int(root.get('failures', '0')) for root in suites),
           'errors': sum(int(root.get('errors', '0')) for root in suites),
           'skipped': sum(int(root.get('skipped', '0')) for root in suites)}
print(json.dumps(summary, ensure_ascii=False))
Path('android-emulator-screenshots/android-smoke-summary.json').write_text(
    json.dumps(summary, ensure_ascii=False, indent=2) + '\n')
for root in suites:
    for case in root.iter('testcase'):
        for problem in list(case.findall('failure')) + list(case.findall('error')):
            print(json.dumps({'stage': 'android_smoke_failure', 'test': case.get('name'),
                              'message': (problem.get('message') or problem.text or '')[:2400]}, ensure_ascii=False))
if summary['scope'] == 'all':
    cases = [case for root in suites for case in root.iter('testcase')]
    expected = {'compactTabsNavigateRealPagesAndPreserveLanguageWithoutSigningIn',
                'packagedHomepageRendersAllTenLanguagesWithoutOverflow',
                'optionalCommunityLinksStayLocalUntilPlayerChoosesAProfile',
                'guestReportsUseVisibleFieldsAndReturnAReceiptInAllTenLanguages',
                'publicSkillPathExampleWorksAndMemberPracticeRequiresSignInInAllLanguages'}
    smoke_class = 'com.playviralquiz.mobile.ViralQuizSmokeTest'
    reminder_class = 'com.playviralquiz.mobile.ViralQuizReminderTest'
    if (not cases or not expected.issubset({case.get('name') for case in cases if case.get('classname') == smoke_class})
            or not any(case.get('classname') == reminder_class for case in cases)
            or any(summary[key] for key in ('failures', 'errors', 'skipped'))
            or any(case.find(tag) is not None for case in cases for tag in ('failure', 'error', 'skipped'))):
        raise SystemExit('Complete Android smoke requires both classes, navigation coverage, and no failures or skips')
if summary['scope'] == 'skill-path':
    cases = [case for root in suites for case in root.iter('testcase')]
    expected = 'publicSkillPathExampleWorksAndMemberPracticeRequiresSignInInAllLanguages'
    if (summary['tests'] != 1 or len(cases) != 1
            or cases[0].get('classname') != 'com.playviralquiz.mobile.ViralQuizSmokeTest'
            or cases[0].get('name') != expected
            or any(summary[key] for key in ('failures', 'errors', 'skipped'))
            or any(cases[0].find(tag) is not None for tag in ('failure', 'error', 'skipped'))):
        raise SystemExit('Focused Android smoke must run exactly the selected Skill Paths method, with no failures or skips')
reflow = Path('android-emulator-screenshots/public-reflow-evidence.json')
if reflow.is_file():
    data = json.loads(reflow.read_text())
    cases = data.get('cases', [])
    print(json.dumps({'stage': 'android_public_reflow', 'case_count': len(cases),
                      'actualAndroidWebView': data.get('actualAndroidWebView'),
                      'cases': cases}, ensure_ascii=False))
PY

if [ "$vq_test_result" -ne 0 ]; then
  exit "$vq_test_result"
fi
if [ "$vq_summary_result" -ne 0 ]; then
  exit "$vq_summary_result"
fi
exit "$vq_evidence_result"
