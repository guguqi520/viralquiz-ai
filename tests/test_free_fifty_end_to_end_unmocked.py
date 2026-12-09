"""Unmocked 50-candidate review -> reviewed packet -> daily publication staging.

Synthetic ORIGINAL all-ages puzzles only. Does not use a fake quality-gate
pass, publish to GitHub Pages, debit OpenAI, change Stripe or write databases.
"""
from datetime import datetime
import csv
import hashlib
import json
from pathlib import Path
import shutil
import tempfile
import unittest

from free_editorial_packet import FIELDS
from free_fifty_review_bundle import prepare as review_prepare
from free_fifty_release_materialize import prepare as release_prepare

ROOT=Path(__file__).resolve().parents[1]

PUZZLES=[
  {
    "question":[
      "Four parcels A, B, C and D are placed in a line. B is immediately after A, D comes before A, and C is last. Which order is required?",
      "四个包裹 A、B、C、D 排成一列。B 紧跟在 A 后面，D 排在 A 前面，C 排在最后。唯一符合条件的排列是哪一种？"],
    "options":[["D, A, B, C","D、A、B、C"],["A, B, D, C","A、B、D、C"],["D, B, A, C","D、B、A、C"],["D, A, C, B","D、A、C、B"]],
    "correct":0,
    "explanation":[
      "C must be fourth. A and B must stay together in that order, with D before both. Therefore the only valid arrangement is D, A, B, C.",
      "C 必须排第四。A 和 B 必须按 A、B 顺序紧挨着，而 D 又必须排在 A 前面。因此唯一排列是 D、A、B、C。"],
    "category":"logic","difficulty":"medium"
  },
  {
    "question":[
      "Nina, Omar, Pia and Rui finish a race in different places. Nina is ahead of Omar, Omar is ahead of Pia, and Rui is neither last nor ahead of Nina. Who must finish last?",
      "妮娜、奥马尔、皮娅和瑞伊参加比赛，名次各不相同。妮娜领先奥马尔，奥马尔领先皮娅；瑞伊既不是最后一名，也没有领先妮娜。谁一定是最后一名？"],
    "options":[["Nina","妮娜"],["Omar","奥马尔"],["Pia","皮娅"],["Rui","瑞伊"]],
    "correct":2,
    "explanation":[
      "Nina must be before Omar, and Omar before Pia. Rui cannot be last and is after Nina. The only possible final runner is Pia, whether Rui finishes second or third.",
      "妮娜在奥马尔前，奥马尔在皮娅前。瑞伊不是最后，且在妮娜之后。无论瑞伊排第二还是第三，最后一名都只能是皮娅。"],
    "category":"logic","difficulty":"medium"
  }
]

class UnmockedFreeReleaseIntegration(unittest.TestCase):
    def setUp(self):
        handle=tempfile.TemporaryDirectory()
        self.addCleanup(handle.cleanup)
        folder=Path(handle.name)
        self.repo=folder/"repo"
        self.repo.mkdir()
        for name in ("questions.js","ai-questions.json"):
            shutil.copyfile(ROOT/name,self.repo/name)
        (self.repo/"drafts").mkdir()
        self.day="2026-12-09"
        self.draft=self.repo/"drafts"/("free-fifty-"+self.day+".json")
        self.review=folder/"review.csv"
        self.bundle=folder/"private-reviewed.json"
        self.staged=folder/"not-published"
        self.draft.write_text(json.dumps({
            "schema_version":1,"audience":"free",
            "status":"AI_GENERATED_REQUIRES_HUMAN_EDITORIAL_REVIEW",
            "publication_authorized":False,"date":self.day,
            "questions":PUZZLES,"requested_count":50,
            "accepted_count":2,"rejected_count":48
        },ensure_ascii=False),encoding="utf-8")

    def fill_review(self,decision="APPROVE"):
        digest=hashlib.sha256(self.draft.read_bytes()).hexdigest()
        records=[]
        for index,item in enumerate(PUZZLES,1):
            row={field:"" for field in FIELDS}
            row.update({
                "candidate_id":hashlib.sha256((digest+":"+str(index)).encode()).hexdigest()[:16],
                "source_batch":self.draft.name,"position":str(index),
                "category":item["category"],"difficulty":item["difficulty"],
                "question_en":item["question"][0],"question_zh":item["question"][1],
                "suggested_correct_option":"ABCD"[item["correct"]],
                "explanation_en":item["explanation"][0],
                "explanation_zh":item["explanation"][1],
                "fact_check":"PASS","translation_check":"PASS",
                "play_value_check":"PASS","editor_decision":decision,
            })
            for letter,choice in zip("abcd",item["options"]):
                row["option_"+letter+"_en"]=choice[0]
                row["option_"+letter+"_zh"]=choice[1]
            records.append(row)
        with self.review.open("w",newline="",encoding="utf-8-sig") as file:
            writer=csv.DictWriter(file,fieldnames=FIELDS)
            writer.writeheader()
            writer.writerows(records)

    def test_real_validation_to_release_stage_with_two_new_and_three_existing(self):
        self.fill_review()
        prepared=review_prepare(self.draft,self.review,self.bundle,self.repo)
        self.assertEqual(prepared["approved_count"],2)
        digest=hashlib.sha256(self.bundle.read_bytes()).hexdigest()
        result=release_prepare(self.bundle,self.staged,self.repo,digest,
            self.day,True,published_at=self.day+"T12:00:00+00:00")
        self.assertEqual(result["approved_added_to_proposed_bank"],2)
        self.assertEqual(result["daily_featured_question_count"],5)
        self.assertFalse(result["public_site_changed"])
        status=json.loads((self.staged/"daily-status.json").read_text())
        self.assertEqual(status["new_general_count"],2)
        self.assertEqual(status["reused_public_general_count"],3)
        self.assertFalse((self.repo/"daily-status.json").exists())
        self.assertFalse((self.repo/"daily-questions.json").exists())
        self.assertEqual(len(json.loads((self.staged/"daily-questions.json").read_text())["general"]),5)

    def test_pending_review_fails_closed_without_release_files(self):
        self.fill_review(decision="PENDING")
        with self.assertRaisesRegex(ValueError,"explicit review decision"):
            review_prepare(self.draft,self.review,self.bundle,self.repo)
        self.assertFalse(self.bundle.exists())
        self.assertFalse(self.staged.exists())

if __name__=="__main__":
    unittest.main()
