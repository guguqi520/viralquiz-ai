"""Verify obsolete age-restricted site resources cannot re-enter the public build."""
from pathlib import Path
import json
import unittest
import build_site
from tests.html_assertions import DocumentElements

ROOT = Path(__file__).resolve().parents[1]
LEGACY = ("adult.js","adult-bank.js","adult-art.js","adult.css",
          "adult-questions.json","adult-sources.json","share-adult.html")

class RetiredContentBoundaryTests(unittest.TestCase):
    def test_retired_static_assets_not_published(self):
        for name in LEGACY:
            with self.subTest(name=name):
                self.assertFalse((ROOT / name).exists())
                self.assertFalse(build_site.public_file(ROOT / name))
                self.assertNotIn(name, build_site.VERIFY_FILES)

    def test_normal_daily_files_have_no_retired_metadata(self):
        for path in ("daily-status.json","daily-questions.json"):
            data=json.loads((ROOT/path).read_text(encoding="utf-8"))
            self.assertEqual(data["schema_version"],2)
            self.assertNotIn("adult_ids",data)
        self.assertEqual(json.loads((ROOT/"daily-status.json").read_text())["counts"],{"general":5})

    def test_public_pages_have_no_legacy_entrypoints(self):
        for path in ("index.html","social.js","about.html","privacy.html"):
            content=(ROOT/path).read_text(encoding="utf-8")
            self.assertNotIn("adultvisual",content)
            self.assertNotIn("adultvideo",content)
            self.assertNotIn("premium_course_",content)
        home=(ROOT/"index.html").read_text()
        self.assertIn("plans.html",home)
        self.assertNotIn("18+",home)

    def test_normal_premium_stays_server_authorized_after_release(self):
        page=(ROOT/"premium-library.html").read_text(encoding="utf-8")
        script=(ROOT/"premium-library.js").read_text(encoding="utf-8")
        plans=(ROOT/"plans.html").read_text(encoding="utf-8")
        document=DocumentElements(page)
        _,locked=document.by_id("locked")
        _,courses=document.by_id("courses")
        self.assertNotIn("hidden",locked.get("class","").split())
        self.assertNotIn("hidden",locked)
        self.assertIn("hidden",courses.get("class","").split())
        self.assertIn("general-premium-game",script)
        self.assertIn("general-live-plans.js",plans)
        self.assertNotIn("createCheckoutSession(",plans)


if __name__=="__main__":
    unittest.main()
