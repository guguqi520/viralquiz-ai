"""Build and verify the public static site without publishing AI state or credentials."""
from __future__ import annotations

import argparse
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import shutil
import time
from urllib.parse import unquote, urljoin, urlsplit
import urllib.request

ROOT = Path(__file__).resolve().parent
ASSET_SUFFIXES = {'.js', '.css', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg',
                  '.ico', '.mp3', '.mp4', '.vtt', '.woff', '.woff2'}
PUBLIC_JSON = {'monetization-config.json', 'general-plans.json', 'ai-questions.json',
               'daily-status.json', 'daily-questions.json'}
PUBLIC_TEXT = {'general-test-console.html', 'plans.html', 'premium-preview.html', 'premium-curriculum.html', 'premium-test.html', 'member-login.html', 'premium-library.html', 'premium-editor.html', 'about.html', 'privacy.html', 'sponsor.html', 'contact.html', 'index.html', 'free-library.html', 'offline.html', 'share-daily.html', 'share-logic.html', 'share-trivia.html', 'share-visual.html', 'share-adult.html', 'ads.txt', 'robots.txt', 'sitemap.xml', 'CNAME', 'manifest.webmanifest'}
REMOVED_ADULT_MEDIA = {'consent.mp4', 'stress.mp4', 'consent-en.vtt', 'consent-zh.vtt',
                       'stress-en.vtt', 'stress-zh.vtt'}
PRIVATE_18_ASSETS = {'adult.js', 'adult-bank.js', 'adult-art.js', 'adult.css',
                     'adult-questions.json', 'adult-sources.json'}
VERIFY_FILES = {'manifest.webmanifest', 'service-worker.js', 'app-icon.svg', 'app-icon-192.png', 'app-icon-512.png', 'offline.html', 'general-test-console.html', 'general-test-console.js', 'general-three-day-test-checkout.js', 'general-subscription-test-checkout.js', 'general-sandbox-sample.js', 'plans.html', 'general-plans.json', 'premium-test.html', 'premium-test.js', 'premium-preview.html', 'premium-curriculum.html', 'ads.txt','monetization.js', 'monetization-config.json', 'privacy.html', 'sponsor.html', 'about.html', 'contact.html', 'social.js', 'share-daily.html', 'share-logic.html', 'share-trivia.html', 'share-visual.html', 'share-adult.html', 'index.html', 'free-library.html', 'ai.js', 'daily.js', 'adult.js', 'adult.css', 'adult-bank.js', 'member-login.js', 'premium-library.js', 'premium-editor.html', 'premium-editor.js',
                'questions.js', 'free-daily-mix.js', 'free-quest.js', 'ai-questions.json', 'adult-questions.json', 'daily-status.json', 'daily-questions.json'} - PRIVATE_18_ASSETS


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def public_file(path: Path) -> bool:
    return (not path.name.startswith('.') and path.name not in REMOVED_ADULT_MEDIA
            and path.name not in PRIVATE_18_ASSETS
            and (path.suffix.lower() in ASSET_SUFFIXES or path.name in PUBLIC_JSON
                 or path.name in PUBLIC_TEXT))


class AssetLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        value = attrs.get('src') if tag == 'script' else attrs.get('href') if tag == 'link' else None
        if value:
            url = urlsplit(value)
            if not url.scheme and not url.netloc and url.path:
                self.paths.append(unquote(url.path))


