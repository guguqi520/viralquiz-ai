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
    vq_runner_selection=(com.playviralquiz.mobile.ViralQuizSmokeTest com.playviralquiz.mobile.ViralQuizReminderTest)
    ;;
  skill-path)
    vq_runner_selection=(com.playviralquiz.mobile.ViralQuizSmokeTest#publicSkillPathExampleWorksAndMemberPracticeRequiresSignInInAllLanguages)
    ;;
  *)
    printf '%s\n' 'Invalid manual Android smoke scope' >&2
    exit 2
    ;;
esac
export VQ_EFFECTIVE_SMOKE_SCOPE="$vq_smoke_scope"
export VQ_SMOKE_RUNNER_SELECTION="${vq_runner_selection[*]}"

vq_test_result=0
# Some AGP versions report only the first of two comma-separated test
# classes. Pass each selection separately, saving its XML before the next
# Gradle invocation replaces the report. Never retry a failed class here.
mkdir -p android-emulator-screenshots || exit 1
export VQ_SMOKE_JUNIT_DIR
VQ_SMOKE_JUNIT_DIR=$(mktemp -d android-emulator-screenshots/junit.XXXXXXXX) || exit 1
for selection in "${vq_runner_selection[@]}"; do
  phase_result=0
  mobile/android/gradlew --no-daemon -p mobile/android :app:connectedDebugAndroidTest \
    -Pandroid.testInstrumentationRunnerArguments.class="$selection" \
    -Pandroid.injected.androidTest.leaveApksInstalledAfterRun=true \
    || phase_result=$?
  if [ "$vq_test_result" -eq 0 ]; then vq_test_result=$phase_result; fi
  python - "$selection" <<'PY_SAVE' || exit 1
from pathlib import Path
import os, sys
source = Path('mobile/android/app/build/outputs/androidTest-results')
dest = Path(os.environ['VQ_SMOKE_JUNIT_DIR']) / sys.argv[1].split('#')[0]
dest.mkdir()
for index, file in enumerate(sorted(source.rglob('TEST-*.xml'))):
    file.replace(dest / f'TEST-{index}.xml')
PY_SAVE
done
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

files = sorted(Path(os.environ['VQ_SMOKE_JUNIT_DIR']).rglob('TEST-*.xml'))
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
    import re
    expected = set()
    for name, minimum in [('ViralQuizSmokeTest', 19), ('ViralQuizReminderTest', 4)]:
        source = Path(f'mobile/native/android/{name}.java').read_text()
        methods = set(re.findall(r'(?m)^\s*@Test\s+public\s+void\s+(\w+)\s*\(', source))
        if len(methods) < minimum:
            raise SystemExit(f'Android coverage inventory incomplete: {name}')
        expected.update(('com.playviralquiz.mobile.' + name, method) for method in methods)
    cases = [case for root in suites for case in root.iter('testcase')]
    observed = {(case.get('classname'), case.get('name')) for case in cases}
    if (observed != expected or len(cases) != len(expected) or summary['tests'] != len(expected)
            or any(summary[key] for key in ('failures', 'errors', 'skipped'))
            or any(case.find(tag) is not None for case in cases for tag in ('failure', 'error', 'skipped'))
            or any(case.get('classname') != path.parent.name for path, root in zip(files, suites)
                   for case in root.iter('testcase'))):
        raise SystemExit(f'Android smoke failed, skipped, duplicated or misreported tests. Missing: {sorted(expected - observed)}')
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
