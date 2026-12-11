"""Private course evidence must remain bound to the content and assignment."""
import copy
import unittest
from unittest import mock

import curated_training_review as review
from tests.test_daily_question_quality import candidate


def sample():
    question = candidate(tier="premium")
    question["category"] = "math"
    question["id"] = "gq-course-" + review.question_digest(question)[:24]
    return {"unit_id": "numbers-decomposition", "pool": "guided",
            "position": 1, "question": question}


def catalog_fixture(batch):
    """Synthetic contract fixture; the real diversity gate has separate tests."""
    catalog = review.BATCHES[batch]
    units, rows = [], []
    for identifier, (track, sequence, lesson) in catalog.items():
        units.append({"id": identifier, "track_id": track, "sequence": sequence,
                      "lesson_id": lesson, "category": review.TRACK_CATEGORIES[track],
                      "prerequisite_unit_ids": [key for key, value in catalog.items()
                                                if value[0] == track and value[1] == sequence - 1]})
        for pool in ("guided", "checkpoint"):
            for position in range(1, 6):
                question = candidate(tier="premium")
                question["category"] = review.TRACK_CATEGORIES[track]
                question["question"][0] += f" Fixture {identifier} {pool} {position}."
                question["question"][1] += f"测试编号{len(rows) + 1}。"
                question["id"] = "gq-course-" + review.question_digest(question)[:24]
                rows.append({"unit_id": identifier, "pool": pool, "position": position,
                             "question": question})
    return {"schema_version": "vq_curated_course_v1", "batch_id": batch,
            "locales": ["en", "zh-CN"], "units": units, "questions": rows}


class CourseEvidenceTests(unittest.TestCase):
    def test_six_track_categories_and_old_content_identity(self):
        for identifier, (track, _, _) in review.ALL_UNITS.items():
            row = sample()
            row["unit_id"] = identifier
            question = row["question"]
            question["category"] = review.TRACK_CATEGORIES[track]
            question["id"] = "gq-course-" + review.question_digest(question)[:24]
            with self.subTest(unit=identifier):
                review.validate_question(row)
                question["category"] = "science"
                question["id"] = "gq-course-" + review.question_digest(question)[:24]
                with self.assertRaisesRegex(ValueError, "category"):
                    review.validate_question(row)

    @mock.patch.object(review.quality, "duplicate_reason", return_value=None)
    def test_batches_keep_exact_distinct_catalogs(self, _duplicates):
        for batch, count in ((review.BATCH, 60), (review.FOUR_TRACKS_BATCH, 120)):
            pack = catalog_fixture(batch)
            result = review.validate_pack(pack)
            self.assertEqual(result["questions"], count)
            self.assertEqual(result["units"], count // 10)
            self.assertTrue(result["independent_review_required"])
            self.assertFalse(result["published"])

        new = catalog_fixture(review.FOUR_TRACKS_BATCH)
        new["questions"][0] = sample()
        with self.assertRaisesRegex(ValueError, "different course batch"):
            review.validate_pack(new)

    @mock.patch.object(review.quality, "duplicate_reason", return_value=None)
    def test_catalog_metadata_and_complete_separate_pools_are_required(self, _duplicates):
        mutations = {
            "wrong lesson": lambda p: p["units"][0].update(lesson_id="logic-order"),
            "wrong category": lambda p: p["units"][0].update(category="math"),
            "wrong prerequisite": lambda p: p["units"][1].update(prerequisite_unit_ids=["logic-ordering"]),
            "boolean order": lambda p: p["units"][0].update(sequence=True),
            "partial": lambda p: p["questions"].pop(),
            "reused pool slot": lambda p: p["questions"][5].update(pool="guided"),
            "reused question": lambda p: p["questions"][5].update(question=copy.deepcopy(p["questions"][0]["question"])),
            "unknown batch": lambda p: p.update(batch_id="unreviewed_future_batch"),
            "unreviewed locale": lambda p: p["locales"].append("ja"),
        }
        for label, mutate in mutations.items():
            pack = catalog_fixture(review.FOUR_TRACKS_BATCH)
            mutate(pack)
            with self.subTest(mutation=label), self.assertRaises(ValueError):
                review.validate_pack(pack)

    def test_exact_content_identity_includes_hints_and_both_languages(self):
        row = sample()
        review.validate_question(row)
        for mutation in ("hint", "translation", "answer"):
            changed = copy.deepcopy(row)
            if mutation == "hint":
                changed["question"]["hints"][0][0] += " Check every group."
            elif mutation == "translation":
                changed["question"]["question"][1] += "请计算总数。"
            else:
                changed["question"]["correct"] = 1
            with self.subTest(mutation=mutation), self.assertRaises(ValueError):
                review.validate_question(changed)

    def test_blind_disagreement_and_changed_options_block_release(self):
        question = sample()["question"]
        record = {"id": question["id"], "input_sha256": review.digest(review.blind_input(question)),
                  "answer_en": 2, "answer_zh": 2, "unique": True,
                  "proof_en": "The two disjoint groups contain 7 + 5 = 12 tokens.",
                  "proof_zh": "两个互不重叠的组共有七加五等于十二枚。"}
        review.validate_blind_answer(question, record)
        bad = {**record, "answer_zh": 1}
        with self.assertRaises(ValueError):
            review.validate_blind_answer(question, bad)
        changed = copy.deepcopy(question)
        changed["options"][0][1] = "十二"
        with self.assertRaises(ValueError):
            review.validate_blind_answer(changed, record)

    def test_editorial_binding_prevents_moving_an_approved_question(self):
        row = sample()
        record = {"id": row["question"]["id"], "assignment_sha256": review.digest(row),
                  "checks": {key: "PASS" for key in review.EDITORIAL_CHECKS},
                  "notes": "Synthetic arithmetic fixture; the two group sizes are combined once."}
        review.validate_editorial_assignment(row, record)
        for key, value in (("unit_id", "numbers-cycles"), ("pool", "checkpoint"), ("position", 2)):
            with self.subTest(key=key), self.assertRaises(ValueError):
                review.validate_editorial_assignment({**row, key: value}, record)

    def test_a_missing_role_or_reused_agent_is_not_independent_review(self):
        reports = [{"role": role, "agent": "/root/" + role,
                    "model": "test fixture", "evidence_id": "synthetic_test_" + role}
                   for role in ("author", "blind", "editorial")]
        review.validate_provenance(reports)
        with self.assertRaises(ValueError):
            review.validate_provenance(reports[:2])
        reports[2]["agent"] = reports[0]["agent"]
        with self.assertRaises(ValueError):
            review.validate_provenance(reports)

    def test_partial_course_cannot_be_described_as_sixty_questions(self):
        units = [{"id": identifier, "track_id": data[0], "sequence": data[1], "lesson_id": data[2]}
                 for identifier, data in review.UNITS.items()]
        with self.assertRaises(ValueError):
            review.validate_pack({"schema_version": "vq_curated_course_v1", "batch_id": review.BATCH,
                                  "locales": ["en", "zh-CN"], "units": units, "questions": [sample()]})


if __name__ == "__main__":
    unittest.main()
