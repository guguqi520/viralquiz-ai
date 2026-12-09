"""Offline tests for public deployment boundaries and exact live-file verification."""
from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from urllib.parse import urlsplit

import build_site
from adult_bank_tools import write_bank
from ai_dedupe import make_record


class DailyDeploymentTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='viralquiz-deploy-')
        self.root = Path(self.temp.name) / 'repo'
        self.root.mkdir()
        self.out = Path(self.temp.name) / 'site'
        self.commit = 'a' * 40
        (self.root / 'index.html').write_text('<script src="ai.js?v=3.6"></script><script src="daily.js?v=3.6"></script><script>const VERSION="3.6";</script>')
        (self.root / 'adult.css').write_text('body{color:black}')
        (self.root / 'adult.js').write_text('const example = true;')
        (self.root / 'ai.js').write_text('const aiExample = true;')
        (self.root / 'daily.js').write_text('const dailyExample = true;')
        (self.root / 'orbit.mp4').write_bytes(b'fixture media')
        (self.root / 'ai-questions.json').write_text(json.dumps({'source': 'openai', 'questions': []}))
        question = {'id': 'fixture-adult-01', 'category': 'care', 'difficulty': 'easy',
                    'question': ['What does this test fixture represent?', '这条测试记录代表什么？'],
                    'options': [['A fixture', '测试记录'], ['A letter', '信件'], ['A book', '书'], ['A map', '地图']],
                    'correct': 0, 'explanation': ['It is a deployment test fixture.', '这是部署测试记录。'],
                    'visual': {'kind': 'care', 'labels': [['Test', '测试'], ['Data', '数据']]},
                    'sources': ['https://www.healthdirect.gov.au/sexual-health']}
        write_bank({'version': '3.5', 'questions': [question]}, self.root)

    def tearDown(self):
        self.temp.cleanup()

    def build(self):
        return build_site.build(self.root, self.out, self.commit)

    def test_public_build_excludes_private_state_code_config_and_removed_media(self):
        (self.root / '.ai-state').mkdir()
        (self.root / '.ai-state' / 'ledger.json').write_text('{"private":"state"}')
        (self.root / 'daily-ai-config.json').write_text('{"budget":4}')
        (self.root / '.env').write_text('SECRET=fixture')
        (self.root / 'generate_ai.py').write_text('# server-side code')
        (self.root / 'README.md').write_text('Internal instructions')
        (self.root / 'consent.mp4').write_bytes(b'old adult media')
        manifest = self.build()
        expected = {'index.html', 'ai.js', 'daily.js', 'orbit.mp4', 'ai-questions.json'}
        self.assertEqual(set(manifest['files']), expected)
        self.assertEqual({p.name for p in self.out.iterdir()}, expected | {'.nojekyll', 'deployment.json'})
        self.assertEqual(manifest['commit'], self.commit)
        for name, metadata in manifest['files'].items():
            self.assertEqual(metadata['sha256'], build_site.digest((self.root / name).read_bytes()))

    def test_partial_or_malformed_daily_publication_is_rejected(self):
        (self.root / 'daily-status.json').write_text('{"status":"pending"}')
        with self.assertRaisesRegex(ValueError, 'together'):
            self.build()
        (self.root / 'daily-questions.json').write_text('not valid JSON')
        with self.assertRaises(ValueError):
            self.build()

    def test_pair_of_daily_files_is_copied_and_hashed(self):
        for name in ['daily-status.json', 'daily-questions.json']:
            (self.root / name).write_text('{"status":"pending"}')
        manifest = self.build()
        self.assertIn('daily-status.json', manifest['files'])
        self.assertIn('daily-questions.json', manifest['files'])

    def test_build_rejects_mismatched_published_daily_batch(self):
        first = json.loads((self.root / 'adult-questions.json').read_text())['questions'][0]
        adult = []
        for i in range(5):
            row = copy.deepcopy(first)
            row['id'] = f'fixture-published-{i}'
            row['question'] = [f'Adult deployment fixture {i}?', f'成人部署测试第{i}题？']
            adult.append(row)
        write_bank({'version': '3.5', 'questions': adult}, self.root)
        general = [[f'General deployment fixture {i}?', f'普通部署测试第{i}题？',
                    ['First|第一', 'Second|第二', 'Third|第三', 'Fourth|第四'], 0]
                   for i in range(5)]
        (self.root / 'ai-questions.json').write_text(json.dumps({'source': 'openai', 'questions': general}))
        content = {'date': '2026-12-06', 'general': general, 'adult_ids': [q['id'] for q in adult]}
        publication_id = hashlib.sha256(json.dumps(content, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()).hexdigest()[:24]
        daily = {'schema_version': 1, **content, 'publication_id': publication_id}
        status = {'schema_version': 1, 'status': 'published', 'timezone': 'Australia/Perth',
                  'date': content['date'], 'publication_id': publication_id,
                  'counts': {'general': 5, 'adult': 5}, 'bank_counts': {'general': 5, 'adult': 5},
                  'general_ids': [make_record('general', q)['id'] for q in general],
                  'adult_ids': content['adult_ids']}
        status_path = self.root / 'daily-status.json'
        daily_path = self.root / 'daily-questions.json'
        status_path.write_text(json.dumps(status))
        daily_path.write_text(json.dumps(daily))
        self.assertIn('daily-questions.json', self.build()['files'])
        for failure in ['batch-id', 'bank-counts', 'content-checksum']:
            with self.subTest(failure=failure):
                bad_status, bad_daily = copy.deepcopy(status), copy.deepcopy(daily)
                if failure == 'batch-id':
                    bad_daily['publication_id'] = 'b' * 24
                elif failure == 'bank-counts':
                    bad_status['bank_counts']['adult'] = 6
                else:
                    bad_status['publication_id'] = bad_daily['publication_id'] = 'b' * 24
                status_path.write_text(json.dumps(bad_status))
                daily_path.write_text(json.dumps(bad_daily))
                with self.assertRaises(ValueError):
                    self.build()

    def test_build_accepts_isolated_general_daily_and_rejects_adult_metadata(self):
        from unittest.mock import patch
        rows = [[f"What is thirty plus {20+i} in this arithmetic question?",
                 f"这道算术题中三十加上{20+i}是多少？",
                 [f"{50+i}|{50+i}", f"{51+i}|{51+i}",
                  f"{52+i}|{52+i}", f"{53+i}|{53+i}"], 0]
                for i in range(5)]
        (self.root / 'ai-questions.json').write_text(
            json.dumps({'source': 'openai', 'questions': rows}, ensure_ascii=False))
        publication_id = 'general_only_fixture_20261209'
        status = {'schema_version': 2, 'status': 'published',
                  'date': '2026-12-09', 'published_at': '2026-12-09T04:00:00+00:00',
                  'publication_id': publication_id, 'counts': {'general': 5},
                  'general_ids': [hashlib.sha256((publication_id + ':' + str(i)).encode())
                                  .hexdigest()[:24] for i in range(5)]}
        payload = {'schema_version': 2, 'date': '2026-12-09',
                   'publication_id': publication_id, 'general': rows}
        status_path = self.root / 'daily-status.json'
        daily_path = self.root / 'daily-questions.json'
        status_path.write_text(json.dumps(status))
        daily_path.write_text(json.dumps(payload, ensure_ascii=False))
        with patch('general_daily_publication.general_audience_issue', return_value=None), patch(
                'general_daily_publication.general_reasoning_issue', return_value=None):
            self.assertIn('daily-questions.json', self.build()['files'])
            status['adult_ids'] = ['forbidden']
            status_path.write_text(json.dumps(status))
            with self.assertRaisesRegex(ValueError, 'Adult metadata'):
                self.build()
            del status['adult_ids']
            status['general_ids'][0] = 'tampered'
            status_path.write_text(json.dumps(status))
            with self.assertRaisesRegex(ValueError, 'identifiers differ'):
                self.build()

    def test_mixed_adult_bank_revision_is_rejected(self):
        payload = json.loads((self.root / 'adult-questions.json').read_text())
        payload['questions'][0]['question'][0] = 'Changed fixture question?'
        (self.root / 'adult-questions.json').write_text(json.dumps(payload))
        with self.assertRaisesRegex(ValueError, 'differ'):
            self.build()

    def test_missing_linked_asset_and_wrong_version_are_rejected(self):
        (self.root / 'ai.js').unlink()
        with self.assertRaisesRegex(ValueError, 'asset'):
            self.build()
        (self.root / 'ai.js').write_text('')
        index = self.root / 'index.html'
        index.write_text(index.read_text().replace('VERSION="3.6"', 'VERSION="3.4"'))
        with self.assertRaisesRegex(ValueError, 'VERSION'):
            self.build()

    def test_symlinks_are_rejected_and_repository_cannot_be_replaced(self):
        source = self.root / 'orbit.mp4'
        source.unlink()
        source.symlink_to(self.root / 'index.html')
        with self.assertRaisesRegex(ValueError, 'links'):
            self.build()
        with self.assertRaisesRegex(ValueError, 'repository'):
            build_site.build(self.root, self.root, self.commit)

    def test_unknown_nonempty_destination_is_preserved(self):
        self.out.mkdir()
        (self.out / 'keep.txt').write_text('user file')
        with self.assertRaisesRegex(ValueError, 'unrecognised'):
            self.build()
        self.assertEqual((self.out / 'keep.txt').read_text(), 'user file')

    def test_verification_checks_exact_live_manifest_and_public_file_bytes(self):
        self.build()
        calls = []
        def fake_fetch(url):
            calls.append(url)
            return (self.out / Path(urlsplit(url).path).name).read_bytes()
        report = build_site.verify('https://example.test/viralquiz-ai/', self.out, attempts=1, delay=0, fetch=fake_fetch)
        self.assertEqual(report['status'], 'verified')
        self.assertNotIn('adult-bank.js', report['verified_files'])
        self.assertIn('ai.js', report['verified_files'])
        self.assertTrue(all('deployment=' + self.commit in url for url in calls))
        with self.assertRaises(ValueError):
            build_site.verify('http://example.test/', self.out, attempts=1, fetch=fake_fetch)

    def test_verify_rejects_stale_base_questions_even_with_current_manifest(self):
        (self.root / 'questions.js').write_text('const data = [];')
        (self.root / 'drafts').mkdir()
        (self.root / 'drafts' / 'free-candidates-fixture.json').write_text('{"publication_authorized": false}')
        manifest = self.build()
        self.assertIn('questions.js', manifest['files'])
        self.assertNotIn('free-candidates-fixture.json', manifest['files'])
        self.assertFalse((self.out / 'drafts').exists())

        def fetch(url):
            name = Path(urlsplit(url).path).name
            return (self.out / name).read_bytes()
        report = build_site.verify('https://example.test/viralquiz-ai/', self.out, attempts=1, fetch=fetch)
        self.assertIn('questions.js', report['verified_files'])

        def stale_bank(url):
            name = Path(urlsplit(url).path).name
            if name == 'questions.js':
                return b'old questions'
            return (self.out / name).read_bytes()
        with self.assertRaisesRegex(RuntimeError, 'failed'):
            build_site.verify('https://example.test/viralquiz-ai/', self.out, attempts=1, fetch=stale_bank)

    def test_verify_checks_free_gameplay_helpers_even_with_current_manifest(self):
        helpers = ('free-daily-mix.js', 'free-quest.js')
        for name in helpers:
            (self.root / name).write_text('const fixture = true;')
        self.build()

        def fetch(url):
            return (self.out / Path(urlsplit(url).path).name).read_bytes()

        report = build_site.verify('https://example.test/', self.out, attempts=1, fetch=fetch)
        self.assertTrue(set(helpers).issubset(report['verified_files']))
        for stale in helpers:
            with self.subTest(stale=stale):
                def stale_fetch(url):
                    if Path(urlsplit(url).path).name == stale:
                        return b'old gameplay code'
                    return fetch(url)
                with self.assertRaisesRegex(RuntimeError, 'failed'):
                    build_site.verify('https://example.test/', self.out, attempts=1, fetch=stale_fetch)

    def test_stale_manifest_or_mixed_cdn_file_does_not_report_success(self):
        manifest = self.build()
        stale = copy.deepcopy(manifest)
        stale['commit'] = 'b' * 40
        def stale_manifest(url):
            return json.dumps(stale).encode()
        with self.assertRaisesRegex(RuntimeError, 'failed'):
            build_site.verify('https://example.test/', self.out, attempts=1, delay=0, fetch=stale_manifest)
        def mixed_file(url):
            name = Path(urlsplit(url).path).name
            return b'old bank bytes' if name == 'ai.js' else (self.out / name).read_bytes()
        with self.assertRaisesRegex(RuntimeError, 'failed'):
            build_site.verify('https://example.test/', self.out, attempts=1, delay=0, fetch=mixed_file)


if __name__ == '__main__':
    unittest.main()
