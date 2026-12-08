"""Only editorial fields may change; reviewed CSV never authorizes publishing."""
from pathlib import Path
import csv
import tempfile
import unittest

import free_editorial_packet as packet
import validate_free_editorial_review as verify


class ReviewIntakeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.canonical = packet.rows_and_report()[0]

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.folder = Path(self.temp.name)
        self.csv = self.folder / "viralquiz_free_editorial_review.csv"
        self.rows = [dict(row) for row in self.canonical]
        self.save()

    def save(self):
        with self.csv.open("w", encoding="utf-8-sig", newline="") as fd:
            writer = csv.DictWriter(fd, fieldnames=packet.FIELDS)
            writer.writeheader()
            writer.writerows(self.rows)

    def test_unedited_packet_is_pending_never_published(self):
        report = verify.validate(self.csv, expected_rows=self.canonical)
        self.assertEqual(report["total"], len(self.canonical))
        self.assertEqual(report["pending"], len(self.canonical))
        self.assertFalse(report["publication_authorized"])
        self.assertFalse(report["database_written"])

    def test_verified_approval_and_rejection_remain_unpublished(self):
        self.rows[0].update({"fact_check": "PASS", "translation_check": "PASS",
                             "play_value_check": "PASS", "editor_decision": "APPROVE"})
        self.rows[1].update({"editor_decision": "REJECT",
                             "editor_notes": "Ambiguous question; rewrite needed"})
        self.save()
        report = verify.validate(self.csv)
        self.assertEqual(report["approved"], 1)
        self.assertEqual(report["rejected"], 1)
        self.assertEqual(report["pending"], len(self.canonical) - 2)
        self.assertFalse(report["publication_authorized"])

    def test_changed_answer_stem_translation_and_id_rejected(self):
        for key, value in [("suggested_correct_option", "A"),
                           ("question_en", "Tampered stem"),
                           ("question_zh", "篡改题干"),
                           ("candidate_id", "not-a-valid-id")]:
            old = self.rows[0][key]
            self.rows[0][key] = value if value != old else "MODIFIED"
            self.save()
            with self.assertRaises(ValueError):
                verify.validate(self.csv)
            self.rows[0][key] = old

    def test_partial_approval_rejected(self):
        self.rows[0]["editor_decision"] = "APPROVE"
        self.rows[0]["fact_check"] = "PASS"
        self.save()
        with self.assertRaisesRegex(ValueError, "all three"):
            verify.validate(self.csv)

    def test_reject_requires_notes(self):
        self.rows[0]["editor_decision"] = "REJECT"
        self.save()
        with self.assertRaisesRegex(ValueError, "notes"):
            verify.validate(self.csv)

    def test_missing_and_duplicate_rows_denied(self):
        original = self.rows.pop()
        self.save()
        with self.assertRaisesRegex(ValueError, "Missing"):
            verify.validate(self.csv)
        self.rows.append(original)
        self.rows[1]["candidate_id"] = self.rows[0]["candidate_id"]
        self.save()
        with self.assertRaisesRegex(ValueError, "duplicate"):
            verify.validate(self.csv)

    def test_invalid_decision_and_check_denied(self):
        self.rows[0]["editor_decision"] = "PUBLISH"
        self.save()
        with self.assertRaisesRegex(ValueError, "decision"):
            verify.validate(self.csv)
        self.rows[0]["editor_decision"] = "PENDING"
        self.rows[0]["fact_check"] = "UNVERIFIED"
        self.save()
        with self.assertRaisesRegex(ValueError, "check"):
            verify.validate(self.csv)

    def test_extra_csv_column_denied(self):
        with self.csv.open("a", encoding="utf-8") as fd:
            fd.write("extra,cell\n")
        with self.assertRaises(ValueError):
            verify.validate(self.csv)


if __name__ == "__main__":
    unittest.main()
