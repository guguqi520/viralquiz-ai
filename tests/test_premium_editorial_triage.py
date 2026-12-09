"""No unpublished Premium answer material may be exported by the audit."""
import copy
import unittest
from premium_editorial_triage import summarize

def row(i):
    return {"audience_tag":"general","category":"logic",
            "difficulty":"hard","question":[f"Which unique arrangement {i} works?","哪个安排满足条件？"],
            "options":[[f"Choice {j}",f"选项 {j}"] for j in range(4)],
            "correct":i%4,
            "explanation":[
                "First list the different possible orders. Use the first condition to remove impossible rows, then apply the second condition. Verify the remaining case against every clue before choosing the answer.",
                "先列出全部排列，再用第一条条件排除不可能的排列，随后根据第二条条件继续筛选。最后逐项核对所有线索，验证剩余答案符合全部条件。"],
            "hints":[["Start with the ordering constraints.","先看排序条件。"],
                     ["Compare the remaining positions after the first elimination.","第一次筛选后比较剩余位置。"],
                     ["Test the final arrangement against every supplied clue.","将最后的排列逐条核对所有线索。"]],
            "sources":["https://example.org/reasoning"],"answer_independently_checked":True}

def batch(n):return {"audience":"premium","content_bank":"general_content",
                     "questions":[row(i) for i in range(n)]}

class EditorialTriageTests(unittest.TestCase):
    def test_eight_twentyfour_and_fifty_remain_pending_only(self):
        for n in (8,24,50):
            b=batch(n)
            result=summarize(b)
            self.assertEqual(result["candidate_count"],n)
            self.assertEqual(len(result["needs_review"]),n)
            self.assertEqual(result["human_approved_count"],0)
            self.assertFalse(result["ready_to_sell"])
            self.assertFalse(result["database_written"])
            self.assertNotIn("Which unique arrangement",str(result))
            self.assertNotIn("example.org",str(result))
    def test_flags_shallow_answers_and_missing_hints(self):
        b=batch(8)
        b["questions"][0]["explanation"]=["Just do it.","直接做。"]
        b["questions"][0]["hints"]=[]
        b["questions"][0]["sources"]=[]
        r=summarize(b)
        for issue in ("shallow_worked_solution","missing_three_tier_hints",
                      "missing_or_invalid_reference"):
            self.assertIn(issue,r["needs_review"][0]["issues"])
    def test_rejects_incomplete_or_adult_inputs(self):
        with self.assertRaises(ValueError):summarize({})
        b=batch(8);b["questions"][0]["audience_tag"]="adult"
        with self.assertRaises(ValueError):summarize(b)
        b=batch(8);b["questions"][0]["correct"]=True
        with self.assertRaises(ValueError):summarize(b)

if __name__=="__main__":unittest.main()
