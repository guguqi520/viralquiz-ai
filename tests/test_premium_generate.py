"""Offline safety and schema tests for the manual private premium generator.

Run: python -m unittest tests.test_premium_generate -v
No API key, database connection, or paid API calls are used.
"""
import copy
import unittest
from unittest.mock import patch

import premium_generate as p


SOURCE = "https://example.org/clinical-guidance"


def case(stem="Which approach supports informed consent?"):
    return {
        "question": [stem, "哪种做法有助于知情同意？"],
        "options": [
            ["Ask about concerns", "主动询问对方的担忧"],
            ["Skip discussion", "直接跳过相关讨论"],
            ["Promise a cure", "向对方承诺必定治愈"],
            ["Ignore preferences", "完全忽略个人意愿"],
        ],
        "correct": 0,
        "explanation": ["Discuss benefits and uncertainties.", "讨论益处及不确定性。"],
        "sources": [SOURCE],
    }


class ValidationTests(unittest.TestCase):
    def test_accepts_well_formed_bilingual_question(self):
        seen = set()
        p.valid(case(), SOURCE, seen)
        self.assertEqual(len(seen), 1)

    def test_rejects_exact_and_near_duplicate(self):
        seen = set()
        p.valid(case(), SOURCE, seen)
        for stem in (
            "Which approach supports informed consent?",
            "Which approach supports informed consent!",
        ):
            with self.subTest(stem=stem), self.assertRaises(ValueError):
                p.valid(case(stem), SOURCE, seen)

    def test_rejects_missing_translation(self):
        q = case()
        q["question"] = [q["question"][0], ""]
        with self.assertRaises(ValueError):
            p.valid(q, SOURCE, set())

    def test_rejects_wrong_number_of_options(self):
        q = case()
        q["options"] = q["options"][:3]
        with self.assertRaises(ValueError):
            p.valid(q, SOURCE, set())

    def test_rejects_duplicate_answer_choices(self):
        q = case()
        q["options"][1] = q["options"][0][:]
        with self.assertRaises(ValueError):
            p.valid(q, SOURCE, set())

    def test_rejects_unapproved_source(self):
        q = case()
        q["sources"] = ["https://example.org/unreviewed"]
        with self.assertRaises(ValueError):
            p.valid(q, SOURCE, set())

    def test_rejects_invalid_correct_index(self):
        for answer in (-1, 4, True, "0"):
            with self.subTest(answer=answer):
                q = case()
                q["correct"] = answer
                with self.assertRaises(ValueError):
                    p.valid(q, SOURCE, set())

    def test_rejects_extra_fields(self):
        q = case()
        q["unapproved"] = "data"
        with self.assertRaises(ValueError):
            p.valid(q, SOURCE, set())

    def test_invalid_question_does_not_change_history(self):
        seen = set()
        q = case()
        q["sources"] = []
        with self.assertRaises(ValueError):
            p.valid(q, SOURCE, seen)
        self.assertEqual(seen, set())


class ExistingHistoryAuditTests(unittest.TestCase):
    def test_checks_history_before_paid_generation(self):
        history = {1: [case("Which approach supports informed consent?")],
                   2: [case("When should a person ask about consent?")]}
        seen, count = p.audit_existing_questions(history)
        self.assertEqual(count, 2)
        self.assertEqual(len(seen), 2)

    def test_rejects_cross_module_duplicate(self):
        history = {1: [case("Which approach supports informed consent?")],
                   2: [case("Which approach supports informed consent!")]}
        with self.assertRaisesRegex(ValueError, "duplicate"):
            p.audit_existing_questions(history)

    def test_rejects_missing_stem(self):
        bad = case()
        bad["question"] = []
        with self.assertRaisesRegex(ValueError, "missing"):
            p.audit_existing_questions({1:[bad]})

    def test_history_audit_does_not_mutate_input(self):
        old = {1:[case("Which approach supports informed consent?")]}
        snapshot = copy.deepcopy(old)
        p.audit_existing_questions(old)
        self.assertEqual(old,snapshot)


class AtomicImportSafetyTests(unittest.TestCase):
    def test_rechecks_complete_inventory_under_lock(self):
        import inspect
        source=inspect.getsource(p.main)
        self.assertIn("SHARE ROW EXCLUSIVE MODE",source)
        self.assertIn("latest_seen,latest_count=audit_existing_questions(latest)",source)
        self.assertIn("latest_seen!=original_seen",source)
        self.assertIn("original_seen=seen.copy()",source)
        self.assertIn("INSERT INTO premium_private.question_drafts",source)
        self.assertIn("'pending_review'",source)
        self.assertNotIn("INSERT INTO premium_private.questions",source)
        self.assertIn("Private draft staging changed during generation",source)

class DraftStagingGuardTests(unittest.TestCase):
    def test_missing_review_table_blocks_paid_calls(self):
        import inspect
        source=inspect.getsource(p.main)
        self.assertIn("to_regclass('premium_private.question_drafts')",source)
        self.assertIn("Private draft staging table not installed",source)
        self.assertIn("draft_count!=0",source)
        self.assertIn("draft_count==96",source)
        self.assertIn("review_state",source)
        self.assertIn("Original 84 questions unchanged",source)

class PaidModeGuardTests(unittest.TestCase):
    def test_paid_mode_requires_explicit_confirmation_before_connecting(self):
        with patch("sys.argv", ["premium_generate.py", "--mode", "generate"]), \
             patch.dict("os.environ", {}, clear=True):
            with self.assertRaisesRegex(ValueError, "Exact paid confirmation"):
                p.main()

    def test_check_mode_requires_private_database_secret(self):
        with patch("sys.argv", ["premium_generate.py", "--mode", "check"]), \
             patch.dict("os.environ", {}, clear=True):
            with self.assertRaisesRegex(ValueError, "Missing SUPABASE_DB_URL"):
                p.main()

    def test_rejects_unapproved_database_host(self):
        with patch("sys.argv", ["premium_generate.py", "--mode", "check"]), \
             patch.dict("os.environ", {
                 "SUPABASE_DB_URL": "postgresql://user:password@host.invalid:5432/db"
             }, clear=True):
            with self.assertRaisesRegex(ValueError, "Unexpected database host"):
                p.main()


if __name__ == "__main__":
    unittest.main()
