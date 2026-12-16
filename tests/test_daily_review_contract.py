"""Review-contract regression tests; no provider calls or production reads."""
from __future__ import annotations

from contextlib import redirect_stderr, redirect_stdout
import copy
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest
import urllib.error
from unittest.mock import patch

import daily_question_pipeline as pipeline
import daily_question_quality as quality
from tests.test_daily_question_quality import candidate, blind, editorial
from tests.test_daily_question_pipeline import FakeAI, FakeGateway, provider_response, write_public_fixture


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


class ProviderResponseStatusContractTests(unittest.TestCase):
    def test_noncompleted_responses_raise_fixed_codes_without_partial_content(self):
        marker = "PRIVATE_PARTIAL_RESPONSE_MUST_NOT_REACH_LOGS"
        cases = (("incomplete", "ai_response_incomplete"),
                 ("failed", "ai_response_not_completed"),
                 (marker, "ai_response_not_completed"),
                 (None, "ai_response_not_completed"))
        for status, expected in cases:
            response = {
                "status": status,
                "incomplete_details": {"reason": marker},
                "output": [{"content": [{"type": "output_text", "text": marker}]}],
            }
            with self.subTest(status=status), self.assertRaises(quality.QualityError) as caught:
                pipeline.response_body(response)
            self.assertEqual(caught.exception.code, expected)
            self.assertEqual(str(caught.exception), expected)
            self.assertNotIn(marker, str(caught.exception))
        self.assertEqual(pipeline.response_body(provider_response({"ok": True})), {"ok": True})

    def test_incomplete_paid_response_keeps_reported_usage_and_only_records_fixed_code(self):
        marker = "PRIVATE_PARTIAL_RESPONSE_MUST_NOT_REACH_LOGS"
        response = provider_response({}, usage={"input_tokens": 200, "output_tokens": 6500})
        response["status"] = "incomplete"
        response["incomplete_details"] = {"reason": marker}
        response["output"][0]["content"][0]["text"] = marker
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            write_public_fixture(root)
            gateway = FakeGateway()
            ai = pipeline.PaidAI(
                gateway, "2026-12-11", "sk-offline-placeholder-never-sent",
                transport=lambda *args, **kwargs: response,
            )
            output, errors = io.StringIO(), io.StringIO()
            with redirect_stdout(output), redirect_stderr(errors):
                result = pipeline.DailyPipeline(gateway, ai, root).run("2026-12-11", max_batches=1)
            self.assertFalse(result["complete"])
            self.assertEqual(result["accepted"], {"free": 0, "premium": 0})
            self.assertEqual(gateway.accepted, [])
            self.assertEqual(ai.calls, 1)
            self.assertEqual(len(gateway.attempts), 1)
            self.assertEqual(gateway.attempts[0]["error_code"], "quality_ai_response_incomplete")
            reservation = next(iter(gateway.reservations.values()))
            self.assertEqual(reservation["liability"], pipeline.reported_cost(response))
            self.assertEqual(reservation["outcome"], "completed")
            combined = output.getvalue() + errors.getvalue() + json.dumps(gateway.calls)
            self.assertNotIn(marker, combined)


class OutputLimitRecordingAI(FakeAI):
    def __init__(self):
        super().__init__()
        self.requests = []

    def invoke(self, stage, tier, payload):
        self.requests.append((stage, tier, payload))
        return super().invoke(stage, tier, payload)


class TierOutputBudgetContractTests(unittest.TestCase):
    def test_actual_tier_requests_use_supported_caps_and_reserve_their_full_output_liability(self):
        expected = {
            ("generate", "free"): 6500,
            ("blind", "free"): 4200,
            ("editorial", "free"): 4200,
            ("generate", "premium"): 12000,
            ("blind", "premium"): 8000,
            ("editorial", "premium"): 6500,
        }
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            write_public_fixture(root)
            gateway, ai = FakeGateway(), OutputLimitRecordingAI()
            with redirect_stdout(io.StringIO()):
                result = pipeline.DailyPipeline(gateway, ai, root).run("2026-12-11", max_batches=2)
        self.assertEqual(pipeline.BATCH_SIZE, 5)
        self.assertEqual(result["accepted"], {"free": 5, "premium": 5})
        self.assertEqual(len(ai.requests), 6)
        self.assertEqual({(stage, tier): payload["max_output_tokens"]
                          for stage, tier, payload in ai.requests}, expected)
        for stage, tier, payload in ai.requests:
            with self.subTest(stage=stage, tier=tier):
                cap = expected[(stage, tier)]
                self.assertEqual(payload["max_output_tokens"], cap)
                self.assertEqual(payload["service_tier"], "default")
                accounting = FakeGateway()
                observed = []
                response = provider_response({"ok": True})

                def provider(*args, **kwargs):
                    self.assertEqual(len(accounting.reservations), 1)
                    reservation = next(iter(accounting.reservations.values()))
                    self.assertEqual(reservation["outcome"], "reserved")
                    self.assertEqual(reservation["max_cost_usd"], pipeline.maximum_cost(payload))
                    self.assertGreater(reservation["max_cost_usd"],
                                       cap * pipeline.OUTPUT_USD_PER_M / 1_000_000)
                    observed.append(kwargs["body"]["max_output_tokens"])
                    return response

                paid = pipeline.PaidAI(accounting, "2026-12-11",
                                       "sk-offline-placeholder-never-sent", transport=provider)
                body, _ = paid.invoke(stage, tier, payload)
                self.assertEqual(body, {"ok": True})
                self.assertEqual(observed, [cap])
                self.assertEqual([action for action, _ in accounting.calls],
                                 ["reserve_call", "settle_call"])
                reservation = next(iter(accounting.reservations.values()))
                self.assertEqual(reservation["liability"], pipeline.reported_cost(response))



def diagnostic_error(status, detail):
    return urllib.error.HTTPError(
        "https://api.openai.com/v1/responses", status,
        "PRIVATE_HTTP_MESSAGE_MUST_NOT_LEAK", {},
        io.BytesIO(json.dumps({"error": detail}).encode()),
    )


