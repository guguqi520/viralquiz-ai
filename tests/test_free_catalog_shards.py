"""Offline public-only free catalog shard checks, no publishing and no API."""
from pathlib import Path
import hashlib
import json
import tempfile
import unittest

import free_catalog_shards as shards

ROOT=Path(__file__).resolve().parents[1]


class FreeCatalogShardsTests(unittest.TestCase):
    def setUp(self):
        work=tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.output=Path(work.name)/"free-catalog-stage"

    def test_export_is_small_sharded_and_verifiable(self):
        result=shards.stage(ROOT,self.output,100)
        self.assertTrue(result["output_not_deployed"])
        self.assertGreater(result["question_count"],500)
        self.assertLessEqual(result["question_count"],shards.MAX_ROWS)
        manifest=json.loads((self.output/"manifest.json").read_text())
        self.assertFalse(manifest["publication_authorized"])
        self.assertFalse(manifest["newly_generated_today"])
        self.assertFalse(manifest["contains_adult"])
        self.assertFalse(manifest["contains_premium"])
        self.assertEqual(manifest["excluded_non_scored_personality_rows"],10)
        self.assertNotIn("personality",manifest["categories"])
        self.assertEqual(manifest["audience"],"free")
        self.assertIn("ai",manifest["categories"])
        self.assertIn("featured",manifest["categories"])
        self.assertIn("visual",manifest["categories"])
        self.assertIn("trivia",manifest["categories"])
        self.assertNotIn("adult",manifest["categories"])
        self.assertNotIn("premium",manifest["categories"])
        seen=set()
        total=0
        for category,spec in manifest["categories"].items():
            category_count=0
            for pointer in spec["shards"]:
                self.assertLessEqual(pointer["count"],100)
                path=self.output/pointer["name"]
                self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(),
                                 pointer["sha256"])
                payload=json.loads(path.read_bytes())
                self.assertEqual(payload["category"],category)
                self.assertEqual(payload["audience"],"free")
                self.assertEqual(len(payload["rows"]),pointer["count"])
                for row in payload["rows"]:
                    self.assertTrue(row["free_only"])
                    self.assertNotIn(row["id"],seen)
                    seen.add(row["id"])
                    self.assertEqual(len(row["question"]),4)
                category_count+=len(payload["rows"])
            self.assertEqual(category_count,spec["question_count"])
            total+=category_count
        self.assertEqual(total,result["question_count"])
        self.assertEqual(len(seen),total)
        self.assertFalse((ROOT/"manifest.json").exists())
        with self.assertRaises(FileExistsError):
            shards.stage(ROOT,self.output)

    def test_featured_explanations_delivered_in_public_shards(self):
        shards.stage(ROOT,self.output,100)
        manifest=json.loads((self.output/"manifest.json").read_text())
        notes=shards.featured_explanations(ROOT)
        actual={}
        for pointer in manifest["categories"]["featured"]["shards"]:
            payload=json.loads((self.output/pointer["name"]).read_text())
            for record in payload["rows"]:
                if record["source"]=="published_featured":
                    actual[record["question"][0]]=record.get("explanation")
        self.assertEqual(actual,notes)
        self.assertEqual(len(actual),101)

    def test_output_must_be_outside_repo(self):
        with self.assertRaisesRegex(ValueError,"inside public repository"):
            shards.stage(ROOT,ROOT/"free-catalog-public-test")

    def test_invalid_batch_size_and_corrupt_data_rejected(self):
        for size in (0,9,251,10.5):
            with self.subTest(size=size),self.assertRaises(ValueError):
                shards.stage(ROOT,self.output,size)
        with self.assertRaisesRegex(ValueError,"Malformed"):
            shards._normalize_question(["invalid"])
        with self.assertRaisesRegex(ValueError,"Malformed"):
            shards._normalize_question(["a","中文",["One"],3])

if __name__=="__main__":
    unittest.main()
