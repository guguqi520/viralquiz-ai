"""Ongoing practice cannot reuse approvals or weaken course separation."""
import copy
import unittest
from unittest import mock

import curated_practice_review as review
from tests.test_daily_question_quality import candidate


def sample(unit="logic-ordering"):
    question = candidate(tier="premium")
    question["category"] = review.course.TRACK_CATEGORIES[review.course.ALL_UNITS[unit][0]]
    question["id"] = "gq-practice-" + review.question_digest(question)[:24]
    return {"unit_id": unit, "unit_version": 1, "pool": "practice",
            "stage": "foundation", "family_id": unit + "-family-a",
            "base_problem_id": unit + "-base-a", "question": question}


def synthetic_pack():
    """Schema-only fixture; real novelty is checked without mocking separately."""
    rows = []
    for unit in review.UNIT_COUNTS:
        for index in range(10):
            row = sample(unit)
            row["family_id"] = unit + "-family-" + str(index % 3)
            row["base_problem_id"] = unit + "-base-" + str(index)
            q = row["question"]
            q["reasoning_key"] = "synthetic-contract-" + unit + "-" + str(index)
            q["id"] = "gq-practice-" + review.question_digest(q)[:24]
            rows.append(row)
    return {"schema_version": review.SCHEMA, "batch_id": review.BATCH,
            "locales": ["en", "zh-CN"], "questions": rows}


def synthetic_reports(pack):
    reports = [{"role": role, "agent": "/root/synthetic_" + role,
                "model": "test fixture", "evidence_id": "synthetic_practice_" + role}
               for role in ("author", "blind", "editorial")]
    author, blind, editorial = reports
    author["pack_sha256"] = editorial["pack_sha256"] = review.digest(pack)
    editorial["history_sha256"] = review.digest({"count": 1, "captured_at": "synthetic", "history": [candidate()]})
    blind["input_pack_sha256"] = review.digest([review.blind_input(r["question"]) for r in pack["questions"]])
    blind["records"], editorial["records"] = [], []
    for row in pack["questions"]:
        q = row["question"]
        blind["records"].append({"id": q["id"], "input_sha256": review.digest(review.blind_input(q)),
                                 "answer_en": 2, "answer_zh": 2, "unique": True,
                                 "proof_en": "The two disjoint groups contain seven plus five, or twelve tokens.",
                                 "proof_zh": "两个互不重叠的组相加为七加五，合计十二枚。"})
        editorial["records"].append({"id": q["id"], "assignment_sha256": review.digest(row),
                                     "checks": {k: "PASS" for k in review.EDITORIAL_CHECKS},
                                     "notes": "Synthetic contract fixture for the distinct-group arithmetic example."})
    return reports


class PracticeReviewTests(unittest.TestCase):
    def test_private_content_identity_covers_both_languages_hints_and_answer(self):
        row = sample()
        review.validate_question(row)
        for field in ("translation", "hint", "answer"):
            changed = copy.deepcopy(row)
            if field == "translation": changed["question"]["question"][1] += "请确认总数。"
            elif field == "hint": changed["question"]["hints"][0][0] += " Count each group once."
            else: changed["question"]["correct"] = 1
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, "identity"):
                review.validate_question(changed)

    def test_wrong_pool_unit_version_stage_and_category_rejected(self):
        for change in ({"pool": "checkpoint"}, {"unit_id": "numbers-cycles"},
                       {"unit_version": True}, {"stage": "advanced"}, {"family_id": "bad identity"}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                review.validate_question({**sample(), **change})
        row = sample(); row["question"]["category"] = "math"
        row["question"]["id"] = "gq-practice-" + review.question_digest(row["question"])[:24]
        with self.assertRaisesRegex(ValueError, "category"):
            review.validate_question(row)

    def test_real_duplicate_gate_rejects_reusing_existing_question(self):
        pack = synthetic_pack()
        with self.assertRaisesRegex(ValueError, "duplicate_english"):
            review.validate_pack(pack, [pack["questions"][0]["question"]])

    @mock.patch.object(review.quality, "duplicate_reason", return_value=None)
    def test_partial_batch_duplicate_base_and_family_collapse_cannot_inflate_counts(self, _):
        result = review.validate_pack(synthetic_pack())
        self.assertEqual((result["questions"], result["units"]), (60, 6))
        self.assertFalse(result["published"])
        mutations = [lambda p: p["questions"].pop(),
                     lambda p: p["questions"][1].update(base_problem_id=p["questions"][0]["base_problem_id"]),
                     lambda p: [r.update(family_id="one-family") for r in p["questions"]],
                     lambda p: p["locales"].append("ja")]
        for change in mutations:
            pack = synthetic_pack(); change(pack)
            with self.assertRaises(ValueError): review.validate_pack(pack)

    def test_editorial_approval_cannot_move_between_methods_or_families(self):
        row = sample()
        record = {"id": row["question"]["id"], "assignment_sha256": review.digest(row),
                  "checks": {k: "PASS" for k in review.EDITORIAL_CHECKS},
                  "notes": "Synthetic evidence binding the exact method and problem family."}
        review.validate_editorial_assignment(row, record)
        for change in ({"unit_id": "logic-exclusion"}, {"family_id": "different-family"},
                       {"base_problem_id": "different-base"}, {"pool": "checkpoint"}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                review.validate_editorial_assignment({**row, **change}, record)

    @mock.patch.object(review.quality, "duplicate_reason", return_value=None)
    def test_full_release_requires_actual_separate_complete_unchanged_review_records(self, _):
        pack = synthetic_pack(); reports = synthetic_reports(pack)
        history = {"count": 1, "captured_at": "synthetic", "history": [candidate()]}
        result = review.validate_release(pack, history, reports)
        self.assertEqual(result["independent_review"], "PASS")
        self.assertFalse(result["published"])
        changes = [lambda r: r[1]["records"].pop(),
                   lambda r: r[1]["records"][0].update(answer_zh=1),
                   lambda r: r[2].update(agent=r[0]["agent"]),
                   lambda r: r[1].update(input_pack_sha256="0" * 64),
                   lambda r: r[2]["records"][0]["checks"].pop("checkpoint_separation"),
                   lambda r: r[2].update(history_sha256="0" * 64),
                   lambda r: r[2]["records"][0].update(assignment_sha256="0" * 64),
                   lambda r: r[0].update(pack_sha256="0" * 64)]
        for change in changes:
            bad = copy.deepcopy(reports); change(bad)
            with self.assertRaises(ValueError): review.validate_release(pack, history, bad)


if __name__ == "__main__":
    unittest.main()