class ProviderDiagnosticContractTests(unittest.TestCase):
    def test_known_codes_types_and_parameters_map_to_fixed_diagnostic_labels(self):
        cases = (
            ({"param": "service_tier", "code": "unsupported_value"},
             "openai_http_400_service_tier_unsupported_value"),
            ({"param": "text.format.schema", "code": "invalid_json_schema"},
             "openai_http_400_schema_invalid_json_schema"),
            ({"param": "max_output_tokens", "code": "unsupported_value"},
             "openai_http_400_max_output_tokens_unsupported_value"),
            ({"param": "model", "code": "invalid_value"},
             "openai_http_400_model_invalid_value"),
            ({"param": "input", "code": "context_length_exceeded"},
             "openai_http_400_input_context_length_exceeded"),
            ({"param": "reasoning.effort", "code": "unsupported_value"},
             "openai_http_400_reasoning_effort_unsupported_value"),
            ({"param": "response_format.json_schema.schema", "type": "invalid_request_error"},
             "openai_http_400_schema_invalid_request"),
            ({"code": "unsupported_parameter"},
             "openai_http_400_unsupported_parameter"),
        )
        for detail, expected in cases:
            detail = {**detail, "message": "PRIVATE_QUESTION_AND_SECRET_MUST_NOT_LEAK"}
            with self.subTest(expected=expected):
                reason = pipeline.provider_error_reason(diagnostic_error(400, detail))
                self.assertEqual(reason, expected)
                self.assertNotIn("PRIVATE", reason)
                self.assertLessEqual(len(reason), 80)

    def test_credit_exhaustion_aliases_and_specific_spend_limits_remain_distinguishable(self):
        for field in ("code", "type"):
            for code in ("credit_balance_exhausted", "insufficient_quota", "billing_hard_limit_reached"):
                with self.subTest(field=field, code=code):
                    self.assertEqual(pipeline.provider_error_reason(diagnostic_error(429, {field: code})),
                                     "openai_credit_exhausted")
            for code in ("organization_spend_limit_exceeded", "project_spend_limit_exceeded",
                         "api_key_spend_limit_exceeded", "organization_usage_limit_exceeded"):
                with self.subTest(field=field, code=code):
                    self.assertEqual(pipeline.provider_error_reason(diagnostic_error(429, {field: code})),
                                     "openai_" + code)

    def test_specific_limit_code_precedes_broad_quota_type(self):
        for code in ("organization_spend_limit_exceeded", "project_spend_limit_exceeded",
                     "api_key_spend_limit_exceeded", "organization_usage_limit_exceeded"):
            with self.subTest(code=code):
                error = diagnostic_error(429, {"code": code, "type": "insufficient_quota"})
                self.assertEqual(pipeline.provider_error_reason(error), "openai_" + code)

    def test_unknown_and_malformed_error_values_never_enter_diagnostic_output(self):
        marker = "sk-PRIVATE_KEY_AND_PRIVATE_QUESTION_BODY"
        cases = (
            {"message": marker, "code": marker, "type": marker, "param": marker},
            {"message": marker, "code": [marker], "type": {"value": marker}, "param": [marker]},
            {"message": marker},
        )
        for detail in cases:
            reason = pipeline.provider_error_reason(diagnostic_error(400, detail))
            self.assertEqual(reason, "openai_http_400")
            self.assertNotIn(marker, reason)
        detail = {"message": marker, "code": "unsupported_value", "param": marker}
        self.assertEqual(pipeline.provider_error_reason(diagnostic_error(400, detail)),
                         "openai_http_400_unsupported_value")

    def test_error_body_read_is_bounded_and_bad_json_falls_back_without_echoing(self):
        class RecordingBody(io.BytesIO):
            def __init__(self, body):
                super().__init__(body)
                self.sizes = []

            def read(self, size=-1):
                self.sizes.append(size)
                return super().read(size)

        marker = b"PRIVATE_QUESTION_BODY"
        stream = RecordingBody(b'{"error":{"message":"' + marker * 10000 + b'"}}')
        error = urllib.error.HTTPError("https://api.openai.com/v1/responses", 400,
                                       "PRIVATE_HTTP_MESSAGE", {}, stream)
        self.assertEqual(pipeline.provider_error_reason(error), "openai_http_400")
        self.assertEqual(len(stream.sizes), 1)
        self.assertTrue(0 < stream.sizes[0] <= 8192)
        invalid = urllib.error.HTTPError("https://api.openai.com/v1/responses", 400,
                                         "PRIVATE_HTTP_MESSAGE", {}, io.BytesIO(marker))
        self.assertEqual(pipeline.provider_error_reason(invalid), "openai_http_400")

    def test_http_400_pauses_once_with_default_tier_and_failed_settlement(self):
        gateway, observed = FakeGateway(), []
        marker = "PRIVATE_KEY_OR_QUESTION_MUST_NOT_REACH_LOGS"

        def provider(*args, **kwargs):
            observed.append(kwargs["body"]["service_tier"])
            self.assertEqual(len(gateway.reservations), 1)
            raise diagnostic_error(400, {"message": marker, "code": "unsupported_value",
                                         "param": "service_tier", "type": "invalid_request_error"})

        ai = pipeline.PaidAI(gateway, "2026-12-11", "sk-offline-placeholder-never-sent",
                             transport=provider)
        payload = pipeline.api_payload("Return an object.", {},
                                       pipeline.object_schema({"ok": {"type": "boolean"}}),
                                       "diagnostic_fixture", 100)
        output, errors = io.StringIO(), io.StringIO()
        with redirect_stdout(output), redirect_stderr(errors):
            with self.assertRaises(pipeline.PipelinePaused) as caught:
                ai.invoke("generate", "premium", payload)
        self.assertEqual(observed, ["default"])
        self.assertEqual(ai.calls, 1)
        self.assertEqual(str(caught.exception), "openai_http_400_service_tier_unsupported_value")
        self.assertTrue(caught.exception.__suppress_context__)
        self.assertEqual([action for action, _ in gateway.calls], ["reserve_call", "settle_call"])
        reservation = next(iter(gateway.reservations.values()))
        self.assertEqual(reservation["outcome"], "failed")
        self.assertEqual(reservation["liability"], 0)
        combined = output.getvalue() + errors.getvalue() + str(caught.exception) + json.dumps(gateway.calls)
        self.assertNotIn(marker, combined)
        self.assertNotIn("PRIVATE_HTTP_MESSAGE", combined)
        self.assertNotIn(ai.key, combined)


class StructuralFeedbackAI(FakeAI):
    def __init__(self, malformed_type=False):
        super().__init__()
        self.malformed_type = malformed_type
        self.feedback = []

    def invoke(self, stage, tier, payload):
        if stage == "generate":
            self.feedback.append(json.loads(payload["input"])["recent_failures"])
        body, request_id = super().invoke(stage, tier, payload)
        if stage == "generate" and self.generations == 1:
            if self.malformed_type:
                body["questions"][0] = None
            else:
                body["questions"][0]["correct"] = True
        return body, request_id


class StructuralQualityFeedbackTests(unittest.TestCase):
    def test_replacement_receives_stable_quality_code_or_generic_structure_without_candidate_text(self):
        for malformed_type, code in ((False, "quality_invalid_answer_index"), (True, "structure")):
            with self.subTest(code=code), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                write_public_fixture(root)
                gateway, ai = FakeGateway(), StructuralFeedbackAI(malformed_type)
                with redirect_stdout(io.StringIO()):
                    result = pipeline.DailyPipeline(gateway, ai, root).run("2026-12-11", max_batches=3)
                self.assertEqual(result["accepted"], {"free": 9, "premium": 5})
                self.assertEqual(ai.feedback[0], {})
                self.assertEqual(ai.feedback[1], {})  # premium does not inherit free-only diagnostics
                self.assertEqual(ai.feedback[2], {code: 1})
                for generated in ai.generated:
                    self.assertNotIn(generated["question"][0], json.dumps(ai.feedback))



