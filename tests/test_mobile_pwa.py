"""Installable PWA contract: safe assets, offline fallback, no protected caches."""
import json
from pathlib import Path
import struct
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

    def test_pwa_is_part_of_real_public_build(self):
        import build_site
        for name in ("service-worker.js","manifest.webmanifest","offline.html",
                     "pwa-install.js","app-ads.txt","ads.txt","community.html","contact.html",
                     "brand-mark-192.png","app-icon-192.png","app-icon-512.png"):
            self.assertTrue(build_site.public_file(ROOT/name),name)
            self.assertIn(name,build_site.VERIFY_FILES)


if __name__=="__main__":
    unittest.main()
