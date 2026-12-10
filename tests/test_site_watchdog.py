"""Offline tests for the published schema-v2 site watchdog."""
import hashlib
import json
import unittest
from datetime import date
from pathlib import Path
from urllib.error import HTTPError

import site_watchdog as monitor


def question(i):
    return [
        "Test question " + str(i) + "?",
        "测试问题 " + str(i) + "？",
        ["Answer A|答案甲", "Answer B|答案乙",
         "Answer C|答案丙", "Answer D|答案丁"],
        i % 4,
    ]


class SiteWatchdogTests(unittest.TestCase):
    def setUp(self):
        self.rows = [question(i) for i in range(5)]
        self.bank = self.rows + [question(6)]
        self.publication_id = "schema2-batch"
        ids = [
            hashlib.sha256((self.publication_id + ":" + str(i)).encode()).hexdigest()[:24]
            for i in range(5)
        ]
        self.bytes = {}
        for name in monitor.FILES:
            if name == "daily-status.json":
                content = {
                    "schema_version": 2, "status": "published",
                    "timezone": "Australia/Perth", "date": "2026-12-08",
                    "published_at": "2026-12-08T01:00:00+00:00",
                    "publication_id": self.publication_id,
                    "counts": {"general": 5}, "bank_counts": {"general": 6},
                    "general_ids": ids,
                }
            elif name == "daily-questions.json":
                content = {
                    "schema_version": 2, "date": "2026-12-08",
                    "publication_id": self.publication_id, "general": self.rows,
                }
            elif name == "ai-questions.json":
                content = {"source": "openai", "questions": self.bank}
            else:
                content = {"asset": name}
            self.bytes[name] = json.dumps(content).encode()
        self.update_manifest()

    def update_manifest(self):
        self.bytes["deployment.json"] = json.dumps({
            "commit": "a" * 40,
            "files": {
                name: {"sha256": hashlib.sha256(raw).hexdigest()}
                for name, raw in self.bytes.items()
                if name != "deployment.json"
            },
        }).encode()

    def put(self, path, data):
        self.bytes[path] = json.dumps(data).encode()
        self.update_manifest()

    def check(self, on=date(2026, 12, 8), hour=10):
        return monitor.audit(lambda name: self.bytes[name], on, hour)

    def test_schema_v2_daily_batch_and_hashes_valid(self):
        result = self.check()
        self.assertEqual(result["verified_file_count"], len(monitor.FILES))
        self.assertEqual(result["daily_status"], "published")
        self.assertFalse(result["stale_daily_warning"])

    def test_current_verified_procedural_round_needs_no_location_metadata(self):
        root=Path(__file__).resolve().parents[1]
        for name in ("daily-status.json","daily-questions.json","ai-questions.json"):
            self.bytes[name]=(root/name).read_bytes()
        status=json.loads(self.bytes["daily-status.json"])
        self.assertNotIn("timezone",status)
        self.assertEqual(status["generation"]["external_api_calls"],0)
        self.update_manifest()
        result=self.check(date.fromisoformat(status["date"]))
        self.assertFalse(result["stale_daily_warning"])

    def test_unknown_public_bank_provenance_rejected(self):
        bank=json.loads(self.bytes["ai-questions.json"])
        bank["source"]="unverified-network-input"
        self.put("ai-questions.json",bank)
        with self.assertRaisesRegex(ValueError,"Invalid public general bank"):
            self.check()

    def test_mixed_schema_rejected(self):
        status = json.loads(self.bytes["daily-status.json"])
        status["schema_version"] = 1
        self.put("daily-status.json", status)
        with self.assertRaisesRegex(ValueError, "Mixed"):
            self.check()

    def test_mismatched_publication_rejected(self):
        daily = json.loads(self.bytes["daily-questions.json"])
        daily["publication_id"] = "other-batch"
        self.put("daily-questions.json", daily)
        with self.assertRaisesRegex(ValueError, "Mixed"):
            self.check()

    def test_old_or_extra_metadata_rejected(self):
        status = json.loads(self.bytes["daily-status.json"])
        status["unexpected_field"] = "not-allowed"
        self.put("daily-status.json", status)
        with self.assertRaisesRegex(ValueError, "Unexpected"):
            self.check()

    def test_hash_mismatch_rejected(self):
        self.bytes["questions.js"] = b"changed"
        with self.assertRaisesRegex(ValueError, "hash"):
            self.check()

    def test_general_id_mismatch_rejected(self):
        status = json.loads(self.bytes["daily-status.json"])
        status["general_ids"][0] = "invalid"
        self.put("daily-status.json", status)
        with self.assertRaisesRegex(ValueError, "identifiers"):
            self.check()

    def test_daily_question_count_mismatch_rejected(self):
        daily = json.loads(self.bytes["daily-questions.json"])
        daily["general"] = daily["general"][:-1]
        self.put("daily-questions.json", daily)
        with self.assertRaisesRegex(ValueError, "questions"):
            self.check()

    def test_bank_count_mismatch_rejected(self):
        status = json.loads(self.bytes["daily-status.json"])
        status["bank_counts"]["general"] += 1
        self.put("daily-status.json", status)
        with self.assertRaisesRegex(ValueError, "bank counts"):
            self.check()

    def test_missing_daily_question_rejected(self):
        bank = json.loads(self.bytes["ai-questions.json"])
        bank["questions"][-2] = question(7)
        self.put("ai-questions.json", bank)
        with self.assertRaisesRegex(ValueError, "missing from public bank"):
            self.check()

    def test_duplicate_daily_question_rejected(self):
        daily = json.loads(self.bytes["daily-questions.json"])
        daily["general"][4] = daily["general"][0]
        self.put("daily-questions.json", daily)
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            self.check()

    def test_stale_batch_warns_only(self):
        result = self.check(date(2026, 12, 11))
        self.assertTrue(result["stale_daily_warning"])

    def test_publication_cutoff_is_warning_only(self):
        self.assertFalse(self.check(date(2026, 12, 9), 10)["stale_daily_warning"])
        self.assertTrue(self.check(date(2026, 12, 9), 11)["stale_daily_warning"])

    def test_future_date_rejected(self):
        with self.assertRaisesRegex(ValueError, "future"):
            self.check(date(2026, 12, 7))

    def test_retired_assets_are_checked_without_downloading(self):
        requested = []
        def missing(request, timeout):
            requested.append(request)
            raise HTTPError(request.full_url, 404, "Not found", {}, None)
        self.assertEqual(monitor.probe_private_assets(missing),
                         len(monitor.PRIVATE_18_ASSETS))
        self.assertTrue(all(request.get_method() == "HEAD" for request in requested))

    def test_forbidden_is_not_assumed_deleted(self):
        def forbidden(request, timeout):
            raise HTTPError(request.full_url, 403, "Forbidden", {}, None)
        with self.assertRaisesRegex(ValueError, "not verified"):
            monitor.probe_private_assets(forbidden)

    def test_previous_asset_is_not_downloaded(self):
        with self.assertRaisesRegex(ValueError, "Unexpected public asset"):
            monitor.download("adult-questions.json")

    def test_manual_schedule_snapshot_is_read_only(self):
        runs = [
            {"name": "Publish daily AI questions", "event": "schedule",
             "created_at": "2026-12-08T01:00:00Z",
             "conclusion": "startup_failure"},
        ]
        status = monitor.daily_workflow_health(runs, date(2026, 12, 8), 12)
        self.assertEqual(status["startup_failures_today"], 1)
        self.assertTrue(status["no_success_after_recovery"])


if __name__ == "__main__":
    unittest.main()
