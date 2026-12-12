"""Exercise phase ordering/cleanup with stub adb and Gradle; no device or account."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

from test_mobile_authenticated_evidence import ROOT, receipt


CANARY = "fixture-password-must-stay-private"
STUB = '''#!/usr/bin/env python3
import json, os, pathlib, sys
root=pathlib.Path(os.environ['VQ_TEST_ROOT'])
arguments=sys.argv[1:]
tool=pathlib.Path(sys.argv[0]).name
with (root/'trace.jsonl').open('a') as output:
    output.write(json.dumps({'tool':tool,'args':arguments})+'\\n')
if tool=='adb':
    if arguments[:2]==['shell','-T']:
        data=json.load(sys.stdin)
        if set(data)!={'email','password','require_premium'}:
            raise SystemExit(1)
    if arguments and arguments[0]=='pull':
        output=pathlib.Path(arguments[-1]);output.mkdir(parents=True,exist_ok=True)
        (output/'result.json').write_text((root/'receipt.json').read_text())
        for name in ['free-question-en.png','free-feedback-en.png','free-result-en.png','member-paywall-en.png']:
            (output/name).write_bytes(b'\\x89PNG\\r\\n\\x1a\\nfixture')
else:
    method=next(a.split('#',1)[1] for a in arguments if a.startswith('-Pandroid.testInstrumentationRunnerArguments.class='))
    fail=os.environ.get('VQ_TEST_FAIL_LOGIN')=='true' and method=='normalLoginFreeRoundAndMembershipRead'
    output=root/'mobile/android/app/build/outputs/androidTest-results/connected'
    output.mkdir(parents=True,exist_ok=True)
    failure='<failure>'+os.environ['VQ_TEST_CANARY']+' VQ_QA_LOGIN</failure>' if fail else ''
    (output/'result.xml').write_text('<testsuite><testcase classname="com.playviralquiz.mobile.ViralQuizAuthenticatedTest" name="'+method+'" time="1">'+failure+'</testcase></testsuite>')
    print(os.environ['VQ_TEST_CANARY'])
    raise SystemExit(1 if fail else 0)
'''


class AndroidAuthenticatedRunnerTests(unittest.TestCase):
    def execute(self, fail_login=False):
        with tempfile.TemporaryDirectory(prefix="vq-auth-runner-") as directory:
            root = Path(directory)
            java = root / "mobile/native/android/ViralQuizAuthenticatedTest.java"
            java.parent.mkdir(parents=True)
            shutil.copyfile(ROOT / "mobile/native/android/ViralQuizAuthenticatedTest.java", java)
            tools = root / "bin"
            tools.mkdir()
            (root / "mobile/android").mkdir()
            temporary = root / "temporary"
            temporary.mkdir()
            for path in (tools / "adb", root / "mobile/android/gradlew"):
                path.write_text(STUB)
                path.chmod(0o700)
            (root / "receipt.json").write_text(json.dumps(receipt(False)))
            environment = dict(os.environ, PATH=str(tools) + os.pathsep + os.environ["PATH"],
                               RUNNER_TEMP=str(temporary), VQ_TEST_ROOT=str(root), VQ_TEST_CANARY=CANARY,
                               VQ_TEST_FAIL_LOGIN=str(fail_login).lower(), VQ_QA_EMAIL="qa@example.invalid",
                               VQ_QA_PASSWORD=CANARY, VQ_QA_REQUIRE_PREMIUM="false", GITHUB_SHA="a" * 40)
            result = subprocess.run(["bash", str(ROOT / "mobile/run_android_authenticated.sh")],
                                    cwd=root, env=environment, capture_output=True, text=True, timeout=15)
            trace = [json.loads(line) for line in (root / "trace.jsonl").read_text().splitlines()]
            files = {p.name: p.read_bytes() for p in (root / "android-authenticated-evidence").iterdir()}
            self.assertNotIn(CANARY, result.stdout + result.stderr)
            self.assertNotIn(CANARY.encode(), b"".join(files.values()))
            self.assertNotIn(CANARY, json.dumps(trace), "Credential must enter adb by stdin, never argv")
            self.assertEqual(list(temporary.iterdir()), [], "Exit removes private credentials and raw logs")
            return result, trace, json.loads(files["acceptance.json"]), files

    def test_restart_between_selected_phases_preserves_app_data_until_final_cleanup(self):
        result, trace, report, _ = self.execute()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(report["passed"])
        phases = [i for i, event in enumerate(trace) if event["tool"] == "gradlew"]
        self.assertEqual(len(phases), 2)
        self.assertTrue(any(a.endswith("#normalLoginFreeRoundAndMembershipRead") for a in trace[phases[0]]["args"]))
        self.assertTrue(any(a.endswith("#coldStartAndRestoreRead") for a in trace[phases[1]]["args"]))
        for index in phases:
            self.assertIn("-Pandroid.injected.androidTest.leaveApksInstalledAfterRun=true", trace[index]["args"])
        between = trace[phases[0] + 1:phases[1]]
        self.assertEqual(between, [{"tool": "adb", "args": ["shell", "am", "force-stop", "com.playviralquiz.mobile"]}])
        clears = [i for i, event in enumerate(trace) if event["args"][:3] == ["shell", "pm", "clear"]]
        self.assertEqual(len(clears), 2)
        self.assertLess(clears[0], phases[0])
        self.assertGreater(clears[1], phases[1])

    def test_failed_first_phase_skips_restart_phase_and_still_cleans_private_state(self):
        result, trace, report, files = self.execute(fail_login=True)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(sum(event["tool"] == "gradlew" for event in trace), 1)
        self.assertFalse(report["passed"])
        self.assertEqual(report["failure_code"], "VQ_QA_LOGIN")
        self.assertEqual(set(files), {"acceptance.json", "junit.xml"})
        self.assertEqual(trace[-1]["args"], ["shell", "pm", "clear", "com.playviralquiz.mobile"])


if __name__ == "__main__":
    unittest.main()