class ProviderPhraseDiagnosticTests(unittest.TestCase):
    def test_only_anchored_known_error_phrases_produce_fixed_categories(self):
        cases = (
            ("Request timed out while processing.", "timeout"),
            ("The request exceeded the maximum processing time.", "timeout"),
            ("Processing time limit exceeded.", "timeout"),
            ("Failed to generate a valid response.", "output_generation"),
            ("The model failed to generate a response.", "output_generation"),
            ("The model produced invalid content.", "output_generation"),
            ("Could not parse the model output as JSON.", "output_generation"),
            ("Could not parse a valid JSON object.", "output_generation"),
            ("Invalid schema for response_format.", "schema"),
            ("This model's maximum context length is 100000 tokens.", "context"),
            ("The requested service tier is not supported.", "service_tier"),
            ("Your request was rejected as a result of our safety system.", "moderation"),
            ("You exceeded your current quota.", "access_or_spend"),
            ("Your project has reached its spend limit.", "access_or_spend"),
        )
        marker = "PRIVATE_QUESTION_BODY_AND_KEY"
        for message, category in cases:
            with self.subTest(category=category, message=message):
                result = pipeline.provider_error_diagnostic(diagnostic_error(
                    400, {"message": message + " " + marker, "type": "invalid_request_error"}))
                self.assertEqual(result["message_category"], category)
                self.assertEqual(result["reason"], "openai_http_400_message_" + category)
                self.assertLessEqual(len(result["reason"]), 80)
                self.assertNotIn(marker, json.dumps(result))
                self.assertFalse(result["code_known"])
                self.assertFalse(result["param_known"])

    def test_quoted_or_mentioned_phrases_remain_unclassified(self):
        messages = (
            '"Request timed out while processing."',
            "'The model produced invalid content.'",
            chr(96) + "Failed to generate a response." + chr(96),
            'The input contains the phrase "Request timed out".',
            'The user wrote: "Invalid schema for response_format".',
            'Example text: "You exceeded your current quota".',
            "Could not parse the user sentence about JSON failures.",
            "Invalid schema is a phrase appearing in the submitted text.",
            "Review the quoted text:\nThe model failed to generate a response.",
            None,
            {"message": "Request timed out"},
        )
        for message in messages:
            with self.subTest(message=message):
                result = pipeline.provider_error_diagnostic(diagnostic_error(
                    400, {"message": message, "type": "invalid_request_error"}))
                self.assertEqual(result["message_category"], "none")
                self.assertEqual(result["reason"], "openai_http_400_invalid_request")

    def test_specific_code_or_parameter_precedes_message_classification(self):
        cases = (
            ({"code": "context_length_exceeded"}, "openai_http_400_context_length_exceeded"),
            ({"param": "service_tier"}, "openai_http_400_service_tier_invalid_request"),
        )
        for detail, reason in cases:
            result = pipeline.provider_error_diagnostic(diagnostic_error(
                400, {**detail, "message": "Request timed out. PRIVATE_BODY",
                      "type": "invalid_request_error"}))
            self.assertEqual(result["message_category"], "none")
            self.assertEqual(result["reason"], reason)
        result = pipeline.provider_error_diagnostic(diagnostic_error(
            400, {"code": "PRIVATE_UNKNOWN_CODE", "param": "PRIVATE_UNKNOWN_PARAM",
                  "message": "The model produced invalid output. PRIVATE_BODY"}))
        self.assertTrue(result["code_present"])
        self.assertTrue(result["param_present"])
        self.assertFalse(result["code_known"])
        self.assertFalse(result["param_known"])
        self.assertEqual(result["reason"], "openai_http_400_message_output_generation")
        self.assertNotIn("PRIVATE", json.dumps(result))

    def test_policy_detail_exposes_only_presence_and_fixed_error_type(self):
        allowed = ("potentially_unintended_data_transfer", "potentially_unintended_data_access",
                   "potentially_unintended_destructive_activity", "other")
        for kind in (*allowed, "PRIVATE_UNKNOWN_POLICY_TYPE"):
            result = pipeline.provider_error_diagnostic(diagnostic_error(
                400, {"type": "invalid_request_error",
                      "misalignment": {"error_type": kind, "explanation": "PRIVATE_POLICY_EXPLANATION"}}))
            self.assertTrue(result["has_policy_detail"])
            self.assertEqual(result["policy_error_type"], kind if kind in allowed else "unknown")
            self.assertEqual(result["reason"], "openai_http_400_invalid_request")
            self.assertNotIn("PRIVATE", json.dumps(result))
        result = pipeline.provider_error_diagnostic(diagnostic_error(
            400, {"misalignment": "PRIVATE_POLICY_DETAIL"}))
        self.assertTrue(result["has_policy_detail"])
        self.assertEqual(result["policy_error_type"], "unknown")
        self.assertNotIn("PRIVATE", json.dumps(result))


class FailedRequestMetadataTests(unittest.TestCase):
    def test_http_400_logs_only_fixed_categories_and_request_shape_without_retry(self):
        marker = "PRIVATE_QUESTION_BODY_AND_SECRET"
        gateway, calls = FakeGateway(), []
        schema = pipeline.object_schema({"ok": {"type": "boolean"}})
        payload = pipeline.api_payload(marker, {"question": marker + "中文"},
                                       schema, "private_input_fixture", 12000)

        def provider(*args, **kwargs):
            calls.append(True)
            raise diagnostic_error(400, {
                "code": marker, "param": marker, "type": "invalid_request_error",
                "message": "The model produced invalid content. " + marker,
            })

        ai = pipeline.PaidAI(gateway, "2026-12-11", "sk-offline-placeholder-never-sent",
                             transport=provider)
        output, errors = io.StringIO(), io.StringIO()
        with redirect_stdout(output), redirect_stderr(errors), \
                patch.object(pipeline.time, "monotonic", side_effect=[100.0, 130.53]):
            with self.assertRaises(pipeline.PipelinePaused) as caught:
                ai.invoke("generate", "premium", payload)
        self.assertEqual(calls, [True])
        self.assertEqual(str(caught.exception), "openai_http_400_message_output_generation")
        metadata = json.loads(output.getvalue())
        self.assertEqual(set(metadata), {
            "event", "http_status", "stage", "tier", "elapsed_seconds", "input_bytes",
            "max_output_tokens", "schema_sha256", "reason", "code_present", "code_known",
            "param_present", "param_known", "message_category", "has_policy_detail", "policy_error_type",
            "provider_code_shape", "message_hints", "retryable_overload",
        })
        self.assertEqual(metadata["event"], "provider_request_failed")
        self.assertEqual(metadata["stage"], "generate")
        self.assertEqual(metadata["tier"], "premium")
        self.assertEqual(metadata["elapsed_seconds"], 30.53)
        self.assertEqual(metadata["input_bytes"], len(payload["input"].encode("utf-8")))
        self.assertEqual(metadata["max_output_tokens"], 12000)
        self.assertEqual(metadata["schema_sha256"], hashlib.sha256(pipeline.json_bytes(schema)).hexdigest())
        self.assertTrue(metadata["code_present"])
        self.assertFalse(metadata["code_known"])
        self.assertTrue(metadata["param_present"])
        self.assertFalse(metadata["param_known"])
        self.assertEqual(next(iter(gateway.reservations.values()))["outcome"], "failed")
        self.assertEqual(next(iter(gateway.reservations.values()))["liability"], 0)
        combined = output.getvalue() + errors.getvalue() + str(caught.exception) + json.dumps(gateway.calls)
        self.assertNotIn(marker, combined)
        self.assertNotIn(ai.key, combined)
        self.assertNotIn("PRIVATE_HTTP_MESSAGE", combined)

    def test_metadata_never_echoes_unknown_stage_tier_or_output_setting(self):
        marker = "PRIVATE_UNKNOWN_SETTING"
        payload = pipeline.api_payload("Return an object.", {"question": marker},
                                       pipeline.object_schema({}), "metadata_fixture", 100)
        payload["max_output_tokens"] = marker
        result = pipeline.failed_request_metadata(payload, marker, marker, 0.1)
        self.assertEqual(result["stage"], "unknown")
        self.assertEqual(result["tier"], "unknown")
        self.assertIsNone(result["max_output_tokens"])
        self.assertNotIn(marker, json.dumps(result))



