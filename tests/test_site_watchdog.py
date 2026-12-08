"""Offline coverage for the 10-minute read-only public watchdog."""
import hashlib
import json
import unittest
from urllib.error import HTTPError
from datetime import date
import site_watchdog as monitor

class SiteWatchdogTests(unittest.TestCase):
    def setUp(self):
        self.bytes = {}
        for name in monitor.FILES:
            if name == "daily-status.json":
                content = {"schema_version": 1, "status": "published",
                    "publication_id": "batch-test", "date": "2026-12-08",
                    "counts": {"general": 1, "adult": 1},
                    "bank_counts": {"general": 1, "adult": 1},
                    "adult_ids": ["adult-synthetic-1"]}
            elif name == "daily-questions.json":
                content = {"schema_version": 1, "publication_id": "batch-test",
                    "date": "2026-12-08", "general": [[1]],
                    "adult_ids": ["adult-synthetic-1"]}
            elif name == "ai-questions.json":
                content = {"questions": [[1]]}
            elif name == "adult-questions.json":
                content = {"questions": [{"id": "adult-synthetic-1"}]}
            else:
                content = {"asset": name}
            self.bytes[name] = json.dumps(content).encode()
        self.update_manifest()

    def update_manifest(self):
        self.bytes["deployment.json"] = json.dumps({
            "commit": "a" * 40,
            "files": {name: {"sha256": hashlib.sha256(raw).hexdigest()}
                      for name, raw in self.bytes.items()
                      if name != "deployment.json"},
        }).encode()

    def check(self):
        return monitor.audit(lambda key: self.bytes[key], date(2026, 12, 8))

    def test_old_adult_urls_must_be_404_or_410(self):
        requested = []
        def gone(req, timeout):
            requested.append(req)
            raise HTTPError(req.full_url, 404, "Not found", {}, None)
        self.assertEqual(monitor.probe_private_assets(gone),
                         len(monitor.PRIVATE_18_ASSETS))
        self.assertTrue(all(req.get_method() == "HEAD" for req in requested))
        self.assertEqual(len(requested), len(monitor.PRIVATE_18_ASSETS))

    def test_accessible_old_adult_asset_fails_deployment_health(self):
        class OpenAsset:
            status = 200
            def __enter__(self): return self
            def __exit__(self, *args): return False
        def accessible(req, timeout):
            return OpenAsset()
        with self.assertRaisesRegex(ValueError, "still accessible"):
            monitor.probe_private_assets(accessible)

    def test_private_asset_403_is_not_assumed_removed(self):
        def forbidden(req, timeout):
            raise HTTPError(req.full_url, 403, "Forbidden", {}, None)
        with self.assertRaisesRegex(ValueError, "not verified"):
            monitor.probe_private_assets(forbidden)

    def test_deployment_manifest_must_not_contain_private_asset(self):
        manifest = json.loads(self.bytes["deployment.json"])
        manifest["files"]["adult.js"] = {"sha256": "0"*64}
        self.bytes["deployment.json"] = json.dumps(manifest).encode()
        with self.assertRaisesRegex(ValueError, "Retired adult files"):
            self.check()

    def test_private_adult_bank_never_requested_from_public_site(self):
        self.assertNotIn("adult-questions.json", monitor.FILES)
        self.assertNotIn("adult-bank.js", monitor.FILES)
        with self.assertRaisesRegex(ValueError, "Unexpected public asset"):
            monitor.download("adult-questions.json")

    def test_healthy_files_and_daily_batch(self):
        result = self.check()
        self.assertEqual(result["verified_file_count"], len(monitor.FILES))
        self.assertFalse(result["stale_daily_warning"])
        self.assertFalse(result["recovery_window_passed"])

    def test_mismatched_asset_hash_denied(self):
        self.bytes["questions.js"] = b"changed"
        with self.assertRaisesRegex(ValueError, "hash"):
            self.check()

    def test_mixed_daily_batch_denied_even_with_matching_hash(self):
        daily = json.loads(self.bytes["daily-questions.json"])
        daily["publication_id"] = "unrelated"
        self.bytes["daily-questions.json"] = json.dumps(daily).encode()
        self.update_manifest()
        with self.assertRaisesRegex(ValueError, "Mixed"):
            self.check()

    def test_adult_ids_mismatch_denied(self):
        daily = json.loads(self.bytes["daily-questions.json"])
        daily["adult_ids"] = ["other-adult-id"]
        self.bytes["daily-questions.json"] = json.dumps(daily).encode()
        self.update_manifest()
        with self.assertRaisesRegex(ValueError, "mismatched"):
            self.check()

    def test_daily_general_missing_from_public_bank(self):
        self.bytes["ai-questions.json"] = json.dumps({"questions": [[2]]}).encode()
        self.update_manifest()
        with self.assertRaisesRegex(ValueError, "missing from public bank"):
            self.check()

    def test_private_adult_ids_remain_metadata_only(self):
        self.assertNotIn("adult-questions.json", self.bytes)
        # Historical daily IDs can be validated against status metadata
        # without loading the adult question content.
        self.assertEqual(self.check()["verified_file_count"], len(monitor.FILES))

    def test_public_bank_count_mismatch(self):
        self.bytes["ai-questions.json"] = json.dumps({"questions": [[1], [2]]}).encode()
        self.update_manifest()
        with self.assertRaisesRegex(ValueError, "bank counts"):
            self.check()

    def test_duplicate_private_reference_ids_denied(self):
        daily = json.loads(self.bytes["daily-questions.json"])
        status = json.loads(self.bytes["daily-status.json"])
        daily["adult_ids"] = status["adult_ids"] = ["adult-synthetic-1"] * 2
        status["counts"]["adult"] = 2
        self.bytes["daily-questions.json"] = json.dumps(daily).encode()
        self.bytes["daily-status.json"] = json.dumps(status).encode()
        self.update_manifest()
        with self.assertRaisesRegex(ValueError, "mismatched"):
            self.check()

    def test_stale_batch_warns_without_failing(self):
        result = monitor.audit(lambda key: self.bytes[key], date(2026, 12, 11))
        self.assertTrue(result["stale_daily_warning"])

    def test_recovery_cutoff_warns_only_after_11_perth(self):
        before = monitor.audit(lambda key: self.bytes[key],
                               date(2026, 12, 9), local_hour=10)
        after = monitor.audit(lambda key: self.bytes[key],
                              date(2026, 12, 9), local_hour=11)
        self.assertFalse(before["stale_daily_warning"])
        self.assertTrue(after["stale_daily_warning"])
        self.assertTrue(after["recovery_window_passed"])

    def test_daily_schedule_startup_failure_reported_without_paid_retry(self):
        runs = [
            {"name": "Publish daily AI questions", "event": "schedule",
             "created_at": "2026-12-08T01:41:43Z",
             "conclusion": "startup_failure"},
            {"name": "Deploy and verify website", "event": "push",
             "created_at": "2026-12-08T02:00:00Z", "conclusion": "success"},
        ]
        result = monitor.daily_workflow_health(runs, date(2026, 12, 8), 11)
        self.assertEqual(result["scheduled_runs_today"], 1)
        self.assertEqual(result["startup_failures_today"], 1)
        self.assertTrue(result["no_success_after_recovery"])
        self.assertFalse(result["scheduled_success_today"])

    def test_recovery_success_clears_missing_schedule_warning(self):
        runs = [
            {"name": "Publish daily AI questions", "event": "schedule",
             "created_at": "2026-12-08T02:17:00Z",
             "conclusion": "success"},
            {"name": "Publish daily AI questions", "event": "schedule",
             "created_at": "2026-12-07T02:17:00Z",
             "conclusion": "startup_failure"},
        ]
        result = monitor.daily_workflow_health(runs, date(2026, 12, 8), 12)
        self.assertEqual(result["scheduled_runs_today"], 1)
        self.assertTrue(result["scheduled_success_today"])
        self.assertFalse(result["no_success_after_recovery"])

    def test_no_daily_schedule_before_11_is_not_labeled_missing(self):
        empty = monitor.daily_workflow_health([], date(2026, 12, 8), 10)
        self.assertEqual(empty["scheduled_runs_today"], 0)
        self.assertFalse(empty["no_success_after_recovery"])

    def test_future_perth_date_denied(self):
        with self.assertRaisesRegex(ValueError, "future"):
            monitor.audit(lambda key: self.bytes[key], date(2026, 12, 7))

if __name__ == "__main__":
    unittest.main()
