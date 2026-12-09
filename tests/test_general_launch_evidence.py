"""No simulated TEST charge may be mistaken for a live Premium launch."""
import unittest
from general_launch_evidence import evaluate


def example():
    return {
        "private_content_count": 0, "human_reviewed": 0,
        "verified_lifecycle_pass": False,
        "verified_customer_binding": False,
        "verified_revoke_events": False,
        "verified_live_prices": False,
        "mobile_store_billing_ready": False,
        "mobile_device_builds_verified": False,
    }


class LaunchEvidenceTests(unittest.TestCase):
    def test_current_nonlive_state_is_blocked(self):
        actual = evaluate(example())
        self.assertEqual(actual["ordinary_web_launch"], "BLOCKED")
        self.assertEqual(actual["ordinary_mobile_store_launch"], "BLOCKED")
        self.assertIn("premium_first_50_not_human_approved", actual["blocked_on"])
        self.assertIn("premium_private_50_not_installed", actual["blocked_on"])
        self.assertFalse(actual["premium_access_granted"])
        self.assertTrue(actual["test_records_are_not_entitlements"])

    def test_all_passed_evidence_still_needs_explicit_launch_approval(self):
        evidence = example()
        evidence.update(private_content_count=100, human_reviewed=60)
        for k in ("verified_lifecycle_pass", "verified_customer_binding",
                  "verified_revoke_events", "verified_live_prices",
                  "mobile_store_billing_ready", "mobile_device_builds_verified"):
            evidence[k] = True
        actual = evaluate(evidence)
        self.assertTrue(actual["premium_content_ready"])
        self.assertEqual(actual["ordinary_web_launch"], "BLOCKED")
        self.assertEqual(actual["ordinary_mobile_store_launch"], "BLOCKED")
        self.assertIn("separate_explicit_live_release_authorization_required",actual["blocked_on"])

    def test_native_app_unready_does_not_block_web_release_evidence(self):
        evidence = example()
        evidence.update(private_content_count=50,human_reviewed=50)
        for field in ("verified_lifecycle_pass","verified_customer_binding",
                      "verified_revoke_events","verified_live_prices"):
            evidence[field]=True
        result=evaluate(evidence)
        self.assertEqual(result["schema_version"],2)
        self.assertNotIn("mobile_store_billing_ready_not_verified",
                         result["web_blocked_on"])
        self.assertNotIn("mobile_device_builds_verified_not_verified",
                         result["web_blocked_on"])
        self.assertIn("mobile_store_billing_ready_not_verified",
                      result["mobile_blocked_on"])
        self.assertIn("mobile_device_builds_verified_not_verified",
                      result["mobile_blocked_on"])
        self.assertIn("separate_explicit_live_release_authorization_required",
                      result["web_blocked_on"])
        self.assertEqual(result["ordinary_web_launch"],"BLOCKED")

    def test_forged_or_incomplete_snapshots_fail_closed(self):
        for bad in (None, [], {}, {"private_content_count":True}):
            with self.subTest(bad=bad),self.assertRaises(ValueError):
                evaluate(bad)
        evidence = example()
        evidence["human_reviewed"] = 2
        with self.assertRaises(ValueError):
            evaluate(evidence)
        evidence = example()
        evidence["verified_live_prices"] = "true"
        with self.assertRaises(ValueError):
            evaluate(evidence)


if __name__ == "__main__":
    unittest.main()
