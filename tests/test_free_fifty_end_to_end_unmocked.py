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
      "Three museum labels each make a claim: Cedar says the key is in Quartz. Quartz says it is not in Cedar. Harbor says it is not in Quartz. Exactly one claim is true. Which case has the key?",
      "博物馆有三个盒子：雪松、石英、港湾。雪松写着“钥匙在石英盒”；石英写着“钥匙不在雪松盒”；港湾写着“钥匙不在石英盒”。恰有一句话是真的。钥匙在哪个盒子？"],
    "options":[["Cedar","雪松"],["Quartz","石英"],["Harbor","港湾"],["No case","不在盒子里"]],
    "correct":0,
    "explanation":[
      "If the key is in Cedar, only Harbor's statement is true. If it is in Quartz, Cedar and Quartz are both true. If it is in Harbor, Quartz and Harbor are both true. Therefore Cedar is the sole valid case.",
      "钥匙在雪松盒时，只有港湾的话为真；在石英盒时，雪松和石英的话都为真；在港湾盒时，石英和港湾的话都为真。因此只有雪松盒满足恰有一句为真。"],
    "category":"logic","difficulty":"hard"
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