class FiniteProviderEvidenceTests(unittest.TestCase):
    def test_machine_codes_preserve_only_fixed_technical_words(self):
        cases = (
            ("response_schema_validation_failed", "response_schema_validation_failed"),
            ("request_privatecredential_failed", "request_x_failed"),
            ("sk-secretcredential", "unrecognized"),
            ("PRIVATE_QUESTION_BODY", "unrecognized"),
            ("opaqueprivatecontent", "unrecognized"),
            (None, "none"),
            ({"code": "private"}, "unrecognized"),
        )
        for value, expected in cases:
            with self.subTest(value=value):
                self.assertEqual(pipeline.provider_code_shape(value), expected)
        diagnostic = pipeline.provider_error_diagnostic(diagnostic_error(
            400, {"type": "invalid_request_error", "code": "response_schema_validation_failed",
                  "message": "PRIVATE_QUESTION_BODY"}))
        self.assertEqual(diagnostic["provider_code_shape"], "response_schema_validation_failed")
        self.assertEqual(diagnostic["reason"], "openai_http_400_invalid_request")
        self.assertNotIn("PRIVATE", json.dumps(diagnostic))

    def test_message_flags_are_fixed_vocabulary_and_never_change_pause_reason(self):
        message = "Private prefix PRIVATE_QUESTION_BODY; output JSON schema validation failed after generation."
        diagnostic = pipeline.provider_error_diagnostic(diagnostic_error(
            400, {"type": "invalid_request_error", "message": message}))
        self.assertEqual(diagnostic["message_hints"],
                         ["json", "schema", "generation", "output", "validation"])
        self.assertEqual(diagnostic["message_category"], "none")
        self.assertEqual(diagnostic["reason"], "openai_http_400_invalid_request")
        self.assertNotIn("PRIVATE", json.dumps(diagnostic))
        self.assertEqual(pipeline.provider_message_hints(None), [])
        self.assertEqual(pipeline.provider_message_hints("x" * 2048 + " JSON"), [])


class AdaptiveResponseLimitTests(unittest.TestCase):
    def test_incomplete_reasons_have_fixed_codes_and_never_echo_partial_output(self):
        marker = "PRIVATE_TRUNCATED_MODEL_RESPONSE"
        cases = (
            ({"reason": "max_output_tokens"}, "ai_response_output_limit"),
            ({"reason": "content_filter"}, "ai_response_content_filtered"),
            ({"reason": marker}, "ai_response_incomplete"),
            ({}, "ai_response_incomplete"),
            (None, "ai_response_incomplete"),
            (marker, "ai_response_incomplete"),
        )
        for details, expected in cases:
            response = {
                "status": "incomplete", "incomplete_details": details,
                "output": [{"content": [{"type": "output_text", "text": marker}]}],
            }
            with self.subTest(expected=expected), self.assertRaises(quality.QualityError) as caught:
                pipeline.response_body(response)
            self.assertEqual(caught.exception.code, expected)
            self.assertEqual(str(caught.exception), expected)
            self.assertNotIn(marker, str(caught.exception))

    def test_recognized_incomplete_responses_preserve_reported_usage_settlement(self):
        for reason in ("max_output_tokens", "content_filter"):
            with self.subTest(reason=reason):
                response = provider_response({}, usage={"input_tokens": 200, "output_tokens": 12000})
                response["status"] = "incomplete"
                response["incomplete_details"] = {"reason": reason}
                response["output"][0]["content"][0]["text"] = "PRIVATE_PARTIAL_OUTPUT"
                gateway = FakeGateway()
                ai = pipeline.PaidAI(
                    gateway, "2026-12-11", "sk-offline-placeholder-never-sent",
                    transport=lambda *args, **kwargs: response,
                )
                payload = pipeline.api_payload(
                    "Return an object.", {}, pipeline.object_schema({}), "accounting_fixture", 12000,
                )
                with self.assertRaises(quality.QualityError):
                    ai.invoke("generate", "premium", payload)
                reservation = next(iter(gateway.reservations.values()))
                self.assertEqual(reservation["outcome"], "completed")
                self.assertEqual(reservation["liability"], pipeline.reported_cost(response))
                self.assertEqual([action for action, _ in gateway.calls], ["reserve_call", "settle_call"])
                self.assertNotIn("PRIVATE_PARTIAL_OUTPUT", json.dumps(gateway.calls))


class AdaptiveBatchAI(FakeAI):
    partial_marker = "PRIVATE_TRUNCATED_MODEL_RESPONSE"

    def __init__(self, *, limited_tier="premium", limited_stage="generate",
                 failures=1, reason="max_output_tokens", pause=False, first_number=0):
        super().__init__(first_number=first_number)
        self.limited_tier, self.limited_stage = limited_tier, limited_stage
        self.remaining_failures, self.reason, self.pause = failures, reason, pause
        self.generation_requests = []
        self.failed_stems = []

    def invoke(self, stage, tier, payload):
        data = json.loads(payload["input"])
        if stage == "generate":
            self.generation_requests.append({
                "tier": tier, "count": data["count"],
                "schema": copy.deepcopy(payload["text"]["format"]["schema"]),
                "max_output_tokens": payload["max_output_tokens"],
            })
        if tier == self.limited_tier and stage == self.limited_stage and self.remaining_failures:
            self.remaining_failures -= 1
            self.calls += 1
            if stage != "generate":
                self.failed_stems.extend(item["question"][0] for item in data)
            if self.pause:
                raise pipeline.PipelinePaused("openai_http_400_invalid_request")
            pipeline.response_body({
                "status": "incomplete", "incomplete_details": {"reason": self.reason},
                "output": [{"content": [{"type": "output_text", "text": self.partial_marker}]}],
            })
            raise AssertionError("An incomplete response must never return a candidate body")
        return super().invoke(stage, tier, payload)


class AdaptiveBatchBehaviorTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        write_public_fixture(self.root)

    def run_worker(self, gateway, ai, targets, **kwargs):
        output, errors = io.StringIO(), io.StringIO()
        with patch.object(pipeline, "TARGETS", targets), redirect_stdout(output), redirect_stderr(errors):
            result = pipeline.DailyPipeline(gateway, ai, self.root).run("2026-12-11", **kwargs)
        logs = output.getvalue() + errors.getvalue()
        events = [json.loads(line) for line in output.getvalue().splitlines() if line.strip()]
        batches = [event for event in events if event.get("event") == "daily_batch_quality"]
        self.assertNotIn(AdaptiveBatchAI.partial_marker, logs + json.dumps(gateway.calls))
        return result, batches, logs

    def counts(self, ai, tier):
        return [item["count"] for item in ai.generation_requests if item["tier"] == tier]

    def test_output_limits_shrink_only_affected_tier_and_bound_each_schema_until_quota(self):
        for limited_tier in ("free", "premium"):
            with self.subTest(limited_tier=limited_tier):
                gateway = FakeGateway()
                ai = AdaptiveBatchAI(limited_tier=limited_tier, failures=2)
                original_schema = copy.deepcopy(pipeline.GENERATION_SCHEMA)
                result, batches, _ = self.run_worker(gateway, ai, {"free": 7, "premium": 7})
                other = "free" if limited_tier == "premium" else "premium"
                self.assertEqual(result["accepted"], {"free": 7, "premium": 7})
                self.assertEqual(result["reason"], "quota_accepted")
                self.assertEqual(len(gateway.accepted), 14)
                self.assertEqual(self.counts(ai, limited_tier), [5, 3, 2, 2, 2, 1])
                self.assertEqual(self.counts(ai, other), [5, 2])
                failures = [row for row in batches
                            if "quality_ai_response_output_limit" in row["rejection_reason_counts"]]
                self.assertEqual([row["tier"] for row in failures], [limited_tier, limited_tier])
                self.assertEqual([row["next_batch_size"] for row in failures], [3, 2])
                self.assertTrue(all(row["rejection_reason_counts"] ==
                                    {"quality_ai_response_output_limit": 1} for row in failures))
                for request in ai.generation_requests:
                    array = request["schema"]["properties"]["questions"]
                    self.assertEqual(array["minItems"], 1)
                    self.assertEqual(array["maxItems"], request["count"])
                    self.assertEqual(request["max_output_tokens"],
                                     12000 if request["tier"] == "premium" else 6500)
                self.assertEqual(pipeline.GENERATION_SCHEMA, original_schema)
                self.assertEqual(pipeline.BATCH_SIZE, 5)
                self.assertEqual(len({quality.content_fingerprint(item["question"])
                                      for item in gateway.accepted}), 14)

    def test_repeated_output_limits_reach_one_without_zero_sized_requests(self):
        gateway, ai = FakeGateway(), AdaptiveBatchAI(failures=4)
        result, batches, _ = self.run_worker(gateway, ai, {"free": 1, "premium": 5})
        self.assertEqual(result["accepted"], {"free": 1, "premium": 5})
        self.assertEqual(self.counts(ai, "premium"), [5, 3, 2, 1, 1, 1, 1, 1, 1])
        self.assertTrue(all(row["requested_count"] >= 1 for row in batches))
        self.assertTrue(all(row["next_batch_size"] >= 1 for row in batches))

    def test_output_limit_during_either_review_discards_batch_and_replenishes(self):
        for stage in ("blind", "editorial"):
            with self.subTest(stage=stage):
                gateway, ai = FakeGateway(), AdaptiveBatchAI(limited_stage=stage)
                result, batches, logs = self.run_worker(gateway, ai, {"free": 1, "premium": 6})
                self.assertEqual(result["accepted"], {"free": 1, "premium": 6})
                self.assertEqual(self.counts(ai, "premium"), [5, 3, 3])
                self.assertEqual(len(ai.failed_stems), 5)
                stored = json.dumps(gateway.calls)
                for stem in ai.failed_stems:
                    self.assertNotIn(stem, stored)
                    self.assertNotIn(stem, logs)
                failure = next(row for row in batches if
                               row["rejection_reason_counts"].get("quality_ai_response_output_limit"))
                self.assertEqual(failure["received_count"], 5)
                self.assertEqual(failure["accepted_this_batch"], 0)
                self.assertEqual(failure["rejected_this_batch"], 5)

    def test_unknown_and_content_filter_incomplete_reasons_do_not_shrink(self):
        for reason, code in (("PRIVATE_UNRECOGNIZED_REASON", "quality_ai_response_incomplete"),
                             ("content_filter", "quality_ai_response_content_filtered")):
            with self.subTest(code=code):
                gateway, ai = FakeGateway(), AdaptiveBatchAI(reason=reason)
                result, batches, logs = self.run_worker(gateway, ai, {"free": 1, "premium": 5})
                self.assertEqual(result["accepted"], {"free": 1, "premium": 5})
                self.assertEqual(self.counts(ai, "premium"), [5, 5])
                failure = next(row for row in batches if row["rejection_reason_counts"].get(code))
                self.assertEqual(failure["next_batch_size"], 5)
                self.assertEqual(failure["received_count"], 0)
                self.assertEqual(failure["rejection_reason_counts"], {code: 1})
                self.assertNotIn("PRIVATE_UNRECOGNIZED_REASON", logs + json.dumps(gateway.calls))

    def test_checkpoint_resumes_only_missing_quota_and_new_worker_resets_batch_default(self):
        gateway, first = FakeGateway(), AdaptiveBatchAI()
        targets = {"free": 8, "premium": 10}
        result, _, _ = self.run_worker(gateway, first, targets, max_batches=4)
        self.assertEqual(result["reason"], "checkpoint_retry_scheduled")
        self.assertEqual(result["accepted"], {"free": 8, "premium": 3})
        checkpoint = copy.deepcopy(gateway.accepted)
        second = AdaptiveBatchAI(failures=0, first_number=1000)
        resumed, _, _ = self.run_worker(gateway, second, targets)
        self.assertEqual(resumed["accepted"], targets)
        self.assertEqual(self.counts(second, "free"), [])
        self.assertEqual(self.counts(second, "premium"), [5, 2])
        self.assertEqual(gateway.accepted[:len(checkpoint)], checkpoint)
        self.assertEqual(len(gateway.accepted), 18)

    def test_batch_reason_counts_are_deltas_and_do_not_log_failed_questions(self):
        gateway, ai = FakeGateway(), FakeAI(failures=True)
        _, batches, logs = self.run_worker(
            gateway, ai, {"free": 10, "premium": 10}, max_batches=3,
        )
        self.assertEqual([row["rejection_reason_counts"] for row in batches], [
            {"quality_duplicate_options": 1},
            {"independent_answer_disagrees": 1},
            {"explanation_correct": 1, "editorial_rejected": 1},
        ])
        self.assertEqual([row["rejected_this_batch"] for row in batches], [1, 1, 1])
        self.assertEqual([row["accepted_this_batch"] for row in batches], [4, 4, 4])
        self.assertEqual(len(ai.rejected_stems), 3)
        for stem in ai.rejected_stems:
            self.assertNotIn(stem, logs + json.dumps(gateway.calls))

    def test_batches_with_zero_valid_candidates_still_report_fixed_reason_counts(self):
        class ZeroYieldAI(FakeAI):
            def __init__(self, mode):
                super().__init__()
                self.mode, self.stages, self.failed_stems = mode, [], []

            def invoke(self, stage, tier, payload):
                self.stages.append(stage)
                body, identifier = super().invoke(stage, tier, payload)
                if stage == "generate":
                    self.failed_stems.extend(row["question"][0] for row in body["questions"])
                    if self.mode == "structure":
                        for row in body["questions"]:
                            row["correct"] = True
                if stage == "blind" and self.mode == "blind":
                    for row in body["results"]:
                        row["unique_en"] = False
                if stage == "editorial" and self.mode == "editorial":
                    for row in body["results"]:
                        row["explanation_correct"] = False
                        row["verdict"] = "reject"
                return body, identifier

        for mode, expected, stages in (
            ("structure", "quality_invalid_answer_index", ["generate"]),
            ("blind", "ambiguous_answer", ["generate", "blind"]),
            ("editorial", "explanation_correct", ["generate", "blind", "editorial"]),
        ):
            with self.subTest(mode=mode):
                gateway, ai = FakeGateway(), ZeroYieldAI(mode)
                result, batches, logs = self.run_worker(
                    gateway, ai, {"free": 5, "premium": 5}, max_batches=1,
                )
                self.assertEqual(result["accepted"], {"free": 0, "premium": 0})
                self.assertEqual(ai.stages, stages)
                self.assertEqual(len(batches), 1)
                self.assertEqual(batches[0]["received_count"], 5)
                self.assertEqual(batches[0]["accepted_this_batch"], 0)
                self.assertEqual(batches[0]["rejected_this_batch"], 5)
                expected_reasons = {expected: 5}
                if mode == "editorial":
                    expected_reasons["editorial_rejected"] = 5
                self.assertEqual(batches[0]["rejection_reason_counts"], expected_reasons)
                self.assertEqual(len(gateway.attempts), 1)
                self.assertEqual(gateway.attempts[0]["error_code"], "rejected_" + expected)
                self.assertEqual(gateway.attempts[0]["rejected_count"], 5)
                self.assertLessEqual(len(gateway.attempts[0]["error_code"]), 80)
                self.assertEqual(sum(action == "record_attempt" for action, _ in gateway.calls), 1)
                for stem in ai.failed_stems:
                    self.assertNotIn(stem, logs + json.dumps(gateway.calls))

    def test_private_attempt_uses_batch_dominant_reason_and_keeps_partial_success_code(self):
        class BatchDiagnosticAI(FakeAI):
            def invoke(self, stage, tier, payload):
                body, identifier = super().invoke(stage, tier, payload)
                if stage == "generate":
                    for index, row in enumerate(body["questions"]):
                        if self.generations < 4 or index == 0:
                            self.rejected_stems.add(row["question"][0])
                        if self.generations <= 2:
                            row["correct"] = True
                elif stage == "blind" and self.generations == 3:
                    for index, row in enumerate(body["results"]):
                        row["unique_en"] = False
                        if index < 2:
                            row["answer_en"] = (row["answer_en"] + 1) % 4
                elif stage == "editorial" and self.generations == 4:
                    body["results"][0]["explanation_correct"] = False
                return body, identifier

        gateway, ai = FakeGateway(), BatchDiagnosticAI()
        result, batches, logs = self.run_worker(
            gateway, ai, {"free": 10, "premium": 10}, max_batches=4,
        )
        self.assertEqual(result["accepted"], {"free": 0, "premium": 2})
        self.assertEqual(ai.calls, 7)
        self.assertEqual([row["error_code"] for row in gateway.attempts], [
            "rejected_quality_invalid_answer_index",
            "rejected_quality_invalid_answer_index",
            "rejected_ambiguous_answer",
            "quality_replenishment",
        ])
        self.assertEqual([row["rejected_count"] for row in gateway.attempts], [5, 5, 3, 1])
        self.assertEqual(sum(action == "record_attempt" for action, _ in gateway.calls), 4)
        self.assertEqual(batches[2]["rejection_reason_counts"],
                         {"ambiguous_answer": 3, "independent_answer_disagrees": 2})
        self.assertEqual(len(gateway.accepted), 2)
        self.assertEqual(len(ai.rejected_stems), 14)
        for stem in ai.rejected_stems:
            self.assertNotIn(stem, logs + json.dumps(gateway.calls))

    def test_unknown_http_400_still_pauses_without_retry_or_batch_adjustment(self):
        gateway, ai = FakeGateway(), AdaptiveBatchAI(pause=True)
        result, batches, _ = self.run_worker(gateway, ai, {"free": 5, "premium": 5})
        self.assertEqual(result["reason"], "openai_http_400_invalid_request")
        self.assertFalse(result["complete"])
        self.assertEqual(result["accepted"], {"free": 5, "premium": 0})
        self.assertEqual(self.counts(ai, "premium"), [5])
        self.assertEqual(batches[-1]["next_batch_size"], 5)
        self.assertEqual(batches[-1]["rejection_reason_counts"], {})


