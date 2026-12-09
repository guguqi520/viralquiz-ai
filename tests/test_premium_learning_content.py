"""Offline Premium teaching-value checks; no payment or database operations."""
import copy
import unittest
from premium_learning_content import validate_ladder


def example():
    return {
        "audience_tag":"general",
        "question":["Which code satisfies all constraints?","哪个密码满足所有约束？"],
        "options":[["5423","5423"],["7425","7425"],["7635","7635"],["8216","8216"]],
        "correct":1,
        "hints":[
            ["Start with the relation between the first and last digits.","先看首尾数字的关系。"],
            ["Use the sum and parity conditions to narrow the possible middle digits.","再结合总和与奇偶条件缩小范围。"],
            ["List each valid digit tuple, then eliminate any that violate the remaining ordering clue.","把可能的四位数组合列出来，再用顺序条件逐一排除。"],
        ],
        "explanation":[
            "Enumerate the distinct nonzero digit tuples satisfying the given digit relations. Restrict the candidates by the sum and ordering constraints, then verify every condition against the remaining code. This is a worked solution, not merely a claimed option number.",
            "依次枚举互不相同的非零数字，先套用首尾数字关系，再用总和及排序条件排除不合要求的候选。最后逐个核查所有线索，避免仅凭某一条条件猜测答案。",
        ],
    }


class PremiumHintContractTests(unittest.TestCase):
    def test_three_hints_and_solution_stay_review_only(self):
        result=validate_ladder(example())
        self.assertEqual(result["hints_count"],3)
        self.assertFalse(result["ready_to_sell"])
        self.assertFalse(result["published"])
        self.assertTrue(result["server_entitlement_required"])
        self.assertNotIn("answer",result)
        self.assertNotIn("hints",result)

    def test_no_shallow_or_missing_hints(self):
        for value in ([],[["x","一"]],[["a"*20,"提示一"],["b"*22,"提示二"],["c"*25,"提示三"]]):
            item=example()
            item["hints"]=value
            with self.subTest(value=value),self.assertRaises(ValueError):
                validate_ladder(item)
        item=example()
        item["hints"][1]=item["hints"][0]
        with self.assertRaises(ValueError):
            validate_ladder(item)

    def test_general_only_and_deep_explanation(self):
        item=example()
        item["audience_tag"]="adult"
        with self.assertRaises(ValueError):
            validate_ladder(item)
        item=example()
        item["explanation"]=["Just guess.","猜。"]
        with self.assertRaises(ValueError):
            validate_ladder(item)


if __name__=="__main__":
    unittest.main()
