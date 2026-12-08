"""Synthetic, offline-only safety tests for free release preflight."""
import json
from pathlib import Path
import tempfile
import unittest

from free_release_preflight import preflight


class FreeReleasePreflightTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        self.root = self.base / "public"
        self.root.mkdir()
        old = ["Old public question?", "现有题目？", ["A|甲", "B|乙", "C|丙", "D|丁"], 0]
        (self.root / "questions.js").write_text("const data = " + json.dumps(
            [{"id": "logic", "q": [old]}]), encoding="utf-8")
        (self.root / "ai-questions.json").write_text(json.dumps(
            {"source": "openai", "questions": []}), encoding="utf-8")
        self.path = self.base / "private-stage.json"
        self.item = {
            "candidate_id": "1234567890abcdef", "category": "logic",
            "question_preview": [
                "Which pattern follows?", "下一个图案是什么？",
                ["Circle|圆", "Square|方", "Triangle|三角", "Star|星"], 1],
            "explanation_en": "By the pattern.",
            "explanation_zh": "根据规律。",
        }
        self.payload = {
            "status": "OFFLINE_STAGED_NOT_PUBLISHED",
            "source": "human_reviewed_candidates",
            "publication_authorized": False,
            "compatible_public_bank": False,
            "needs_separate_explicit_release_approval": True,
            "review_csv_sha256": "a" * 64,
            "approved_count": 1,
            "proposed_items": [self.item],
        }

    def save(self):
        self.path.write_text(json.dumps(self.payload), encoding="utf-8")

    def test_valid_staging_is_still_never_release_authorized(self):
        self.save()
        output = preflight(self.path, self.root)
        self.assertFalse(output["blocked"])
        self.assertFalse(output["publication_authorized"])
        self.assertFalse(output["database_written"])
        self.assertFalse(output["public_bank_written"])
        self.assertTrue(output["separate_release_authorization_required"])

    def test_public_bank_duplicates_blocked_in_both_languages(self):
        self.payload["proposed_items"][0]["question_preview"][0] = "Old public question?"
        self.payload["proposed_items"][0]["question_preview"][1] = "现有题目？"
        self.save()
        result = preflight(self.path, self.root)
        self.assertTrue(result["blocked"])
        self.assertIn("duplicate_english_stem", result["blocker_codes"])
        self.assertIn("duplicate_chinese_stem", result["blocker_codes"])

    def test_bad_choice_and_adult_category_blocked(self):
        self.item["category"] = "adult_18_plus"
        self.save()
        self.assertIn("invalid_category_or_structure", preflight(self.path, self.root)["blocker_codes"])
        self.item["category"] = "logic"
        self.item["question_preview"][2][1] = "Circle|圆"
        self.save()
        self.assertIn("duplicate_localized_choices", preflight(self.path, self.root)["blocker_codes"])

    def test_fake_authorization_and_public_stage_are_refused(self):
        self.payload["publication_authorized"] = True
        self.save()
        with self.assertRaisesRegex(ValueError, "nonpublishable"):
            preflight(self.path, self.root)
        self.payload["publication_authorized"] = False
        self.save()
        nested = self.root / "staged.json"
        nested.write_bytes(self.path.read_bytes())
        with self.assertRaisesRegex(ValueError, "outside public"):
            preflight(nested, self.root)


if __name__ == "__main__":
    unittest.main()
