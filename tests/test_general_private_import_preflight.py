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
            f"In candidate {i}, first list every possible order of the labelled tokens. "
            "Remove arrangements that violate the first clue. Apply each additional "
            "clue to the remaining options, and verify the selected conclusion "
            "against every stated condition before accepting the answer.",
            f"第{i}组题目首先列出所有可能的排列，再利用第一条线索排除不符合要求的情况。"
            "继续逐项应用其余条件，最后把选出的结果与所有线索逐条核对，确认推理过程完整且没有遗漏。",
        ],
        "hints": [
            ["Identify the first ordering restriction before calculating.",
             "先找出排列中的第一条限制条件。"],
            ["Eliminate any placement that violates this first restriction.",
             "排除所有不符合第一条限制的排列。"],
            ["Compare the remaining candidates against every other clue in sequence.",
             "依次核对剩余排列是否满足全部条件，再作最终选择。"],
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
         "question_id": "gq-" + gate.fingerprint(row)[:24],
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

    def execute(self, private_output=None):
        for path, body in [(self.candidates, self.data),
                           (self.review, self.decisions), (self.history, self.prior)]:
            path.write_text(json.dumps(body, ensure_ascii=False), encoding="utf-8")
        # The structural quality auditor has separate coverage. This suite
        # isolates editorial hashes, schema mapping, privacy and write gates.
        with patch.object(gate, "assess_batch", return_value={"passes_heuristic_gate": True}):
            return gate.prepare_private_import(self.candidates, self.review, self.history, private_output)

    def test_reviewed_private_staging_contains_no_release_or_database_grant(self):
        output = self.root / "staged-private.json"
        result = self.execute(output)
        self.assertTrue(result["private_staging_written"])
        self.assertFalse(result["database_written"])
        packet = json.loads(output.read_text())
        self.assertEqual(packet["human_approved_count"], 50)
        self.assertEqual(len(packet["rows"]), 50)
        self.assertEqual(packet["status"], "PRIVATE_PENDING_SERVER_REVIEW_NOT_IMPORTABLE")
        self.assertTrue(all(row["editorial_status"] == "pending_review"
                            and row["is_published"] is False
                            and row["audience"] == "general"
                            and len(row["hints_en"]) == 3
                            and len(row["hints_zh"]) == 3
                            and len(row["source_urls"]) >= 1
                            for row in packet["rows"]))
        self.assertFalse(packet["database_written"])
        self.assertFalse(packet["publication_authorized"])
        self.assertFalse(packet["membership_access_granted"])
        self.assertFalse(packet["adult_access"])
        self.assertNotIn("service_role", output.read_text())
        with self.assertRaises(FileExistsError):
            self.execute(output)

    def test_unreviewed_or_tampered_packet_never_creates_staging(self):
        output = self.root / "private-not-created.json"
        self.decisions["reviews"][0]["decision"] = "PENDING"
        self.decisions["reviews"][0]["candidate_sha256"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "Candidate changed"):
            self.execute(output)
        self.assertFalse(output.exists())
        self.data, self.decisions, self.prior = fixtures()
        self.data["questions"][0]["question"][1] = "内容被篡改"
        with self.assertRaises(ValueError):
            self.execute(output)
        self.assertFalse(output.exists())

    def test_private_output_inside_repo_is_rejected(self):
        path = gate.ROOT / "drafts" / "forbidden-private-staging.json"
        self.assertFalse(path.exists())
        with self.assertRaisesRegex(ValueError, "public repository"):
            self.execute(path)
        self.assertFalse(path.exists())

    def test_zero_approved_packet_cannot_be_staged(self):
        output = self.root / "zero-packet.json"
        for review in self.decisions["reviews"]:
            review["decision"] = "REJECT"
            review["review_notes"] = "Needs editorial revision"
        self.assertEqual(self.execute()["approved_by_editor"], 0)
        with self.assertRaisesRegex(ValueError, "empty approved"):
            self.execute(output)
        self.assertFalse(output.exists())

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

    def test_known_duplicate_cannot_be_staged_even_with_all_checks_pass(self):
        output = self.root / "known-duplicate.json"
        for key, value in (("editorial_novelty_warning", "synthetic duplicate"),
                           ("editorial_duplicate_warning", True)):
            self.data, self.decisions, self.prior = fixtures()
            row = self.data["questions"][0]
            row[key] = value
            self.decisions["reviews"][0]["candidate_sha256"] = gate.fingerprint(row)
            self.decisions["reviews"][0]["question_id"] = "gq-" + gate.fingerprint(row)[:24]
            with self.assertRaisesRegex(ValueError, "Unresolved Premium editorial duplicate warning"):
                self.execute(output)
            self.assertFalse(output.exists())

    def test_missing_human_check_or_pending_never_approves(self):
        for field, value in (("fact_check", "PENDING"), ("source_check", False),
                             ("translation_check", "FAIL")):
            with self.subTest(field=field, value=value):
                self.data, self.decisions, self.prior = fixtures()
                self.decisions["reviews"][0][field] = value
                with self.assertRaises(ValueError):
                    self.execute()

    def test_partial_premium_review_only_stages_true_approvals(self):
        for i, review in enumerate(self.decisions["reviews"]):
            if i < 2:
                continue
            review["decision"] = "PENDING"
            for key in gate.CHECKS:
                review[key] = "PENDING"
        # An editor may save the first individual check while still PENDING.
        self.decisions["reviews"][5]["fact_check"] = "PASS"
        output = self.root / "two-approved.json"
        result = self.execute(output)
        self.assertEqual(result["approved_by_editor"], 2)
        self.assertEqual(result["pending_by_editor"], 48)
        self.assertEqual(result["rejected_by_editor"], 0)
        self.assertTrue(result["partial_human_review"])
        self.assertFalse(result["database_written"])
        private = json.loads(output.read_text())
        self.assertEqual(private["human_approved_count"], 2)
        self.assertEqual(private["pending_count"], 48)
        self.assertEqual(private["rejected_count"], 0)
        self.assertTrue(private["partial_human_review"])
        self.assertEqual(len(private["rows"]), 2)
        self.assertEqual({q["question_id"] for q in private["rows"]},
                         {self.decisions["reviews"][i]["question_id"] for i in (0, 1)})
        self.assertTrue(all(q["editorial_status"] == "pending_review" and
                            q["is_published"] is False for q in private["rows"]))

    def test_partial_review_counts_rejections_correctly(self):
        for item in self.decisions["reviews"][3:]:
            item["decision"] = "PENDING"
            for key in gate.CHECKS:
                item[key] = "PENDING"
        self.decisions["reviews"][2]["decision"] = "REJECT"
        self.decisions["reviews"][2]["review_notes"] = "Ambiguous clue"
        result = self.execute(self.root / "partial-with-reject.json")
        self.assertEqual((result["approved_by_editor"],
                          result["rejected_by_editor"],
                          result["pending_by_editor"]), (2, 1, 47))

    def test_all_pending_reviews_cannot_be_staged_or_counted_as_approved(self):
        for item in self.decisions["reviews"]:
            item["decision"] = "PENDING"
            for key in gate.CHECKS:
                item[key] = "PENDING"
        result = self.execute()
        self.assertEqual(result["approved_by_editor"], 0)
        self.assertEqual(result["pending_by_editor"], 50)
        with self.assertRaisesRegex(ValueError, "empty approved"):
            self.execute(self.root / "zero-pending.json")

    def test_partial_ten_row_cohort_stages_only_one_editor_approved(self):
        self.data["questions"] = self.data["questions"][:10]
        self.decisions["reviews"] = self.decisions["reviews"][:10]
        for entry in self.decisions["reviews"][1:]:
            entry["decision"] = "PENDING"
            for key in gate.CHECKS:
                entry[key] = "PENDING"
        output = self.root / "one-of-ten-private.json"
        report = self.execute(output)
        self.assertEqual((report["submitted"], report["approved_by_editor"],
                          report["pending_by_editor"]), (10, 1, 9))
        package = json.loads(output.read_text())
        self.assertEqual(len(package["rows"]), 1)
        self.assertEqual(package["rows"][0]["question_id"],
                         self.decisions["reviews"][0]["question_id"])
        self.assertTrue(package["partial_human_review"])
        self.assertFalse(package["publication_authorized"])
        self.assertFalse(package["membership_access_granted"])

    def test_partial_cohort_mismatched_reviews_or_tampered_pending_refused(self):
        self.data["questions"] = self.data["questions"][:20]
        self.decisions["reviews"] = self.decisions["reviews"][:19]
        with self.assertRaisesRegex(ValueError, "exactly match"):
            self.execute()
        self.data, self.decisions, self.prior = fixtures()
        self.data["questions"] = self.data["questions"][:20]
        self.decisions["reviews"] = self.decisions["reviews"][:20]
        self.decisions["reviews"][5]["decision"] = "PENDING"
        self.data["questions"][5]["explanation"][0] = "Changed answer explanation"
        with self.assertRaisesRegex(ValueError, "Candidate changed"):
            self.execute()

    def test_pending_review_still_requires_exact_candidate_hash_and_id(self):
        for item in self.decisions["reviews"]:
            item["decision"] = "PENDING"
        self.decisions["reviews"][23]["question_id"] = "gq-unrelated-id-1234567"
        with self.assertRaisesRegex(ValueError, "Invalid or duplicate private question ID"):
            self.execute()
        self.data, self.decisions, self.prior = fixtures()
        self.decisions["reviews"][23]["decision"] = "PENDING"
        self.data["questions"][23]["correct"] = 0
        with self.assertRaisesRegex(ValueError, "Candidate changed"):
            self.execute()

    def test_pending_invalid_check_state_is_rejected(self):
        self.decisions["reviews"][2]["decision"] = "PENDING"
        self.decisions["reviews"][2]["source_check"] = "SKIP"
        with self.assertRaisesRegex(ValueError, "Invalid incomplete"):
            self.execute()

    def test_wrong_bank_unsafe_question_id_and_wrong_user_review_order(self):
        for mutation in (
            lambda: self.decisions.__setitem__("content_bank", "premium_private"),
            lambda: self.decisions["reviews"][0].__setitem__("question_id", "adult-1"),
            lambda: self.decisions["reviews"][0].__setitem__("question_id", "gq-valid-but-altered"),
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
            self.decisions["reviews"][0]["question_id"] = "gq-" + gate.fingerprint(self.data["questions"][0])[:24]
            with self.assertRaises(ValueError):
                self.execute()

if __name__ == "__main__":
    unittest.main()
