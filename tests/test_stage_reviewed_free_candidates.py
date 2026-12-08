"""Staging requires complete review and never creates a publishable AI bank."""
import csv
import json
from pathlib import Path
import tempfile
import unittest

from free_editorial_packet import FIELDS, rows_and_report
from stage_reviewed_free_candidates import prepare


class StageFreeReviewedTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.original = rows_and_report()[0]

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.folder = Path(self.temp.name)
        self.csv = self.folder / "review.csv"
        self.output = self.folder / "staging" / "preview.json"
        self.rows = [dict(x) for x in self.original]

    def save(self):
        with self.csv.open("w", encoding="utf-8-sig", newline="") as fh:
            writer = csv.DictWriter(fh, fieldnames=FIELDS)
            writer.writeheader()
            writer.writerows(self.rows)

    def complete(self):
        for row in self.rows:
            row["editor_decision"] = "REJECT"
            row["editor_notes"] = "Not approved for release"
        self.rows[0].update({
            "fact_check": "PASS", "translation_check": "PASS",
            "play_value_check": "PASS", "editor_decision": "APPROVE",
            "editor_notes": "",
        })
        self.save()

    def test_pending_review_refused(self):
        self.save()
        with self.assertRaisesRegex(ValueError, "Incomplete editorial"):
            prepare(self.csv, self.output, self.original)
        self.assertFalse(self.output.exists())

    def test_completed_review_stages_only_approved(self):
        self.complete()
        summary = prepare(self.csv, self.output, self.original)
        self.assertEqual(summary["approved_count"], 1)
        staged = json.loads(self.output.read_text())
        self.assertFalse(staged["publication_authorized"])
        self.assertFalse(staged["compatible_public_bank"])
        self.assertEqual(staged["approved_count"], 1)
        self.assertEqual(staged["rejected_count"], len(self.original) - 1)
        self.assertNotIn("questions", staged)
        item = staged["proposed_items"][0]["question_preview"]
        self.assertEqual(len(item), 4)
        self.assertEqual(len(item[2]), 4)
        self.assertEqual(item[3], "ABCD".index(self.original[0]["suggested_correct_option"]))
        self.assertTrue(all(x.count("|") == 1 for x in item[2]))

    def test_forged_approval_cannot_stage(self):
        self.complete()
        self.rows[0]["suggested_correct_option"] = "Z"
        self.save()
        with self.assertRaises(ValueError):
            prepare(self.csv, self.output, self.original)

    def test_prevent_output_overwrite_and_source_writes(self):
        self.complete()
        first = prepare(self.csv, self.output, self.original)
        prior = self.output.read_bytes()
        with self.assertRaises(FileExistsError):
            prepare(self.csv, self.output, self.original)
        self.assertEqual(self.output.read_bytes(), prior)
        self.assertEqual(first["status"], "OFFLINE_STAGED_NOT_PUBLISHED")


if __name__ == "__main__":
    unittest.main()
