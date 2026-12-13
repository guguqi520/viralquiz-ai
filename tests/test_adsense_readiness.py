"""AdSense gate keeps ads disabled until independent site approval."""
import copy
import json
from pathlib import Path
import tempfile
import unittest

from adsense_readiness import audit,ROOT

class AdsenseReadinessTests(unittest.TestCase):
    def test_real_repo_publisher_matches_and_advertising_still_blocked(self):
        r=audit()
        self.assertTrue(r["publisher_id_matches_existing_ads_txt"])
        self.assertTrue(r["ad_loader_absent"])
        self.assertEqual(r["status"],"BLOCKED_NO_ADS")
        self.assertFalse(r["advertising_activated"])
        self.assertFalse(r["adsense_live_status_independently_verified"])
        self.assertIn("adsense_sites_ready_not_confirmed",r["blockers"])
        self.assertIn("consent_privacy_not_confirmed",r["blockers"])
    def test_sponsorship_has_no_public_submission_route(self):
        sponsor=(ROOT/"sponsor.html").read_text(encoding="utf-8")
        contact=(ROOT/"contact.html").read_text(encoding="utf-8")
        config=json.loads((ROOT/"monetization-config.json").read_text())
        self.assertNotIn("github.com",sponsor)
        self.assertNotIn("mailto:",sponsor)
        self.assertNotIn("<form",sponsor.lower())
        self.assertIn('href="#partnership-brief"',sponsor)
        self.assertIn('id="partnership-brief"',sponsor)
        self.assertIn("Private sponsorship enquiries are not open yet",contact)
        # Reviewed quiz and technical support use the private form, not public issues.
        self.assertIn('data-support-topic="unclear_question"',contact)
        self.assertIn('data-support-topic="technical_issue"',contact)
        self.assertIn('id="contact-form"',contact)
        self.assertNotIn("github.com/guguqi520/viralquiz-ai/issues",contact)
        self.assertIn("viralquizai@gmail.com",contact)
        self.assertEqual(config["sponsorship"]["contact_url"],"")
        self.assertFalse(config["sponsorship"]["enabled"])
        self.assertTrue(config["support"]["enabled"])
        self.assertFalse(config["adsense"]["enabled"])
    def test_unverified_approval_or_wrong_ads_txt_fails_closed(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            for f in ("ads.txt","monetization-config.json","index.html","monetization.js",
                      "privacy.html","contact.html","about.html"):
                (root/f).write_bytes((ROOT/f).read_bytes())
            c=json.loads((root/"monetization-config.json").read_text())
            c["adsense"]["publisher_id"]="pub-0000000000000000"
            (root/"monetization-config.json").write_text(json.dumps(c))
            self.assertIn("publisher_id_mismatch_or_unverified_ads_txt",audit(root)["blockers"])
            c["adsense"]["publisher_id"]="pub-5562307363801558"
            c["adsense"]["enabled"]=True
            c["adsense"]["site_approved"]=True
            c["adsense"]["cmp_ready"]=True
            (root/"monetization-config.json").write_text(json.dumps(c))
            result=audit(root)
            self.assertIn("advertising_already_enabled_requires_review",result["blockers"])
            self.assertEqual(result["status"],"BLOCKED_NO_ADS")
            self.assertFalse(result["advertising_activated"])
            self.assertFalse(result["adsense_live_status_independently_verified"])
            (root/"ads.txt").write_text("google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0\n")
            self.assertIn("publisher_id_mismatch_or_unverified_ads_txt",audit(root)["blockers"])
if __name__=="__main__":
    unittest.main()
