"""Review-template safety + offline workflow integration. No database or API."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from general_private_review_template import prepare_review_template
from general_private_import_preflight import prepare_private_import
from tests.test_general_private_import_preflight import fixtures


class PrivateTemplateTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root=Path(self.temp.name)
        self.candidates=root/"private-candidates.json"
        self.history=root/"private-history.json"
        self.output=root/"private-review.json"
        self.batch,self.reviews,self.manifest=fixtures()
        self.candidates.write_text(json.dumps(self.batch,ensure_ascii=False))
        self.history.write_text(json.dumps(self.manifest))

    def generate(self):
        return prepare_review_template(self.candidates,self.history,self.output)

    def test_template_is_pending_only_and_matches_verified_import_format(self):
        result=self.generate()
        self.assertEqual(result["pending_reviews"],50)
        self.assertEqual(result["approved"],0)
        self.assertFalse(result["database_written"])
        self.assertFalse(result["published"])
        doc=json.loads(self.output.read_text())
        self.assertEqual(doc["content_bank"],"general_content")
        self.assertEqual(len(doc["reviews"]),50)
        self.assertTrue(all(r["decision"]=="PENDING" for r in doc["reviews"]))
        self.assertTrue(all(all(r[k]=="PENDING" for k in
                           ("fact_check","translation_check","answer_check",
                            "source_check","play_value_check"))
                            for r in doc["reviews"]))
        with patch("general_private_import_preflight.assess_batch",
                   return_value={"passes_heuristic_gate":True}):
            summary = prepare_private_import(self.candidates,self.output,self.history)
            self.assertEqual(summary["approved_by_editor"],0)
            self.assertEqual(summary["pending_by_editor"],50)
            self.assertTrue(summary["partial_human_review"])
            with self.assertRaisesRegex(ValueError,"empty approved"):
                prepare_private_import(self.candidates,self.output,self.history,
                                       self.output.parent/"approved.json")
        self.assertFalse((self.output.parent/"approved.json").exists())

    def test_templates_are_nonoverwriting_and_resistant_to_duplicate_candidates(self):
        self.generate()
        with self.assertRaises(FileExistsError):
            self.generate()
        self.batch["questions"][1]=self.batch["questions"][0].copy()
        self.candidates.write_text(json.dumps(self.batch))
        second=self.output.parent/"second.json"
        with self.assertRaisesRegex(ValueError,"Duplicate canonical"):
            prepare_review_template(self.candidates,self.history,second)
        self.assertFalse(second.exists())

    def test_invalid_audience_and_wrong_history_are_rejected(self):
        for variant in ("adult","empty","wrong_history"):
            batch,_,hist=fixtures()
            if variant=="adult":
                batch["questions"][0]["audience_tag"]="adult"
            elif variant=="empty":
                batch["questions"].clear()
            else:
                hist["content_bank"]="premium_private"
            self.candidates.write_text(json.dumps(batch))
            self.history.write_text(json.dumps(hist))
            with self.subTest(variant=variant),self.assertRaises(ValueError):
                self.generate()
            self.assertFalse(self.output.exists())

    def test_small_batch_can_be_reviewed_without_weakening_import_gate(self):
        self.batch["questions"] = self.batch["questions"][:10]
        self.candidates.write_text(json.dumps(self.batch))
        result = self.generate()
        self.assertEqual(result["pending_reviews"], 10)
        self.assertEqual(result["approved"], 0)
        # A small private cohort can now pass per-row QC while remaining
        # fully PENDING; zero approvals still create no importable packet.
        with patch("general_private_import_preflight.assess_batch",
                   return_value={"passes_heuristic_gate": True}):
            summary = prepare_private_import(self.candidates, self.output, self.history)
        self.assertEqual(summary["submitted"], 10)
        self.assertEqual(summary["pending_by_editor"], 10)
        self.assertEqual(summary["approved_by_editor"], 0)
        self.assertFalse(summary["private_staging_written"])

    def test_public_repo_output_cannot_be_created(self):
        from general_private_review_template import ROOT
        # An explicitly repo-scoped destination must fail before writing.
        path=ROOT/"drafts"/"do-not-create-private-review-test.json"
        self.assertFalse(path.exists())
        with self.assertRaisesRegex(ValueError,"public repo"):
            prepare_review_template(self.candidates,self.history,path)
        self.assertFalse(path.exists())

    def test_canonical_hash_changes_after_tampering_and_invalidates_review(self):
        self.generate()
        before=json.loads(self.output.read_text())
        batch=self.batch
        batch["questions"][0]["correct"]=3
        self.candidates.write_text(json.dumps(batch))
        from general_private_import_preflight import fingerprint
        self.assertNotEqual(before["reviews"][0]["candidate_sha256"],
                            fingerprint(batch["questions"][0]))

if __name__=="__main__":
    unittest.main()
