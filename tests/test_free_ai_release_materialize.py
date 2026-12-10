"""Offline materialization contract: no public write, exact digest and approved content."""
import hashlib
import json
from pathlib import Path
import unittest
from unittest.mock import patch

from free_ai_release_bundle import release_bundle
from free_ai_release_materialize import materialize
from tests.test_free_ai_release_bundle import ReviewBundleTests

class MaterializeTests(unittest.TestCase):
    def setUp(self):
        ReviewBundleTests.setUp(self)
        ReviewBundleTests.approve(self)
        release_bundle(self.draft, self.review, self.out, self.repo)
        self.bank_inventory = patch('free_ai_release_materialize.free_inventory', return_value={'existing_stems': [], 'existing_translated_stems': []})
        self.bank_inventory.start()
        self.addCleanup(self.bank_inventory.stop)
        self.sha = hashlib.sha256(self.out.read_bytes()).hexdigest()
        self.dest = self.out.parent / "ready"

    def test_exact_reviewed_release_materializes_outside_repo(self):
        result = materialize(self.out, self.dest, self.repo, self.sha,
                             "2026-12-09", True, "2026-12-09T04:00:00+00:00")
        self.assertFalse(result["public_site_changed"])
        status = json.loads((self.dest / "daily-status.json").read_text())
        daily = json.loads((self.dest / "daily-questions.json").read_text())
        self.assertEqual(status["schema_version"], 2)
        self.assertEqual(status["counts"], {"general": 5})
        self.assertEqual(daily["date"], "2026-12-09")
        self.assertEqual(len(daily["general"]), 5)
        self.assertNotIn("adult_ids", status)
        self.assertFalse((self.repo / "daily-status.json").exists())

    def test_explicit_authorization_and_digest_required(self):
        with self.assertRaisesRegex(ValueError, "authorization"):
            materialize(self.out, self.dest, self.repo, self.sha, "2026-12-09")
        with self.assertRaisesRegex(ValueError, "digest mismatch"):
            materialize(self.out, self.dest, self.repo, "0"*64, "2026-12-09", True)
        self.assertFalse(self.dest.exists())

    def test_stale_public_bank_blocks_release(self):
        (self.repo / "ai-questions.json").write_text(json.dumps({
            "source": "openai", "questions": [["Already published"]]}))
        with self.assertRaisesRegex(ValueError, "current main"):
            materialize(self.out, self.dest, self.repo, self.sha, "2026-12-09", True)
        self.assertFalse(self.dest.exists())

    def test_mixed_bank_cannot_be_relabelled_openai_by_old_bundle(self):
        (self.repo / "ai-questions.json").write_text(json.dumps({
            "source":"mixed-reviewed-general","questions":[]}))
        with self.assertRaisesRegex(ValueError,"provenance differs"):
            materialize(self.out,self.dest,self.repo,self.sha,"2026-12-09",True)
        self.assertFalse(self.dest.exists())
        packet=json.loads(self.out.read_text())
        packet["public_ai_bank"]["source"]="mixed-reviewed-general"
        self.out.write_text(json.dumps(packet))
        digest=hashlib.sha256(self.out.read_bytes()).hexdigest()
        materialize(self.out,self.dest,self.repo,digest,"2026-12-09",True,
                    "2026-12-09T04:00:00+00:00")
        self.assertEqual(json.loads((self.dest/"ai-questions.json").read_text())["source"],
                         "mixed-reviewed-general")

    def test_earlier_release_day_and_public_output_blocked(self):
        with self.assertRaisesRegex(ValueError, "predate"):
            materialize(self.out, self.dest, self.repo, self.sha, "2026-12-08", True)
        with self.assertRaisesRegex(ValueError, "outside public repository"):
            materialize(self.out, self.repo / "release", self.repo, self.sha, "2026-12-09", True)


if __name__ == "__main__":
    unittest.main()
