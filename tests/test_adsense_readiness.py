"""AdSense gate keeps ads disabled until independent site approval."""
import copy
import json
from pathlib import Path
import tempfile
import unittest

from adsense_readiness import audit,ROOT

class AdsenseReadinessTests(unittest.TestCase):
    def fixture(self,root):
        for name in ("ads.txt","monetization-config.json","index.html","monetization.js",
                     "privacy.html","contact.html","about.html"):
            (root/name).write_bytes((ROOT/name).read_bytes())

    def test_real_repo_publisher_matches_and_advertising_still_blocked(self):
        r=audit()
        self.assertTrue(r["publisher_id_matches_existing_ads_txt"])
        self.assertTrue(r["publisher_id_matches_prepared_web_account"])
        self.assertTrue(r["homepage_publisher_meta_matches"])
        self.assertTrue(r["ad_unit_matches_prepared_home_bottom_slot"])
        self.assertFalse(r["ad_loader_absent"])
        self.assertEqual(r["status"],"BLOCKED_NO_ADS")
        self.assertFalse(r["advertising_activated"])
        self.assertFalse(r["adsense_live_status_independently_verified"])
        self.assertIn("adsense_sites_ready_not_confirmed",r["blockers"])
        self.assertIn("consent_privacy_not_confirmed",r["blockers"])
        for blocker in ("external_ad_loader_requires_separate_review",
                        "live_approval_consent_and_member_runtime_acceptance_required"):
            self.assertIn(blocker,r["blockers"])
        for names in r["source_indicators"].values():
            self.assertEqual(names,["web-advertising.js"])
        self.assertFalse(r["consent_runtime_verified"])
        self.assertFalse(r["member_ad_isolation_runtime_verified"])

    def test_missing_web_runtime_still_reports_each_integration_gap(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);self.fixture(root)
            result=audit(root)
            self.assertTrue(result["ad_loader_absent"])
            for blocker in ("web_ad_loader_not_integrated","web_cmp_not_integrated",
                            "web_member_ad_gate_not_integrated"):
                self.assertIn(blocker,result["blockers"])
            self.assertFalse(result["advertising_activated"])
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
        self.assertIn("admin@playviralquiz.com",contact)
        self.assertEqual(config["sponsorship"]["contact_url"],"")
        self.assertFalse(config["sponsorship"]["enabled"])
        self.assertTrue(config["support"]["enabled"])
        self.assertFalse(config["adsense"]["enabled"])
    def test_unverified_approval_or_wrong_ads_txt_fails_closed(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            self.fixture(root)
            c=json.loads((root/"monetization-config.json").read_text())
            c["adsense"]["publisher_id"]="pub-0000000000000000"
            (root/"monetization-config.json").write_text(json.dumps(c))
            self.assertIn("publisher_id_mismatch_or_unverified_ads_txt",audit(root)["blockers"])
            c["adsense"]["publisher_id"]="pub-5375565155568595"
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

    def test_prepared_unit_rejects_unknown_slot_placement_or_responsiveness(self):
        mutations=({"slot_id":"3140285064"},{"slot_id":5447604386},
                   {"placement":"during_game"},{"format":"autorelaxed"},
                   {"full_width_responsive":False},{"full_width_responsive":1},
                   {"name":"unreviewed_unit"})
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);self.fixture(root)
            original=json.loads((root/"monetization-config.json").read_text())
            for mutation in mutations:
                with self.subTest(mutation=mutation):
                    config=copy.deepcopy(original)
                    config["adsense"]["ad_unit"].update(mutation)
                    (root/"monetization-config.json").write_text(json.dumps(config))
                    result=audit(root)
                    self.assertFalse(result["ad_unit_matches_prepared_home_bottom_slot"])
                    self.assertIn("ad_unit_differs_from_prepared_home_bottom_slot",result["blockers"])

    def test_non_boolean_switches_do_not_count_as_approval_or_activation(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);self.fixture(root)
            config=json.loads((root/"monetization-config.json").read_text())
            config["adsense"].update(enabled="true",site_approved=1,cmp_ready="yes")
            (root/"monetization-config.json").write_text(json.dumps(config))
            result=audit(root)
            self.assertIn("invalid_adsense_switch_types",result["blockers"])
            self.assertFalse(result["site_approved_in_configuration"])
            self.assertFalse(result["cmp_ready_in_configuration"])
            self.assertFalse(result["advertising_activated"])

    def test_separate_web_source_is_detected_but_markers_never_prove_runtime_safety(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);self.fixture(root)
            # A disconnected file with every marker still cannot prove that
            # consent precedes a request or that member isolation works.
            (root/"web-ad-candidate.js").write_text(
                "/* adsbygoogle.js __tcfapi ad_entitlement google-play-billing "
                "isAdFree activeMembership verified checkedAt */")
            config=json.loads((root/"monetization-config.json").read_text())
            config["adsense"].update(enabled=True,site_approved=True,cmp_ready=True)
            (root/"monetization-config.json").write_text(json.dumps(config))
            result=audit(root)
            self.assertFalse(result["ad_loader_absent"])
            for names in result["source_indicators"].values():
                self.assertEqual(names,["web-ad-candidate.js"])
            self.assertIn("external_ad_loader_requires_separate_review",result["blockers"])
            self.assertIn("live_approval_consent_and_member_runtime_acceptance_required",result["blockers"])
            self.assertEqual(result["status"],"BLOCKED_NO_ADS")
            for flag in ("advertising_activated","adsense_live_status_independently_verified",
                         "consent_runtime_verified","member_ad_isolation_runtime_verified"):
                self.assertFalse(result[flag])

    def test_native_preparation_and_different_admob_publisher_do_not_enable_web_ads(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);self.fixture(root)
            native=root/"mobile/native/web";native.mkdir(parents=True)
            (native/"native-ad-experience.js").write_text(
                "ad_entitlement google-play-billing isAdFree activeMembership verified checkedAt")
            (root/"app-ads.txt").write_text("google.com, pub-5375565155568595, DIRECT, f08c47fec0942fa0\n")
            result=audit(root)
            self.assertTrue(result["publisher_id_matches_existing_ads_txt"])
            self.assertIn("web_member_ad_gate_not_integrated",result["blockers"])
            self.assertEqual(result["source_indicators"]["member_entitlement_gate_sources"],[])

    def test_homepage_meta_must_match_the_prepared_web_publisher_once(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);self.fixture(root)
            original=(root/"index.html").read_text()
            for html in (original.replace("ca-pub-5375565155568595","ca-pub-5562307363801558"),
                         original+'<meta content="ca-pub-5375565155568595" name="google-adsense-account">'):
                with self.subTest(duplicate="</html><meta" in html):
                    (root/"index.html").write_text(html)
                    self.assertIn("homepage_publisher_meta_mismatch",audit(root)["blockers"])
if __name__=="__main__":
    unittest.main()
