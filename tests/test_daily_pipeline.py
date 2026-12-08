"""Daily spend and publication assurance using isolated files and fake HTTP only.

Every test blocks real urllib traffic. The successful integration returns clearly
labelled test fixtures from a fake provider and never touches the checkout banks.
"""
from __future__ import annotations

import contextlib
import copy
import datetime as dt
import io
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
from unittest.mock import patch
import urllib.error

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import daily_ai as daily
from synthetic_adult_test_fixtures import install_synthetic_adult_bank, install_synthetic_sources
from ai_dedupe import embedding_text, load_existing_records, make_record

DAY = dt.datetime(2026, 12, 6, 0, 17, tzinfo=dt.timezone.utc)
PUBLIC = ('ai-questions.json', 'adult-questions.json', 'adult-bank.js',
          'daily-status.json', 'daily-questions.json')


class DailyPipelineTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(prefix='viralquiz-offline-daily-test-')
        self.root = Path(self.directory.name)
        for name in ('daily-ai-config.json', 'questions.js', 'ai-questions.json'):
            shutil.copyfile(ROOT / name, self.root / name)
        install_synthetic_adult_bank(self.root)
        install_synthetic_sources(self.root, ROOT)
        self.output = io.StringIO()
        self.capture = contextlib.redirect_stdout(self.output)
        self.capture.__enter__()
        self.environment = patch.dict(os.environ, {'GITHUB_ACTIONS': 'false', 'DAILY_AI_PAUSED': 'false'})
        self.environment.start()
        self.saved_key = os.environ.pop('OPENAI_API_KEY', None)
        self.network = patch('urllib.request.urlopen', side_effect=AssertionError('REAL HTTP IS FORBIDDEN IN TESTS'))
        self.blocked_http = self.network.start()
        self.base = {name: (self.root / name).read_bytes() if (self.root / name).exists() else None for name in PUBLIC}
        self.config = daily.config(self.root)
        self.provider_calls = []
        self.provider_bodies = []

    def tearDown(self):
        self.network.stop()
        if self.saved_key is not None:
            os.environ['OPENAI_API_KEY'] = self.saved_key
        else:
            os.environ.pop('OPENAI_API_KEY', None)
        self.environment.stop()
        self.capture.__exit__(None, None, None)
        self.directory.cleanup()

    def read_state(self, name):
        return daily.read_json(daily.state_path(self.root, name))

    def settings(self, **updates):
        self.config.update(updates)
        daily.write_json(self.root / 'daily-ai-config.json', self.config)

    def assert_public_unchanged(self):
        for name, expected in self.base.items():
            path = self.root / name
            self.assertEqual(path.read_bytes() if path.exists() else None, expected, name)

    def last_attempt(self, date='2026-12-06'):
        return self.read_state('ledger')['days'][date]['attempts'][-1]

    def fixtures(self, count=8, date='2026-12-06'):
        template = json.loads((self.root / 'adult-questions.json').read_text())['questions'][0]
        card = {'id': 'offline-reviewed-card', 'url': template['sources'][0],
                'topic': template['category'], 'text': template['explanation'][0]}
        raw = {'general': [], 'adult': []}
        items = {'general': [], 'adult': []}
        for index in range(count):
            number = 90001 + index
            general = {
                'ref': f'fixture-{number}', 'concept': f'offline-arithmetic-fixture-{number}',
                'question': [f'Test-only arithmetic record {number}: what is {number} plus one?',
                             f'离线数学测试{number}：{number}加一的结果是什么？'],
                'options': [[str(number + n), str(number + n)] for n in range(1, 5)],
                'correct': 0, 'explanation': ['This is an isolated arithmetic test fixture.', '这是隔离的数学测试题。'],
            }
            number = 91001 + index
            adult = {key: copy.deepcopy(template[key]) for key in
                     ('category', 'difficulty', 'options', 'correct', 'explanation', 'visual')}
            adult.update({
                'ref': f'fixture-{number}', 'concept': f'offline-education-fixture-{number}',
                'question': [f'OFFLINE EDUCATION CASE {number}: which supplied choice fits this test card?',
                             f'成人教育离线情境{number}：请选择这张测试卡对应的既有选项。'],
                'source_card_ids': [card['id']],
            })
            for kind, value in [('general', general), ('adult', adult)]:
                raw[kind].append(value)
                item = daily.validate_candidate(kind, value, [card], date)
                item['review'] = {'method': 'automated-source-and-duplicate-review',
                                  'model': self.config['text_model'], 'audience_checked': True, 'checked_at': DAY.isoformat()}
                items[kind].append(item)
        return raw, items, [card]

    def save_queue(self, items):
        queue = {'schema_version': 1, **copy.deepcopy(items)}
        daily.write_json(daily.state_path(self.root, 'queue'), queue)
        records = load_existing_records(self.root) + [i['record'] for k in daily.KINDS for i in items[k]]
        daily.write_json(daily.state_path(self.root, 'history'), {'schema_version': 1, 'records': records})
        return queue

    def fake_provider(self, raw, items, approved=True, audience_appropriate=None):
        vectors = {embedding_text(record): [1.0] + [0.0] * 255 for record in load_existing_records(self.root)}
        offset = 1
        for kind in daily.KINDS:
            for item in items[kind]:
                vector = [0.0] * 256
                vector[offset] = 1.0
                offset += 1
                vectors[embedding_text(item['record'])] = vector

        def provider(request, timeout=None):
            endpoint = request.full_url.rsplit('/', 1)[-1]
            body = json.loads(request.data)
            self.provider_calls.append(endpoint)
            self.provider_bodies.append(body)
            attempt = self.last_attempt()
            self.assertEqual(attempt['status'], 'running')
            self.assertEqual(attempt['calls'][-1]['status'], 'started')
            self.assertEqual(attempt['calls'][-1]['endpoint'], endpoint)
            self.assertEqual(self.read_state('plan')['status'], 'running')
            self.assertEqual(timeout, self.config['request_timeout_seconds'])
            if endpoint == 'responses':
                name = body['text']['format']['name']
                if name.startswith('daily_question_candidates_'):
                    selected_kind = name.removeprefix('daily_question_candidates_')
                    self.assertIn(selected_kind, daily.KINDS)
                    value = {kind: raw[kind] if kind == selected_kind else [] for kind in daily.KINDS}
                else:
                    selected_kind = name.removeprefix('daily_question_review_')
                    self.assertIn(selected_kind, daily.KINDS)
                    supplied = json.loads(body['input'][1]['content'].split('\nCANDIDATES AND NEAREST HISTORY: ', 1)[1])
                    selected_refs = {candidate['ref'] for candidate in supplied}
                    value = {'reviews': [
                        {'ref': item['ref'], 'approved': approved, 'source_supported': approved,
                         'one_correct_answer': approved, 'languages_agree': approved,
                         'audience_appropriate': approved if audience_appropriate is None else audience_appropriate,
                         'distinct_learning_point': approved, 'duplicate_of': '', 'reason': 'Offline provider fixture'}
                        for item in items[selected_kind] if item['ref'] in selected_refs
                    ]}
                result = {'status': 'completed', 'usage': {'input_tokens': 200, 'output_tokens': 500},
                          'output': [{'content': [{'type': 'output_text', 'text': json.dumps(value)}]}]}
            elif endpoint == 'embeddings':
                result = {'data': [{'index': i, 'embedding': vectors[text]} for i, text in enumerate(body['input'])],
                          'usage': {'total_tokens': 200}}
            elif endpoint == 'moderations':
                result = {'results': [{'flagged': False} for _ in body['input']]}
            else:
                self.fail('Unexpected endpoint: ' + endpoint)
            return io.BytesIO(json.dumps(result).encode())
        return provider

    def fake_key(self):
        return patch.dict(os.environ, {'OPENAI_API_KEY': 'offline-test-key-not-real'})

    def test_prepare_reserves_before_any_network_or_public_mutation(self):
        result = daily.prepare(self.root, now=DAY)
        self.assertTrue(result['run'])
        self.assertEqual(result['date'], '2026-12-06')
        self.assertEqual(self.last_attempt()['status'], 'reserved')
        self.assertEqual(self.last_attempt()['calls'], [])
        self.assertEqual(self.last_attempt()['reserved_usd'], .2)
        self.assertEqual(self.read_state('plan')['mode'], 'generate')
        self.blocked_http.assert_not_called()
        self.assert_public_unchanged()

    def test_unfinished_reservation_retains_cost_and_third_attempt_is_blocked(self):
        first = daily.prepare(self.root, now=DAY)
        second = daily.prepare(self.root, now=DAY)
        self.assertNotEqual(first['attempt_id'], second['attempt_id'])
        ledger = self.read_state('ledger')
        self.assertEqual(ledger['days']['2026-12-06']['attempts'][0]['status'], 'interrupted')
        self.assertEqual(daily.spend_totals(ledger, '2026-12-06'), (.4, .4))
        with self.assertRaisesRegex(daily.DailyError, 'attempt-limit'):
            daily.prepare(self.root, now=DAY)
        self.assertEqual(len(self.read_state('ledger')['days']['2026-12-06']['attempts']), 2)
        self.blocked_http.assert_not_called()

    def test_daily_estimated_budget_stops_another_reservation(self):
        self.settings(max_daily_estimated_usd=.2)
        daily.prepare(self.root, now=DAY)
        with self.assertRaisesRegex(daily.DailyError, 'estimated-budget-limit'):
            daily.prepare(self.root, now=DAY)
        self.assertEqual(len(self.read_state('ledger')['days']['2026-12-06']['attempts']), 1)
        self.blocked_http.assert_not_called()

    def test_monthly_guard_counts_previous_days_and_resets_next_month(self):
        self.settings(max_monthly_estimated_usd=.2)
        daily.prepare(self.root, now=DAY)
        with self.assertRaisesRegex(daily.DailyError, 'estimated-budget-limit'):
            daily.prepare(self.root, now=DAY + dt.timedelta(days=1))
        january = dt.datetime(2027, 1, 1, tzinfo=dt.timezone.utc)
        self.assertTrue(daily.prepare(self.root, now=january)['run'])
        self.assertEqual(daily.spend_totals(self.read_state('ledger'), '2027-01-01'), (.2, .2))
        self.blocked_http.assert_not_called()

    def test_perth_midnight_uses_a_new_local_date(self):
        before = dt.datetime(2026, 12, 6, 15, 59, tzinfo=dt.timezone.utc)
        after = before + dt.timedelta(minutes=2)
        self.assertEqual(daily.prepare(self.root, now=before)['date'], '2026-12-06')
        self.assertEqual(daily.prepare(self.root, now=after)['date'], '2026-12-07')
        self.assertEqual(set(self.read_state('ledger')['days']), {'2026-12-06', '2026-12-07'})

    def test_missing_key_or_confirmation_never_makes_a_request(self):
        daily.prepare(self.root, now=DAY)
        with self.assertRaisesRegex(daily.DailyError, 'Missing paid confirmation'):
            daily.run(self.root, now=DAY, confirm_paid=True)
        self.assertEqual(self.last_attempt()['status'], 'configuration-error')
        self.assertEqual(daily.spend_totals(self.read_state('ledger'), '2026-12-06'), (0, 0))
        daily.prepare(self.root, now=DAY)
        with self.fake_key(), self.assertRaisesRegex(daily.DailyError, 'Missing paid confirmation'):
            daily.run(self.root, now=DAY, confirm_paid=False)
        self.blocked_http.assert_not_called()
        self.assert_public_unchanged()

    def test_running_without_current_reservation_fails_before_client(self):
        with self.fake_key(), patch.object(daily, 'Client') as client:
            with self.assertRaisesRegex(daily.DailyError, 'reservation'):
                daily.run(self.root, now=DAY, confirm_paid=True, client_factory=client)
            client.assert_not_called()
        self.blocked_http.assert_not_called()

    def test_previous_day_reservation_cannot_be_spent_today(self):
        daily.prepare(self.root, now=DAY)
        with self.fake_key(), self.assertRaisesRegex(daily.DailyError, 'current-day reservation'):
            daily.run(self.root, now=DAY + dt.timedelta(days=1), confirm_paid=True)
        self.blocked_http.assert_not_called()
        self.assert_public_unchanged()

    def test_queue_only_publishes_five_each_without_key_or_paid_confirmation(self):
        _, items, _ = self.fixtures(count=6)
        self.save_queue(items)
        initial_general = len(json.loads(self.base['ai-questions.json'])['questions'])
        initial_adult = len(json.loads(self.base['adult-questions.json'])['questions'])
        prepared = daily.prepare(self.root, now=DAY)
        self.assertEqual(prepared['reserved_usd'], 0)
        self.assertEqual(self.read_state('plan')['mode'], 'queue')
        result = daily.run(self.root, now=DAY)
        self.assertEqual(result['counts'], {'general': 5, 'adult': 5})
        self.assertEqual(len(daily.read_json(self.root / 'ai-questions.json')['questions']),
                         min(initial_general + 5, self.config['general_active_limit']))
        self.assertEqual(len(daily.read_json(self.root / 'adult-questions.json')['questions']),
                         min(initial_adult + 5, self.config['adult_active_limit']))
        self.assertEqual([len(self.read_state('queue')[k]) for k in daily.KINDS], [1, 1])
        status = daily.publication(self.root, '2026-12-06')
        self.assertEqual(status['publication_id'], daily.finalize(self.root, now=DAY)['publication_id'])
        self.assertTrue(daily.finalize(self.root, now=DAY)['deploy'])
        self.assertEqual(self.last_attempt()['accounted_usd'], 0)
        self.blocked_http.assert_not_called()

    def test_two_queue_days_rotate_active_banks_but_keep_curated_and_permanent_history(self):
        self.settings(general_active_limit=25, adult_active_limit=125)
        curated = [row for row in daily.read_json(self.root / 'adult-questions.json')['questions']
                   if not row['id'].startswith('av-daily-')]
        self.assertEqual(len(curated), 120)
        _, items, _ = self.fixtures(count=12)
        self.save_queue(items)
        first_adult_ids = {item['row']['id'] for item in items['adult'][:5]}
        first_record_ids = {item['record']['id'] for item in items['adult'][:5]}
        for offset in range(2):
            now = DAY + dt.timedelta(days=offset)
            date = daily.clock(self.config, now).date().isoformat()
            prepared = daily.prepare(self.root, now=now)
            self.assertEqual(prepared['reserved_usd'], 0)
            self.assertEqual(self.read_state('plan')['mode'], 'queue')
            result = daily.run(self.root, now=now)
            self.assertEqual(result['counts'], {'general': 5, 'adult': 5})
            self.assertEqual(self.last_attempt(date)['accounted_usd'], 0)
            self.assertIsNotNone(daily.publication(self.root, date))
            adult_rows = daily.read_json(self.root / 'adult-questions.json')['questions']
            self.assertEqual(len(adult_rows), 125)
            self.assertEqual([row for row in adult_rows if not row['id'].startswith('av-daily-')], curated)
        active_general = daily.read_json(self.root / 'ai-questions.json')['questions']
        active_adult = daily.read_json(self.root / 'adult-questions.json')['questions']
        self.assertEqual(len(active_general), 25)
        self.assertTrue(first_adult_ids.isdisjoint({row['id'] for row in active_adult}))
        self.assertEqual({row['id'] for row in active_adult if row['id'].startswith('av-daily-')},
                         {item['row']['id'] for item in items['adult'][5:10]})
        history = {record['id']: record for record in self.read_state('history')['records']}
        self.assertTrue(first_record_ids <= set(history))
        self.assertTrue(all(history[identifier]['published_date'] == '2026-12-06'
                            for identifier in first_record_ids))
        self.assertTrue(first_record_ids.isdisjoint({r['id'] for r in load_existing_records(self.root)}))
        self.assertEqual([len(self.read_state('queue')[kind]) for kind in daily.KINDS], [2, 2])
        self.blocked_http.assert_not_called()

    def test_published_day_is_idempotent_and_does_not_consume_reserve(self):
        _, items, _ = self.fixtures(count=6)
        self.save_queue(items)
        daily.prepare(self.root, now=DAY)
        daily.run(self.root, now=DAY)
        before = {p.relative_to(self.root).as_posix(): p.read_bytes() for p in self.root.rglob('*') if p.is_file()}
        self.assertEqual(daily.prepare(self.root, now=DAY)['reason'], 'already-published')
        self.assertEqual(daily.run(self.root, now=DAY)['status'], 'already-published')
        after = {p.relative_to(self.root).as_posix(): p.read_bytes() for p in self.root.rglob('*') if p.is_file()}
        self.assertEqual(before, after)
        self.blocked_http.assert_not_called()

    def test_complete_mock_pipeline_reserves_then_reviews_then_publishes(self):
        raw, items, cards = self.fixtures()
        daily.prepare(self.root, now=DAY)
        provider = self.fake_provider(raw, items)
        with self.fake_key(), patch.object(daily, 'evidence_cards', return_value=cards), patch('urllib.request.urlopen', side_effect=provider):
            result = daily.run(self.root, now=DAY, confirm_paid=True)
        self.assertEqual(result['status'], 'published')
        self.assertEqual(self.provider_calls[0], 'responses')
        self.assertEqual(self.provider_calls[-3:], ['moderations', 'responses', 'responses'])
        self.assertEqual(self.provider_calls.count('responses'), 4)
        self.assertEqual([len(self.read_state('queue')[k]) for k in daily.KINDS], [3, 3])
        self.assertEqual(self.last_attempt()['accepted_counts'], {'general': 8, 'adult': 8})
        self.assertLess(self.last_attempt()['accounted_usd'], self.last_attempt()['reserved_usd'])
        self.assertIsNotNone(daily.publication(self.root, '2026-12-06'))
        for body in self.provider_bodies:
            name = body.get('text', {}).get('format', {}).get('name', '')
            if name == 'daily_question_candidates_general':
                self.assertNotIn('offline-reviewed-card', body['input'][1]['content'])
                self.assertNotIn('consent', body['input'][1]['content'].lower())
            if name == 'daily_question_review_general':
                self.assertNotIn('offline-reviewed-card', body['input'][1]['content'])
                supplied = json.loads(body['input'][1]['content'].split('\nCANDIDATES AND NEAREST HISTORY: ', 1)[1])
                self.assertTrue(all(c['kind'] == 'general' for c in supplied))
                self.assertTrue(all(c['correct_answer'] == c['options'][c['correct_index']] for c in supplied))
                self.assertTrue(all(len(option) == 2 for c in supplied for option in c['options']))

    def test_reviewer_rejection_leaves_all_public_files_unchanged(self):
        raw, items, cards = self.fixtures()
        daily.prepare(self.root, now=DAY)
        with self.fake_key(), patch.object(daily, 'evidence_cards', return_value=cards), patch('urllib.request.urlopen', side_effect=self.fake_provider(raw, items, approved=False)):
            with self.assertRaisesRegex(daily.DailyError, 'Not enough distinct reviewed'):
                daily.run(self.root, now=DAY, confirm_paid=True)
        self.assertEqual(self.last_attempt()['status'], 'failed')
        self.assertEqual(self.last_attempt()['accepted_counts'], {'general': 0, 'adult': 0})
        reasons = self.last_attempt()['rejected_candidates']
        self.assertTrue(all('audience_appropriate' in row['failed_checks'] for row in reasons))
        self.assertTrue(all(row['review_reason'] == 'Offline provider fixture' for row in reasons))
        self.assertFalse(daily.finalize(self.root, now=DAY)['deploy'])
        self.assert_public_unchanged()

    def test_audience_review_failure_cannot_be_overridden_by_other_approval_flags(self):
        raw, items, cards = self.fixtures()
        daily.prepare(self.root, now=DAY)
        provider = self.fake_provider(raw, items, audience_appropriate=False)
        with self.fake_key(), patch.object(daily, 'evidence_cards', return_value=cards), patch('urllib.request.urlopen', side_effect=provider):
            with self.assertRaisesRegex(daily.DailyError, 'Not enough distinct reviewed'):
                daily.run(self.root, now=DAY, confirm_paid=True)
        self.assertEqual(self.last_attempt()['accepted_counts'], {'general': 0, 'adult': 0})
        self.assertTrue(all(row['failed_checks'] == ['audience_appropriate'] for row in self.last_attempt()['rejected_candidates']))
        self.assert_public_unchanged()

    def test_later_review_failure_keeps_earlier_reviewed_reserves_without_publishing(self):
        raw, items, cards = self.fixtures()
        daily.prepare(self.root, now=DAY)
        normal_provider = self.fake_provider(raw, items)
        def provider(request, timeout=None):
            body = json.loads(request.data)
            if body.get('text', {}).get('format', {}).get('name') == 'daily_question_review_adult':
                raise TimeoutError('Offline adult audit timeout after general approval')
            return normal_provider(request, timeout)
        with self.fake_key(), patch.object(daily, 'evidence_cards', return_value=cards), patch('urllib.request.urlopen', side_effect=provider):
            with self.assertRaisesRegex(daily.DailyError, 'reserved cost retained'):
                daily.run(self.root, now=DAY, confirm_paid=True)
        self.assertEqual(self.last_attempt()['status'], 'failed')
        self.assertEqual(self.last_attempt()['accepted_counts'], {'general': 8, 'adult': 0})
        self.assertEqual([len(self.read_state('queue')[kind]) for kind in daily.KINDS], [8, 0])
        identifiers = {row['id'] for row in self.read_state('history')['records']}
        self.assertTrue({item['record']['id'] for item in items['general']} <= identifiers)
        daily.prepare(self.root, now=DAY)
        self.assertEqual([len(self.read_state('queue')[kind]) for kind in daily.KINDS], [8, 0])
        self.assert_public_unchanged()

    def test_bad_general_reserve_is_quarantined_without_losing_cost_or_safe_questions(self):
        _, items, _ = self.fixtures(count=5)
        row = ['What should you check before buying a condom?', '购买避孕套前应该检查什么？',
               ['The material and product directions|材质和产品说明', 'The color only|只看颜色',
                'The shape of the box only|只看盒子形状', 'The person’s age|购买者年龄'], 0]
        bad = {'ref': 'general-g7', 'record': make_record('general', row, 'condom-material-choice'), 'row': row,
               'explanation': ['Different condom materials exist, so checking the material and directions matters.',
                               '避孕套材质和使用说明可能不同，因此应查看材质和产品说明。'],
               'source_card_ids': [], 'review': {'method': 'automated-source-and-duplicate-review'}}
        items['general'].append(bad)
        self.save_queue(items)
        prior = {'id': '2026-12-06-1', 'status': 'failed', 'reserved_usd': .2, 'accounted_usd': .03790042,
                 'calls': [{'accounted_usd': .03790042}]}
        daily.write_json(daily.state_path(self.root, 'ledger'), {'schema_version': 1, 'days': {'2026-12-06': {'attempts': [prior]}}})
        self.assertEqual(daily.prepare(self.root, now=DAY)['reserved_usd'], 0)
        queue = self.read_state('queue')
        self.assertEqual(len(queue['general']), 5)
        self.assertEqual(queue['quarantined'][0]['item'], bad)
        self.assertEqual(queue['quarantined'][0]['reason']['code'], 'adult-topic-in-general')
        daily.run(self.root, now=DAY)
        self.assertEqual(daily.spend_totals(self.read_state('ledger'), '2026-12-06'), (.03790042, .03790042))
        self.assertNotIn(row, daily.read_json(self.root / 'daily-questions.json')['general'])
        self.assertIn(bad['record']['id'], {record['id'] for record in self.read_state('history')['records']})
        self.blocked_http.assert_not_called()

    def test_general_generation_excludes_adult_history_and_evidence_even_if_supplied(self):
        raw, items, cards = self.fixtures(count=1)
        history = {'records': [items['general'][0]['record'], items['adult'][0]['record']]}
        prompt = daily.generation_prompt('general', 8, '2026-12-06', history, cards)
        self.assertIn(items['general'][0]['record']['en'], prompt)
        self.assertNotIn(items['adult'][0]['record']['en'], prompt)
        self.assertNotIn(cards[0]['id'], prompt)
        bad = copy.deepcopy(raw['general'][0])
        bad['options'][2] = ['A condom', '安全套']
        with self.assertRaisesRegex(daily.DailyError, 'adult or clinical'):
            daily.validate_candidate('general', bad, [], '2026-12-06')

    def test_legacy_general_reserve_needs_the_new_audience_review(self):
        _, items, _ = self.fixtures(count=5)
        old = items['general'][0]
        del old['review']['audience_checked']
        self.save_queue(items)
        result = daily.load_queue(self.root)
        self.assertEqual(len(result['general']), 4)
        self.assertEqual(result['quarantined'][0]['reason']['code'], 'missing-audience-review')
        self.assertEqual(result['quarantined'][0]['item'], old)
        self.assert_public_unchanged()
        self.blocked_http.assert_not_called()

    def test_review_payload_explicitly_identifies_last_option_in_both_languages(self):
        raw, _, cards = self.fixtures(count=1)
        for kind in daily.KINDS:
            raw[kind][0]['correct'] = 3
            item = daily.validate_candidate(kind, raw[kind][0], cards, '2026-12-06')
            item['nearest'] = []
            payload = daily.review_candidate(item)
            self.assertEqual(payload['correct_index'], 3)
            self.assertEqual(payload['correct_answer'], raw[kind][0]['options'][3])
            self.assertEqual(payload['question'], raw[kind][0]['question'])
            self.assertNotIn('row', payload)

    def test_empty_adult_evidence_stops_before_any_paid_generation(self):
        daily.prepare(self.root, now=DAY)
        with self.fake_key(), patch.object(daily, 'evidence_cards', return_value=[]):
            with self.assertRaisesRegex(daily.DailyError, 'No unused source evidence'):
                daily.run(self.root, now=DAY, confirm_paid=True)
        self.assertEqual(self.last_attempt()['calls'], [])
        self.assertEqual(self.last_attempt()['accounted_usd'], 0)
        self.blocked_http.assert_not_called()
        self.assert_public_unchanged()

    def test_checked_fact_identity_cannot_be_renamed_to_evade_permanent_history(self):
        raw, _, cards = self.fixtures(count=1)
        card = {**cards[0], 'mode': 'source-checked-fact', 'learning_objective': 'offline-source-specific-objective'}
        candidate = raw['adult'][0]
        with self.assertRaisesRegex(daily.DailyError, 'preserve one checked fact'):
            daily.validate_candidate('adult', candidate, [card], '2026-12-06')
        candidate['concept'] = card['learning_objective']
        accepted = daily.validate_candidate('adult', candidate, [card], '2026-12-06')
        self.assertEqual(accepted['record']['concept'], card['learning_objective'])
        self.assertEqual(accepted['record']['evidence_fact_ids'], [card['id']])
        second = {**card, 'id': 'offline-second-fact', 'learning_objective': 'offline-second-objective'}
        candidate['source_card_ids'].append(second['id'])
        with self.assertRaisesRegex(daily.DailyError, 'preserve one checked fact'):
            daily.validate_candidate('adult', candidate, [card, second], '2026-12-06')

    def test_truth_pair_puzzle_is_blocked_even_with_a_review_stamp(self):
        raw, items, _ = self.fixtures(count=5)
        proposal = copy.deepcopy(raw['general'][0])
        proposal['question'] = ['Exactly one of these two statements is true. Which pair fits that rule?',
                                '下面两句话中只有一句为真。哪一组符合这个规则？']
        proposal['options'] = [['The lamp is on. The lamp is not on.', '灯开着。灯没有开着。'],
                               ['The sky is green. The sky is blue.', '天空是绿色的。天空是蓝色的。'],
                               ['3 is even. 4 is odd.', '3 是偶数。4 是奇数。'],
                               ['A square has 5 sides. A triangle has 4 sides.', '正方形有 5 条边。三角形有 4 条边。']]
        proposal['correct'] = 1
        with self.assertRaisesRegex(daily.DailyError, 'formal verification'):
            daily.validate_candidate('general', proposal, [], '2026-12-06')
        saved = items['general'][0]
        saved['row'] = [*proposal['question'], ['|'.join(pair) for pair in proposal['options']], 1]
        saved['record'] = make_record('general', saved['row'], 'unverified-exclusive-or')
        self.save_queue(items)
        loaded = daily.load_queue(self.root)
        self.assertEqual(len(loaded['general']), 4)
        self.assertEqual(loaded['quarantined'][0]['reason']['code'], 'unverified-truth-logic')
        self.blocked_http.assert_not_called()
        self.assert_public_unchanged()

    def test_learner_explanation_keeps_claim_without_zero_based_answer_boilerplate(self):
        raw, _, cards = self.fixtures(count=1)
        proposal = raw['adult'][0]
        proposal['explanation'] = ['The card says kidneys produce urine by filtering the blood, so choice 0 is correct.',
                                  '资料说明，肾脏通过过滤血液产生尿液，所以选项 0 正确。']
        original = copy.deepcopy(proposal)
        result = daily.validate_candidate('adult', proposal, cards, '2026-12-06')
        self.assertEqual(result['explanation'], ['Kidneys produce urine by filtering the blood.', '肾脏通过过滤血液产生尿液。'])
        self.assertEqual(result['row']['explanation'], result['explanation'])
        self.assertEqual(proposal, original)

    def test_insufficient_accepted_questions_remain_in_reserve(self):
        _, items, _ = self.fixtures(count=4)
        accepted = items['general'][:2] + items['adult']
        daily.prepare(self.root, now=DAY)
        with self.fake_key(), patch.object(daily, 'generate_candidates', return_value=accepted):
            with self.assertRaisesRegex(daily.DailyError, 'reserve questions retained'):
                daily.run(self.root, now=DAY, confirm_paid=True)
        self.assertEqual([len(self.read_state('queue')[k]) for k in daily.KINDS], [2, 4])
        self.assert_public_unchanged()
        self.blocked_http.assert_not_called()

    def test_duplicate_filtered_from_second_collection_does_not_lose_first_collection(self):
        _, items, _ = self.fixtures(count=5)
        duplicate = copy.deepcopy(items['adult'][-1])
        row = daily.read_json(self.root / 'adult-questions.json')['questions'][0]
        duplicate['row'] = row
        duplicate['record'] = make_record('adult', row)
        items['adult'][-1] = duplicate
        queue = self.save_queue(items)
        before = copy.deepcopy(queue)
        history = daily.history_state(self.root)
        self.assertFalse(daily.publish_from_queue(self.root, self.config, '2026-12-06', queue, history, {}))
        self.assertEqual(queue['general'], before['general'])
        self.assert_public_unchanged()

    def test_all_generated_duplicates_are_rejected_before_embedding_and_publication(self):
        raw, _, cards = self.fixtures()
        old_general = daily.read_json(self.root / 'ai-questions.json')['questions'][0]
        old_adult = daily.read_json(self.root / 'adult-questions.json')['questions'][0]
        for value in raw['general']:
            value['question'] = old_general[:2]
            value['options'] = [option.split('|') for option in old_general[2]]
            value['correct'] = old_general[3]
        for value in raw['adult']:
            for key in ('question', 'options', 'correct', 'explanation', 'category', 'difficulty', 'visual'):
                value[key] = copy.deepcopy(old_adult[key])
        daily.prepare(self.root, now=DAY)
        def proposals(client, name, prompt, schema, max_output):
            selected_kind = name.removeprefix('daily_question_candidates_')
            return {kind: raw[kind] if kind == selected_kind else [] for kind in daily.KINDS}
        with self.fake_key(), patch.object(daily, 'evidence_cards', return_value=cards), patch.object(daily, 'structured', side_effect=proposals), patch.object(daily, 'embed') as embed:
            with self.assertRaisesRegex(daily.DailyError, 'Every generated candidate'):
                daily.run(self.root, now=DAY, confirm_paid=True)
            embed.assert_not_called()
        self.assert_public_unchanged()
        self.blocked_http.assert_not_called()

    def active_client(self):
        daily.prepare(self.root, now=DAY)
        ledger = self.read_state('ledger')
        attempt = ledger['days']['2026-12-06']['attempts'][-1]
        attempt['status'] = 'running'
        return daily.Client(self.root, self.config, ledger, attempt)

    def response_body(self):
        return {'model': self.config['text_model'], 'max_output_tokens': 1000, 'input': 'Offline request test'}

    def test_timeout_retains_unknown_cost_and_never_retries_http(self):
        client = self.active_client()
        with self.fake_key(), patch('urllib.request.urlopen', side_effect=TimeoutError('offline timeout')) as request:
            with self.assertRaisesRegex(daily.DailyError, 'reserved cost retained'):
                client.request('responses', self.response_body())
            request.assert_called_once()
        call = self.last_attempt()['calls'][0]
        self.assertEqual(call['status'], 'request-outcome-unknown')
        self.assertGreater(call['accounted_usd'], 0)
        self.assertEqual(call['accounted_usd'], call['upper_estimate_usd'])
        self.assert_public_unchanged()

    def test_http_error_retains_guarded_cost_without_retry(self):
        client = self.active_client()
        failure = urllib.error.HTTPError('https://api.openai.com/v1/responses', 429, 'Offline limit', {}, None)
        with self.fake_key(), patch('urllib.request.urlopen', side_effect=failure) as request:
            with self.assertRaisesRegex(daily.DailyError, 'HTTP 429'):
                client.request('responses', self.response_body())
            request.assert_called_once()
        call = self.last_attempt()['calls'][0]
        self.assertEqual(call['status'], 'http-error-429')
        self.assertEqual(call['accounted_usd'], call['upper_estimate_usd'])
        self.assert_public_unchanged()

    def test_request_exceeding_reservation_is_stopped_before_http(self):
        client = self.active_client()
        client.attempt['reserved_usd'] = .000001
        with self.fake_key(), self.assertRaisesRegex(daily.DailyError, 'exceed'):
            client.request('responses', self.response_body())
        self.assertEqual(client.attempt['calls'], [])
        self.blocked_http.assert_not_called()

    def test_failed_run_cannot_reuse_same_reservation(self):
        daily.prepare(self.root, now=DAY)
        with self.fake_key(), patch.object(daily, 'generate_candidates', side_effect=daily.DailyError('Offline deliberate failure')) as generate:
            with self.assertRaisesRegex(daily.DailyError, 'Offline deliberate failure'):
                daily.run(self.root, now=DAY, confirm_paid=True)
            with self.assertRaisesRegex(daily.DailyError, 'reservation'):
                daily.run(self.root, now=DAY, confirm_paid=True)
            generate.assert_called_once()
        self.assert_public_unchanged()

    def test_unpublished_or_next_day_finalize_never_reports_fresh_publication(self):
        self.assertFalse(daily.finalize(self.root, now=DAY)['deploy'])
        _, items, _ = self.fixtures(count=5)
        self.save_queue(items)
        daily.prepare(self.root, now=DAY)
        daily.run(self.root, now=DAY)
        self.assertFalse(daily.finalize(self.root, now=DAY + dt.timedelta(days=1))['deploy'])

    def test_corrupt_ledger_cost_cannot_make_new_generation_look_free(self):
        daily.prepare(self.root, now=DAY)
        ledger = self.read_state('ledger')
        ledger['days']['2026-12-06']['attempts'][0]['accounted_usd'] = -1
        daily.write_json(daily.state_path(self.root, 'ledger'), ledger)
        with self.assertRaisesRegex(daily.DailyError, 'invalid cost'):
            daily.prepare(self.root, now=DAY)
        self.blocked_http.assert_not_called()
        self.assert_public_unchanged()

    def test_mismatched_queue_record_cannot_bypass_duplicate_identity(self):
        _, items, _ = self.fixtures(count=5)
        self.save_queue(items)
        queue = self.read_state('queue')
        queue['general'][0]['row'][0] = 'Changed after review: a different question'
        daily.write_json(daily.state_path(self.root, 'queue'), queue)
        with self.assertRaisesRegex(daily.DailyError, 'queue failed validation'):
            daily.prepare(self.root, now=DAY)
        self.blocked_http.assert_not_called()
        self.assert_public_unchanged()

    def test_unreviewed_queue_cannot_be_published_as_a_free_reserve(self):
        _, items, _ = self.fixtures(count=5)
        self.save_queue(items)
        queue = self.read_state('queue')
        del queue['adult'][0]['review']
        daily.write_json(daily.state_path(self.root, 'queue'), queue)
        with self.assertRaisesRegex(daily.DailyError, 'queue failed validation'):
            daily.prepare(self.root, now=DAY)
        self.blocked_http.assert_not_called()
        self.assert_public_unchanged()

    def test_mismatched_browser_bundle_blocks_deployment_validation(self):
        _, items, _ = self.fixtures(count=5)
        self.save_queue(items)
        daily.prepare(self.root, now=DAY)
        daily.run(self.root, now=DAY)
        (self.root / 'adult-bank.js').write_bytes(self.base['adult-bank.js'])
        with self.assertRaisesRegex(daily.DailyError, 'do not match'):
            daily.finalize(self.root, now=DAY)
        self.blocked_http.assert_not_called()


if __name__ == '__main__':
    unittest.main()
