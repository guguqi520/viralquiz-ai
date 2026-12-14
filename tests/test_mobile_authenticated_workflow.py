"""Execute the workflow's first credential guard with fake, isolated secrets."""
import os
from pathlib import Path
import re
import subprocess
import tempfile
import textwrap
import unittest


ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = (ROOT / ".github/workflows/android-authenticated-acceptance.yml").read_text()
STEPS = re.findall(r"(?ms)^      - (?:name|uses):.*?(?=^      - |\Z)", WORKFLOW)
PREFLIGHT = STEPS[0]
EMULATOR = next(step for step in STEPS if "uses: reactivecircus/android-emulator-runner@" in step)
ORDINARY = {"VQ_QA_EMAIL": "ordinary-fixture@example.invalid", "VQ_QA_PASSWORD": "ordinary-private-canary"}
MEMBER = {"VQ_AD_MEMBER_QA_EMAIL": "member-fixture@example.invalid", "VQ_AD_MEMBER_QA_PASSWORD": "member-private-canary"}


def selected_environment(step, member, secrets):
    """Accept only name-selection expressions, never secret-value fallbacks."""
    environment = {"VQ_QA_AD_PRIVACY": str(member).lower()}
    for suffix in ("EMAIL", "PASSWORD"):
        expression = re.search(r"(?m)^          VQ_QA_" + suffix + r": (.+)$", step).group(1)
        selection = re.fullmatch(r"\$\{\{ secrets\[inputs\.ad_privacy && '([A-Z_]+)' \|\| '([A-Z_]+)'\] \}\}", expression)
        if selection is None or selection.groups() != ("VQ_AD_MEMBER_QA_" + suffix, "VQ_QA_" + suffix):
            raise AssertionError("Credentials must select a fixed secret name before reading the value")
        environment["VQ_QA_" + suffix] = secrets.get(selection.group(1 if member else 2), "")
    return environment


class AndroidAuthenticatedWorkflowTests(unittest.TestCase):
    def run_guard(self, member, secrets):
        script = textwrap.dedent(PREFLIGHT.split("        run: |\n", 1)[1])
        environment = {"PATH": os.environ["PATH"], **selected_environment(PREFLIGHT, member, secrets)}
        with tempfile.TemporaryDirectory(prefix="vq-credential-guard-") as directory:
            result = subprocess.run(["bash", "-e", "-o", "pipefail", "-c", script],
                                    cwd=directory, env=environment, capture_output=True, text=True, timeout=10)
            self.assertEqual(list(Path(directory).iterdir()), [], "The guard must not build or persist credentials")
        for private in (*ORDINARY.values(), *MEMBER.values()):
            self.assertNotIn(private, result.stdout + result.stderr)
        return result

    def test_preflight_and_device_select_identical_independent_secret_names(self):
        secrets = {**ORDINARY, **MEMBER}
        for member, expected in ((False, ORDINARY), (True, MEMBER)):
            chosen = selected_environment(PREFLIGHT, member, secrets)
            self.assertEqual(chosen, selected_environment(EMULATOR, member, secrets))
            self.assertEqual(chosen["VQ_QA_EMAIL"], expected["VQ_AD_MEMBER_QA_EMAIL" if member else "VQ_QA_EMAIL"])
            self.assertEqual(chosen["VQ_QA_PASSWORD"], expected["VQ_AD_MEMBER_QA_PASSWORD" if member else "VQ_QA_PASSWORD"])

    def test_missing_member_credentials_fail_even_when_ordinary_pair_exists(self):
        for available in ({}, {"VQ_AD_MEMBER_QA_EMAIL": MEMBER["VQ_AD_MEMBER_QA_EMAIL"]},
                          {"VQ_AD_MEMBER_QA_PASSWORD": MEMBER["VQ_AD_MEMBER_QA_PASSWORD"]}):
            with self.subTest(available=tuple(available)):
                result = self.run_guard(True, {**ORDINARY, **available})
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("VQ_AD_MEMBER_QA_EMAIL / VQ_AD_MEMBER_QA_PASSWORD", result.stderr)
                self.assertIn("No credential fallback, checkout, build or login was attempted", result.stderr)

    def test_each_lane_succeeds_with_only_its_own_pair(self):
        for member, available in ((True, MEMBER), (False, ORDINARY)):
            result = self.run_guard(member, available)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout + result.stderr, "")
        result = self.run_guard(False, MEMBER)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("VQ_QA_EMAIL / VQ_QA_PASSWORD", result.stderr)

    def test_invalid_selected_member_email_does_not_use_valid_ordinary_pair(self):
        for invalid in ("", "invalid-member-address", "bad\nmember@example.invalid"):
            result = self.run_guard(True, {**ORDINARY, **MEMBER, "VQ_AD_MEMBER_QA_EMAIL": invalid})
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("VQ_AD_MEMBER_QA_EMAIL / VQ_AD_MEMBER_QA_PASSWORD", result.stderr)
            if invalid:
                self.assertNotIn(invalid, result.stdout + result.stderr)

    def test_guard_remains_first_and_main_environment_gate_is_unchanged(self):
        self.assertIn("before checkout or build", PREFLIGHT)
        self.assertTrue(STEPS[1].startswith("      - uses: actions/checkout@"))
        self.assertIn("    if: github.ref == 'refs/heads/main'\n    environment: android-qa\n", WORKFLOW)
        self.assertIn("  workflow_dispatch:\n", WORKFLOW)
        self.assertNotRegex(WORKFLOW, r"(?m)^  (pull_request|pull_request_target|push):")
        self.assertIn("ignored by member ad privacy", WORKFLOW)
        self.assertIn("fresh production ad-free rights", WORKFLOW)


if __name__ == "__main__":
    unittest.main()
