"""Offline source-selection checks. These tests make no HTTP or AI calls."""
import copy
import json
import shutil
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from ai_dedupe import load_existing_records
from synthetic_adult_test_fixtures import install_synthetic_adult_bank, synthetic_source_registry
from daily_sources import SourceEvidenceError, evidence_cards, fact_is_covered


def history_row(en, answer='', *, kind='general', concept='', identifier='test-record'):
    return {'id': identifier, 'kind': kind, 'en': en, 'zh': '测试题',
            'answer_en': answer, 'answer_zh': '测试答案', 'concept': concept}


class DailySourcesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalogue = json.loads((ROOT / 'daily-source-facts.json').read_text())
        cls.registry = synthetic_source_registry(ROOT)
        cls.fixtures = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.fixtures.cleanup)
        fake_root = Path(cls.fixtures.name)
        for name in ('questions.js', 'ai-questions.json'):
            shutil.copyfile(ROOT / name, fake_root / name)
        install_synthetic_adult_bank(fake_root)
        cls.records = load_existing_records(fake_root)
        cls.date = cls.catalogue['checked_at']

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.write('daily-source-facts.json', self.catalogue)
        self.write('adult-sources.json', self.registry)

    def write(self, name, value):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(value), encoding='utf-8')

    def cards(self, records=None, fetcher=None, count=0, date=None):
        return evidence_cards(self.root, {'fresh_source_pages': count}, date or self.date,
                              records=self.records if records is None else records,
                              fetcher=fetcher or (lambda *a, **k: None))

    def test_checked_catalogue_contains_at_least_twelve_distinct_source_objectives(self):
        # This catalogue invariant remains valid after daily publishing consumes
        # objectives. Production eligibility is checked separately against history.
        cards = self.cards(records=[])
        self.assertGreaterEqual(len(cards), 12)
        self.assertEqual(len({c['learning_objective'] for c in cards}), len(cards))
        self.assertGreaterEqual(len({c['url'] for c in cards}), 5)
        allowed = {entry['url'] for entry in self.registry['sources']}
        self.assertTrue(all(c['url'] in allowed and c['mode'] == 'source-checked-fact' for c in cards))
        self.assertTrue(all(c['source_section'] and c['checked_at'] == self.date for c in cards))

    def test_three_prioritised_pages_supply_at_least_eight_unused_objectives(self):
        requests = []
        def fetch(url, **kwargs):
            requests.append((url, kwargs))
            return 'A complete official source paragraph with a qualification.'
        cards = self.cards(records=[], fetcher=fetch, count=3)
        self.assertEqual(len(requests), 3)
        selected = {url for url, _ in requests}
        objectives = [c for c in cards if c['mode'] == 'source-checked-fact' and c['url'] in selected]
        self.assertGreaterEqual(len(objectives), 8)
        self.assertEqual(len([c for c in cards if c['mode'] == 'retrieved-page']), 3)
        self.assertTrue(all(kw['date'] == self.date and kw['avoid'] == () for _, kw in requests))

    def test_general_question_excludes_the_same_adult_objective(self):
        record = history_row('Which organs filter the blood to make urine?', 'Kidneys')
        ids = {c['id'] for c in self.cards(records=[record])}
        self.assertNotIn('fact-kidney-blood-filtration', ids)
        self.assertIn('fact-ureter-connection', ids)

    def test_coverage_groups_must_match_one_record_not_unrelated_questions(self):
        fact = next(f for f in self.catalogue['facts'] if f['id'] == 'fact-bladder-storage')
        unrelated = [history_row('Where is the bladder?', 'In the pelvis', identifier='a'),
                     history_row('What does a battery store?', 'Energy', identifier='b')]
        self.assertFalse(fact_is_covered(fact, unrelated))
        self.assertTrue(fact_is_covered(fact, [history_row('What stores urine?', 'The bladder')]))

    def test_persistent_concept_or_fact_id_excludes_reworded_objective(self):
        fact = self.catalogue['facts'][0]
        for record in [history_row('A reworded target', concept=fact['learning_objective']),
                       {**history_row('A reworded target'), 'evidence_fact_ids': [fact['id']]}]:
            with self.subTest(record=record):
                self.assertNotIn(fact['id'], {c['id'] for c in self.cards(records=[record])})

    def test_old_explanations_or_distractors_do_not_masquerade_as_tested_objective(self):
        fact = self.catalogue['facts'][0]
        record = history_row('Which word is a colour?', 'Blue')
        record['explanation'] = ['Kidneys filter blood.', '肾过滤血液。']
        record['options'] = ['Blue', 'Kidneys filter blood']
        self.assertFalse(fact_is_covered(fact, [record]))

    def test_pep_acronym_does_not_match_pepper(self):
        fact = next(f for f in self.catalogue['facts'] if f['id'] == 'fact-pep-after-exposure')
        self.assertFalse(fact_is_covered(fact, [history_row('Which pepper is red?', 'A red pepper')]))
        self.assertTrue(fact_is_covered(fact, [history_row('What does PEP mean?', 'Post-exposure prophylaxis')]))

    def test_archived_history_is_used_by_default_even_if_question_left_bank(self):
        archived = history_row('An old target', kind='adult', concept=self.catalogue['facts'][0]['learning_objective'])
        self.write('.ai-state/history.json', {'schema_version': 1, 'records': [archived]})
        with patch('daily_sources.load_existing_records', return_value=copy.deepcopy(self.records)):
            cards = evidence_cards(self.root, {'fresh_source_pages': 0}, self.date)
        self.assertNotIn(self.catalogue['facts'][0]['id'], {c['id'] for c in cards})

    def test_missing_or_broken_history_fails_before_network_requests(self):
        calls = []
        fetch = lambda *a, **k: calls.append(a)
        with self.assertRaises(SourceEvidenceError):
            evidence_cards(self.root, {'fresh_source_pages': 3}, self.date, fetcher=fetch)
        self.assertEqual(calls, [])
        self.write('.ai-state/history.json', {'schema_version': 1, 'records': [{'id': 'broken'}]})
        with patch('daily_sources.load_existing_records', return_value=copy.deepcopy(self.records)), self.assertRaises(SourceEvidenceError):
            evidence_cards(self.root, {'fresh_source_pages': 3}, self.date, fetcher=fetch)
        self.assertEqual(calls, [])

    def test_fetch_failure_keeps_only_unused_checked_facts_not_old_question_answers(self):
        def fail(*a, **kw):
            raise TimeoutError('offline')
        cards = self.cards(records=[], fetcher=fail, count=3)
        self.assertGreaterEqual(len(cards), 12)
        self.assertTrue(all(c['mode'] == 'source-checked-fact' for c in cards))
        self.assertFalse(any(c['id'].startswith('reviewed-') for c in cards))

    def test_exhausted_or_expired_snapshots_never_fall_back_to_recycled_answers(self):
        used = [history_row('An already used objective', concept=f['learning_objective'], identifier=str(i))
                for i, f in enumerate(self.catalogue['facts'])]
        self.assertEqual(self.cards(records=used, count=0), [])
        self.assertEqual(self.cards(date='2027-12-07', count=0), [])

    def test_catalogue_future_date_and_unreviewed_urls_fail_closed(self):
        with self.assertRaises(SourceEvidenceError):
            self.cards(date='2026-12-05')
        altered = copy.deepcopy(self.catalogue)
        altered['facts'][0]['url'] = 'https://unreviewed.example/claim'
        self.write('daily-source-facts.json', altered)
        with self.assertRaises(SourceEvidenceError):
            self.cards()

    def test_duplicate_objective_or_missing_coverage_fails_closed(self):
        for mutation in ('duplicate', 'coverage'):
            altered = copy.deepcopy(self.catalogue)
            if mutation == 'duplicate':
                altered['facts'][1]['learning_objective'] = altered['facts'][0]['learning_objective']
            else:
                altered['facts'][0]['coverage'] = []
            self.write('daily-source-facts.json', altered)
            with self.subTest(mutation=mutation), self.assertRaises(SourceEvidenceError):
                self.cards()

    def test_page_budget_is_enforced_and_long_excerpt_is_not_cut_mid_sentence(self):
        for value in (4, -1, True, '3'):
            with self.subTest(value=value), self.assertRaises(SourceEvidenceError):
                self.cards(count=value)
        cards = self.cards(fetcher=lambda *a, **k: 'a' * 6001, count=3)
        self.assertTrue(all(c['mode'] == 'source-checked-fact' for c in cards))

    def test_deterministic_selection_and_rotation_after_checked_objectives_are_used(self):
        self.assertEqual(self.cards(), self.cards())
        used = [history_row('Used', concept=f['learning_objective'], identifier=str(i))
                for i, f in enumerate(self.catalogue['facts'])]
        calls = []
        fetch = lambda url, **kw: calls.append(url)
        self.cards(records=used, fetcher=fetch, count=3)
        today = calls[:]
        calls.clear()
        self.cards(records=used, fetcher=fetch, count=3, date='2026-12-07')
        self.assertEqual(len(today), 3)
        self.assertEqual(len(calls), 3)
        self.assertNotEqual(today, calls)

    def test_no_file_or_caller_record_mutation(self):
        before = {p.relative_to(self.root).as_posix(): p.read_bytes() for p in self.root.rglob('*') if p.is_file()}
        records = copy.deepcopy(self.records)
        self.cards(records=records)
        after = {p.relative_to(self.root).as_posix(): p.read_bytes() for p in self.root.rglob('*') if p.is_file()}
        self.assertEqual(before, after)
        self.assertEqual(records, self.records)


if __name__ == '__main__':
    unittest.main()
