"""Review packet export is human-only, deterministic and never publishes."""
from pathlib import Path
import csv
import json
import tempfile
import unittest
import free_editorial_packet as packet

class EditorialPacketSafety(unittest.TestCase):
    def test_real_candidates_export_pending_with_complete_bilingual_fields(self):
        rows, summaries = packet.rows_and_report()
        self.assertEqual(len(rows), 100)
        self.assertEqual(len(summaries), 2)
        self.assertEqual(len({r["candidate_id"] for r in rows}), 100)
        for row in rows:
            self.assertEqual(row["editor_decision"], "PENDING")
            self.assertEqual(row["fact_check"], "PENDING")
            self.assertEqual(row["translation_check"], "PENDING")
            self.assertEqual(row["play_value_check"], "PENDING")
            self.assertIn(row["suggested_correct_option"], "ABCD")
            self.assertTrue(row["question_en"])
            self.assertTrue(row["question_zh"])
        with tempfile.TemporaryDirectory() as temporary:
            output = Path(temporary)
            report = packet.export(output)
            self.assertEqual(report["count"], 100)
            self.assertEqual(report["approved"], 0)
            self.assertIs(report["publication_authorized"], False)
            with (output / "viralquiz_free_editorial_review.csv").open(
                    encoding="utf-8-sig", newline="") as handle:
                reader = csv.DictReader(handle)
                self.assertEqual(reader.fieldnames, packet.FIELDS)
                self.assertEqual(len(list(reader)), 100)
            self.assertEqual(
                json.loads((output / "review_manifest.json").read_text())["reviewed"], 0)

    def test_rerun_preserves_editorial_work_and_manifest(self):
        with tempfile.TemporaryDirectory() as temporary:
            output = Path(temporary)
            packet.export(output)
            worksheet = output / "viralquiz_free_editorial_review.csv"
            manifest = output / "review_manifest.json"
            reviewed = worksheet.read_bytes() + b"\nEDITORIAL WORK"
            worksheet.write_bytes(reviewed)
            original_manifest = manifest.read_bytes()
            with self.assertRaisesRegex(FileExistsError, "already exists"):
                packet.export(output)
            self.assertEqual(worksheet.read_bytes(), reviewed)
            self.assertEqual(manifest.read_bytes(), original_manifest)

    def test_existing_manifest_prevents_partial_csv_overwrite(self):
        with tempfile.TemporaryDirectory() as temporary:
            output = Path(temporary)
            manifest = output / "review_manifest.json"
            manifest.write_text("existing review record", encoding="utf-8")
            with self.assertRaisesRegex(FileExistsError, "already exists"):
                packet.export(output)
            self.assertFalse((output / "viralquiz_free_editorial_review.csv").exists())
            self.assertEqual(manifest.read_text(), "existing review record")

    def test_refuse_to_write_inside_public_repo(self):
        with self.assertRaisesRegex(ValueError, "public source"):
            packet.export(packet.ROOT / "review-results")

if __name__ == "__main__":
    unittest.main()
