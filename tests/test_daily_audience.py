"""Audience regression cases: real misclassification, bilingual guard and queue."""
import copy
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from ai_audience import general_audience_issue, quarantine_general_queue


REAL_ROW = ['What should you check before buying a condom?', '购买避孕套前应该检查什么？',
            ['The material and product directions|材质和产品说明', 'The color only|只看颜色',
             'The shape of the box only|只看盒子形状', 'The person’s age|购买者年龄'], 0]
REAL_EXPLANATION = ['Different condom materials exist, so checking the material and directions matters.',
                    '避孕套材质和使用说明可能不同，因此应查看材质和产品说明。']


def ordinary(en='What is the largest planet?', zh='最大的行星是什么？'):
    return [en, zh, ['Jupiter|木星', 'Earth|地球', 'Mars|火星', 'Venus|金星'], 0]


class DailyAudienceTests(unittest.TestCase):
    def test_real_accepted_condom_material_item_is_blocked(self):
        issue = general_audience_issue(REAL_ROW, REAL_EXPLANATION)
        self.assertEqual(issue['code'], 'adult-topic-in-general')
        self.assertEqual(issue['category'], 'sexual-health')
        self.assertEqual(issue['matched'].lower(), 'condom')

    def test_chinese_alone_blocks_a_misleading_general_english_stem(self):
        row = ordinary(zh='购买避孕套前应该检查什么？')
        self.assertEqual(general_audience_issue(row)['rule'], 'sexual-health-zh')

    def test_adult_distractor_is_checked_even_when_answer_is_general(self):
        row = ordinary()
        row[2][-1] = 'A condom|避孕套'
        self.assertIsNotNone(general_audience_issue(row))

    def test_explanation_alone_cannot_hide_the_adult_topic(self):
        self.assertIsNotNone(general_audience_issue(ordinary(), REAL_EXPLANATION))
        self.assertIsNotNone(general_audience_issue(ordinary(), ['Ordinary explanation.', '这涉及阴道舒适度。']))

    def test_modern_schema_also_checks_question_options_and_explanation(self):
        row = {'question': REAL_ROW[:2], 'options': [a.split('|') for a in REAL_ROW[2]],
               'correct': 0, 'explanation': REAL_EXPLANATION}
        self.assertIsNotNone(general_audience_issue(row))

    def test_compatibility_characters_and_zero_width_do_not_bypass_guard(self):
        for word in ['ｃｏｎｄｏｍ', 'con\u200bdom', 'CONDOM', 'c\u0301ondom']:
            with self.subTest(word=word):
                self.assertIsNotNone(general_audience_issue(ordinary(en='Which ' + word + ' material applies?')))

    def test_clinical_and_reproductive_topics_are_not_general_trivia(self):
        cases = [
            ('Which vaccine prevents HPV?', '疫苗'),
            ('What can happen during perimenopause?', '更年期'),
            ('How can a patient discuss a prescription?', '处方'),
            ('When is a clinical examination needed?', '临床'),
            ('Which floor exercise affects the pelvic floor?', '盆底'),
            ('Can a partner pressure someone into a kiss?', '伴侣边界'),
        ]
        for stem, label in cases:
            with self.subTest(label=label):
                self.assertIsNotNone(general_audience_issue(ordinary(en=stem)))

    def test_common_acronym_variants_are_detected(self):
        for word in ['HIV', 'HPV', 'S.T.I.', 'STIs', 'AIDS', 'PrEP', 'PEP']:
            with self.subTest(word=word):
                self.assertIsNotNone(general_audience_issue(ordinary(en='Which fact describes ' + word + '?')))

    def test_material_or_mechanical_words_alone_are_not_blocked(self):
        cases = [
            ('Which tree supplies natural latex?', '哪种树提供天然乳胶？'),
            ('What helps lubricate a bicycle chain?', '什么有助于润滑自行车链条？'),
            ('Which planet has the shortest orbital period?', '哪颗行星的公转周期最短？'),
            ('What does a sexagesimal system use?', '六十进制使用什么？'),
            ('Which county contains Essex landmarks?', '这些地标位于哪个郡？'),
            ('Which practice aids learning a multiplication table?', '哪种做法有助于学习乘法表？'),
            ('Which verb means to prep a sheet of paper?', '哪个动词表示准备一张纸？'),
            ('Which material is used in water treatment?', '水处理使用哪种材料？'),
        ]
        for en, zh in cases:
            with self.subTest(stem=en):
                self.assertIsNone(general_audience_issue(ordinary(en, zh)))

    def test_combined_barrier_and_lubrication_context_is_detected(self):
        self.assertIsNotNone(general_audience_issue(ordinary(en='Which lubricant is compatible with latex?')))
        self.assertIsNotNone(general_audience_issue(ordinary(zh='哪种润滑剂适用于乳胶？')))

    def test_bad_general_reserve_is_quarantined_with_original_evidence(self):
        good = {'row': ordinary(), 'explanation': ['An astronomy fact.', '一个天文学事实。']}
        bad = {'row': REAL_ROW, 'explanation': REAL_EXPLANATION,
               'review': {'method': 'automated-source-and-duplicate-review'}, 'record': {'id': 'real-general-g7'}}
        adult = {'row': REAL_ROW, 'record': {'kind': 'adult'}}
        queue = {'schema_version': 1, 'general': [good, bad], 'adult': [adult]}
        before = copy.deepcopy(queue)
        clean, quarantined = quarantine_general_queue(queue)
        self.assertEqual(queue, before)
        self.assertEqual(clean['general'], [good])
        self.assertEqual(clean['adult'], [adult])
        self.assertEqual(quarantined[0]['item'], bad)
        self.assertEqual(quarantined[0]['reason']['code'], 'adult-topic-in-general')
        self.assertEqual(len(quarantined), 1)
        second, again = quarantine_general_queue(clean)
        self.assertEqual(second, clean)
        self.assertEqual(again, [])

    def test_malformed_text_and_queue_fail_closed(self):
        for row in [None, {}, ['Only one field'], {'question': ['Good', '题目'], 'options': None}]:
            with self.subTest(row=row), self.assertRaises(ValueError):
                general_audience_issue(row)
        for queue in [None, {}, {'general': [], 'adult': None}, {'general': [None], 'adult': []}]:
            with self.subTest(queue=queue), self.assertRaises(ValueError):
                quarantine_general_queue(queue)


if __name__ == '__main__':
    unittest.main()
