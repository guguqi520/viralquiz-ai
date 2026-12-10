"""Offline tests for approved fifty-question public file materialization."""
from datetime import date
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from free_fifty_release_materialize import prepare


class FiftyMaterializeTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        base=Path(tmp.name)
        self.root=base/"repo"
        self.root.mkdir()
        self.bundle=base/"reviewed.json"
        self.output=base/"private/release"
        (self.root/"ai-questions.json").write_text(json.dumps({"source":"openai","questions":[]}))
        rows=[]
        for i in range(5):
            rows.append({
                "candidate_id":f"{i:016x}",
                "question":[f"Unique original English question {i}?",f"唯一的中文逻辑题目第{i}题？"],
                "options":[[f"English {i}-{j}",f"选项{i}-{j}"] for j in range(4)],
                "correct":i%4,"explanation":["The correct answer is uniquely determined by the clues.",
                    "根据题目中唯一确定的线索，能够得到正确答案。"],
                "category":"logic","difficulty":"medium",
            })
        self.packet={"schema_version":1,"audience":"free",
            "status":"REVIEWED_FREE_FIFTY_RELEASE_CANDIDATE_NOT_PUBLISHED",
            "publication_authorized":False,"requires_separate_release_authorization":True,
            "source_day":"2026-12-08","approved_count":5,
            "general_questions":rows}
        self.write()

    def write(self):
        self.bundle.write_text(json.dumps(self.packet,ensure_ascii=False))
        return hashlib.sha256(self.bundle.read_bytes()).hexdigest()

    def materialize(self,authorized=True,sha=None):
        digest=self.write() if sha is None else sha
        with patch("free_fifty_release_materialize.free_inventory",return_value={
            "existing_stems":[],"existing_translated_stems":[]}),patch(
            "free_fifty_release_materialize.validated_rows",
            side_effect=lambda rows,known,expected_count=1:rows),patch(
            "free_fifty_release_materialize.validate_general_publication"
            ) as validate:
            result=prepare(self.bundle,self.output,self.root,digest,"2026-12-09",
                           authorized,published_at="2026-12-09T09:00:00+00:00")
            if authorized:validate.assert_called_once()
        return result

    def test_output_requires_reviewed_authorization_and_is_not_deployed(self):
        with self.assertRaisesRegex(ValueError,"explicit"):
            self.materialize(False)
        result=self.materialize()
        assert result["approved_added_to_proposed_bank"]==5
        assert result["daily_featured_question_count"]==5
        assert result["public_site_changed"] is False
        assert result["requires_separate_publication"] is True
        output=json.loads((self.output/"ai-questions.json").read_text())
        assert len(output["questions"])==5
        daily=json.loads((self.output/"daily-questions.json").read_text())
        assert len(daily["general"])==5
        status=json.loads((self.output/"daily-status.json").read_text())
        assert status["counts"]=={"general":5}
        assert "adult_ids" not in status
        assert json.loads((self.root/"ai-questions.json").read_text())["questions"]==[]
        with self.assertRaises(FileExistsError):self.materialize()

    def test_reject_unreviewed_or_changed_bundle(self):
        with self.assertRaisesRegex(ValueError,"hash mismatch"):
            self.materialize(sha="0"*64)
        self.packet["publication_authorized"]=True
        with self.assertRaisesRegex(ValueError,"Untrusted"):
            self.materialize()

    def test_mixed_provenance_survives_reviewed_release(self):
        (self.root/"ai-questions.json").write_text(json.dumps({
            "source":"mixed-reviewed-general","source_note":"Reviewed sources","questions":[]}))
        self.materialize()
        bank=json.loads((self.output/"ai-questions.json").read_text())
        self.assertEqual(bank["source"],"mixed-reviewed-general")
        self.assertEqual(bank["source_note"],"Reviewed sources")

    def test_partial_approved_batch_uses_previously_published_fillers(self):
        originals=list(self.packet["general_questions"])
        self.packet["general_questions"]=originals[:2]
        self.packet["approved_count"]=2
        existing=[[f"Published existing puzzle {i}?", f"已公开的普通题第{i}题？",
                   ["A|甲","B|乙","C|丙","D|丁"],0] for i in range(9)]
        (self.root/"ai-questions.json").write_text(json.dumps({
            "source":"openai","questions":existing},ensure_ascii=False))
        result=self.materialize()
        self.assertEqual(result["approved_added_to_proposed_bank"],2)
        daily=json.loads((self.output/"daily-questions.json").read_text())
        self.assertEqual(len(daily["general"]),5)
        self.assertEqual(len([q for q in daily["general"] if q in existing]),3)
        state=json.loads((self.output/"daily-status.json").read_text())
        self.assertEqual(state["new_general_count"],2)
        self.assertEqual(state["reused_public_general_count"],3)
        self.assertEqual(state["counts"],{"general":5})
        bank=json.loads((self.output/"ai-questions.json").read_text())
        self.assertEqual(len(bank["questions"]),11)

    def test_reject_wrong_count_and_bad_id(self):
        originals=list(self.packet["general_questions"])
        self.packet["general_questions"]=[]
        self.packet["approved_count"]=0
        with self.assertRaisesRegex(ValueError,"One to fifty"):
            self.materialize()
        self.packet["general_questions"]=originals+[originals[0]]
        self.packet["approved_count"]=6
        with self.assertRaisesRegex(ValueError,"repeated approved"):
            self.materialize()

    def test_partial_needs_existing_five_available(self):
        self.packet["general_questions"]=self.packet["general_questions"][:2]
        self.packet["approved_count"]=2
        with self.assertRaisesRegex(ValueError,"Not enough previously published"):
            self.materialize()

    def test_reject_repo_output_and_future_source(self):
        with self.assertRaisesRegex(ValueError,"outside public repository"):
            prepare(self.bundle,self.root/"new",self.root,self.write(),"2026-12-09",True)
        self.packet["source_day"]="2026-12-10"
        with self.assertRaisesRegex(ValueError,"Invalid release date"):
            self.materialize()


if __name__=="__main__":
    unittest.main()
