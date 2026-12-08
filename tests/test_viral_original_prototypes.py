"""Offline uniqueness and answer-proof checks for original viral puzzle prototypes.

These are unpublished prototypes, never an automatic approval or release.
"""
import json
from pathlib import Path
import unittest

from question_growth import clean, free_inventory

ROOT=Path(__file__).resolve().parents[1]
PROTOTYPES=ROOT/"drafts"/"viral-original-puzzle-prototypes-2026-12-08.json"

class ViralOriginalPrototypeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data=json.loads(PROTOTYPES.read_text(encoding="utf-8"))
        cls.rows=cls.data["questions"]
    def test_unpublished_bilingual_and_explained(self):
        self.assertIs(self.data["publication_authorized"],False)
        self.assertEqual(self.data["audience"],"free")
        self.assertTrue(self.data["human_review_required"])
        self.assertGreaterEqual(len(self.rows),12)
        for row in self.rows:
            self.assertEqual(len(row["question"]),2)
            self.assertEqual(len(row["options"]),4)
            self.assertEqual(len(row["explanation"]),2)
            self.assertTrue(all(isinstance(v,str) and v.strip() for v in row["question"]+row["explanation"]))
            self.assertTrue(all(len(pair)==2 and all(isinstance(v,str) and v.strip() for v in pair) for pair in row["options"]))
            self.assertIn(row["correct"],range(4))
    def test_no_exact_english_or_chinese_duplicate_with_published_catalog(self):
        existing=free_inventory(ROOT)
        known_en={clean(x) for x in existing["existing_stems"]}
        known_zh={clean(x) for x in existing["existing_translated_stems"]}
        en=[clean(r["question"][0]) for r in self.rows]
        zh=[clean(r["question"][1]) for r in self.rows]
        self.assertEqual(len(set(en)),len(en))
        self.assertEqual(len(set(zh)),len(zh))
        self.assertFalse(set(en)&known_en)
        self.assertFalse(set(zh)&known_zh)
    def test_research_source_is_non_publishing(self):
        source=(ROOT/self.data["research"]).read_text(encoding="utf-8")
        self.assertIn("禁止直接拷贝",source)
        self.assertIn("未经验证",source)
        self.assertNotIn("API_KEY",PROTOTYPES.read_text(encoding="utf-8"))
    def test_verified_answer_examples(self):
        by_type={r["mechanic"]:r for r in self.rows}
        def number(kind):
            r=by_type[kind]
            return int(r["options"][r["correct"]][0])
        self.assertEqual(number("growing-differences"),37+16)
        self.assertEqual(number("constraint-code"),841)
        self.assertEqual(number("route-count"),6-4)
        self.assertEqual(number("matrix-rule"),6*(7+1))
        self.assertEqual(number("alternating-series"),11)
        self.assertEqual(by_type["switches"]["options"][by_type["switches"]["correct"]][0],"X and Z")
        self.assertEqual(by_type["logic-order"]["options"][by_type["logic-order"]["correct"]][0],"C, A, B")
        self.assertEqual(by_type["calendar-reasoning"]["options"][by_type["calendar-reasoning"]["correct"]][0],"Wednesday")

if __name__=="__main__":
    unittest.main()
