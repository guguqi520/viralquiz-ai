"""Offline regression tests: Premium must be worth more, not merely more rows."""
import unittest
from premium_value_audit import review


def sample(i):
    return {
        "question": [f"Which {chr(65+i)}-shaped routing rule allows all constraints to hold simultaneously in this unique situation?", f"第{i}组条件下，哪个安排能满足全部约束？"],
        "options": [[f"Option {k} {i}", f"选项{k} 第{i}题"] for k in range(4)],
        "correct": i % 4, "difficulty": "hard",
        "category": ["logic", "strategy", "geometry"][i % 3],
        "audience_tag": "general",
        "explanation": [
            "First identify the constraint that excludes one candidate. Next compare remaining orders against the second condition. Finally verify every clue, not just the numerical result.",
            "先用第一个约束排除不可能的答案，再根据第二个条件比较剩余顺序，最后逐项核对全部线索，确保唯一答案。",
        ],
        "sources": [f"https://source{i}.example.org/reference"],
    }


class PremiumValueAuditTests(unittest.TestCase):
    def test_machine_pass_never_unlocks_sale(self):
        result = review([sample(i) for i in range(30)])
        self.assertTrue(result["automated_quality_gate_passed"])
        self.assertFalse(result["human_approved"])
        self.assertFalse(result["ready_to_sell"])
        self.assertFalse(result["published"])
        self.assertFalse(result["adult_access"])
        self.assertNotIn("questions", result)
        self.assertNotIn("answer", result)

    def test_shallow_repetitive_bank_is_blocked(self):
        rows = [sample(i) for i in range(30)]
        for row in rows:
            row["explanation"] = ["Use the formula.", "直接套公式。"]
            row["sources"] = ["https://en.wikipedia.org/wiki/Logic"]
            row["category"] = "counting"
            row["difficulty"] = "medium"
        result = review(rows)
        for key in ("explanation_depth", "source_domain_concentration",
                    "category_concentration", "hard_difficulty_mix_provisional"):
            self.assertIn(key, result["blockers"])
        self.assertFalse(result["ready_to_sell"])

    def test_rejects_adult_rows_and_ambiguous_answers(self):
        bad = sample(0)
        bad["audience_tag"] = "adult"
        with self.assertRaises(ValueError):
            review([bad])
        rows = [sample(i) for i in range(5)]
        rows[0]["options"][1] = rows[0]["options"][0]
        result = review(rows)
        self.assertFalse(result["measures"]["option_and_source_structure"]["passes"])
        self.assertFalse(result["database_written"])


if __name__ == "__main__":
    unittest.main()
