#!/usr/bin/env bash
# Run from the repository root while the emulator is alive. Preserve Gradle's
# failure status, but always collect the real device evidence before shutdown.
set -uo pipefail

vq_test_result=0
# AGP otherwise uninstalls the app and removes its screenshots before adb can
# pull them. The ephemeral CI emulator is terminated after evidence collection.
mobile/android/gradlew --no-daemon -p mobile/android :app:connectedDebugAndroidTest \
  -Pandroid.testInstrumentationRunnerArguments.class=com.playviralquiz.mobile.ViralQuizSmokeTest,com.playviralquiz.mobile.ViralQuizReminderTest \
  -Pandroid.injected.androidTest.leaveApksInstalledAfterRun=true \
  || vq_test_result=$?

mkdir -p android-emulator-screenshots
vq_evidence_result=0
adb pull /sdcard/Android/data/com.playviralquiz.mobile/files/. android-emulator-screenshots/ \
  || vq_evidence_result=$?
adb exec-out screencap -p > android-emulator-screenshots/final-device-state.png || true

# Keep a small, public-only diagnostic in the job log as well as the artifact.
# This smoke class has no authenticated account or purchase credentials.
python - <<'PY'
import json
from pathlib import Path
import xml.etree.ElementTree as ET

files = sorted(Path('mobile/android/app/build/outputs/androidTest-results').rglob('TEST-*.xml'))
suites = [ET.parse(path).getroot() for path in files]
summary = {'stage': 'android_smoke_junit', 'report_files': len(files),
           'tests': sum(int(root.get('tests', '0')) for root in suites),
           'failures': sum(int(root.get('failures', '0')) for root in suites),
           'errors': sum(int(root.get('errors', '0')) for root in suites),
           'skipped': sum(int(root.get('skipped', '0')) for root in suites)}
print(json.dumps(summary, ensure_ascii=False))
for root in suites:
    for case in root.iter('testcase'):
        for problem in list(case.findall('failure')) + list(case.findall('error')):
            print(json.dumps({'stage': 'android_smoke_failure', 'test': case.get('name'),
                              'message': (problem.get('message') or problem.text or '')[:2400]}, ensure_ascii=False))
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
exit "$vq_evidence_result"
