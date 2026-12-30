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
               'daily-status.json', 'daily-questions.json', 'play-trends.json'}
PUBLIC_TEXT = {'premium-billing-terms.html', 'live-first-money-pilot.html', 'general-test-console.html', 'plans.html', 'premium-preview.html', 'premium-curriculum.html', 'premium-test.html', 'member-login.html', 'premium-library.html', 'premium-editor.html', 'about.html', 'privacy.html', 'sponsor.html', 'contact.html', 'index.html', 'free-library.html', 'offline.html', 'share-daily.html', 'share-logic.html', 'share-trivia.html', 'share-visual.html', 'ads.txt', 'robots.txt', 'sitemap.xml', 'CNAME', 'manifest.webmanifest'}
PUBLIC_TEXT.add('player-insights.html')
PUBLIC_TEXT.add('admin.html')
PUBLIC_TEXT.add('account-deletion.html')
PUBLIC_TEXT.add('password-reset.html')
PUBLIC_TEXT.add('community.html')
PUBLIC_TEXT.add('daily-journey.html')
PUBLIC_TEXT.add('app-ads.txt')
PUBLIC_TEXT.add('puzzle-guide.html')
PUBLIC_TEXT.add('field-guide.html')
PUBLIC_TEXT.add('reddit-privacy.html')
REMOVED_ADULT_MEDIA = {'consent.mp4', 'stress.mp4', 'consent-en.vtt', 'consent-zh.vtt',
                       'stress-en.vtt', 'stress-zh.vtt'}
RETIRED_VIDEO_ASSETS = {"voice.js", "orbit.mp4", "orbit-en.vtt", "orbit-zh.vtt", "ai-orbit.mp3"}
PRIVATE_18_ASSETS = {'adult.js', 'adult-bank.js', 'adult-art.js', 'adult.css',
                     'adult-questions.json', 'adult-sources.json'}
VERIFY_FILES = {'general-live-plans.js', 'member-login.html', 'premium-library.html', 'robots.txt', 'sitemap.xml', 'premium-billing-terms.html', 'live-first-money-pilot.html', 'live-first-money-pilot.js', 'manifest.webmanifest', 'service-worker.js', 'app-icon.svg', 'brand-mark-192.png', 'app-icon-192.png', 'app-icon-512.png', 'offline.html', 'general-test-console.html', 'general-test-console.js', 'general-three-day-test-checkout.js', 'general-subscription-test-checkout.js', 'general-sandbox-sample.js', 'plans.html', 'general-plans.json', 'premium-test.html', 'premium-test.js', 'premium-preview.html', 'premium-curriculum.html', 'ads.txt','monetization.js', 'monetization-config.json', 'privacy.html', 'sponsor.html', 'about.html', 'contact.html', 'social.js', 'share-daily.html', 'share-logic.html', 'share-trivia.html', 'share-visual.html', 'index.html', 'free-library.html', 'ai.js', 'daily.js', 'adult.js', 'adult.css', 'adult-bank.js', 'member-login.js', 'premium-library.js', 'premium-adaptive-clock.js', 'premium-editor.html', 'premium-editor.js',
                'questions.js', 'free-daily-mix.js', 'free-quest.js', 'ai-questions.json', 'adult-questions.json', 'daily-status.json', 'daily-questions.json'} - PRIVATE_18_ASSETS
VERIFY_FILES.update({'game-theme.css', 'player-insights.html', 'player-insights.js', 'player-insights.css', 'player-client.js', 'player-clock.js'})
VERIFY_FILES.update({'admin.html', 'admin.js', 'admin.css', 'traffic.js', 'traffic-privacy.js', 'website-signin.js', 'ga4-consent.js'})
VERIFY_FILES.update({'localized-content-new-locales.js', 'i18n-new-locales.js', 'i18n.js', 'i18n-core.js', 'i18n-pages.js', 'locale.css', 'localized-questions.js'})
VERIFY_FILES.update({'account-deletion.html', 'i18n-account.js', 'account-deletion.js'})
VERIFY_FILES.update({'password-reset.html', 'password-reset.css', 'password-reset.js', 'i18n-password.js'})
VERIFY_FILES.add('i18n-age.js')
VERIFY_FILES.update({'guest-entry.js', 'guest-practice.css', 'guest-practice.js', 'guest-metrics.js',
                     'field-guide.html', 'field-guide.css', 'field-guide.js', 'i18n-puzzle-guide.js'})
VERIFY_FILES.add('reddit-privacy.html')
VERIFY_FILES.update({'achievement-share.js','achievement-share.css'})
VERIFY_FILES.update({'quizzy-challenges.js', 'quizzy-copy.js', 'quizzy-challenges.css'})
VERIFY_FILES.update({'puzzle-lab.js', 'puzzle-lab-copy.js', 'puzzle-lab.css', 'home-puzzle-discovery.js', 'video.js'})
VERIFY_FILES.update({'training.css', 'training.js', 'training-api.js', 'training-copy.js',
                     'training-content.js', 'premium-learning-copy.js'})
