"""Offline tests for five-question reviewed FREE release candidate packaging."""
import csv
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from free_ai_draft_review_export import convert
from free_ai_release_bundle import release_bundle
from tests.test_free_ai_draft_review_export import sample


class ReviewBundleTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        self.repo = root / "repo"
        (self.repo / "drafts").mkdir(parents=True)
        self.draft = self.repo / "drafts/free-daily-ai-2026-12-09.json"
        self.review = root / "private/review.csv"
        self.out = root / "private/bundle.json"
        self.draft.write_text(json.dumps({
            "schema_version": 1, "audience": "free",
            "status": "AI_GENERATED_REQUIRES_HUMAN_EDITORIAL_REVIEW",
            "publication_authorized": False, "date": "2026-12-09",
            "questions": sample()}, ensure_ascii=False))
        (self.repo / "ai-questions.json").write_text(json.dumps({
            "source": "openai", "questions": []}))
        self.inventory = patch("free_ai_release_bundle.free_inventory",
                               return_value={"existing_stems": [], "existing_translated_stems": []})
        self.inventory.start()
        self.addCleanup(self.inventory.stop)
        with patch("free_ai_draft_review_export.free_inventory", return_value={
            "existing_stems": [], "existing_translated_stems": []}):
            convert(self.draft, self.review, self.repo)

    def approve(self, count=5):
        with self.review.open(encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f))
            cols = list(rows[0])
        for row in rows[:count]:
            row.update(fact_check="PASS", translation_check="PASS",
                       play_value_check="PASS", editor_decision="APPROVE")
        with self.review.open("w", encoding="utf-8-sig", newline="") as f:
            w = csv.DictWriter(f, fieldnames=cols)
            w.writeheader()
            w.writerows(rows)

    def test_all_five_approved_creates_no_public_files(self):
        self.approve()
        before = (self.repo / "ai-questions.json").read_bytes()
        result = release_bundle(self.draft, self.review, self.out, self.repo)
        self.assertEqual(result["new_questions"], 5)
        self.assertFalse(result["publication_authorized"])
        bundle = json.loads(self.out.read_text())
        self.assertEqual(bundle["general_daily_status"]["schema_version"], 2)
        self.assertEqual(bundle["general_daily_questions"]["general"][0][3], 0)
        self.assertNotIn("adult_ids", str(bundle))
        self.assertEqual((self.repo / "ai-questions.json").read_bytes(), before)

    def test_pending_or_failed_checks_block(self):
        for count in (0, 4):
            self.approve(count)
            with self.assertRaisesRegex(ValueError, "checks incomplete"):
                release_bundle(self.draft, self.review, self.out, self.repo)

    def test_mixed_general_provenance_is_preserved_without_approval_bypass(self):
        (self.repo / "ai-questions.json").write_text(json.dumps({
            "source":"mixed-reviewed-general","source_note":"Reviewed sources","questions":[]}))
        with self.assertRaisesRegex(ValueError,"checks incomplete"):
            release_bundle(self.draft,self.review,self.out,self.repo)
        self.approve()
        release_bundle(self.draft,self.review,self.out,self.repo)
        bundle=json.loads(self.out.read_text())
        self.assertEqual(bundle["public_ai_bank"]["source"],"mixed-reviewed-general")
        self.assertEqual(bundle["public_ai_bank"]["source_note"],"Reviewed sources")
        self.assertFalse(bundle["publication_authorized"])

    def test_approval_does_not_authorize_changes_to_answers(self):
        self.approve()
        with self.review.open(encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f))
            cols = list(rows[0])
        rows[0]["suggested_correct_option"] = "B"
        with self.review.open("w", encoding="utf-8-sig", newline="") as f:
            w = csv.DictWriter(f, fieldnames=cols)
            w.writeheader()
            w.writerows(rows)
        with self.assertRaisesRegex(ValueError, "draft changed"):
            release_bundle(self.draft, self.review, self.out, self.repo)

    def test_refuse_public_output(self):
        self.approve()
        with self.assertRaisesRegex(ValueError, "outside public repository"):
            release_bundle(self.draft, self.review, self.repo / "new.json", self.repo)


if __name__ == "__main__":
    unittest.main()
