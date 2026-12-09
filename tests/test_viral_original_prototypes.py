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
    def test_second_original_batch_has_unique_audited_answers(self):
        second=json.loads((ROOT/"drafts/viral-original-puzzle-prototypes-2026-12-09.json")
                          .read_text(encoding="utf-8"))
        self.assertIs(second["publication_authorized"],False)
        self.assertIs(second["human_review_required"],True)
        self.assertEqual(second["status"],"ORIGINAL_IDEAS_UNREVIEWED_NOT_PUBLISHED")
        self.assertEqual(len(second["questions"]),12)
        all_rows=self.rows+second["questions"]
        for language in (0,1):
            values=[clean(row["question"][language]) for row in all_rows]
            self.assertEqual(len(values),len(set(values)))
        published=free_inventory(ROOT)
        published_en={clean(x) for x in published["existing_stems"]}
        published_zh={clean(x) for x in published["existing_translated_stems"]}
        for row in second["questions"]:
            self.assertNotIn(clean(row["question"][0]),published_en)
            self.assertNotIn(clean(row["question"][1]),published_zh)
            self.assertEqual(len(row["options"]),4)
            self.assertEqual(len(row["explanation"]),2)
            self.assertTrue(all(len(choice)==2 for choice in row["options"]))
            self.assertIn(row["correct"],range(4))
            self.assertEqual(len({choice[0] for choice in row["options"]}),4)
            self.assertEqual(len({choice[1] for choice in row["options"]}),4)

        selected={row["mechanic"]:row["options"][row["correct"]][0]
                  for row in second["questions"]}
        from math import comb,factorial
        from fractions import Fraction
        proof={
            "rectangle-count":str(comb(5,2)*comb(4,2)),
            "nonadjacent-seats":str(comb(5,2)-4),
            "clock-angles":str(abs(120-(90+20/2))).replace(".0","")+"°",
            "average-speed":str(6/(Fraction(3,30)+Fraction(3,60)))+" km/h",
            "circular-neighbours":str(comb(6,2)-6),
            "modular-code":str((2*100)+(1*10)+((2+1)%3)),
            "two-pair-order":str(factorial(5)//4),
            "overlap-flips":str(len({k for k in range(1,7)
                                if (k%2==0) != (k%3==0)})),
            "robot-compass":"Southeast",
            "weight-equations":str((34+4)//2)+" kg",
            "race-order":"C, D, A, B",
            "even-code-count":str(len([
                (a,b,c) for a in (1,2,3,4) for b in (1,2,3,4)
                for c in (2,4) if len({a,b,c})==3
            ])),
        }
        self.assertEqual(selected,proof)
        # The earlier C-batch already contains the same 643 constraints.
        # This new prototype must be a different logic challenge, not just a
        # rewritten question with the same underlying conditions and answer.
        c_batch=json.loads((ROOT/"drafts/free-candidates-2026-12-08-c.json")
                           .read_text(encoding="utf-8"))
        repeated=c_batch["questions"][45]
        self.assertEqual(repeated["options"][repeated["correct"]][0],"643")
        self.assertNotIn("digit-constraints",selected)
        self.assertEqual(selected["modular-code"],"210")
        self.assertNotEqual(
            second["questions"][5]["options"][second["questions"][5]["correct"]][0],
            repeated["options"][repeated["correct"]][0])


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