def validate_public_files(root: Path, expected_version: str) -> str:
    html = (root / 'index.html').read_text(encoding='utf-8')
    version = re.search(r'\bconst\s+VERSION\s*=\s*["\']([^"\']+)["\']', html)
    if not version or version.group(1) != expected_version:
        raise ValueError(f'Homepage must declare VERSION {expected_version}')
    parser = AssetLinks()
    parser.feed(html)
    for name in parser.paths:
        path = Path(name)
        if path.is_absolute() or '..' in path.parts or len(path.parts) != 1:
            raise ValueError(f'Unexpected local asset path: {name}')
        asset = root / name
        if not asset.is_file() or asset.is_symlink() or not public_file(asset):
            raise ValueError(f'Missing or non-public asset: {name}')
    # Only isolated legacy test fixtures still contain the retired adult
    # browser bank. Production must not require or publish its source files.
    adult_json = (root / 'adult-questions.json').is_file()
    adult_js = (root / 'adult-bank.js').is_file()
    if adult_json != adult_js:
        raise ValueError('Retired adult test fixture files must be a complete pair')
    if adult_json:
        from adult_bank_tools import validate_questions
        payload = json.loads((root / 'adult-questions.json').read_text(encoding='utf-8'))
        questions = validate_questions(payload['questions'])
        js = (root / 'adult-bank.js').read_text(encoding='utf-8')
        marker = 'const ADULT_VISUAL_BANK = '
        if marker not in js:
            raise ValueError('Missing adult bank declaration')
        data, tail = json.JSONDecoder().raw_decode(js.split(marker, 1)[1].lstrip())
        if data != questions or js.split(marker, 1)[1].lstrip()[tail:].strip() != ';':
            raise ValueError('Adult JSON and JavaScript banks differ')
    if (root / 'daily-status.json').is_file() != (root / 'daily-questions.json').is_file():
        raise ValueError('Daily status and question files must be published together')
    for name in PUBLIC_JSON:
        path = root / name
        if path.exists():
            json.loads(path.read_text(encoding='utf-8'))
    daily_status_path = root / 'daily-status.json'
    if daily_status_path.is_file():
        daily_status = json.loads(daily_status_path.read_text(encoding='utf-8'))
        if not isinstance(daily_status, dict):
            raise ValueError('Daily publication status must be an object')
        if daily_status.get('status') == 'published':
            if daily_status.get('schema_version') == 2:
                from general_daily_publication import validate_general_publication
                validate_general_publication(root, daily_status)
            elif adult_json:
                # Isolated synthetic legacy tests still cover the old writer.
                from daily_ai import publication
                publication(root)
            else:
                # The historical daily batch records adult IDs only as metadata.
                # No retired adult question bank is required in the public repo.
                from ai_dedupe import make_record
                from ai_audience import general_audience_issue
                from ai_reasoning import general_reasoning_issue
                daily = json.loads((root / 'daily-questions.json').read_text(encoding='utf-8'))
                general = daily.get('general')
                ai = json.loads((root / 'ai-questions.json').read_text(encoding='utf-8'))
                bank = ai.get('questions')
                ids = daily.get('adult_ids')
                if (daily_status.get('timezone') != 'Australia/Perth' or
                        daily_status.get('schema_version') != 1 or
                        daily.get('schema_version') != 1 or
                        not isinstance(general, list) or len(general) != 5 or
                        not isinstance(ids, list) or len(ids) != 5 or
                        len(set(ids)) != 5 or
                        daily_status.get('counts') != {'general': 5, 'adult': 5} or
                        daily_status.get('date') != daily.get('date') or
                        daily_status.get('adult_ids') != ids or
                        not isinstance(bank, list) or
                        daily_status.get('bank_counts', {}).get('general') != len(bank)):
                    raise ValueError('Retired daily public metadata is inconsistent')
                records = [make_record('general', row) for row in general]
                if (daily_status.get('general_ids') != [r['id'] for r in records] or
                        len({r['id'] for r in records}) != 5 or
                        any(row not in bank or general_audience_issue(row) or
                            general_reasoning_issue(row) for row in general)):
                    raise ValueError('Daily public general questions are invalid')
                content = {'date': daily['date'], 'general': general, 'adult_ids': ids}
                digest = hashlib.sha256(json.dumps(
                    content, ensure_ascii=False, sort_keys=True,
                    separators=(',', ':')).encode()).hexdigest()[:24]
                if daily_status.get('publication_id') != digest or daily.get('publication_id') != digest:
                    raise ValueError('Daily public publication checksum differs')
    return version.group(1)


