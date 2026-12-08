"""Read-only readiness never reserves attempts, changes files or contacts APIs."""
from datetime import date
import json
from pathlib import Path
import tempfile
import unittest

import daily_readiness as readiness


class ReadinessTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        (self.root / ".ai-state").mkdir()
        self.config = {
            "schema_version": 1, "timezone": "Australia/Perth",
            "enabled": True, "max_attempts_per_day": 2,
            "reservation_per_attempt_usd": 0.2,
            "max_daily_estimated_usd": 0.4,
            "max_monthly_estimated_usd": 2.0,
        }
        self.ledger = {"schema_version": 1, "days": {}}
        self.status = {"status": "published", "date": "2026-12-07"}
        self.persist()

    def persist(self):
        (self.root / "daily-ai-config.json").write_text(json.dumps(self.config))
        (self.root / ".ai-state" / "ledger.json").write_text(json.dumps(self.ledger))
        (self.root / "daily-status.json").write_text(json.dumps(self.status))

    def test_no_attempts_does_not_mutate_any_files(self):
        paths = [self.root / "daily-ai-config.json",
                 self.root / ".ai-state" / "ledger.json",
                 self.root / "daily-status.json"]
        before = [p.read_bytes() for p in paths]
        result = readiness.inspect(self.root, date(2026, 12, 8))
        self.assertFalse(result["already_published_today"])
        self.assertEqual(result["attempt_count_today"], 0)
        self.assertFalse(result["max_attempts_reached"])
        self.assertTrue(result["would_be_unsafe_to_force_generation"])
        self.assertEqual(before, [p.read_bytes() for p in paths])

    def test_published_today_remains_idempotent(self):
        self.status["date"] = "2026-12-08"
        self.persist()
        self.assertTrue(readiness.inspect(self.root, date(2026, 12, 8))[
            "already_published_today"])

    def test_reserved_attempt_counts_toward_limit_and_budget(self):
        self.ledger["days"]["2026-12-08"] = {"attempts": [
            {"status": "reserved", "reserved_usd": 0.2, "accounted_usd": 0},
            {"status": "interrupted", "reserved_usd": 0.2, "accounted_usd": 0},
        ]}
        self.persist()
        result = readiness.inspect(self.root, date(2026, 12, 8))
        self.assertTrue(result["max_attempts_reached"])
        self.assertTrue(result["estimated_budget_block_if_paid_request_needed"])
        self.assertEqual(result["estimated_daily_usage_usd"], 0.4)

    def test_old_day_attempt_does_not_count_toward_today(self):
        self.ledger["days"]["2026-12-07"] = {"attempts": [
            {"status": "published", "reserved_usd": 0.2, "accounted_usd": 0.1},
        ]}
        self.persist()
        result = readiness.inspect(self.root, date(2026, 12, 8))
        self.assertEqual(result["attempt_count_today"], 0)
        self.assertEqual(result["estimated_monthly_usage_usd"], 0.1)

    def test_invalid_budget_fails_closed(self):
        self.config["reservation_per_attempt_usd"] = -1
        self.persist()
        with self.assertRaisesRegex(ValueError, "budget"):
            readiness.inspect(self.root, date(2026, 12, 8))

    def test_invalid_ledger_status_fails_closed(self):
        self.ledger["days"]["2026-12-08"] = {"attempts": [
            {"status": "magic", "reserved_usd": 0.2, "accounted_usd": 0},
        ]}
        self.persist()
        with self.assertRaisesRegex(ValueError, "status"):
            readiness.inspect(self.root, date(2026, 12, 8))


if __name__ == "__main__":
    unittest.main()
