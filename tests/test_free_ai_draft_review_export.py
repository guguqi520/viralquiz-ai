"""Offline contract tests for human-review export of isolated free AI drafts."""
import csv
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from free_ai_draft_review_export import convert, FIELDS


def sample():
    return [{
        "question": [f"What is the sum of thirty and {20+i}? Select the result.",
                     f"三十加上{20+i}是多少？请选择正确答案。"],
        "options": [[str(50+i), str(50+i)], [str(51+i), str(51+i)],
                    [str(52+i), str(52+i)], [str(53+i), str(53+i)]],
        "correct": 0,
        "explanation": [f"Thirty plus {20+i} equals {50+i} by addition.",
                        f"因为三十加上{20+i}等于{50+i}，所以第一项正确。"],
        "category": "logic", "difficulty": "medium"
    } for i in range(5)]


class ExportTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        base = Path(self.tmp.name)
        self.repo = base / "public-source"
        self.repo.mkdir()
        (self.repo / "drafts").mkdir()
        self.source = self.repo / "drafts/free-daily-ai-2026-12-09.json"
        self.output = base / "private-review/free-ai-review.csv"
        self.payload = {
            "schema_version": 1, "audience": "free",
            "status": "AI_GENERATED_REQUIRES_HUMAN_EDITORIAL_REVIEW",
            "publication_authorized": False, "date": "2026-12-09",
            "questions": sample()
        }
        self.write()

    def write(self):
        self.source.write_text(json.dumps(self.payload, ensure_ascii=False), encoding="utf-8")

    @patch("free_ai_draft_review_export.free_inventory")
    def test_export_all_pending_no_public_write(self, inventory):
        inventory.return_value = {"existing_stems": [], "existing_translated_stems": []}
        result = convert(self.source, self.output, self.repo)
        self.assertEqual(result["candidate_count"], 5)
        self.assertFalse(result["publication_authorized"])
        with self.output.open(encoding="utf-8-sig", newline="") as fp:
            reader = csv.DictReader(fp)
            self.assertEqual(reader.fieldnames, FIELDS)
            rows = list(reader)
        self.assertEqual(len(rows), 5)
        self.assertEqual(len({r["candidate_id"] for r in rows}), 5)
        self.assertTrue(all(r["editor_decision"] == "PENDING" for r in rows))
        self.assertTrue(all(r["fact_check"] == "PENDING" for r in rows))
        self.assertEqual(rows[0]["suggested_correct_option"], "A")
        with self.assertRaises(FileExistsError):
            convert(self.source, self.output, self.repo)

    @patch("free_ai_draft_review_export.free_inventory")
    def test_partial_fifty_review_export_keeps_only_accepted_rows_pending(self, inventory):
        inventory.return_value = {"existing_stems": [], "existing_translated_stems": []}
        self.source = self.source.with_name("free-fifty-2026-12-09.json")
        self.payload["questions"] = sample()[:1]
        self.payload.update({"requested_count": 50, "accepted_count": 1,
                             "rejected_count": 49})
        self.write()
        result = convert(self.source, self.output, self.repo)
        self.assertEqual(result["candidate_count"], 1)
        self.assertFalse(result["publication_authorized"])
        with self.output.open(encoding="utf-8-sig", newline="") as fp:
            rows = list(csv.DictReader(fp))
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["editor_decision"], "PENDING")

    @patch("free_ai_draft_review_export.free_inventory")
    def test_rejects_public_destination(self, inventory):
        with self.assertRaisesRegex(ValueError, "public repository"):
            convert(self.source, self.repo / "review.csv", self.repo)

    @patch("free_ai_draft_review_export.free_inventory")
    def test_rejects_wrong_audience_or_published_draft(self, inventory):
        for changes in ({"audience": "adult"},
                        {"publication_authorized": True},
                        {"date": "2026-12-08"},
                        {"status": "published"}):
            with self.subTest(changes=changes):
                self.payload.update(changes)
                self.write()
                with self.assertRaises(ValueError):
                    convert(self.source, self.output, self.repo)
                self.payload = {
                    "schema_version": 1, "audience": "free",
                    "status": "AI_GENERATED_REQUIRES_HUMAN_EDITORIAL_REVIEW",
                    "publication_authorized": False, "date": "2026-12-09",
                    "questions": sample()}

    @patch("free_ai_draft_review_export.free_inventory")
    def test_rejects_duplicate_in_live_bank(self, inventory):
        inventory.return_value = {
            "existing_stems": [sample()[0]["question"][0]],
            "existing_translated_stems": []}
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            convert(self.source, self.output, self.repo)


if __name__ == "__main__":
    unittest.main()
