"""Behavioral tests for repeat prevention, safe history parsing and vectors."""
import json
import math
import shutil
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import ai_dedupe as dedupe
from synthetic_adult_test_fixtures import install_synthetic_adult_bank


def question(en='Which planet is known as the Red Planet?', zh='哪颗行星被称为红色星球？', answer_en='Mars', answer_zh='火星'):
    return {'question': [en, zh],
            'options': [[answer_en, answer_zh], ['Venus', '金星'], ['Earth', '地球'], ['Jupiter', '木星']],
            'correct': 0}


class DailyDuplicateTests(unittest.TestCase):
    def setUp(self):
        self.old = dedupe.make_record('general', question())

    def test_normalisation_catches_unicode_case_punctuation_and_spacing(self):
        self.assertEqual(dedupe.normalise(' ＭＡＲＳ， is the RED\u200b Planet? '), dedupe.normalise('Mars is the red planet!'))
        self.assertEqual(dedupe.normalise('哪颗 行星？'), dedupe.normalise('哪颗行星!'))
        with self.assertRaises(TypeError):
            dedupe.normalise(None)

    def test_id_survives_option_reorder_kind_and_external_id_changes(self):
        row = question()
        row['options'] = row['options'][1:] + row['options'][:1]
        row['correct'] = 3
        row['id'] = 'irrelevant-id'
        other = dedupe.make_record('adult', row, 'red-planet-name')
        self.assertEqual(self.old['id'], other['id'])
        changed = question(answer_en='Mercury', answer_zh='水星')
        self.assertNotEqual(self.old['id'], dedupe.make_record('general', changed)['id'])

    def test_legacy_and_modern_representations_have_same_id(self):
        row = question()
        legacy = row['question'] + [['|'.join(pair) for pair in row['options']], row['correct']]
        self.assertEqual(dedupe.make_record('general', legacy), self.old)

    def test_exact_english_alone_rejects_retranslated_duplicate(self):
        candidate = dedupe.make_record('general', question(zh='被称作红色行星的是哪一个？'))
        self.assertEqual(dedupe.lexical_duplicate(candidate, [self.old])['reason'], 'exact-en')

    def test_exact_chinese_alone_rejects_reworded_duplicate(self):
        candidate = dedupe.make_record('general', question(en='Identify the fourth planet using its familiar red nickname.'))
        self.assertEqual(dedupe.lexical_duplicate(candidate, [self.old])['reason'], 'exact-zh')

    def test_obvious_question_boilerplate_paraphrase_is_rejected(self):
        candidate = dedupe.make_record('general', question(en='What planet is called the Red Planet?', zh='红色行星这个名称指向哪颗星球？'))
        match = dedupe.lexical_duplicate(candidate, [self.old])
        self.assertIsNotNone(match)
        self.assertEqual(match['record_id'], self.old['id'])
        self.assertEqual(match['reason'], 'wording-en')

    def test_specific_concept_rejects_but_generic_topic_does_not(self):
        old = dedupe.make_record('general', question(), 'mars-red-planet-nickname')
        new = dedupe.make_record('general', question('Why did Mars get its familiar nickname?', '火星为何有这个昵称？', 'Red appearance', '红色外观'), 'mars-red-planet-nickname')
        self.assertEqual(dedupe.lexical_duplicate(new, [old])['reason'], 'same-concept')
        old['concept'] = new['concept'] = 'science'
        self.assertIsNone(dedupe.lexical_duplicate(new, [old]))

    def test_shared_generic_vocabulary_does_not_reject_distinct_question(self):
        candidate = dedupe.make_record('general', question('Which planet is the largest in our solar system?', '太阳系最大的行星是哪一颗？', 'Jupiter', '木星'))
        self.assertIsNone(dedupe.lexical_duplicate(candidate, [self.old]))

    def test_changed_numbers_do_not_trigger_near_match_only(self):
        old = dedupe.make_record('general', question('What comes next in the sequence 2, 4, 6?', '数列2、4、6下一项是什么？', '8', '8'))
        new = dedupe.make_record('general', question('What comes next in the sequence 3, 6, 9?', '数列3、6、9下一项是什么？', '12', '12'))
        self.assertIsNone(dedupe.lexical_duplicate(new, [old]))

    def test_malformed_record_and_indices_fail_closed(self):
        for correct in [True, -1, 4, '0', None]:
            with self.subTest(correct=correct), self.assertRaises(ValueError):
                row = question()
                row['correct'] = correct
                dedupe.make_record('general', row)
        with self.assertRaises(ValueError):
            dedupe.lexical_duplicate(self.old, [{'id': 'broken'}])

    def test_personality_stems_do_not_invent_correct_answers(self):
        row = ['Which setting do you prefer?', '你喜欢什么环境？', ['Quiet|安静', 'Busy|热闹']]
        record = dedupe.make_record('general', row)
        self.assertEqual(record['answer_en'], '')
        self.assertEqual(record['answer_zh'], '')

    def test_embedding_text_does_not_include_distractors_or_external_ids(self):
        text = dedupe.embedding_text(self.old)
        self.assertIn('Mars', text)
        self.assertIn('火星', text)
        self.assertNotIn('Venus', text)
        self.assertNotIn(self.old['id'], text)

    def test_cosine_values_and_extreme_scale_are_stable(self):
        self.assertAlmostEqual(dedupe.cosine_similarity([1, 0], [2, 0]), 1.0)
        self.assertAlmostEqual(dedupe.cosine_similarity([1, 0], [0, 1]), 0.0)
        self.assertAlmostEqual(dedupe.cosine_similarity([1, 0], [-1, 0]), -1.0)
        self.assertAlmostEqual(dedupe.cosine_similarity([1e308, 1e308], [1e-308, 1e-308]), 1.0)

    def test_invalid_vectors_fail_closed(self):
        bad = [[], [0, 0], [math.nan, 1], [math.inf, 1], [True, 1], ['1', 1], None, '12']
        for vector in bad:
            with self.subTest(vector=vector), self.assertRaises(ValueError):
                dedupe.cosine_similarity(vector, [1, 0])
        with self.assertRaises(ValueError):
            dedupe.cosine_similarity([1, 0], [1])

    def test_neighbors_are_sorted_and_require_complete_history(self):
        second = dedupe.make_record('general', question('Which gas is most common in air?', '空气中最多的气体是什么？', 'Nitrogen', '氮气'))
        history = [second, self.old, self.old]
        vectors = {self.old['id']: [1, 0], second['id']: [0, 1]}
        result = dedupe.nearest_records([1, 0], history, vectors, limit=1)
        self.assertEqual(result[0]['record']['id'], self.old['id'])
        self.assertAlmostEqual(result[0]['score'], 1.0)
        self.assertEqual(len(dedupe.nearest_records([1, 0], history, vectors)), 2)
        with self.assertRaises(ValueError):
            dedupe.nearest_records([1, 0], history, {self.old['id']: [1, 0]})
        with self.assertRaises(ValueError):
            dedupe.nearest_records([1, 0], history, {**vectors, second['id']: [1]})
        with self.assertRaises(ValueError):
            dedupe.nearest_records([1, 0], history, {**vectors, second['id']: [math.nan, 0]})
        for limit in [0, -1, True, '5']:
            with self.assertRaises(ValueError):
                dedupe.nearest_records([1, 0], history, vectors, limit=limit)

    def test_real_existing_banks_cover_text_visual_and_appended_legacy(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for name in ('questions.js', 'ai-questions.json'):
                shutil.copyfile(ROOT / name, root / name)
            install_synthetic_adult_bank(root)
            records = dedupe.load_existing_records(root)
            self.assertGreater(len(records), 400)
            self.assertEqual(len(records), len({record['id'] for record in records}))
            stems = {record['en'] for record in records}
            self.assertIn('Tap the different symbol', stems)
            self.assertIn('SYNTHETIC LEGACY FIXTURE: choose yes?', stems)
            self.assertTrue(any(x.startswith('OFFLINE TEST FIXTURE')
                                for x in stems))
            current_images = json.loads((root / 'adult-questions.json').read_text())['questions']
            newest_image = dedupe.make_record('adult', current_images[-1])
            self.assertIsNotNone(dedupe.lexical_duplicate(newest_image, records))
            self.assertIsNotNone(dedupe.lexical_duplicate(self.old, records))

    def test_literal_parser_reads_escaped_brackets_but_never_executes_code(self):
        literal = "[['Question with ] and \\'quoted\\' text','题目',['Yes|是','No|否'],0]]; throw Error()"
        rows = dedupe._array_literal(literal, 0)
        self.assertEqual(len(rows), 1)
        with tempfile.TemporaryDirectory() as directory:
            marker = Path(directory) / 'marker'
            malicious = "[__import__('pathlib').Path(" + repr(str(marker)) + ").write_text('executed')]"
            with self.assertRaises(ValueError):
                dedupe._array_literal(malicious, 0)
            self.assertFalse(marker.exists())
        for text in ['[`${call()}`]', '[1, 2', 'anything()']:
            with self.assertRaises(ValueError):
                dedupe._array_literal(text, 0)

    def test_missing_history_bank_aborts_instead_of_returning_empty(self):
        with tempfile.TemporaryDirectory() as directory, self.assertRaises(FileNotFoundError):
            dedupe.load_existing_records(directory)


if __name__ == '__main__':
    unittest.main()
