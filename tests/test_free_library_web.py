"""Actual Pages build must ship SHA-verifiable public-only Free category shards.

This test uses the repository's existing published sources. It performs no
network access, no generation, no adult/Premium publication or write to main.
"""
from pathlib import Path
from urllib.parse import urlsplit
import hashlib
import json
import re
import tempfile
import unittest
import shutil
import subprocess

import build_site

ROOT=Path(__file__).resolve().parents[1]


class PublicLibraryWebTests(unittest.TestCase):
    def test_link_and_page_are_scoped_to_free(self):
        home=(ROOT/"index.html").read_text(encoding="utf-8")
        page=(ROOT/"free-library.html").read_text(encoding="utf-8")
        self.assertIn('href="free-library.html"',home)
        self.assertTrue(build_site.public_file(ROOT/"free-library.html"))
        self.assertIn("free-library.html",build_site.VERIFY_FILES)
        self.assertIn('free-catalog/',(ROOT/"free-library-player.js").read_text(encoding="utf-8"))
        script=(ROOT/"free-library-player.js").read_text(encoding="utf-8")
        self.assertIn('crypto.subtle.digest("SHA-256"',script)
        self.assertIn('src="free-library-player.js?v=7"',page)
        self.assertIn('src="free-round-selection.js?v=1"',page)
        for count in (5,10,20):
            self.assertIn(f'data-count="{count}"',page)
        self.assertIn('id="language"',page)
        self.assertIn('id="timer"',page)
        self.assertIn('cache:"no-cache"',script)
        self.assertIn("Explore free puzzles",home)
        self.assertNotIn("stripe.checkout",page.lower())
        self.assertNotIn("supabase.co",page)
        self.assertNotIn("adult-questions.json",page)
        self.assertNotIn("premium_private",page)
        self.assertNotIn("OPENAI_API_KEY",page)

    def test_category_grid_balances_six_categories_at_common_widths(self):
        page=(ROOT/"free-library.html").read_text(encoding="utf-8")
        self.assertIn(".grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));",page)
        tablet=page.split("@media(max-width:700px){",1)[1].split("@media",1)[0]
        self.assertIn(".grid{grid-template-columns:repeat(2,minmax(0,1fr))}",tablet)
        narrow=page.split("@media(max-width:350px){",1)[1].split("@media",1)[0]
        self.assertIn(".grid{grid-template-columns:minmax(0,1fr)}",narrow)

    def test_library_browser_script_parses_and_remains_public_only(self):
        if not shutil.which("node"):
            self.skipTest("Node is unavailable")
        script=ROOT/"free-library-player.js"
        result=subprocess.run(["node","--check",str(script)],capture_output=True,text=True)
        self.assertEqual(result.returncode,0,result.stderr)
        code=script.read_text(encoding="utf-8")
        self.assertIn("setInterval(timerTick,250)",code)
        self.assertIn("roundSize=5",code)
        self.assertIn('VQLocale.get()',code)
        self.assertIn('VQLocalQuestions.getRows(localeCode(),key==="mixed"?"all":key)',code)
        self.assertIn("function remaining()",code)
        for forbidden in ("sk_live_", "OPENAI_API_KEY", "supabase.co", "stripe.checkout", "adult-questions.json"):
            self.assertNotIn(forbidden,code)

    def test_ready_and_error_status_survive_locale_initialization(self):
        result=subprocess.run(["node","tests/free_library_ready_locale_test.cjs"],
                              cwd=ROOT,capture_output=True,text=True)
        self.assertEqual(result.returncode,0,result.stdout+result.stderr)

    def test_build_shards_only_published_free_and_verify_live_bytes(self):
        with tempfile.TemporaryDirectory() as temporary:
            output=Path(temporary)/"site"
            sha="a"*40
            deploy=build_site.build(ROOT,output,sha)
            self.assertIn("free-library.html",deploy["files"])
            self.assertIn("free-catalog/manifest.json",deploy["files"])
            catalog=json.loads((output/"free-catalog/manifest.json").read_text())
            self.assertEqual(catalog["audience"],"free")
            self.assertFalse(catalog["contains_premium"])
            self.assertFalse(catalog["contains_adult"])
            self.assertFalse(catalog["publication_authorized"])
            self.assertGreater(catalog["question_count"],500)
            self.assertNotIn("personality",catalog["categories"])
            count=0
            for category,spec in catalog["categories"].items():
                for pointer in spec["shards"]:
                    rel="free-catalog/"+pointer["name"]
                    self.assertIn(rel,deploy["files"])
                    raw=(output/rel).read_bytes()
                    self.assertEqual(hashlib.sha256(raw).hexdigest(),pointer["sha256"])
                    count+=pointer["count"]
            self.assertEqual(count,catalog["question_count"])
            def fetch(url):
                path=urlsplit(url).path.removeprefix("/")
                # Public Pages expects URL path at the root of the site.
                return (output/path).read_bytes()
            result=build_site.verify("https://example.test/",output,attempts=1,delay=0,fetch=fetch)
            self.assertIn("free-catalog/manifest.json",result["verified_files"])
            self.assertIn("free-library.html",result["verified_files"])


if __name__=="__main__":
    unittest.main()