def build(root: Path, destination: Path, commit: str, expected_version='3.6') -> dict:
    root, destination = root.resolve(), destination.resolve()
    if destination == root or destination in root.parents:
        raise ValueError('Build destination cannot replace the repository or its parent')
    if not re.fullmatch(r'[a-f0-9]{40}', commit):
        raise ValueError('A full source commit SHA is required')
    version = validate_public_files(root, expected_version)
    selected = sorted(p for p in root.iterdir() if p.is_file() and public_file(p))
    if any(p.is_symlink() or p.stat().st_nlink > 1 for p in selected):
        raise ValueError('Public build does not accept symbolic or hard links')
    if destination.exists():
        marker = destination / 'deployment.json'
        if not destination.is_dir() or (any(destination.iterdir()) and not marker.is_file()):
            raise ValueError('Refusing to replace an unrecognised nonempty build directory')
        shutil.rmtree(destination)
    destination.mkdir(parents=True)
    files = {}
    for source in selected:
        data = source.read_bytes()
        (destination / source.name).write_bytes(data)
        files[source.name] = {'sha256': digest(data), 'bytes': len(data)}
    # Older isolated deployment test fixtures intentionally do not contain
    # the complete scored public bank. Production ships the library only
    # when its dedicated page and both curated sources are present.
    free_sources = ('free-library.html', 'questions.js', 'featured-free.js',
                    'ai-questions.json')
    if (root / 'free-library.html').is_file() and not all(
            (root / name).is_file() for name in free_sources):
        raise ValueError('Free library page requires complete reviewed public sources')
    if all((root / name).is_file() for name in free_sources):
        # Only already-published Free sources enter the generated shards.
        import tempfile
        from free_catalog_shards import stage as stage_free_catalog
        with tempfile.TemporaryDirectory(prefix='viralquiz-public-shards-') as temporary:
            staged = Path(temporary) / 'catalog'
            staged_result = stage_free_catalog(root, staged, shard_size=100)
            catalog = destination / 'free-catalog'
            catalog.mkdir()
            for source in sorted(staged.iterdir()):
                payload = source.read_bytes()
                relative = 'free-catalog/' + source.name
                (catalog / source.name).write_bytes(payload)
                files[relative] = {'sha256': digest(payload), 'bytes': len(payload)}
            if staged_result['question_count'] < 5:
                raise ValueError('Cannot publish empty free catalog')
    (destination / '.nojekyll').write_text('', encoding='utf-8')
    manifest = {'version': version, 'commit': commit, 'files': files}
    (destination / 'deployment.json').write_text(json.dumps(manifest, sort_keys=True, indent=2) + '\n', encoding='utf-8')
    return manifest


def fetch_bytes(url: str) -> bytes:
    request = urllib.request.Request(url, headers={'User-Agent': 'ViralQuiz-deployment-check/3.6',
                                                  'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity'})
    with urllib.request.urlopen(request, timeout=15) as response:
        data = response.read(12_000_001)
    if len(data) > 12_000_000:
        raise ValueError('Unexpectedly large verification response')
    return data


def verify(url: str, destination: Path, attempts=6, delay=10, fetch=fetch_bytes) -> dict:
    parsed = urlsplit(url)
    if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ValueError('Deployment URL must be a plain HTTPS URL')
    expected = json.loads((destination / 'deployment.json').read_text(encoding='utf-8'))
    base = url.rstrip('/') + '/'
    last_error = None
    for attempt in range(attempts):
        try:
            suffix = '?deployment=' + expected['commit'] + '&check=' + str(time.time_ns())
            live = json.loads(fetch(urljoin(base, 'deployment.json') + suffix))
            if live != expected:
                raise ValueError('The live deployment manifest does not match the built source')
            # Verify the manifest and every free catalog shard, not only the
            # original public homepage files. This prevents mixed-version decks.
            targets = (VERIFY_FILES & expected['files'].keys()) | {
                name for name in expected['files'] if name.startswith('free-catalog/')
            }
            for name in sorted(targets):
                if digest(fetch(urljoin(base, name) + suffix)) != expected['files'][name]['sha256']:
                    raise ValueError(f'The live {name} does not match this deployment')
            return {'status': 'verified', 'version': expected['version'], 'commit': expected['commit'],
                    'verified_files': sorted(targets)}
        except Exception as error:
            last_error = error
            print(f'Deployment verification attempt {attempt + 1}/{attempts}: {type(error).__name__}', flush=True)
            if attempt + 1 < attempts:
                time.sleep(delay)
    raise RuntimeError('Live deployment verification failed; do not report the site as updated') from last_error


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    build_parser = sub.add_parser('build')
    build_parser.add_argument('--output', type=Path, default=ROOT / '_site')
    build_parser.add_argument('--commit', required=True)
    build_parser.add_argument('--version', default='3.6')
    verify_parser = sub.add_parser('verify')
    verify_parser.add_argument('--url', required=True)
    verify_parser.add_argument('--output', type=Path, default=ROOT / '_site')
    verify_parser.add_argument('--attempts', type=int, default=6)
    verify_parser.add_argument('--delay', type=int, default=10)
    args = parser.parse_args()
    if args.command == 'build':
        result = build(ROOT, args.output, args.commit, args.version)
        print(json.dumps({'version': result['version'], 'commit': result['commit'], 'public_files': len(result['files'])}))
    else:
        if not 1 <= args.attempts <= 10 or not 0 <= args.delay <= 30:
            parser.error('Verification attempts must be 1–10 and delay 0–30 seconds')
        print(json.dumps(verify(args.url, args.output, args.attempts, args.delay)))


if __name__ == '__main__':
    main()
