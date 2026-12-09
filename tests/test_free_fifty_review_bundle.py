"""Synthetic only: reviewed free 50-candidate packet never publishes."""
import csv
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from free_editorial_packet import FIELDS
from free_fifty_review_bundle import prepare
from tests.test_free_fifty_draft import fake_row


class ReviewedFiftyReleaseTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        base=Path(self.tmp.name)
        self.root=base/"source"
        self.root.mkdir()
        self.draft=self.root/"free-fifty-2026-12-09.json"
        self.review=base/"review.csv"
        self.output=base/"reviewed-release.json"
        self.items=[fake_row(i) for i in range(5)]
        self.draft.write_text(json.dumps({
            "schema_version":1,"audience":"free",
            "date":"2026-12-09",
            "status":"AI_GENERATED_REQUIRES_HUMAN_EDITORIAL_REVIEW",
            "publication_authorized":False,"questions":self.items
        },ensure_ascii=False))
        self.write_review()

    def write_review(self, reject=None, pending=None, tamper=None):
        digest=hashlib.sha256(self.draft.read_bytes()).hexdigest()
        rows=[]
        for index,item in enumerate(self.items,1):
            row={k:"" for k in FIELDS}
            row.update({
                "candidate_id":hashlib.sha256((digest+":"+str(index)).encode()).hexdigest()[:16],
                "source_batch":self.draft.name,"position":str(index),
                "category":item["category"],"difficulty":item["difficulty"],
                "question_en":item["question"][0],"question_zh":item["question"][1],
                "suggested_correct_option":"ABCD"[item["correct"]],
                "explanation_en":item["explanation"][0],"explanation_zh":item["explanation"][1],
                "fact_check":"PASS","translation_check":"PASS",
                "play_value_check":"PASS","editor_decision":"APPROVE",
            })
            for letter,answer in zip("abcd",item["options"]):
                row["option_"+letter+"_en"]=answer[0]
                row["option_"+letter+"_zh"]=answer[1]
            if index==reject:
                row["editor_decision"]="REJECT"
                row["editor_notes"]="This sample is not original enough."
            if index==pending:row["editor_decision"]="PENDING"
            if index==tamper:row["suggested_correct_option"]="B"
            rows.append(row)
        with self.review.open("w",encoding="utf-8-sig",newline="") as f:
            writer=csv.DictWriter(f,fieldnames=FIELDS)
            writer.writeheader()
            writer.writerows(rows)

    def pack(self):
        with patch("free_fifty_review_bundle.free_inventory",return_value={
            "existing_stems":[],"existing_translated_stems":[]}),patch(
                "free_fifty_review_bundle.validated_rows",
                side_effect=lambda batch,known,expected_count=1:batch):
            return prepare(self.draft,self.review,self.output,self.root)

    def test_five_approved_create_no_public_changes(self):
        before=self.draft.read_bytes()
        result=self.pack()
        assert result["approved_count"]==5
        assert result["publication_authorized"] is False
        assert self.draft.read_bytes()==before
        packet=json.loads(self.output.read_text())
        assert packet["approved_count"]==5
        assert packet["status"]=="REVIEWED_FREE_FIFTY_RELEASE_CANDIDATE_NOT_PUBLISHED"
        assert packet["requires_separate_release_authorization"] is True
        assert all(q["question"]==self.items[i]["question"] for i,q in enumerate(packet["general_questions"]))
        with self.assertRaises(FileExistsError):self.pack()

    def test_rejection_preserves_other_approved(self):
        self.write_review(reject=2)
        result=self.pack()
        assert result["approved_count"]==4
        assert result["rejected_count"]==1
        assert len(json.loads(self.output.read_text())["general_questions"])==4

    def test_pending_or_tamper_refused(self):
        self.write_review(pending=2)
        with self.assertRaisesRegex(ValueError,"review decision"):self.pack()
        self.write_review(tamper=2)
        with self.assertRaisesRegex(ValueError,"Edited question"):self.pack()

    def test_source_scope_and_destination_protected(self):
        with self.assertRaisesRegex(ValueError,"outside public source"):
            with patch("free_fifty_review_bundle.free_inventory"):
                prepare(self.draft,self.review,self.root/"public.json",self.root)
        doc=json.loads(self.draft.read_text())
        doc["audience"]="adult"
        self.draft.write_text(json.dumps(doc))
        with self.assertRaisesRegex(ValueError,"unpublished general"):
            self.pack()


if __name__=="__main__":unittest.main()
