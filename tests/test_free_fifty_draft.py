"""No-network tests for bounded fifty-puzzle free draft production."""
from datetime import date, timedelta
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import free_fifty_draft as fifty


def fake_row(index):
    return {
        "question": [f"Which option solves independent creative puzzle {index}?", f"以下哪个选项解决独立原创谜题{index}？"],
        "options": [[str(index+k),str(index+k)] for k in range(4)],
        "correct": 0,
        "explanation": [f"The first candidate is defined as correct in fixture {index}.", f"模拟数据中第{index}题的第一个选项被标记为正确。"],
        "category": "logic",
        "difficulty": "medium"
    }


class Response:
    def __init__(self, body):
        self.body = body

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def read(self, *args):
        return json.dumps(self.body).encode()


class FiftyDraftTests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root=Path(temp.name)
        self.day="2026-12-09"

    def test_preflight_prevents_empty_keys_and_malformed_banks_without_spend(self):
        with patch.dict("os.environ", {"OPENAI_API_KEY": "", "GITHUB_ACTIONS": "false"}):
            result = fifty.preflight(self.root, self.day)
        self.assertFalse(result["ready"])
        self.assertEqual(result["reason"], "api_key_missing_or_invalid")
        self.assertFalse((self.root / fifty.LEDGER).exists())
        with patch.dict("os.environ", {"OPENAI_API_KEY": "sk-" + "x"*32,
                                      "GITHUB_ACTIONS": "false"}):
            result = fifty.preflight(self.root, self.day)
            self.assertEqual(result["reason"], "request_or_public_bank_invalid")
            with patch("free_fifty_draft.public_baseline", return_value={"knownstem"}):
                result = fifty.preflight(self.root, self.day)
            self.assertTrue(result["ready"])
            self.assertEqual(result["target"], 50)
            self.assertEqual(result["request_batch_count"], 5)
            self.assertFalse(result["paid_request_made"])
            self.assertFalse(result["ledger_changed"])
            self.assertFalse((self.root / fifty.LEDGER).exists())
            fifty.reserve(self.root,self.day)
            with patch("free_fifty_draft.public_baseline", return_value={"knownstem"}):
                result=fifty.preflight(self.root,self.day)
            self.assertEqual(result["reason"], "budget_or_day_reserved")
            self.assertFalse(result["ready"])

    def test_api_request_is_bounded_and_prompts_ten_original_free_only(self):
        for index in range(5):
            body=fifty.request(self.day,index)
            packet=json.loads(body)
            self.assertEqual(packet["max_output_tokens"],6500)
            self.assertFalse(packet["store"])
            self.assertIn("TEN ORIGINAL",packet["instructions"])
            self.assertIn("adult",packet["instructions"])
            self.assertEqual(packet["model"],fifty.MODEL)
            self.assertLessEqual(len(body),fifty.MAX_INPUT_BYTES)
        with self.assertRaises(ValueError):
            fifty.request(self.day,5)

    def test_reserve_once_and_immutable_cap(self):
        self.assertTrue(fifty.inspect(self.root,self.day)["can_reserve"])
        fifty.reserve(self.root,self.day)
        self.assertFalse(fifty.inspect(self.root,self.day)["can_reserve"])
        with self.assertRaises(ValueError):
            fifty.reserve(self.root,self.day)
        self.assertFalse(fifty.inspect(self.root,self.day)["public_publishing_allowed"])
        self.assertEqual(fifty.ledger(self.root)["days"][self.day]["reserved_usd"],0.18)

    def test_month_and_total_caps_stop_all_later_requests(self):
        first=date(2026,12,1)
        for i in range(25):
            day=(first+timedelta(days=i)).isoformat()
            self.assertTrue(fifty.inspect(self.root,day)["can_reserve"])
            fifty.reserve(self.root,day)
        next_day=(first+timedelta(days=25)).isoformat()
        self.assertFalse(fifty.inspect(self.root,next_day)["can_reserve"])
        self.assertFalse(fifty.inspect(self.root,"2027-01-01")["can_reserve"] is False and fifty.CAP_TOTAL_USD < 25*0.18)
        # Reserve another two days in the next month; aggregate $5 cap now blocks after two.
        fifty.reserve(self.root,"2027-01-01")
        fifty.reserve(self.root,"2027-01-02")
        self.assertFalse(fifty.inspect(self.root,"2027-01-03")["can_reserve"])

    def test_missing_reservation_or_key_never_calls_provider(self):
        with patch.dict("os.environ",{"OPENAI_API_KEY":"sk-fixture","GITHUB_ACTIONS":"false"}):
            with self.assertRaises(ValueError):
                fifty.generate(self.root,self.day,True,lambda *a,**k:self.fail("Provider called"))
        fifty.reserve(self.root,self.day)
        with patch.dict("os.environ",{"OPENAI_API_KEY":"","GITHUB_ACTIONS":"false"}):
            with self.assertRaises(ValueError):
                fifty.generate(self.root,self.day,True,lambda *a,**k:self.fail("Provider called"))
        self.assertEqual(fifty.ledger(self.root)["days"][self.day]["state"],"reserved")

    def test_exactly_five_approved_sized_batches_yield_fifty_unpublished(self):
        fifty.reserve(self.root,self.day)
        index=0
        def sender(req,timeout=0):
            nonlocal index
            assert timeout<=120
            batch=[fake_row(index*10+i) for i in range(10)]
            index+=1
            return Response({"status":"completed", "usage":{"input_tokens":450,"output_tokens":3500},
                "output":[{"content":[{"type":"output_text","text":json.dumps({"questions":batch})}]}]})
        with patch.dict("os.environ",{"OPENAI_API_KEY":"sk-fixture","GITHUB_ACTIONS":"false"}):
            with patch("free_fifty_draft.public_baseline",return_value=set()):
                with patch("free_fifty_draft.validated_rows",side_effect=lambda rows, known, expected_count=5: rows):
                    result=fifty.generate(self.root,self.day,True,sender)
        self.assertEqual(index,5)
        self.assertEqual(result["drafted"],50)
        self.assertFalse(result["published"])
        self.assertEqual(fifty.ledger(self.root)["days"][self.day]["state"],"generated")
        self.assertFalse((self.root/"drafts"/f"free-fifty-recovery-{self.day}.json").exists())
        doc=json.loads((self.root/"drafts"/f"free-fifty-{self.day}.json").read_text())
        self.assertEqual(len(doc["questions"]),50)
        self.assertFalse(doc["publication_authorized"])
        self.assertIn("HUMAN_EDITORIAL_REVIEW",doc["status"])
        with self.assertRaises(ValueError):
            fifty.generate(self.root,self.day,True,sender)

    def test_partial_quality_failures_preserve_valid_unpublished_candidates(self):
        fifty.reserve(self.root,self.day)
        count=0
        def sender(req,timeout=0):
            nonlocal count
            batch=[fake_row(count*10+i) for i in range(10)]
            count+=1
            return Response({"status":"completed",
                "usage":{"input_tokens":450,"output_tokens":3500},
                "output":[{"content":[{"type":"output_text",
                    "text":json.dumps({"questions":batch})}]}]})
        def validate(rows, known, expected_count=5):
            if rows[0]["question"][0].endswith(("0?", "10?", "20?", "30?", "40?")):
                raise ValueError("Synthetic editorial rejection")
            return rows
        with patch.dict("os.environ",{"OPENAI_API_KEY":"sk-fixture","GITHUB_ACTIONS":"false"}):
            with patch("free_fifty_draft.public_baseline",return_value=set()):
                with patch("free_fifty_draft.validated_rows",side_effect=validate):
                    result=fifty.generate(self.root,self.day,True,sender)
        self.assertEqual(count,5)
        self.assertEqual(result["drafted"],45)
        self.assertEqual(result["rejected"],5)
        self.assertFalse(result["published"])
        output=json.loads((self.root/"drafts"/f"free-fifty-{self.day}.json").read_text())
        self.assertEqual(output["requested_count"],50)
        self.assertEqual(output["accepted_count"],45)
        self.assertEqual(output["rejected_count"],5)
        self.assertFalse(output["publication_authorized"])

    def test_later_batch_failure_preserves_prior_paid_validated_candidates(self):
        fifty.reserve(self.root,self.day)
        calls=0
        def sender(req,timeout=0):
            nonlocal calls
            calls+=1
            if calls==2:
                raise ValueError("Synthetic second batch outage")
            candidates=[fake_row(i) for i in range(10)]
            return Response({"status":"completed",
                "usage":{"input_tokens":450,"output_tokens":3500},
                "output":[{"content":[{"type":"output_text",
                    "text":json.dumps({"questions":candidates})}]}]})
        with patch.dict("os.environ",{"OPENAI_API_KEY":"sk-fixture","GITHUB_ACTIONS":"false"}):
            with patch("free_fifty_draft.public_baseline",return_value=set()):
                with patch("free_fifty_draft.validated_rows",
                           side_effect=lambda rows, known, expected_count=1: rows):
                    with self.assertRaisesRegex(ValueError,"Synthetic second batch outage"):
                        fifty.generate(self.root,self.day,True,sender)
        self.assertEqual(calls,2)
        artifact=self.root/"drafts"/f"free-fifty-recovery-{self.day}.json"
        self.assertTrue(artifact.is_file())
        content=json.loads(artifact.read_text())
        self.assertEqual(content["completed_batches"],1)
        self.assertEqual(content["accepted_count"],10)
        self.assertEqual(content["requested_count"],50)
        self.assertFalse(content["publication_authorized"])
        self.assertTrue(content["requires_manual_recovery_review"])
        self.assertEqual(len(content["questions"]),10)
        self.assertIn("NOT_PUBLISHABLE",content["status"])
        self.assertFalse((self.root/"drafts"/f"free-fifty-{self.day}.json").exists())
        self.assertEqual(fifty.ledger(self.root)["days"][self.day]["state"],"failed")
        self.assertFalse(fifty.inspect(self.root,self.day)["can_reserve"])

    def test_first_provider_error_consumes_day_reservation_without_retry(self):
        fifty.reserve(self.root,self.day)
        with patch.dict("os.environ",{"OPENAI_API_KEY":"sk-fixture","GITHUB_ACTIONS":"false"}):
            def fail(*args,**kwargs):
                raise ValueError("Simulated provider error")
            with patch("free_fifty_draft.public_baseline",return_value=set()):
                with self.assertRaisesRegex(ValueError,"Simulated"):
                    fifty.generate(self.root,self.day,True,fail)
        self.assertEqual(fifty.ledger(self.root)["days"][self.day]["state"],"failed")
        self.assertFalse(fifty.inspect(self.root,self.day)["can_reserve"])

if __name__=="__main__":
    unittest.main()
