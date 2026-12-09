"""Ensure 18+ free-browser content is excluded from deployed static assets.

This deliberately does not claim that historical data was transferred into the
private Supabase library; that requires distinct server-side migration checks.
"""
from pathlib import Path
import unittest
import build_site

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ("adult.js","adult-bank.js","adult-art.js","adult.css",
          "adult-questions.json","adult-sources.json")

class AdultPrivateBoundaryTests(unittest.TestCase):
    def test_private_question_assets_excluded_from_public_bundle(self):
        for asset in ASSETS:
            with self.subTest(asset=asset):
                self.assertFalse((ROOT/asset).exists(), "18+ question source must not remain in public HEAD")
                self.assertFalse(build_site.public_file(ROOT/asset))
                self.assertNotIn(asset, build_site.VERIFY_FILES)
    def test_public_ai_state_contains_no_retired_adult_questions(self):
        import json
        history = json.loads((ROOT / ".ai-state/history.json").read_text())
        queue = json.loads((ROOT / ".ai-state/queue.json").read_text())
        self.assertTrue(all(row.get("kind") == "general"
                            for row in history["records"]))
        self.assertEqual(queue.get("adult"), [])
        self.assertFalse(any(x.get("reason", {}).get("category") == "sexual-health"
                             for x in queue.get("quarantined", [])))
        self.assertFalse((ROOT / ".ai-state/embeddings.json").exists())

    def test_public_home_no_embedded_18_content_or_free_entrypoint(self):
        home=(ROOT/"index.html").read_text()
        for forbidden in ('src="adult.js','src="adult-bank.js',
                          'src="adult-art.js','href="adult.css',
                          'onclick="adultVisualGate()"','onclick="adultGate()"'):
            self.assertNotIn(forbidden,home)
        self.assertIn("plans.html",home)
        self.assertNotIn("Adult education is now Premium-only",home)
        self.assertNotIn("18+ 成人题目已归入会员专区",home)
        self.assertNotIn("免费体验 6 个案例",home)
    def test_daily_and_share_routes_no_adult_play(self):
        daily=(ROOT/"daily.js").read_text()
        social=(ROOT/"social.js").read_text()
        share=(ROOT/"share-adult.html").read_text()
        self.assertNotIn("adultVisualGate()",daily)
        self.assertNotIn("'ai','adultvisual','adult'",social)
        self.assertIn('plans.html',share)
        self.assertNotIn('premium-library.html',share)
        self.assertNotIn('quiz=adultvisual',share)
    def test_public_premium_pages_only_roadmap_not_18_content(self):
        preview=(ROOT/"premium-preview.html").read_text()
        curriculum=(ROOT/"premium-curriculum.html").read_text()
        share=(ROOT/"share-adult.html").read_text()
        self.assertNotIn('SAMPLE_CASES',preview)
        self.assertNotIn('Try 6 free real-life cases',curriculum)
        self.assertNotIn('Explore free sample',curriculum)
        self.assertIn('Play now / 立即挑战',curriculum)
        self.assertNotIn('checkout.stripe.com',curriculum)
        self.assertIn('Purchases are not enabled.',(ROOT/'plans.html').read_text())
        for page in (preview,curriculum,share):
            self.assertIn('noindex,nofollow',page)
            self.assertIn('plans.html',page)
            self.assertNotIn('premium-library.html',page)
            self.assertNotIn('18+',page)
            self.assertNotIn('sexual health',page.lower())
    def test_legacy_private_library_is_not_sold_as_normal_membership(self):
        legacy=(ROOT/"premium-library.html").read_text()
        self.assertIn('id="locked"',legacy)
        self.assertIn('Not open yet. Try another round?',legacy)
        self.assertIn('id="courses" class="hidden"',legacy)
        self.assertIn('plans.html',legacy)
        self.assertNotIn('VIRALQUIZ AI · 18+',legacy)
        self.assertNotIn('Try free sample lessons',legacy)

    def test_private_content_is_not_accidentally_released(self):
        self.assertNotIn('adult-questions.json',build_site.PUBLIC_JSON)
        self.assertNotIn('adult-sources.json',build_site.PUBLIC_JSON)
        self.assertTrue({'premium-library.js','premium-library.html'} <=
                        {p.name for p in ROOT.iterdir() if build_site.public_file(p)})

if __name__=="__main__":
    unittest.main()
