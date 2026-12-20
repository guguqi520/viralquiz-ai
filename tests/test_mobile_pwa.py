"""Installable PWA contract: safe assets, offline fallback, no protected caches."""
import json
from pathlib import Path
import struct
import tempfile
from urllib.parse import urlsplit
import subprocess
import unittest

ROOT=Path(__file__).resolve().parents[1]


class MobileInstallTests(unittest.TestCase):
    def test_manifest_has_real_square_png_icons(self):
        manifest=json.loads((ROOT/"manifest.webmanifest").read_text())
        self.assertEqual(manifest["start_url"], "/?source=app")
        self.assertEqual(manifest["scope"], "/")
        self.assertEqual(manifest["display"], "standalone")
        self.assertTrue(manifest["name"].startswith("ViralQuiz"))
        icons={row["sizes"]:row for row in manifest["icons"]}
        for size in (192,512):
            icon=icons[f"{size}x{size}"]
            self.assertEqual(icon["type"],"image/png")
            raw=(ROOT/icon["src"]).read_bytes()
            self.assertEqual(raw[:8],b"\x89PNG\r\n\x1a\n")
            self.assertEqual(raw[12:16],b"IHDR")
            self.assertEqual(struct.unpack(">II",raw[16:24]),(size,size))
            self.assertGreater(len(raw),100)
        self.assertEqual(set(icons), {"192x192", "512x512"})

    def test_mobile_entry_and_no_automatic_premium_access(self):
        home=(ROOT/"index.html").read_text()
        self.assertIn('rel="manifest" href="manifest.webmanifest"',home)
        self.assertIn('name="theme-color"',home)
        self.assertIn('navigator.serviceWorker.register("/service-worker.js")',home)
        self.assertNotIn("premium_private",home)
        self.assertTrue((ROOT/"offline.html").is_file())
        self.assertIn("No signal?",(ROOT/"offline.html").read_text())

    def test_cache_is_strictly_public_and_versioned(self):
        code=(ROOT/"service-worker.js").read_text()
        self.assertIn('const CACHE="vq-public-shell-',code)
        self.assertIn('const ALLOWED=new Set(SHELL)',code)
        self.assertIn('if(!ALLOWED.has(path))return',code)
        self.assertIn('if(url.origin!==self.location.origin)return',code)
        self.assertIn('request.method!=="GET"',code)
        self.assertIn('Promise.allSettled(',code)
        self.assertIn('caches.delete(key)',code)
        self.assertIn('cache.match("/offline.html")',code)
        for forbidden in ('premium-library.html','member-login.html','general-test-console',
                          'checkout', 'Stripe', 'supabase.co', 'adult-questions',
                          'daily-questions.json','daily-status.json','api_key'):
            self.assertNotIn('"'+forbidden+'"',code)
        result=subprocess.run(["node","--check",str(ROOT/"service-worker.js")],
                              capture_output=True,text=True)
        self.assertEqual(result.returncode,0,result.stderr)

    def test_deployed_brand_scripts_use_content_hash_and_verify_exact_url(self):
        import build_site
        from html.parser import HTMLParser
        with tempfile.TemporaryDirectory() as directory:
            dest=Path(directory)/'site'
            manifest=build_site.build(ROOT,dest,'a'*40,version_brand_assets=True)
            checked=0
            class LocalScripts(HTMLParser):
                def handle_starttag(self, tag, attrs):
                    nonlocal checked
                    raw=dict(attrs).get('src' if tag=='script' else 'href' if tag=='link' else '', '')
                    url=urlsplit(raw)
                    name=url.path.removeprefix('./')
                    if not url.netloc and ((tag=='script' and build_site.BRAND_SCRIPT.fullmatch(name)) or (tag=='link' and build_site.BRAND_STYLE.fullmatch(name))):
                        expected=build_site.brand_script_url(name, manifest['files'][name]['sha256'])
                        self.assert_equal_url(raw,expected)
                        checked+=1
                @staticmethod
                def assert_equal_url(actual, expected):
                    assert actual.removeprefix('./')==expected, (actual, expected)
            for path in dest.glob('*.html'):
                LocalScripts().feed(path.read_text(encoding='utf-8'))
            self.assertGreater(checked,30)
            exact_urls=set()
            def fetch(request_url):
                url=urlsplit(request_url)
                name=url.path.lstrip('/')
                if url.query.startswith('v=vq-'):
                    exact_urls.add(name)
                return (dest/name).read_bytes()
            result=build_site.verify('https://example.invalid',dest,attempts=1,fetch=fetch)
            self.assertEqual(result['status'],'verified')
            self.assertIn('i18n.js',exact_urls)
            self.assertIn('twist-arcade.css',exact_urls)
            self.assertIn('twist-arcade.js',exact_urls)
            self.assertIn('midnight.css',exact_urls)
            self.assertIn('midnight-adventures.js',exact_urls)
            self.assertIn('play-picks.js',exact_urls)
            def stale(request_url):
                if 'i18n.js?v=vq-' in request_url:
                    return b'cached old name'
                return fetch(request_url)
            with self.assertRaises(RuntimeError):
                build_site.verify('https://example.invalid',dest,attempts=1,fetch=stale)

    def test_pwa_is_part_of_real_public_build(self):
        import build_site
        for name in ("service-worker.js","manifest.webmanifest","offline.html",
                     "pwa-install.js","app-ads.txt","ads.txt","community.html","contact.html",
                     "brand-mark-192.png","app-icon-192.png","app-icon-512.png"):
            self.assertTrue(build_site.public_file(ROOT/name),name)
            self.assertIn(name,build_site.VERIFY_FILES)


if __name__=="__main__":
    unittest.main()
