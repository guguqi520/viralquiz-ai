"""Offline review safety tests; no API calls and no private draft publication."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import question_ai_review as review


class AiEditorialReviewTests(unittest.TestCase):
    def test_review_contract_is_50_indexed_items(self):
        entries = [{
            "index": idx, "play_score": 4, "clarity_score": 3,
            "originality_score": 4, "factual_risk": "needs_source_check",
            "verdict": "revise", "improvement": "Make the wrong options more plausible.",
        } for idx in range(50)]
        self.assertEqual(len(review.validate_reviews({"reviews": entries})["reviews"]), 50)
        wrong = [dict(x) for x in entries]
        wrong[1]["index"] = 0
        with self.assertRaises(ValueError):
            review.validate_reviews({"reviews": wrong})
        wrong[1]["index"] = 1
        wrong[0]["play_score"] = 6
        with self.assertRaises(ValueError):
            review.validate_reviews({"reviews": wrong})

    def test_reviewer_never_publishes_and_has_budget(self):
        fixture = {"questions": [{"question": ["Example?", "示例"]}], "audience": "free"}
        body = review.review_request(fixture, "free")
        self.assertFalse(body["store"])
        self.assertEqual(body["model"], review.MODEL)
        self.assertIn("editorial_quality_review", body["text"]["format"]["name"])
        self.assertLess(review.estimate_max_cost(json.dumps(body).encode()),
                        review.MAX_ESTIMATED_COST_USD)
        self.assertNotIn("publish", body["text"]["format"]["name"])

    def test_request_omits_unreviewed_candidate_metadata(self):
        row = {
            "question": ["Example question?", "示例问题"],
            "options": [["One", "一"], ["Two", "二"]],
            "correct": 0, "explanation": ["Reason", "原因"],
            "difficulty": "easy", "category": "logic",
            "audience_tag": "general", "sources": ["https://example.org"],
            "private_notes": "not for external transmission",
            "unreviewed_extra": {"internal_id": "local-only"},
        }
        for audience in ("free", "premium"):
            body = review.review_request({"questions": [row]}, audience)
            content = json.loads(body["input"])["content"][0]
            self.assertNotIn("private_notes", content)
            self.assertNotIn("unreviewed_extra", content)
            self.assertEqual(content["question"], row["question"])
            self.assertEqual(content["correct"], row["correct"])
            if audience == "free":
                self.assertEqual(content["category"], "logic")
                self.assertNotIn("sources", content)
            else:
                self.assertEqual(content["sources"], row["sources"])
                self.assertEqual(content["audience_tag"], "general")
                self.assertNotIn("category", content)

    def test_requires_paid_confirmation_before_network(self):
        with tempfile.TemporaryDirectory() as temp:
            candidate = Path(temp) / "candidate.json"
            candidate.write_text('{"audience":"free","questions":[]}', encoding="utf-8")
            target = Path(temp) / "report.json"
            with patch("urllib.request.urlopen", side_effect=AssertionError("network accessed")):
                with self.assertRaisesRegex(ValueError, "explicit confirmation"):
                    review.make_review(candidate, target, "free", False)
            self.assertFalse(target.exists())

    def test_partial_quality_pass_does_not_send_rejected_rows(self):
        # Offline triage may pass a batch with 49 accepted and one rejected.
        # The paid reviewer must not send that unfiltered batch to the API.
        with tempfile.TemporaryDirectory() as temp:
            candidate = Path(temp) / "candidate.json"
            candidate.write_text(json.dumps({
                "audience": "free", "questions": [{}] * 50,
            }), encoding="utf-8")
            target = Path(temp) / "review.json"
            gate = {"passes_heuristic_gate": True,
                    "structurally_accepted": 49, "rejected": 1}
            with patch.object(review, "free_inventory", return_value={"existing_stems": [], "existing_translated_stems": []}), \
                 patch.object(review, "assess_batch", return_value=gate), \
                 patch.dict("os.environ", {"OPENAI_API_KEY": "offline-test-placeholder"}), \
                 patch("urllib.request.urlopen", side_effect=AssertionError("network accessed")) as network:
                with self.assertRaisesRegex(ValueError, "quality gate failed"):
                    review.make_review(candidate, target, "free", True)
                network.assert_not_called()
            self.assertFalse(target.exists())

    def test_premium_review_requires_complete_private_history(self):
        with tempfile.TemporaryDirectory() as temp:
            candidate = Path(temp) / "premium.json"
            candidate.write_text('{"audience":"premium","questions":[]}',
                                 encoding="utf-8")
            target = Path(temp) / "private-review.json"
            with patch("urllib.request.urlopen",
                       side_effect=AssertionError("network accessed")):
                with self.assertRaisesRegex(ValueError, "requires private history"):
                    review.make_review(candidate, target, "premium", True)

    def test_premium_cross_bank_translation_blocks_paid_request(self):
        from tests.test_question_growth import CandidateValidation
        batch = CandidateValidation.make_batch("premium")
        with tempfile.TemporaryDirectory() as temp:
            candidate = Path(temp) / "candidate.json"
            candidate.write_text(json.dumps(batch), encoding="utf-8")
            history = Path(temp) / "history.json"
            history.write_text(json.dumps({
                "content_bank": "general_content", "inventory_count": 1,
                "stems": ["Unrelated existing historical English question"],
                "translated_stems": [batch["questions"][0]["question"][1]],
            }), encoding="utf-8")
            target = Path(temp) / "report.json"
            with patch("urllib.request.urlopen", side_effect=AssertionError("network accessed")) as network:
                with self.assertRaisesRegex(ValueError, "quality gate failed"):
                    review.make_review(candidate, target, "premium", True, history)
                network.assert_not_called()
            self.assertFalse(target.exists())

    def test_refuses_public_repo_output_even_with_confirmation(self):
        with tempfile.TemporaryDirectory() as temp:
            candidate = Path(temp) / "candidate.json"
            candidate.write_text('{"audience":"free","questions":[]}', encoding="utf-8")
            with patch("urllib.request.urlopen", side_effect=AssertionError("network accessed")):
                with self.assertRaisesRegex(ValueError, "outside repository"):
                    review.make_review(candidate, review.ROOT / "review-public.json",
                                       "free", True)


if __name__ == "__main__":
    unittest.main()
