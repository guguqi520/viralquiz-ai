"""Offline rendering validation. No Cloud request or SQL execution."""
import importlib.util
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("test_window", ROOT / "tools/google_play_test_window.py")
window = importlib.util.module_from_spec(spec)
spec.loader.exec_module(window)
RUN = "22222222-2222-4222-8222-222222222222"


class TestWindowRendering(unittest.TestCase):
    def test_rendered_operation_has_exact_window_and_no_remaining_placeholders(self):
        sql = window.render("open", state_sha256="a" * 64, build_sha256="b" * 64,
                            approval_sha256="c" * 64, run_id=RUN)
        self.assertIn("interval '90 minutes'", sql)
        self.assertNotIn("__RUN_ID__", sql)
        self.assertIn("test_window_preflight_changed", sql)

    def test_untrusted_inputs_cannot_become_sql(self):
        base = dict(state_sha256="a" * 64, build_sha256="b" * 64,
                    approval_sha256="c" * 64, run_id=RUN)
        for key in base:
            for value in (None, "", "'; SELECT 1; --", "F" * 64):
                with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                    window.render("open", **{**base, key:value})

    def test_missing_artifact_or_approval_is_never_defaulted(self):
        with self.assertRaises(ValueError):
            window.render("open", run_id=RUN)

    def test_default_and_snapshot_are_plain_reads(self):
        for action in ("preflight", "snapshot"):
            sql = window.render(action)
            for statement in ("UPDATE ", "INSERT ", "DELETE ", "BEGIN;"):
                self.assertNotIn(statement, sql)

    def test_close_is_bound_to_a_specific_run(self):
        sql = window.render("close", run_id=RUN)
        self.assertIn("test_window_run_changed", sql)
        self.assertIn(RUN, sql)
        with self.assertRaises(ValueError):
            window.render("close")


if __name__ == "__main__":
    unittest.main()
