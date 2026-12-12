#!/usr/bin/env bash
# Manual normal-account acceptance. Raw diagnostics and credential input are
# private temporary files; only the curator below produces uploadable evidence.
set -euo pipefail
umask 077
vq_private=$(mktemp -d "${RUNNER_TEMP:-/tmp}/vq-android-auth.XXXXXX")
cleanup() {
  unset VQ_QA_EMAIL VQ_QA_PASSWORD
  adb shell am force-stop com.playviralquiz.mobile >/dev/null 2>&1 || true
  adb shell pm clear com.playviralquiz.mobile >/dev/null 2>&1 || true
  rm -rf -- "$vq_private"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

python - <<'PY'
import os
email, password = os.environ.get('VQ_QA_EMAIL', ''), os.environ.get('VQ_QA_PASSWORD', '')
if not email or '@' not in email or len(email) > 254 or not password or len(password) > 1024 or '\n' in email or '\r' in email:
    raise SystemExit('VQ_QA_CREDENTIAL_PREFLIGHT_FAILED')
if os.environ.get('VQ_QA_REQUIRE_PREMIUM') not in ('true', 'false'):
    raise SystemExit('VQ_QA_MODE_PREFLIGHT_FAILED')
PY

adb install -r mobile/android/app/build/outputs/apk/debug/app-debug.apk >"$vq_private/install.log" 2>&1
adb shell pm clear com.playviralquiz.mobile >>"$vq_private/install.log" 2>&1
python - <<'PY'
import json, os, subprocess
payload = json.dumps({'email': os.environ['VQ_QA_EMAIL'], 'password': os.environ['VQ_QA_PASSWORD'],
                      'require_premium': os.environ['VQ_QA_REQUIRE_PREMIUM'] == 'true'}).encode()
# No credential in process arguments, shell source, shared storage or output.
command = "run-as com.playviralquiz.mobile sh -c 'umask 077; mkdir -p files; cat > files/qa-credentials.json'"
try:
    result = subprocess.run(['adb', 'shell', '-T', command], input=payload,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=20)
    if result.returncode != 0:
        raise RuntimeError()
except Exception:
    raise SystemExit('VQ_QA_PRIVATE_INPUT_FAILED') from None
PY
unset VQ_QA_EMAIL VQ_QA_PASSWORD

vq_test_result=0
run_phase() {
  local phase="$1" method="$2"
  mobile/android/gradlew --no-daemon -p mobile/android :app:connectedDebugAndroidTest \
    "-Pandroid.testInstrumentationRunnerArguments.class=com.playviralquiz.mobile.ViralQuizAuthenticatedTest#$method" \
    -Pandroid.injected.androidTest.leaveApksInstalledAfterRun=true \
    >"$vq_private/gradle-$phase.log" 2>&1 || vq_test_result=$?
  python - "$vq_private" "$phase" <<'PY'
from pathlib import Path
import shutil, sys
destination = Path(sys.argv[1]) / 'junit' / sys.argv[2]
destination.mkdir(parents=True)
source = Path('mobile/android/app/build/outputs/androidTest-results/connected')
for index, path in enumerate(sorted(source.glob('**/*.xml'))):
    shutil.copyfile(path, destination / (str(index) + '.xml'))
    # The next Gradle selection must produce its own result, never reuse this
    # phase's JUnit when a test is skipped or the process fails to start.
    path.unlink()
PY
}
run_phase login normalLoginFreeRoundAndMembershipRead
if [ "$vq_test_result" -eq 0 ]; then
  # No app-data clear or credential injection here. The second instrumentation
  # test also rejects a same-process checkpoint. Gradle reinstall uses -r.
  adb shell am force-stop com.playviralquiz.mobile >"$vq_private/force-stop.log" 2>&1
  run_phase cold-start coldStartAndRestoreRead
fi
mkdir -p "$vq_private/evidence"
adb pull /sdcard/Android/data/com.playviralquiz.mobile/files/auth-evidence/. "$vq_private/evidence/" \
  >"$vq_private/pull.log" 2>&1 || true

python - "$vq_private" "$vq_test_result" <<'PY'
import json, os, re, shutil, sys
from pathlib import Path
import xml.etree.ElementTree as ET

private, gradle_exit = Path(sys.argv[1]), int(sys.argv[2])
out = Path('android-authenticated-evidence')
out.mkdir(exist_ok=True)
# This directory is owned by this one fresh job. Never retain a stale result.
for item in out.iterdir():
    if item.is_file():
        item.unlink()
expected_class = 'com.playviralquiz.mobile.ViralQuizAuthenticatedTest'
expected_test = 'normalAccountAcceptanceAcrossColdStart'
phases = {'login': 'normalLoginFreeRoundAndMembershipRead', 'cold-start': 'coldStartAndRestoreRead'}
tags = set(re.findall(r'"(VQ_QA_[A-Z0-9_]+)"', Path('mobile/native/android/ViralQuizAuthenticatedTest.java').read_text()))
failure, duration = None, 0.0
for phase, method in phases.items():
    cases = []
    for source in (private / 'junit' / phase).glob('*.xml'):
        try:
            cases.extend(ET.parse(source).getroot().iter('testcase'))
        except (ET.ParseError, OSError):
            failure = 'VQ_QA_JUNIT_INVALID'
    if failure:
        break
    if len(cases) != 1:
        failure = 'VQ_QA_JUNIT_MISSING' if not cases else 'VQ_QA_JUNIT_AMBIGUOUS'
        break
    case = cases[0]
    if case.get('classname') != expected_class or case.get('name') != method:
        failure = 'VQ_QA_JUNIT_UNEXPECTED_PHASE'
        break
    elapsed = case.get('time', '0')
    duration += float(elapsed) if re.fullmatch(r'[0-9]{1,5}(?:\.[0-9]{1,6})?', elapsed) else 0
    problems = list(case.findall('failure')) + list(case.findall('error'))
    if problems:
        # Android JUnit may put an assertion in element text, without a message
        # attribute. Prefer message attributes, then inspect private text only
        # for complete source-defined tags. Never copy the surrounding content.
        values = [problem.get('message', '') for problem in problems]
        values.extend(''.join(problem.itertext()) for problem in problems)
        found = (tag for value in values for tag in
                 re.findall(r'(?<![A-Za-z0-9_])VQ_QA_[A-Z0-9_]+(?![A-Za-z0-9_])', value))
        failure = next((tag for tag in found if tag in tags), 'VQ_QA_TEST_FAILED')
    elif case.find('skipped') is not None:
        failure = 'VQ_QA_TEST_SKIPPED'
    if failure:
        break
if failure is None and gradle_exit != 0:
    failure = 'VQ_QA_GRADLE_FAILED'
seconds = str(duration)

require_premium = os.environ['VQ_QA_REQUIRE_PREMIUM'] == 'true'
membership = 'real_premium_read' if require_premium else 'real_entitlement_denial'
names = ['free-question-en.png', 'free-feedback-en.png', 'free-result-en.png',
         'premium-question-en.png' if require_premium else 'member-paywall-en.png']
receipt = None
if failure is None:
    try:
        receipt = json.loads((private / 'evidence/result.json').read_text())
        expected = {'normal_password_login', 'ordinary_account_verified', 'free_questions_completed', 'free_score', 'membership_check', 'normal_ui_signed_out', 'locale',
                    'cold_start', 'account_controls', 'manual_restore'}
        if require_premium:
            expected.add('training')
        valid = (set(receipt) == expected and receipt['normal_password_login'] is True and
                 receipt['ordinary_account_verified'] is True and
                 type(receipt['free_questions_completed']) is int and receipt['free_questions_completed'] == 5 and
                 type(receipt['free_score']) is int and 0 <= receipt['free_score'] <= 5 and
                 receipt['membership_check'] == membership and receipt['normal_ui_signed_out'] is True and receipt['locale'] == 'en')
        sections = {
            'cold_start': {'different_process': True, 'stored_session_restored': True, 'same_ordinary_account_verified': True,
                           'membership_presentation_verified': True},
            'account_controls': {'profile_matches_server': True, 'teen_marketing_disabled': True, 'unknown_marketing_disabled': True,
                                 'adult_not_auto_subscribed': True, 'unsaved_profile_unchanged': True, 'age_or_marketing_writes': 0,
                                 'training_clear_confirmation_cancelled': True, 'training_reset_requests': 0},
            'manual_restore': {'control_completed': True, 'post_control_server_read': True, 'presentation_matches_server': True,
                               'play_receipt_restoration': 'not_tested'},
        }
        for name, values in sections.items():
            actual = receipt.get(name)
            valid = (valid and type(actual) is dict and set(actual) == set(values) and
                     all(type(actual[key]) is type(value) and actual[key] == value for key, value in values.items()))
        if require_premium:
            training = receipt.get('training')
            counts = {'guided_rounds_completed': 2, 'ongoing_rounds_completed': 2, 'questions_answered': 20,
                      'hints_verified': 4, 'resumes_verified': 4, 'saved_results_verified': 4}
            valid = (valid and type(training) is dict and set(training) == set(counts) | {'locales'} and
                     training['locales'] == ['en', 'zh-CN'] and
                     all(type(training[key]) is int and training[key] == value for key, value in counts.items()))
        if not valid:
            raise ValueError()
        for name in names:
            if (private / 'evidence' / name).read_bytes()[:8] != b'\x89PNG\r\n\x1a\n':
                raise ValueError()
    except Exception:
        failure = 'VQ_QA_EVIDENCE_INVALID'

suite = ET.Element('testsuite', {'name': expected_class, 'tests': '1', 'failures': '1' if failure else '0',
                               'errors': '0', 'skipped': '0', 'time': seconds})
case = ET.SubElement(suite, 'testcase', {'classname': expected_class, 'name': expected_test, 'time': seconds})
if failure:
    ET.SubElement(case, 'failure', {'message': failure}).text = failure
ET.ElementTree(suite).write(out / 'junit.xml', encoding='utf-8', xml_declaration=True)
sha = os.environ.get('GITHUB_SHA', '')
report = {'source_commit': sha if re.fullmatch('[0-9a-f]{40}', sha) else 'local',
          'require_premium': require_premium, 'passed': failure is None, 'failure_code': failure,
          'play_install_tested': False, 'play_purchase_tested': False, 'play_purchase_restore_tested': False,
          'live_age_declaration_saved': False, 'live_training_records_cleared': False,
          'live_account_deletion_fulfilled': False}
if failure is None:
    # Only a completed, signed-out acceptance test may publish game images.
    report.update(receipt)
    for name in names:
        shutil.copyfile(private / 'evidence' / name, out / name)
    report['screenshots'] = names
(out / 'acceptance.json').write_text(json.dumps(report, indent=2) + '\n')
print('Authenticated acceptance passed.' if failure is None else 'Authenticated acceptance failed: ' + failure)
raise SystemExit(0 if failure is None else 1)
PY

