"""Zero-network regression for unsupported truth/self-reference puzzles."""
import copy
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from ai_reasoning import general_reasoning_issue


# Actual generated failure: the key picked B, while A is P and not-P.
REAL_ROW = [
    'Exactly one of these two statements is true. Which pair fits that rule?',
    '这两句话中恰好只有一句是真的。哪一组符合这个规则？',
    ['The light is on / The light is not on|灯开着／灯没开着',
     'The sky is green / The sky is blue|天空是绿色的／天空是蓝色的',
     '3 is even / 4 is odd|3是偶数／4是奇数',
     'A square has 5 sides / A triangle has 4 sides|正方形有5条边／三角形有4条边'],
    1,
]


def ordinary(en='What is a fossil?', zh='什么是化石？'):
    return [en, zh, ['Preserved remains or traces of ancient life|古代生物保存下来的遗体或痕迹',
                     'Fresh snow|新雪', 'A cloud|云', 'Liquid water|液态水'], 0]


class DailyReasoningTests(unittest.TestCase):
    def test_real_incorrectly_keyed_puzzle_is_blocked_without_answer_repair(self):
        before = copy.deepcopy(REAL_ROW)
        issue = general_reasoning_issue(REAL_ROW)
        self.assertEqual(issue['code'], 'unverified-truth-logic')
        self.assertEqual(issue['rule'], 'truth-cardinality-en')
        self.assertEqual(REAL_ROW, before)
        self.assertEqual(REAL_ROW[3], 1)

    def test_modern_schema_is_guarded(self):
        modern = {'question': REAL_ROW[:2], 'options': [v.split('|') for v in REAL_ROW[2]],
                  'correct': 1, 'explanation': ['Choose one true and one false.', '选一真一假。']}
        self.assertIsNotNone(general_reasoning_issue(modern))

    def test_english_truth_count_and_paired_statements(self):
        cases = [
            'Only one of these statements is true. Which is it?',
            'Exactly one is true. Choose the correct pair.',
            'There are two statements, and both cannot be true. Which works?',
            'Choose a pair with one true and one false.',
            'Both statements are false. Who is right?',
            'At least one of these propositions is true. Which one?',
        ]
        for stem in cases:
            with self.subTest(stem=stem):
                self.assertIsNotNone(general_reasoning_issue(ordinary(en=stem)))

    def test_chinese_only_truth_puzzles_are_blocked(self):
        cases = ['只有一个陈述是真的，选哪项？', '下面两句话中只有一句为真，哪一组符合？',
                 '选择一真一假的组合。', '选择一句为真、另一句为假的组合。',
                 '這兩句話中恰好只有一句是真的。']
        for stem in cases:
            with self.subTest(stem=stem):
                self.assertIsNotNone(general_reasoning_issue(ordinary(zh=stem)))

    def test_self_reference_and_liar_puzzles_are_blocked(self):
        cases = [
            'This statement is false. Is it correct?',
            'The previous statement is not true. Which statement wins?',
            'Statement A says statement B is false. Who is right?',
            'Solve this self-referential riddle.',
            "Which option resolves the liar's paradox?",
            'One person always lies; the other always tells the truth.',
            'Which knight and knave can identify the door?',
        ]
        for stem in cases:
            with self.subTest(stem=stem):
                self.assertIsNotNone(general_reasoning_issue(ordinary(en=stem)))
        for stem in ['这句话是假的。', '这个自指谜题的答案是什么？', '解释真假悖论。',
                     '一个人总是说谎，另一个人总是说真话。', '這句話是假的。']:
            with self.subTest(stem=stem):
                self.assertIsNotNone(general_reasoning_issue(ordinary(zh=stem)))

    def test_a_choice_cannot_hide_self_reference(self):
        row = ordinary('Which sentence completes this puzzle?', '哪一句补全这个谜题？')
        row[2][1] = 'This statement is false|这句话是假的'
        self.assertIsNotNone(general_reasoning_issue(row))

    def test_external_and_embedded_explanations_are_checked(self):
        explanation = ['Exactly one of the two claims must be true.', '两个说法中恰好只有一个为真。']
        self.assertIsNotNone(general_reasoning_issue(ordinary(), explanation))
        row = ordinary() + [explanation]
        self.assertIsNotNone(general_reasoning_issue(row))

    def test_unicode_variants_do_not_bypass_genre_gate(self):
        cases = ['Ｅｘａｃｔｌｙ ｏｎｅ ｏｆ ｔｈｅｓｅ ｔｗｏ ｓｔａｔｅｍｅｎｔｓ ｉｓ ｔｒｕｅ.',
                 'Exactly one of these two state\u200bments is true.',
                 'A self‑referential statement is the puzzle.',
                 'Exactly ONE of these two statements is TRUE.']
        for stem in cases:
            with self.subTest(stem=stem):
                self.assertIsNotNone(general_reasoning_issue(ordinary(en=stem)))

    def test_normal_science_and_vocabulary_remain_allowed(self):
        cases = [
            ('Which statement about light is true?', '关于光的哪个说法正确？'),
            ('Which of these claims about gravity is false?', '关于重力的哪个说法错误？'),
            ('Which assertion about reflection is correct?', '关于反射的哪个说法正确？'),
            ('Which light is truly monochromatic?', '哪一种光是单色光？'),
            ('Which word means true?', '哪个词表示真实？'),
            ('What does the word liar mean?', '说谎者这个词是什么意思？'),
            ('What is a fossil?', '什么是化石？'),
            ('Which colour has the shortest visible wavelength?', '哪种颜色的可见光波长最短？'),
        ]
        for en, zh in cases:
            with self.subTest(stem=en):
                self.assertIsNone(general_reasoning_issue(ordinary(en, zh)))

    def test_normal_arithmetic_and_exactly_one_object_remain_allowed(self):
        for stem in ['What is 3 + 4?', 'Which number is even?',
                     'You eat exactly one apple from four. How many apples remain?',
                     'Only one box contains 4 pencils. How many pencils are in that box?',
                     'Which calculation gives the correct result?']:
            with self.subTest(stem=stem):
                self.assertIsNone(general_reasoning_issue(ordinary(en=stem)))

    def test_unrelated_fields_do_not_form_a_false_phrase(self):
        row = ordinary('Which meaning fits exactly one?', '哪个释义符合？')
        row[2] = ['A statement|一个陈述', 'True|真实', 'Light|光', 'A fossil|化石']
        self.assertIsNone(general_reasoning_issue(row))

    def test_malformed_input_fails_closed(self):
        for row in [None, {}, ['Only one field'], {'question': ['Question', '题目'], 'options': None},
                    ['', '题目', ['a', 'b', 'c', 'd'], 0]]:
            with self.subTest(row=row), self.assertRaises(ValueError):
                general_reasoning_issue(row)


if __name__ == '__main__':
    unittest.main()
