"""Entirely offline general Premium import preflight regressions; no credentials."""
import copy
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import general_private_import_preflight as gate


def candidate(i):
    return {
        "question": [
            f"Which logical conclusion follows from the unique arrangement of token {i}?",
            f"第{i}组特别图形排列中，哪项推理结论成立？",
        ],
        "options": [
            [f"Unique option {j} of candidate {i}", f"候选{i}的选项{j}"] for j in range(4)
        ],
        "correct": i % 4,
        "explanation": [
            f"The arrangement in candidate {i} establishes a logical comparison.",
            f"因为第{i}组排列满足特定规则，所以得出该结论。",
        ],
        "audience_tag": "general",
        "difficulty": "medium",
        "sources": ["https://example.org/independent-source"],
    }


def fixtures():
    rows = [candidate(i) for i in range(50)]
    data = {"audience": "premium", "questions": rows}
    reviews = {"content_bank": "general_content", "reviews": [
        {"position": i, "candidate_sha256": gate.fingerprint(row),
         "question_id": f"gq-private-{i:03d}",
         "decision": "APPROVE", "review_notes": "",
         **{name: "PASS" for name in gate.CHECKS}}
        for i, row in enumerate(rows)
    ]}
    history = {"content_bank": "general_content", "inventory_count": 0,
               "stems": [], "translated_stems": []}
    return data, reviews, history


class PrivateImportTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.candidates = self.root / "candidates.json"
        self.review = self.root / "review.json"
        self.history = self.root / "history.json"
        self.data, self.decisions, self.prior = fixtures()

    def execute(self):
        for path, body in [(self.candidates, self.data),
                           (self.review, self.decisions), (self.history, self.prior)]:
            path.write_text(json.dumps(body, ensure_ascii=False), encoding="utf-8")
        # The structural quality auditor has separate coverage. This suite
        # isolates editorial hashes, schema mapping, privacy and write gates.
        with patch.object(gate, "assess_batch", return_value={"passes_heuristic_gate": True}):
            return gate.prepare_private_import(self.candidates, self.review, self.history)

    def test_valid_approved_packet_never_writes_publishes_or_returns_question_data(self):
        result = self.execute()
        self.assertEqual(result["approved_by_editor"], 50)
        self.assertFalse(result["database_written"])
        self.assertFalse(result["published"])
        self.assertFalse(result["membership_access_granted"])
        self.assertFalse(result["adult_access"])
        self.assertNotIn("proposed_items", result)
        self.assertNotIn("question_en", result)
        self.assertEqual(result["content_bank"], "general_content")

    def test_immutable_review_hash_blocks_changed_correct_answer_and_translation(self):
        for field, update in (
            ("correct", lambda r: r.__setitem__("correct", 3)),
            ("question", lambda r: r["question"].__setitem__(1, "被篡改的中文题目")),
        ):
            with self.subTest(field=field):
                self.data, self.decisions, self.prior = fixtures()
                update(self.data["questions"][0])
                with self.assertRaisesRegex(ValueError, "Candidate changed"):
                    self.execute()

    def test_reject_is_safe_only_with_note(self):
        self.decisions["reviews"][0]["decision"] = "REJECT"
        self.decisions["reviews"][0]["review_notes"] = "Fact check failed."
        self.assertEqual(self.execute()["schema_compatible_rows"], 49)
        self.decisions["reviews"][0]["review_notes"] = ""
        with self.assertRaises(ValueError):
            self.execute()

    def test_missing_human_check_or_pending_never_approves(self):
        for field, value in (("fact_check", "PENDING"), ("source_check", False),
                             ("translation_check", "FAIL"),
                             ("decision", "PENDING")):
            with self.subTest(field=field, value=value):
                self.data, self.decisions, self.prior = fixtures()
                self.decisions["reviews"][0][field] = value
                with self.assertRaises(ValueError):
                    self.execute()

    def test_wrong_bank_unsafe_question_id_and_wrong_user_review_order(self):
        for mutation in (
            lambda: self.decisions.__setitem__("content_bank", "premium_private"),
            lambda: self.decisions["reviews"][0].__setitem__("question_id", "adult-1"),
            lambda: self.decisions["reviews"][0].__setitem__("position", 1),
            lambda: self.decisions["reviews"][0].__setitem__(
                "question_id", self.decisions["reviews"][1]["question_id"]),
            lambda: self.data["questions"][0].__setitem__("audience_tag", "adult"),
        ):
            self.data, self.decisions, self.prior = fixtures()
            mutation()
            with self.assertRaises(ValueError):
                self.execute()

    def test_public_repo_source_not_allowed(self):
        with patch.object(gate, "ROOT", self.root):
            with self.assertRaises(ValueError):
                self.execute()

    def test_incomplete_private_history_fails_closed(self):
        self.prior.pop("translated_stems")
        with self.assertRaises(ValueError):
            self.execute()

    def test_schema_disallows_short_english_stems_and_explanations(self):
        for key in ("question", "explanation"):
            self.data, self.decisions, self.prior = fixtures()
            self.data["questions"][0][key][0] = "Too short"
            self.decisions["reviews"][0]["candidate_sha256"] = gate.fingerprint(
                self.data["questions"][0])
            with self.assertRaises(ValueError):
                self.execute()

if __name__ == "__main__":
    unittest.main()