class DailyWorkerConcurrencyContractTests(unittest.TestCase):
    def test_pull_requests_are_isolated_while_paid_events_keep_one_global_group(self):
        workflow = (Path(__file__).resolve().parents[1] /
                    ".github/workflows/daily-question-generation.yml").read_text(encoding="utf-8")
        lines = workflow.splitlines()
        start = lines.index("concurrency:")
        group = lines[start + 1].strip()
        expected = ("group: " + chr(36) + "{{ github.event_name == 'pull_request' && "
                    "format('viralquiz-reviewed-daily-pr-{0}', github.event.pull_request.number) "
                    "|| 'viralquiz-reviewed-daily-50-100' }}")
        self.assertEqual(group, expected)
        self.assertEqual(lines[start + 2].strip(), "cancel-in-progress: false")


class BoundReviewIdentityContractTests(unittest.TestCase):
    def test_review_schema_copies_exact_batch_ids_hashes_and_count_without_mutating_defaults(self):
        rows = [candidate(identifier="binding-row-" + str(index), tier="premium")
                for index in range(3)]
        for base in (quality.BLIND_REVIEW_SCHEMA, quality.EDITORIAL_REVIEW_SCHEMA):
            original = copy.deepcopy(base)
            first = pipeline.review_schema(base, rows[:2])
            second = pipeline.review_schema(base, rows[2:])
            for schema, batch in ((first, rows[:2]), (second, rows[2:])):
                results = schema["properties"]["results"]
                self.assertEqual((results["minItems"], results["maxItems"]), (len(batch), len(batch)))
                properties = results["items"]["properties"]
                self.assertEqual(properties["id"]["enum"], [row["id"] for row in batch])
                self.assertEqual(properties["candidate_sha256"]["enum"],
                                 [quality.snapshot_fingerprint(row) for row in batch])
                self.assertEqual(results["items"]["required"],
                                 base["properties"]["results"]["items"]["required"])
                schema_text = json.dumps(schema, ensure_ascii=False)
                for row in rows:
                    for field in ("question", "explanation"):
                        for text in row[field]:
                            self.assertNotIn(text, schema_text)
                    for hint in row["hints"]:
                        for text in hint:
                            self.assertNotIn(text, schema_text)
            first["properties"]["results"]["items"]["properties"]["id"]["enum"].append("mutation")
            self.assertEqual(base, original)
            self.assertNotIn("mutation", json.dumps(second))
            self.assertNotIn(rows[0]["id"], json.dumps(second))

    def test_actual_review_requests_bind_filtered_batches_and_keep_free_blind_inputs_private(self):
        original_blind = copy.deepcopy(quality.BLIND_REVIEW_SCHEMA)
        original_editorial = copy.deepcopy(quality.EDITORIAL_REVIEW_SCHEMA)
        private = candidate(identifier="existing-private-premium-record", tier="premium")
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            write_public_fixture(root)
            gateway, ai = FakeGateway(), OutputLimitRecordingAI()
            gateway.accepted.append({"id": private["id"], "question": copy.deepcopy(private)})
            ai.failures = True
            with redirect_stdout(io.StringIO()):
                result = pipeline.DailyPipeline(gateway, ai, root).run("2026-12-11", max_batches=2)
        self.assertEqual(result["accepted"], {"free": 4, "premium": 5})
        reviews = [(stage, tier, payload) for stage, tier, payload in ai.requests
                   if stage in ("blind", "editorial")]
        self.assertEqual([(stage, tier, len(json.loads(payload["input"])))
                          for stage, tier, payload in reviews],
                         [("blind", "free", 4), ("editorial", "free", 4),
                          ("blind", "premium", 5), ("editorial", "premium", 4)])
        for stage, tier, payload in reviews:
            data = json.loads(payload["input"])
            results = payload["text"]["format"]["schema"]["properties"]["results"]
            properties = results["items"]["properties"]
            self.assertEqual((results["minItems"], results["maxItems"]), (len(data), len(data)))
            self.assertEqual(properties["id"]["enum"], [row["id"] for row in data])
            self.assertEqual(properties["candidate_sha256"]["enum"],
                             [row["candidate_sha256"] for row in data])
            if stage == "blind":
                for row in data:
                    self.assertEqual(set(row), {"id", "candidate_sha256", "question", "options"})
                for field in ("answer_en", "answer_zh"):
                    self.assertEqual(properties[field]["enum"], [-1, 0, 1, 2, 3])
            if tier == "free":
                text = json.dumps(payload, ensure_ascii=False)
                self.assertNotIn(private["id"], text)
                self.assertNotIn(quality.snapshot_fingerprint(private), text)
                for stem in private["question"]:
                    self.assertNotIn(stem, text)
        self.assertEqual(quality.BLIND_REVIEW_SCHEMA, original_blind)
        self.assertEqual(quality.EDITORIAL_REVIEW_SCHEMA, original_editorial)

    def test_in_enum_wrong_pair_and_duplicate_ids_still_fail_local_review_checks(self):
        rows = [candidate(identifier="pair-binding-a"), candidate(identifier="pair-binding-b")]
        cases = (
            (quality.BLIND_REVIEW_SCHEMA, blind, quality.validate_blind_results),
            (quality.EDITORIAL_REVIEW_SCHEMA, editorial, quality.validate_editorial_results),
        )
        for base, make_review, validate in cases:
            schema = pipeline.review_schema(base, rows)
            fields = schema["properties"]["results"]["items"]["properties"]
            wrong_pair = [make_review(row) for row in rows]
            wrong_pair[0]["candidate_sha256"] = wrong_pair[1]["candidate_sha256"]
            self.assertIn(wrong_pair[0]["id"], fields["id"]["enum"])
            self.assertIn(wrong_pair[0]["candidate_sha256"], fields["candidate_sha256"]["enum"])
            with self.assertRaises(quality.QualityError) as mismatch:
                validate({"results": wrong_pair}, rows)
            self.assertEqual(mismatch.exception.code, "review_snapshot_mismatch")
            duplicated = [make_review(rows[0]), make_review(rows[0])]
            with self.assertRaises(quality.QualityError) as duplicate:
                validate({"results": duplicated}, rows)
            self.assertEqual(duplicate.exception.code, "unknown_or_duplicate_review_id")
            with self.assertRaises(quality.QualityError) as incomplete:
                validate({"results": [make_review(rows[0])]}, rows)
            self.assertEqual(incomplete.exception.code, "incomplete_review_results")
        disagreement = [blind(row) for row in rows]
        disagreement[0]["answer_en"] = (rows[0]["correct"] + 1) % 4
        decision = quality.validate_blind_results({"results": disagreement}, rows)[rows[0]["id"]]
        self.assertFalse(decision["passed"])
        self.assertIn("independent_answer_disagrees", decision["reason_codes"])


