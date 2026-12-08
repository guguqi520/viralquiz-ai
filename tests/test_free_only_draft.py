"""Synthetic-only free draft tests: no external API or payment."""
from datetime import date
import copy
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import free_only_draft as free

def rows():
    return [{
        "question":[f"What is the sum of 30 and {i+20}?  Explain your calculation.",
                    f"三十加上{i+20}是多少？请根据运算选择正确答案。"],
        "options":[[str(50+i),str(50+i)],
                   [str(51+i),str(51+i)],
                   [str(52+i),str(52+i)],
                   [str(53+i),str(53+i)]],
        "correct":0,
        "explanation":[f"Thirty plus {20+i} is {50+i} by ordinary addition.",
                       f"因为三十加上{20+i}等于{50+i}，所以第一个选项正确。"],
        "category":"logic",
        "difficulty":"medium"
    } for i in range(5)]

class DummyResponse:
    def __init__(self,data): self.data=data
    def __enter__(self): return self
    def __exit__(self,*a): return False
    def read(self,*a): return json.dumps(self.data).encode()
    def __iter__(self): return iter(self.read().splitlines())

class FreeDraftTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)
        (self.root/"drafts").mkdir()
        self.day="2026-12-09"

    def test_reservation_once_and_hard_monthly_cap(self):
        self.assertTrue(free.inspect(self.root,self.day)["can_reserve"])
        self.assertEqual(free.reserve(self.root,self.day)["reserved_usd"],0.035)
        self.assertFalse(free.inspect(self.root,self.day)["can_reserve"])
        with self.assertRaisesRegex(ValueError,"already reserved"):
            free.reserve(self.root,self.day)
        ledger=free.read_ledger(self.root)
        self.assertEqual(len(ledger["reservations"]),1)
        self.assertFalse(free.inspect(self.root,self.day)["public_publishing_allowed"])

    def test_invalid_calendar_days_cannot_reserve(self):
        for day in ("2026-02-30", "2026-13-01", "0000-01-01"):
            with self.subTest(day=day), self.assertRaisesRegex(ValueError,"Invalid date"):
                free.reserve(self.root,day)
        self.assertFalse((self.root/free.LEDGER).exists())

    def test_malformed_ledger_fails_closed_with_specific_error(self):
        free.reserve(self.root,self.day)
        path=self.root/free.LEDGER
        good=free.read_ledger(self.root)
        for history in ([{}], [[]], ["x"], ["a"*64, "a"*64]):
            broken=copy.deepcopy(good)
            broken["fingerprints"]=history
            path.write_text(json.dumps(broken))
            with self.subTest(history=history), self.assertRaisesRegex(ValueError,"fingerprint history"):
                free.inspect(self.root,self.day)
        broken=copy.deepcopy(good)
        broken["reservations"]["2026-02-30"]=broken["reservations"].pop(self.day)
        path.write_text(json.dumps(broken))
        with self.assertRaisesRegex(ValueError,"Untrusted"):
            free.inspect(self.root,self.day)

    def test_request_is_bounded_and_free_only(self):
        body=free.request_body(self.day)
        model=json.loads(body)
        self.assertEqual(model["max_output_tokens"],3500)
        self.assertTrue(model["store"] is False)
        self.assertIn("No adult/18+",model["instructions"])
        self.assertNotIn("Stripe",model["instructions"])
        self.assertLess(len(body),16000)

    def test_reject_adult_or_duplicate_and_incomplete_rows(self):
        clean_rows=rows()
        self.assertEqual(len(free.validated_rows(clean_rows,set())),5)
        dup=copy.deepcopy(clean_rows)
        dup[1]["question"]=dup[0]["question"]
        with self.assertRaisesRegex(ValueError,"Duplicate"):
            free.validated_rows(dup,set())
        adult=copy.deepcopy(clean_rows)
        adult[0]["question"][0]="What is the correct STI test after unprotected sexual intercourse?"
        with self.assertRaises(ValueError):
            free.validated_rows(adult,set())
        with self.assertRaises(ValueError):
            free.validated_rows(rows()[:4],set())

    def test_paid_generation_without_reservation_must_not_call_provider(self):
        with patch.dict("os.environ",{"OPENAI_API_KEY":"sk-fixture", "GITHUB_ACTIONS":"false"}):
            def never(*a,**k): raise AssertionError("provider called")
            with self.assertRaisesRegex(ValueError,"reservation"):
                free.generate(self.root,self.day,True,never)

    def test_offline_simulated_provider_cannot_publish_and_double_spend(self):
        free.reserve(self.root,self.day)
        response={"status":"completed",
                  "output":[{"content":[{"type":"output_text","text":
                      json.dumps({"questions":rows()},ensure_ascii=False)}]}],
                  "usage":{"input_tokens":500,"output_tokens":1000}}
        def sender(*a,**k): return DummyResponse(response)
        with patch.dict("os.environ",{"OPENAI_API_KEY":"sk-fixture","GITHUB_ACTIONS":"false"}):
            with patch("free_only_draft.public_baseline",return_value=set()):
                result=free.generate(self.root,self.day,True,sender)
            self.assertEqual(result["drafted"],5)
            self.assertFalse(result["published"])
            output=json.loads((self.root/"drafts"/("free-daily-ai-"+self.day+".json")).read_text())
            self.assertFalse(output["publication_authorized"])
            self.assertEqual(free.read_ledger(self.root)["reservations"][self.day]["state"],"generated")
            self.assertEqual(len(free.read_ledger(self.root)["fingerprints"]),10)
            with self.assertRaises(ValueError):
                free.generate(self.root,self.day,True,sender)

    def test_cross_day_hash_blocks_repeat_even_when_bank_is_unchanged(self):
        free.reserve(self.root,self.day)
        fingerprint = free.hashlib.sha256(
            free.clean(rows()[0]["question"][0]).encode("utf-8")).hexdigest()
        ledger=free.read_ledger(self.root)
        ledger["fingerprints"]=[fingerprint]
        (self.root/free.LEDGER).write_text(json.dumps(ledger))
        response={"status":"completed",
                  "output":[{"content":[{"type":"output_text","text":
                      json.dumps({"questions":rows()},ensure_ascii=False)}]}],
                  "usage":{"input_tokens":500,"output_tokens":1000}}
        with patch.dict("os.environ",{"OPENAI_API_KEY":"sk-fixture","GITHUB_ACTIONS":"false"}):
            with patch("free_only_draft.public_baseline",return_value=set()):
                with self.assertRaisesRegex(ValueError,"repeated across days"):
                    free.generate(self.root,self.day,True,lambda *a,**k:DummyResponse(response))
        self.assertEqual(free.read_ledger(self.root)["reservations"][self.day]["state"],"failed")

    def test_provider_failure_consumes_reservation_no_retry(self):
        free.reserve(self.root,self.day)
        def explode(*a,**k): raise ValueError("synthetic failure")
        with patch.dict("os.environ",{"OPENAI_API_KEY":"sk-fixture","GITHUB_ACTIONS":"false"}):
            with self.assertRaisesRegex(ValueError,"synthetic failure"):
                free.generate(self.root,self.day,True,explode)
        self.assertEqual(free.read_ledger(self.root)["reservations"][self.day]["state"],"failed")
        self.assertFalse(free.inspect(self.root,self.day)["can_reserve"])

if __name__=="__main__":unittest.main()