VERIFY_FILES.update({'premium-value-copy.js', 'premium-value.css'})
VERIFY_FILES.update({'voucher-copy.js', 'voucher-entry.js', 'voucher.css'})
VERIFY_FILES.update({'community.html', 'community.js', 'community-copy.js', 'community.css'})
VERIFY_FILES.add('feedback-inbox.js')
VERIFY_FILES.update({'art-fox-' + pose + '.webp' for pose in (
    'star', 'book', 'detective', 'lantern', 'crown', 'sprint', 'trophy', 'cheer',
    'heart', 'mic', 'gift', 'party')})
VERIFY_FILES.update(['twist-arcade.css', 'twist-arcade.js', 'twist-motion.css', 'twist-motion.js', 'twist-spot.css', 'twist-spot.js', 'twist-path.css', 'twist-path.js', 'twist-swap.css', 'twist-swap.js', 'twist-case.css', 'twist-case.js'])
VERIFY_FILES.update({'art-mn-blue-envelope.webp', 'art-mn-clockwork-garden.webp', 'art-mn-empty-corridor.webp', 'art-mn-fourth-bell.webp', 'art-mn-lantern-window.webp', 'art-mn-last-train.webp', 'art-mn-moonstone.webp', 'art-mn-observatory.webp', 'art-mn-silent-applause.webp', 'art-mn-weightless-parcel.webp'})
VERIFY_FILES.update({'midnight-free.js', 'midnight-adventures.js', 'midnight.js', 'midnight.css', 'art-twist-studio.webp'})
PUBLIC_SHORTS = "rotate spot route mirror dots coffee fish bell film moonstone blue-envelope fourth-bell last-train lantern-window observatory clockwork-garden weightless-parcel silent-applause".split()
VERIFY_FILES.update(f"vq-film-{film}.{ext}" for film in PUBLIC_SHORTS for ext in ("mp4","webp"))
VERIFY_FILES.update({'game-films.js','game-audio.js','game-audio.css','vq-music-theme.mp3','vq-music-twist.mp3','vq-music-midnight.mp3','vq-music-focus.mp3','vq-film-sleight.mp4','vq-film-sleight.webp','vq-film-echo.mp4','vq-film-echo.webp'} | {'art-tw-'+name+'.webp' for name in 'rotate spot route mirror dots coffee fish cards bell film'.split()})
VERIFY_FILES.update({'holiday-lights.svg','holiday-cap.svg','holiday-stars.svg','holiday-fireworks.svg'})
VERIFY_FILES.update({'season-calendar.js','art-winter-village.webp','art-midnight-sky.webp','art-festive-gift.webp','art-festive-clock.webp'})
VERIFY_FILES.update({'visual-system.css', 'game-feedback.css', 'game-feedback.js'})
VERIFY_FILES.update({'cover-studio.css','brand-studio.css','play-progress.js','play-progress.css',
                     'play-picks.js','play-picks.css','play-trends.json','holiday-challenges.js',
                     'holiday-challenges.css','art-hero.webp','art-christmas.webp','art-newyear.webp'})
VERIFY_FILES.update({'daily-journey.html', 'daily-habit-api.js', 'daily-habit-ui.js', 'daily-habit-copy.js', 'daily-habit-entry.js', 'daily-habit.css', 'free-exhaustion-copy.js', 'free-question-history.js'})
VERIFY_FILES.update({'question-feedback.js', 'question-feedback-copy.js', 'question-feedback.css', 'contact.js', 'contact.css'})
VERIFY_FILES.update({'social-auth.js', 'social-auth-ui.js', 'social-auth-copy.js', 'social-auth.css'})
VERIFY_FILES.update({'puzzle-guide.html', 'web-advertising.js', 'web-ads-privacy.js', 'app-ads.txt', 'pwa-install.js'})


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# Brand scripts must have content-addressed URLs in every built HTML page.
# The source's older ?v=1 and date values are unsafe after a real name change.
BRAND_SCRIPT = re.compile(r'(?:field-guide|guest-(?:entry|metrics|practice)|i18n(?:-[a-z0-9-]+)?|achievement-share|season-calendar|player-client|game-(?:audio|films)|training|play-picks|visual-arcade|fortune-play|puzzle-lab|social|relationship|twist-[a-z0-9-]+|midnight(?:-free|-adventures)?)\.js')
BRAND_STYLE = re.compile(r'(?:guest-practice|field-guide|twist-[a-z0-9-]+|midnight|game-audio|play-picks|visual-system)\.css')
BRAND_SCRIPT_TAG = re.compile(
    rb'(<script\b[^>]*?\bsrc\s*=\s*)(["\'])(?P<path>(?:\./)?(?:field-guide|guest-(?:entry|metrics|practice)|i18n(?:-[a-z0-9-]+)?|achievement-share|season-calendar|player-client|game-(?:audio|films)|training|play-picks|visual-arcade|fortune-play|puzzle-lab|social|relationship|twist-[a-z0-9-]+|midnight(?:-free|-adventures)?)\.js)(?:\?[^"\'<>]*)?\2',
    re.IGNORECASE,
)