class OverloadRetryContractTests(unittest.TestCase):
    private_marker = "PRIVATE_PROVIDER_DETAIL_AND_QUESTION"
    header_marker = "PRIVATE_RETRY_HEADER_MUST_NOT_BE_LOGGED"

    def payload(self):
        return pipeline.api_payload(
            "Return an object.", {"question": self.private_marker},
            pipeline.object_schema({"ok": {"type": "boolean"}}), "overload_fixture", 100,
        )

    def error(self, *, status=503, detail=None, header=None):
        if detail is None:
            detail = {"code": "server_is_overloaded", "type": "service_unavailable_error"}
        error = diagnostic_error(status, {"message": self.private_marker, **detail})
        error.headers["X-Private-Diagnostic"] = self.header_marker
        if header is not None:
            error.headers["Retry-After"] = header
        return error

    def paid(self, gateway, provider):
        return pipeline.PaidAI(gateway, "2026-12-11",
                               "sk-offline-placeholder-never-sent", transport=provider)

    def assert_private(self, output, errors, gateway, exception=""):
        logged = output.getvalue() + errors.getvalue() + json.dumps(gateway.calls) + str(exception)
        self.assertNotIn(self.private_marker, logged)
        self.assertNotIn(self.header_marker, logged)
        self.assertNotIn("sk-offline-placeholder-never-sent", logged)
        self.assertNotIn("PRIVATE_HTTP_MESSAGE", logged)

    def test_known_overload_then_success_keeps_both_reservations_and_the_same_stage_payload(self):
        gateway, requests = FakeGateway(), []
        payload = self.payload()
        response = provider_response({"ok": True})

        def provider(*args, **kwargs):
            requests.append(copy.deepcopy(kwargs["body"]))
            self.assertEqual(len(gateway.reservations), len(requests))
            current = list(gateway.reservations.values())[-1]
            self.assertEqual(current["outcome"], "reserved")
            self.assertEqual((current["stage"], current["tier"]), ("blind", "premium"))
            if len(requests) == 1:
                raise self.error(header=self.header_marker)
            self.assertEqual(list(gateway.reservations.values())[0]["outcome"], "uncertain")
            return response

        ai = self.paid(gateway, provider)
        output, errors = io.StringIO(), io.StringIO()
        with redirect_stdout(output), redirect_stderr(errors), patch.object(pipeline.time, "sleep") as sleep:
            body, identifier = ai.invoke("blind", "premium", payload)
        self.assertEqual(body, {"ok": True})
        self.assertEqual(identifier, response["id"])
        self.assertEqual(ai.calls, 2)
        self.assertEqual(requests, [payload, payload])
        sleep.assert_called_once_with(2)
        reservations = list(gateway.reservations.values())
        self.assertEqual(len({row["request_key"] for row in reservations}), 2)
        self.assertEqual([row["outcome"] for row in reservations], ["uncertain", "completed"])
        self.assertEqual(reservations[0]["liability"], pipeline.maximum_cost(payload))
        self.assertEqual(reservations[1]["liability"], pipeline.reported_cost(response))
        self.assertEqual([action for action, _ in gateway.calls],
                         ["reserve_call", "settle_call", "reserve_call", "settle_call"])
        metadata = json.loads(output.getvalue())
        self.assertEqual(metadata["reason"], "openai_http_503_server_is_overloaded")
        self.assertTrue(metadata["code_known"])
        self.assertTrue(metadata["retryable_overload"])
        self.assert_private(output, errors, gateway)

    def test_three_overloads_stop_without_fourth_reservation_or_third_sleep(self):
        gateway, calls = FakeGateway(), []
        payload = self.payload()

        def provider(*args, **kwargs):
            calls.append(True)
            raise self.error()

        ai = self.paid(gateway, provider)
        output, errors = io.StringIO(), io.StringIO()
        with redirect_stdout(output), redirect_stderr(errors), patch.object(pipeline.time, "sleep") as sleep:
            with self.assertRaises(pipeline.PipelinePaused) as caught:
                ai.invoke("blind", "premium", payload)
        self.assertEqual(str(caught.exception), "openai_http_503_server_is_overloaded")
        self.assertEqual(ai.calls, 3)
        self.assertEqual(len(calls), 3)
        self.assertEqual([call.args[0] for call in sleep.call_args_list], [2, 4])
        self.assertEqual(len(gateway.reservations), 3)
        self.assertTrue(all(row["outcome"] == "uncertain" and
                            row["liability"] == pipeline.maximum_cost(payload)
                            for row in gateway.reservations.values()))
        self.assertEqual([action for action, _ in gateway.calls],
                         ["reserve_call", "settle_call"] * 3)
        self.assert_private(output, errors, gateway, caught.exception)

    def test_budget_denial_before_second_transport_preserves_first_uncertain_liability(self):
        gateway, calls = FakeGateway(), []
        payload = self.payload()

        def provider(*args, **kwargs):
            calls.append(True)
            gateway.budget_allowed = False
            raise self.error()

        ai = self.paid(gateway, provider)
        output, errors = io.StringIO(), io.StringIO()
        with redirect_stdout(output), redirect_stderr(errors), patch.object(pipeline.time, "sleep"):
            with self.assertRaises(pipeline.PipelinePaused) as caught:
                ai.invoke("blind", "premium", payload)
        self.assertEqual(str(caught.exception), "monthly_budget_cap")
        self.assertEqual(ai.calls, 1)
        self.assertEqual(calls, [True])
        self.assertEqual(len(gateway.reservations), 1)
        reservation = next(iter(gateway.reservations.values()))
        self.assertEqual(reservation["outcome"], "uncertain")
        self.assertEqual(reservation["liability"], pipeline.maximum_cost(payload))
        self.assertEqual([action for action, _ in gateway.calls],
                         ["reserve_call", "settle_call", "reserve_call"])
        self.assert_private(output, errors, gateway, caught.exception)

    def test_unknown_auth_credit_param_and_policy_errors_do_not_retry(self):
        cases = [
            (400, {"type": "invalid_request_error", "code": self.private_marker}),
            (401, {"type": "authentication_error", "code": "invalid_api_key"}),
            (503, {"type": "service_unavailable_error", "code": self.private_marker}),
            (503, {"type": "server_error", "code": "server_error"}),
            (400, {"type": "service_unavailable_error", "code": "server_is_overloaded"}),
            (503, {"type": "authentication_error", "code": "server_is_overloaded"}),
            (503, {"type": "service_unavailable_error", "code": "server_is_overloaded", "param": "input"}),
            (503, {"type": "service_unavailable_error", "code": "server_is_overloaded",
                   "misalignment": {"error_type": "potentially_unintended_data_access",
                                    "explanation": self.private_marker}}),
        ]
        cases.extend((429, {"code": code, "type": "insufficient_quota"}) for code in (
            "credit_balance_exhausted", "insufficient_quota", "billing_hard_limit_reached",
            "api_key_spend_limit_exceeded",
        ))
        for status, detail in cases:
            with self.subTest(status=status, code=detail["code"]):
                gateway, calls = FakeGateway(), []
                payload = self.payload()

                def provider(*args, **kwargs):
                    calls.append(True)
                    raise self.error(status=status, detail=detail, header="1")

                ai = self.paid(gateway, provider)
                output, errors = io.StringIO(), io.StringIO()
                with redirect_stdout(output), redirect_stderr(errors), \
                        patch.object(pipeline.time, "sleep") as sleep:
                    with self.assertRaises(pipeline.PipelinePaused) as caught:
                        ai.invoke("blind", "premium", payload)
                self.assertEqual(ai.calls, 1)
                self.assertEqual(calls, [True])
                sleep.assert_not_called()
                self.assertEqual(len(gateway.reservations), 1)
                reservation = next(iter(gateway.reservations.values()))
                self.assertEqual(reservation["outcome"], "uncertain" if status >= 500 else "failed")
                self.assertEqual(reservation["liability"],
                                 pipeline.maximum_cost(payload) if status >= 500 else 0)
                self.assertFalse(json.loads(output.getvalue())["retryable_overload"])
                self.assert_private(output, errors, gateway, caught.exception)

    def test_retry_after_accepts_bounded_ascii_seconds_and_http_dates(self):
        now = datetime(2026, 12, 11, 0, 0, 0, 500000, tzinfo=timezone.utc)
        cases = (
            ("0", 0), ("1", 1), (" 5 ", 5), ("60", 60), ("61", 61),
            (None, None), ("-1", None), ("1.5", None), ("NaN", None), ("inf", None),
            ("1e3", None), ("１２", None), ("5" * 129, None), (" " * 129 + "5", None),
            (self.header_marker, None), ({"private": self.header_marker}, None),
        )
        for header, expected in cases:
            with self.subTest(expected=expected):
                self.assertEqual(pipeline.retry_after_seconds(header, now=now), expected)
        future = format_datetime(now + timedelta(seconds=10), usegmt=True)
        past = format_datetime(now - timedelta(seconds=10), usegmt=True)
        self.assertEqual(pipeline.retry_after_seconds(future, now=now), 10)
        self.assertEqual(pipeline.retry_after_seconds(past, now=now), 0)

    def test_valid_retry_after_is_a_minimum_wait_with_a_sixty_second_ceiling(self):
        for header, expected in (("0", 2), ("1", 2), ("5", 5), ("60", 60)):
            with self.subTest(header=header):
                gateway, calls = FakeGateway(), []

                def provider(*args, **kwargs):
                    calls.append(True)
                    if len(calls) == 1:
                        raise self.error(header=header)
                    return provider_response({"ok": True})

                ai = self.paid(gateway, provider)
                with redirect_stdout(io.StringIO()), patch.object(pipeline.time, "sleep") as sleep:
                    body, _ = ai.invoke("blind", "premium", self.payload())
                self.assertEqual(body, {"ok": True})
                self.assertEqual(ai.calls, 2)
                sleep.assert_called_once_with(expected)
        far_date = format_datetime(datetime.now(timezone.utc) + timedelta(minutes=5), usegmt=True)
        for header in ("61", "999999999", far_date):
            with self.subTest(header=header):
                gateway, calls = FakeGateway(), []

                def provider(*args, **kwargs):
                    calls.append(True)
                    raise self.error(header=header)

                ai = self.paid(gateway, provider)
                with redirect_stdout(io.StringIO()), patch.object(pipeline.time, "sleep") as sleep:
                    with self.assertRaises(pipeline.PipelinePaused) as caught:
                        ai.invoke("blind", "premium", self.payload())
                self.assertEqual(str(caught.exception), "openai_http_503_server_is_overloaded")
                self.assertEqual(ai.calls, 1)
                self.assertEqual(calls, [True])
                self.assertEqual(len(gateway.reservations), 1)
                self.assertEqual(next(iter(gateway.reservations.values()))["outcome"], "uncertain")
                sleep.assert_not_called()

    def test_settlement_or_response_parsing_failure_never_starts_another_attempt(self):
        class SettlementFailGateway(FakeGateway):
            def call(self, action, payload):
                if action == "settle_call":
                    self.calls.append((action, copy.deepcopy(payload)))
                    raise pipeline.PipelinePaused("ledger_settlement_unavailable")
                return super().call(action, payload)

        gateway, calls = SettlementFailGateway(), []

        def overloaded_provider(*args, **kwargs):
            calls.append(True)
            raise self.error()

        ai = self.paid(gateway, overloaded_provider)
        with redirect_stdout(io.StringIO()), patch.object(pipeline.time, "sleep") as sleep:
            with self.assertRaises(pipeline.PipelinePaused) as caught:
                ai.invoke("blind", "premium", self.payload())
        self.assertEqual(str(caught.exception), "ledger_settlement_unavailable")
        self.assertEqual(calls, [True])
        self.assertEqual(ai.calls, 1)
        self.assertEqual(len(gateway.reservations), 1)
        self.assertEqual(next(iter(gateway.reservations.values()))["outcome"], "reserved")
        sleep.assert_not_called()

        gateway = FakeGateway()
        response = provider_response({"ok": True})
        response["output"][0]["content"][0]["text"] = self.private_marker
        ai = self.paid(gateway, lambda *args, **kwargs: response)
        output, errors = io.StringIO(), io.StringIO()
        with redirect_stdout(output), redirect_stderr(errors), patch.object(pipeline.time, "sleep") as sleep:
            with self.assertRaises(ValueError):
                ai.invoke("blind", "premium", self.payload())
        self.assertEqual(ai.calls, 1)
        self.assertEqual(len(gateway.reservations), 1)
        reservation = next(iter(gateway.reservations.values()))
        self.assertEqual(reservation["outcome"], "completed")
        self.assertEqual(reservation["liability"], pipeline.reported_cost(response))
        sleep.assert_not_called()
        self.assert_private(output, errors, gateway)


if __name__ == "__main__":
    unittest.main()
