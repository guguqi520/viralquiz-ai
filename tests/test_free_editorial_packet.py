"""Review packet export is human-only, deterministic and never publishes."""
from pathlib import Path
import csv
import json
import shutil
import tempfile
import unittest
import free_editorial_packet as packet

class EditorialPacketSafety(unittest.TestCase):
    def test_real_candidates_export_pending_with_complete_bilingual_fields(self):
        rows, summaries = packet.rows_and_report()
        batch_names = {p.name for p in (packet.ROOT / "drafts").glob("free-candidates-*.json")}
        originals = {p.name for p in (packet.ROOT / "drafts").glob("viral-original-puzzle-prototypes-*.json")}
        prototype_count = sum(len(json.loads((packet.ROOT / "drafts" / name).read_text())["questions"]) for name in originals)
        expected = 50 * len(batch_names) + prototype_count - len(packet.free_600_release_registry.verify()["released_keys"])
        self.assertGreaterEqual(len(batch_names), 3)
        self.assertEqual({s["batch"] for s in summaries}, batch_names | originals)
        self.assertEqual(len(summaries), len(batch_names | originals))
        self.assertEqual(len(rows), expected)
        self.assertEqual(len({r["candidate_id"] for r in rows}), expected)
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
            self.assertEqual(report["count"], expected)
            self.assertEqual(report["approved"], 0)
            self.assertIs(report["publication_authorized"], False)
            coverage = report["coverage"]
            self.assertEqual(sum(coverage["category"].values()), expected)
            self.assertEqual(sum(coverage["difficulty"].values()), expected)
            self.assertEqual(sum(coverage["suggested_answer_position"].values()), expected)
            self.assertEqual(coverage["pending_human_review"], expected)
            self.assertTrue(coverage["contains_unapproved_answers"])
            self.assertEqual(report["approved"], 0)
            with (output / "viralquiz_free_editorial_review.csv").open(
                    encoding="utf-8-sig", newline="") as handle:
                reader = csv.DictReader(handle)
                self.assertEqual(reader.fieldnames, packet.FIELDS)
                self.assertEqual(len(list(reader)), expected)
            self.assertEqual(
                json.loads((output / "review_manifest.json").read_text())["reviewed"], 0)

    def test_corrected_candidate_answers_remain_pending(self):
        # Concrete editorial regressions: reversed digits and replacement
        # of the atmospheric-nitrogen duplicate with a distinct concept.
        for filename, index, expected in (
            ("free-candidates-2026-12-08-a.json", 0, ["741", "741"]),
            ("free-candidates-2026-12-08-b.json", 4, ["Viscosity", "黏度"]),
        ):
            with self.subTest(filename=filename):
                batch = json.loads((packet.ROOT / "drafts" / filename).read_text(
                    encoding="utf-8"))
                question = batch["questions"][index]
                self.assertEqual(question["options"][question["correct"]], expected)
                self.assertIs(batch["publication_authorized"], False)

    def test_original_prototypes_are_editorial_pending_not_published(self):
        rows, summaries = packet.rows_and_report()
        original = [r for r in rows
                    if r["source_batch"].startswith("viral-original-puzzle-prototypes-")]
        self.assertGreaterEqual(len(original), 12)
        self.assertTrue(all(r["category"] == "logic" and
                            r["editor_decision"] == "PENDING" and
                            r["fact_check"] == "PENDING" for r in original))
        self.assertTrue(all(s["requires_editorial_approval"]
                            for s in summaries))

    def test_original_prototype_duplicate_against_existing_is_denied(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            for name in ("questions.js", "ai-questions.json"):
                shutil.copyfile(packet.ROOT / name, root / name)
            shutil.copytree(packet.ROOT / "drafts", root / "drafts")
            shutil.copyfile(packet.ROOT / "free-600-promotion-manifest.json",
                            root / "free-600-promotion-manifest.json")
            prototypes = next((root / "drafts").glob("viral-original-puzzle-prototypes-*.json"))
            data = json.loads(prototypes.read_text(encoding="utf-8"))
            existing = packet.growth.free_inventory(root)["existing_stems"]
            data["questions"][0]["question"][0] = existing[0]
            prototypes.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Duplicate original puzzle"):
                packet.rows_and_report(root)

    def test_cross_batch_translated_collision(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            for name in ("questions.js", "ai-questions.json"):
                shutil.copyfile(packet.ROOT / name, root / name)
            shutil.copytree(packet.ROOT / "drafts", root / "drafts")
            shutil.copyfile(packet.ROOT / "free-600-promotion-manifest.json",
                            root / "free-600-promotion-manifest.json")
            files = sorted((root / "drafts").glob("free-candidates-*.json"))
            first = json.loads(files[0].read_text(encoding="utf-8"))
            second = json.loads(files[1].read_text(encoding="utf-8"))
            second["questions"][0]["question"][1] = (
                first["questions"][0]["question"][1] + "！")
            files[1].write_text(json.dumps(second, ensure_ascii=False), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Duplicate translated stem across free banks"):
                packet.rows_and_report(root)

    def test_existing_bank_translated_collision(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            for name in ("questions.js", "ai-questions.json"):
                shutil.copyfile(packet.ROOT / name, root / name)
            shutil.copytree(packet.ROOT / "drafts", root / "drafts")
            shutil.copyfile(packet.ROOT / "free-600-promotion-manifest.json",
                            root / "free-600-promotion-manifest.json")
            file = sorted((root / "drafts").glob("free-candidates-*.json"))[0]
            draft = json.loads(file.read_text(encoding="utf-8"))
            existing = packet.growth.free_inventory(root)["existing_translated_stems"]
            draft["questions"][0]["question"][1] = next(
                stem for stem in existing if len(stem.strip()) >= 3)
            file.write_text(json.dumps(draft, ensure_ascii=False), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Duplicate translated stem across free banks"):
                packet.rows_and_report(root)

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