BRAND_STYLE_TAG = re.compile(
    rb'(<link\b[^>]*?\bhref\s*=\s*)(["\'])(?P<path>(?:\./)?(?:guest-practice|field-guide|twist-[a-z0-9-]+|midnight|game-audio|play-picks|visual-system)\.css)(?:\?[^"\'<>]*)?\2',
    re.IGNORECASE,
)

def brand_script_url(name: str, sha256: str) -> str:
    return name + '?v=vq-' + sha256[:16]

def version_brand_scripts(data: bytes, hashes: dict[str, str]) -> bytes:
    def replace(match):
        path = match.group('path')
        name = path.decode('ascii').removeprefix('./')
        if name not in hashes:
            raise ValueError(f'Brand script has no public asset digest: {name}')
        prefix = './' if path.startswith(b'./') else ''
        return match.group(1) + match.group(2) + (prefix + brand_script_url(name, hashes[name])).encode('ascii') + match.group(2)
    return BRAND_STYLE_TAG.sub(replace, BRAND_SCRIPT_TAG.sub(replace, data))


def public_file(path: Path) -> bool:
    return (not path.name.startswith('.') and path.name not in REMOVED_ADULT_MEDIA
            and path.name not in PRIVATE_18_ASSETS and path.name not in RETIRED_VIDEO_ASSETS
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
    for page_name in ('index.html', 'password-reset.html'):
        page = root / page_name
        if not page.is_file():
            continue  # Older isolated build fixtures have no reset form.
        parser = AssetLinks()
        parser.feed(page.read_text(encoding='utf-8'))
        for name in parser.paths:
            path = Path(name)
            if path.is_absolute() or '..' in path.parts or len(path.parts) != 1:
                raise ValueError(f'Unexpected local asset path: {name}')
            asset = root / name
            if not asset.is_file() or asset.is_symlink() or not public_file(asset):
                raise ValueError(f'Missing or non-public asset: {name}')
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
            if daily_status.get('schema_version') != 2:
                raise ValueError('Only general-audience daily publication is supported')
            from general_daily_publication import validate_general_publication
            validate_general_publication(root, daily_status)
    return version.group(1)


def build(root: Path, destination: Path, commit: str, expected_version='3.6', *, version_brand_assets=False) -> dict:
    root, destination = root.resolve(), destination.resolve()
    if destination == root or destination in root.parents:
        raise ValueError('Build destination cannot replace the repository or its parent')
    if not re.fullmatch(r'[a-f0-9]{40}', commit):
        raise ValueError('A full source commit SHA is required')
    # Production and Android package builds must fail closed on localized-name drift.
    # Isolated legacy fixtures without the repository catalog remain supported.
    if root == Path(__file__).resolve().parent or (root / "app-names.json").is_file():
        import brand_names
        brand_names.check(root)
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
    from free_editorial import public_copies
    editorial = public_copies(root)
    files = {}
    brand_hashes = {p.name: digest(p.read_bytes()) for p in selected if BRAND_SCRIPT.fullmatch(p.name) or BRAND_STYLE.fullmatch(p.name)}
    for source in selected:
        data = editorial[source.name] if source.name in editorial else source.read_bytes()
        if version_brand_assets and source.suffix.lower() == '.html':
            data = version_brand_scripts(data, brand_hashes)
        (destination / source.name).write_bytes(data)
        files[source.name] = {'sha256': digest(data), 'bytes': len(data)}
    # The site and mobile shells share these movies. Check the hashes of the
    # actual packaged copies. Keep the source register out of the public shell.
    if root == Path(__file__).resolve().parent or (root / "game-films.js").is_file():
        import film_sources
        film_sources.validate(root / "docs", files)
    if editorial and (destination / 'daily-status.json').is_file():
        status = json.loads((destination / 'daily-status.json').read_text(encoding='utf-8'))
        if status.get('status') == 'published':
            from general_daily_publication import validate_general_publication
            validate_general_publication(destination, status)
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
    if version_brand_assets:
        manifest['brand_asset_urls'] = {name: brand_script_url(name, sha) for name, sha in brand_hashes.items()}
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
            # Check the exact URLs requested by deployed HTML, not just a fresh verification cache-key.
            for name, asset_url in sorted(expected.get('brand_asset_urls', {}).items()):
                sha256 = expected['files'][name]['sha256']
                if asset_url != brand_script_url(name, sha256) or digest(fetch(urljoin(base, asset_url))) != sha256:
                    raise ValueError(f'The actual versioned brand asset {name} is stale')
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
        result = build(ROOT, args.output, args.commit, args.version, version_brand_assets=True)
        print(json.dumps({'version': result['version'], 'commit': result['commit'], 'public_files': len(result['files'])}))
    else:
        if not 1 <= args.attempts <= 10 or not 0 <= args.delay <= 30:
            parser.error('Verification attempts must be 1–10 and delay 0–30 seconds')
        print(json.dumps(verify(args.url, args.output, args.attempts, args.delay)))


if __name__ == '__main__':
    main()

