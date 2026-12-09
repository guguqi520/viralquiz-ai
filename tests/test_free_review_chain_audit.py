"""Offline provenance checks with synthetic question and review data only."""
import csv
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from free_editorial_packet import FIELDS
from stage_reviewed_free_candidates import prepare
from free_review_chain_audit import audit
from free_release_preflight import preflight


class ReviewChainTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.folder = Path(self.tmp.name)
        self.root = self.folder / "public"
        self.root.mkdir()
        public = ["Already here?", "已经存在？", ["A|甲","B|乙","C|丙","D|丁"], 0]
        (self.root / "questions.js").write_text(
            "const data = "+json.dumps([{"id":"logic","q":[public]}]), encoding="utf-8")
        (self.root / "ai-questions.json").write_text(
            '{"source":"openai","questions":[]}',encoding="utf-8")
        self.csv = self.folder / "review.csv"
        self.stage = self.folder / "approved-stage.json"
        row = {
            "candidate_id":"1234567890abcdef","source_batch":"synthetic",
            "position":1,"category":"logic","difficulty":"medium",
            "question_en":"Which shape follows?", "question_zh":"接下来是什么图形？",
            "suggested_correct_option":"B",
            "explanation_en":"It follows the alternating pattern.",
            "explanation_zh":"这是交替规律。",
            "fact_check":"PASS","translation_check":"PASS",
            "play_value_check":"PASS","editor_decision":"APPROVE","editor_notes":"",
        }
        for i,option in zip("abcd",[("Circle","圆"),("Square","方"),("Star","星"),("Line","线")]):
            row["option_"+i+"_en"]=option[0]
            row["option_"+i+"_zh"]=option[1]
        self.rows=[row]
        self.write_review()
        prepare(self.csv,self.stage,canonical_rows=self.rows,root=self.root)

    def write_review(self):
        with self.csv.open("w",encoding="utf-8-sig",newline="") as fd:
            out=csv.DictWriter(fd,fieldnames=FIELDS)
            out.writeheader()
            out.writerows(self.rows)

    def test_verified_chain_remains_unpublished(self):
        result=audit(self.csv,self.stage,self.root,canonical_rows=self.rows)
        self.assertEqual(result["checked_approved_items"],1)
        self.assertFalse(result["publication_authorized"])
        self.assertFalse(result["public_bank_written"])
        self.assertFalse(result["database_written"])

    def test_changed_approval_snapshot_is_rejected(self):
        self.rows[0]["editor_decision"]="REJECT"
        self.rows[0]["editor_notes"]="Reconsider"
        self.write_review()
        with self.assertRaisesRegex(ValueError,"No individually approved"):
            audit(self.csv,self.stage,self.root,canonical_rows=self.rows)

    def test_partial_review_chain_checks_only_approved_and_stays_closed(self):
        pending=dict(self.rows[0])
        pending.update({
            "candidate_id":"aabbccddeeff0011", "position":2,
            "question_en":"A separate candidate awaiting review?",
            "question_zh":"另一道尚未审核的候选题？",
            "editor_decision":"PENDING","fact_check":"PENDING",
            "translation_check":"PENDING","play_value_check":"PENDING",
            "editor_notes":"",
        })
        self.rows.append(pending)
        self.write_review()
        # Re-stage using the updated, authentic editorial snapshot.
        self.stage.unlink()
        prepare(self.csv,self.stage,canonical_rows=self.rows,root=self.root)
        result=audit(self.csv,self.stage,self.root,canonical_rows=self.rows)
        self.assertEqual(result["checked_approved_items"],1)
        self.assertFalse(result["publication_authorized"])
        staged=json.loads(self.stage.read_text())
        self.assertEqual(staged["pending_count"],1)
        self.assertTrue(staged["partial_human_review"])
        self.assertEqual(len(staged["proposed_items"]),1)

    def test_review_count_tamper_rejected(self):
        pending=dict(self.rows[0])
        pending.update({
            "candidate_id":"aabbccddeeff0011", "position":2,
            "question_en":"A separate candidate awaiting review?",
            "question_zh":"另一道尚未审核的候选题？",
            "editor_decision":"PENDING","fact_check":"PENDING",
            "translation_check":"PENDING","play_value_check":"PENDING",
        })
        self.rows.append(pending)
        self.write_review()
        self.stage.unlink()
        prepare(self.csv,self.stage,canonical_rows=self.rows,root=self.root)
        data=json.loads(self.stage.read_text())
        data["pending_count"]=0
        self.stage.write_text(json.dumps(data))
        with self.assertRaisesRegex(ValueError,"pending status mismatch"):
            audit(self.csv,self.stage,self.root,canonical_rows=self.rows)

    def test_staging_digest_swap_is_rejected(self):
        staged=json.loads(self.stage.read_text())
        staged["review_csv_sha256"]="b"*64
        self.stage.write_text(json.dumps(staged))
        with self.assertRaisesRegex(ValueError,"Staging does not match"):
            audit(self.csv,self.stage,self.root,canonical_rows=self.rows)

    def test_same_digest_but_changed_correct_answer_is_rejected(self):
        staged=json.loads(self.stage.read_text())
        staged["proposed_items"][0]["question_preview"][3]=2
        self.stage.write_text(json.dumps(staged))
        with self.assertRaisesRegex(ValueError,"Staged content differs"):
            audit(self.csv,self.stage,self.root,canonical_rows=self.rows)

    def test_changed_staging_snapshot_is_rejected(self):
        def replace_after_preflight(path, root):
            result = preflight(path, root=root)
            staged = json.loads(path.read_text())
            staged["publication_authorized"] = True
            path.write_text(json.dumps(staged))
            return result

        with patch("free_review_chain_audit.preflight",
                   side_effect=replace_after_preflight):
            with self.assertRaisesRegex(ValueError, "Staging changed after preflight"):
                audit(self.csv,self.stage,self.root,canonical_rows=self.rows)

    def test_forged_approval_id_is_rejected(self):
        staged=json.loads(self.stage.read_text())
        staged["proposed_items"][0]["candidate_id"]="fedcba0987654321"
        self.stage.write_text(json.dumps(staged))
        with self.assertRaisesRegex(ValueError,"Staged candidates differ"):
            audit(self.csv,self.stage,self.root,canonical_rows=self.rows)


if __name__=="__main__":
    unittest.main()
