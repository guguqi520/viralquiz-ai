"""Preparation packet checks; never claim Apple account or device acceptance."""
import json
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "mobile"))
import validate_ios_store_packet as packet


class IOSStorePacketTests(unittest.TestCase):
    def setUp(self):
        self.draft = packet.read_json(packet.DIRECTORY / "ios-app-store-draft.json")
        self.privacy = packet.read_json(packet.DIRECTORY / "ios-app-privacy-map.json")
        self.shots = packet.read_json(packet.DIRECTORY / "ios-screenshot-plan.json")

    def validate(self):
        return packet.validate_draft(self.draft, self.privacy, self.shots)

    def test_current_packet_is_a_valid_draft_with_real_unresolved_release_evidence(self):
        report = self.validate()
        self.assertTrue(report["draft_valid"], report["errors"])
        self.assertFalse(report["submission_ready"])
        self.assertFalse(report["may_upload_or_submit"])
        self.assertIn("verified_apple_team_and_app_record", report["submission_blockers"])
        self.assertIn("membership_purchase_and_restore_release_behavior", report["submission_blockers"])
        self.assertEqual(report["source_confirmed_privacy_flows"], 8)
        self.assertIn("approved_screenshots:zh-Hans:ipad_13", report["submission_blockers"])

    def test_interface_language_coverage_is_distinct_from_store_and_course_languages(self):
        self.assertEqual(len(self.draft["draft_store_locales"]), 2)
        self.assertIn("ten languages", self.draft["listings"]["en-US"]["promotional_text"])
        self.assertIn("十种语言", self.draft["listings"]["zh-Hans"]["promotional_text"])
        self.draft["interface_locales"].remove("zh-TW")
        self.assertIn("Interface locales differ from iOS bundle", self.validate()["errors"])

    def test_optional_external_mail_does_not_replace_the_in_app_support_flow(self):
        flows = self.privacy["data_flows"]
        flow = next(row for row in flows if row["id"] == "private_player_feedback")
        self.assertTrue(flow["linked_to_user"])
        self.assertIn("App Functionality", flow["purposes_proposed"])
        flow["apple_data_types_proposed"].remove("Email Address")
        self.assertFalse(self.validate()["draft_valid"])
        flows.remove(flow)
        self.assertIn("Private feedback and optional reply address need source-backed review",
                      self.validate()["errors"])

    def test_keywords_are_limited_by_utf8_bytes_not_chinese_character_count(self):
        self.draft["listings"]["zh-Hans"]["keywords"] = "题" * 33
        self.assertTrue(self.validate()["draft_valid"])
        self.draft["listings"]["zh-Hans"]["keywords"] += "题"
        report = self.validate()
        self.assertFalse(report["draft_valid"])
        self.assertIn("zh-Hans: keywords exceed 100 UTF-8 bytes", report["errors"])

    def test_plain_metadata_field_limits_and_first_version_are_enforced(self):
        self.draft["listings"]["en-US"].update(name="x" * 31, description="<b>Test</b>", whats_new="First release")
        self.draft["review_information_draft"]["notes"] = "汉" * 1334
        report = self.validate()
        self.assertFalse(report["draft_valid"])
        self.assertEqual(len(report["errors"]), 4, report["errors"])

    def test_public_packet_rejects_credentials_and_anonymous_label_for_owned_records(self):
        self.draft["review_information_draft"]["credentials"] = {"password": "synthetic-test-value"}
        self.privacy["data_flows"][0]["linked_to_user"] = False
        report = self.validate()
        self.assertFalse(report["draft_valid"])
        self.assertTrue(any("must not store a credential" in e for e in report["errors"]))
        self.assertTrue(any("cannot be marked anonymous" in e for e in report["errors"]))

    def test_captured_public_home_screens_do_not_clear_release_screenshot_blockers(self):
        lane = self.shots["candidate_capture_lane"]
        self.assertFalse(lane["is_store_approved"])
        self.assertFalse(lane["authenticated_gameplay_proved"])
        self.assertCountEqual([row["path"] for row in lane["evidence"]["cases"]], lane["output_files"])
        for row in lane["evidence"]["cases"]:
            self.assertRegex(row["sha256"], r"^[0-9a-f]{64}$")
            display = next(d for d in self.shots["required_displays"]
                           if row["path"].endswith("/" + d["capture_output_filename"]))
            self.assertIn([row["width"], row["height"]], display["accepted_portrait"])
        report = self.validate()
        self.assertEqual(report["verified_screenshot_headers"], [])
        self.assertEqual(sum(v.startswith("approved_screenshots:") for v in report["submission_blockers"]), 4)

    def test_claimed_screenshot_requires_real_bound_file_and_known_size(self):
        self.shots["approved_assets"] = [{"locale": "zh-Hans", "display": "ipad_13",
            "path": "does-not-exist.jpg", "sha256": "0" * 64,
            "source_commit": "a" * 40, "capture_kind": "ios_simulator", "approved_for_store": True}]
        report = self.validate()
        self.assertFalse(report["draft_valid"])
        self.assertIn("Approved screenshot file is missing or outside repository", report["errors"])
        self.assertEqual(report["verified_screenshot_headers"], [])

    def test_cli_draft_validation_cannot_be_used_as_submission_success(self):
        result = subprocess.run([sys.executable, str(ROOT / "mobile/validate_ios_store_packet.py"),
                                 "--require-submission-ready"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertEqual(json.loads(result.stdout)["status"], "VALID_PREPARATION_DRAFT")


if __name__ == "__main__":
    unittest.main()
