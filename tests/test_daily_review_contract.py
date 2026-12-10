"""Review-contract regression tests; no provider calls or production reads."""
from __future__ import annotations

from contextlib import redirect_stderr, redirect_stdout
import io
import json
from pathlib import Path
import tempfile
import unittest

import daily_question_pipeline as pipeline
import daily_question_quality as quality
from tests.test_daily_question_quality import candidate, blind, editorial
from tests.test_daily_question_pipeline import FakeAI, FakeGateway, write_public_fixture


class ReviewSchemaContractTests(unittest.TestCase):
    def test_play_score_schema_describes_exactly_the_supported_scale(self):
        properties = quality.EDITORIAL_REVIEW_SCHEMA["properties"]["results"]["items"]["properties"]
        score = properties["play_score"]
        self.assertEqual(score["type"], "integer")
        if "enum" in score:
            self.assertEqual(set(score["enum"]), {1, 2, 3, 4, 5})
        else:
            self.assertEqual(score.get("minimum"), 1)
            self.assertEqual(score.get("maximum"), 5)

    def test_blind_answer_schema_matches_zero_based_parser_and_unanswerable_sentinel(self):
        properties = quality.BLIND_REVIEW_SCHEMA["properties"]["results"]["items"]["properties"]
        for field in ("answer_en", "answer_zh"):
            self.assertEqual(properties[field]["type"], "integer")
            self.assertEqual(set(properties[field]["enum"]), {-1, 0, 1, 2, 3})

    def test_every_in_range_score_parses_and_low_scores_are_normal_rejections(self):
        row = candidate()
        for score in range(1, 6):
            review = editorial(row)
            review["play_score"] = score
            with self.subTest(score=score):
                result = quality.validate_editorial_results({"results": [review]}, [row])[row["id"]]
                self.assertEqual(result["passed"], score >= 3)
                if score < 3:
                    self.assertIn("insufficient_play_value", result["reason_codes"])
        for score in (0, 6, 9, 100, True, "4"):
            review = editorial(row)
            review["play_score"] = score
            with self.subTest(score=score), self.assertRaises(quality.QualityError):
                quality.validate_editorial_results({"results": [review]}, [row])


class PrivateReviewTextContractTests(unittest.TestCase):
    def test_private_proofs_and_notes_allow_normal_mathematical_notation_and_newlines(self):
        row = candidate()
        solver = blind(row)
        solver["brief_proof_en"] = (
            "7 + 5 = 12,\twith 7 < 12 and 12 > 5.\n"
            "A & B are disjoint, so the total is |A| + |B| and is unique."
        )
        solver["brief_proof_zh"] = (
            "两组互不重叠，7 + 5 = 12。\n"
            "数量满足7 < 12且12 > 5，因此总数为 |A| + |B|。"
        )
        review = editorial(row)
        review["notes"] = (
            "The two groups are disjoint.\r\n"
            "A & B have total |A| + |B| = 12, and 5 < 12."
        )
        self.assertTrue(quality.validate_blind_results({"results": [solver]}, [row])[row["id"]]["passed"])
        self.assertTrue(quality.validate_editorial_results({"results": [review]}, [row])[row["id"]]["passed"])

    def test_private_review_text_still_requires_type_nonempty_content_and_length_bounds(self):
        row = candidate()
        invalid = (
            ("brief_proof_en", None),
            ("brief_proof_en", "x" * 19),
            ("brief_proof_en", "x" * 1201),
            ("brief_proof_zh", "证" * 7),
            ("brief_proof_zh", "证" * 851),
            ("notes", None),
            ("notes", "x" * 4),
            ("notes", "x" * 601),
            ("notes", "   \n   "),
        )
        for field, value in invalid:
            with self.subTest(field=field, length=len(value) if isinstance(value, str) else None):
                if field == "notes":
                    review = editorial(row)
                    review[field] = value
                    with self.assertRaises(quality.QualityError):
                        quality.validate_editorial_results({"results": [review]}, [row])
                else:
                    review = blind(row)
                    review[field] = value
                    with self.assertRaises(quality.QualityError):
                        quality.validate_blind_results({"results": [review]}, [row])

    def test_private_review_text_rejects_hidden_controls_and_surrogates(self):
        row = candidate()
        controls = (chr(0), chr(27), chr(127), chr(0x200B), chr(0x202E), chr(0xD800))
        for control in controls:
            for field in ("brief_proof_en", "brief_proof_zh", "notes"):
                with self.subTest(codepoint=ord(control), field=field):
                    if field == "notes":
                        review = editorial(row)
                        review[field] += control
                        with self.assertRaises(quality.QualityError):
                            quality.validate_editorial_results({"results": [review]}, [row])
                    else:
                        review = blind(row)
                        review[field] += control
                        with self.assertRaises(quality.QualityError):
                            quality.validate_blind_results({"results": [review]}, [row])

    def test_public_candidates_keep_browser_text_restrictions(self):
        for character in ("<", ">", "&", "|", chr(10), chr(13)):
            row = candidate()
            row["question"][0] += character + " another condition"
            with self.subTest(codepoint=ord(character)), self.assertRaises(quality.QualityError):
                quality.validate_candidate(row)


class InvalidReviewAI(FakeAI):
    def __init__(self, mode):
        super().__init__()
        self.mode = mode

    def invoke(self, stage, tier, payload):
        body, request_id = super().invoke(stage, tier, payload)
        if stage == "editorial" and self.mode == "invalid_play_score":
            body["results"][0]["play_score"] = 9
            body["results"][0]["notes"] = "PRIVATE_REVIEW_BODY_MUST_NEVER_REACH_LOGS"
        if stage == "blind" and self.mode == "review_snapshot_mismatch":
            body["results"][0]["candidate_sha256"] = "0" * 64
            body["results"][0]["brief_proof_en"] = "PRIVATE_REVIEW_BODY_MUST_NEVER_REACH_LOGS"
        return body, request_id


class PipelineQualityErrorReportingTests(unittest.TestCase):
    def test_quality_failure_records_only_stable_code_and_preserves_no_failed_body(self):
        for code in ("invalid_play_score", "review_snapshot_mismatch"):
            with self.subTest(code=code), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                write_public_fixture(root)
                gateway, ai = FakeGateway(), InvalidReviewAI(code)
                output, errors = io.StringIO(), io.StringIO()
                with redirect_stdout(output), redirect_stderr(errors):
                    result = pipeline.DailyPipeline(gateway, ai, root).run("2026-12-11", max_batches=1)
                self.assertFalse(result["complete"])
                self.assertEqual(result["accepted"], {"free": 0, "premium": 0})
                self.assertEqual(gateway.accepted, [])
                self.assertEqual(len(gateway.attempts), 1)
                self.assertEqual(gateway.attempts[0]["error_code"], "quality_" + code)
                self.assertEqual(gateway.attempts[0]["rejected_count"], pipeline.BATCH_SIZE)
                self.assertNotEqual(gateway.attempts[0]["error_code"], "invalid_ai_response")
                combined = output.getvalue() + errors.getvalue() + json.dumps(gateway.calls, ensure_ascii=False)
                self.assertNotIn("PRIVATE_REVIEW_BODY_MUST_NEVER_REACH_LOGS", combined)
                for generated in ai.generated:
                    self.assertNotIn(generated["question"][0], combined)


if __name__ == "__main__":
    unittest.main()
