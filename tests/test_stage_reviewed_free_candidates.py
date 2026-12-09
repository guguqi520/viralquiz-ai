"""Only explicitly approved free rows can stage, even during partial review."""
import csv
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from free_editorial_packet import FIELDS, rows_and_report
from stage_reviewed_free_candidates import prepare
from validate_free_editorial_review import validate_snapshot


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

    def test_all_pending_still_refused(self):
        self.save()
        with self.assertRaisesRegex(ValueError, "No approved free"):
            prepare(self.csv, self.output, self.original)
        self.assertFalse(self.output.exists())

    def test_single_approved_stages_without_waiting_for_other_173(self):
        self.rows[0].update({
            "fact_check": "PASS", "translation_check": "PASS",
            "play_value_check": "PASS", "editor_decision": "APPROVE",
            "editor_notes": "",
        })
        self.save()
        summary = prepare(self.csv, self.output, self.original)
        staged = json.loads(self.output.read_text())
        self.assertEqual(summary["approved_count"], 1)
        self.assertEqual(summary["pending_count"], len(self.original)-1)
        self.assertTrue(summary["partial_human_review"])
        self.assertEqual(staged["pending_count"], len(self.original)-1)
        self.assertEqual(staged["rejected_count"], 0)
        self.assertTrue(staged["partial_human_review"])
        self.assertEqual(len(staged["proposed_items"]), 1)
        self.assertEqual(staged["proposed_items"][0]["candidate_id"],
                         self.original[0]["candidate_id"])
        self.assertFalse(staged["publication_authorized"])
        self.assertTrue(staged["needs_separate_explicit_release_approval"])

    def test_pending_and_failed_checks_never_stage(self):
        self.rows[0].update({
            "fact_check": "PASS", "translation_check": "PASS",
            "play_value_check": "PENDING", "editor_decision": "APPROVE",
        })
        self.save()
        with self.assertRaisesRegex(ValueError, "all three checks"):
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

    def test_browser_incompatible_approved_option_denied(self):
        for unsafe in ("Some <tag>", "A & B", "A > B", "A|B",
                       "bad" + chr(10) + "line", "x" * 351):
            with self.subTest(option=repr(unsafe)[:30]):
                self.complete()
                altered = [dict(x) for x in self.original]
                altered[0]["option_a_en"] = unsafe
                self.rows[0]["option_a_en"] = unsafe
                self.save()
                with self.assertRaisesRegex(ValueError, "Browser-incompatible"):
                    prepare(self.csv, self.output, altered)
                self.assertFalse(self.output.exists())
                self.rows[0]["option_a_en"] = self.original[0]["option_a_en"]

    def test_browser_incompatible_approved_question_denied(self):
        self.complete()
        altered = [dict(x) for x in self.original]
        altered[0]["question_zh"] = "Unsafe <markup>"
        self.rows[0]["question_zh"] = "Unsafe <markup>"
        self.save()
        with self.assertRaisesRegex(ValueError, "Browser-incompatible"):
            prepare(self.csv, self.output, altered)
        self.assertFalse(self.output.exists())

    def test_replaced_worksheet_cannot_swap_approved_candidate(self):
        self.complete()
        original_digest = hashlib.sha256(self.csv.read_bytes()).hexdigest()

        def replace_after_validation(path, expected_rows):
            result = validate_snapshot(path, expected_rows)
            # Same approval count but a different (previously rejected) ID.
            self.rows[0]["editor_decision"] = "REJECT"
            self.rows[0]["editor_notes"] = "Changed after validation"
            self.rows[1]["editor_decision"] = "APPROVE"
            self.save()
            return result

        with patch("stage_reviewed_free_candidates.validate_snapshot",
                   side_effect=replace_after_validation):
            prepare(self.csv, self.output, self.original)
        staged = json.loads(self.output.read_text())
        self.assertEqual(staged["proposed_items"][0]["candidate_id"],
                         self.original[0]["candidate_id"])
        self.assertEqual(staged["review_csv_sha256"], original_digest)
        self.assertNotEqual(staged["review_csv_sha256"],
                            hashlib.sha256(self.csv.read_bytes()).hexdigest())

    def test_duplicate_localized_options_refused_after_review(self):
        self.complete()
        canonical = [dict(row) for row in self.original]
        canonical[0]["option_b_zh"] = canonical[0]["option_a_zh"]
        self.rows[0]["option_b_zh"] = canonical[0]["option_b_zh"]
        self.save()
        with self.assertRaisesRegex(ValueError, "repeated answer choices"):
            prepare(self.csv, self.output, canonical)
        self.assertFalse(self.output.exists())

    def test_duplicate_chinese_stem_refused_even_when_approved(self):
        self.complete()
        canonical = [dict(row) for row in self.original]
        canonical[1]["question_zh"] = canonical[0]["question_zh"]
        self.rows[1]["question_zh"] = canonical[1]["question_zh"]
        self.rows[1].update({
            "fact_check": "PASS", "translation_check": "PASS",
            "play_value_check": "PASS", "editor_decision": "APPROVE",
            "editor_notes": "",
        })
        self.save()
        with self.assertRaisesRegex(ValueError, "repeated translated stems"):
            prepare(self.csv, self.output, canonical)
        self.assertFalse(self.output.exists())

    def test_empty_approved_explanation_refused(self):
        self.complete()
        canonical = [dict(row) for row in self.original]
        canonical[0]["explanation_zh"] = "   "
        self.rows[0]["explanation_zh"] = "   "
        self.save()
        with self.assertRaisesRegex(ValueError, "invalid explanation"):
            prepare(self.csv, self.output, canonical)
        self.assertFalse(self.output.exists())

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
