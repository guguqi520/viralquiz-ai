"""Premium browser UI must fail closed on every server release signal.

Static tests only, no authenticated sessions, payments or database writes.
"""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class PremiumBrowserGateTests(unittest.TestCase):
    def test_three_server_signals_required(self):
        code = (ROOT / "premium-library.js").read_text(encoding="utf-8")
        self.assertIn("access?.course_release_enabled!==true", code)
        self.assertIn("access?.entitlement_automation_ready!==true", code)
        self.assertIn("access?.premium_access_allowed!==true", code)
        self.assertIn("lock();message(", code)
        self.assertIn("Stripe test checkout does not unlock paid content.", code)
        self.assertIn('modules=await rpc("premium_course_modules",{},token)', code)
        self.assertLess(code.index("access?.course_release_enabled!==true"),
                        code.index('modules=await rpc("premium_course_modules"'))

    def test_database_migration_does_not_grant_test_checkout_access(self):
        code = (ROOT / "supabase/migrations/20261207_member_access_fail_closed_v2.sql").read_text()
        self.assertIn("'premium_access_allowed',false", code)
        self.assertIn("'entitlement_automation_ready',false", code)
        self.assertIn("premium_private.release_control", code)

    def test_no_client_override_or_test_payment_unlock(self):
        code = (ROOT / "premium-library.js").read_text()
        self.assertNotIn("localStorage.setItem('premium_access_allowed'", code)
        self.assertNotIn('sessionStorage.setItem("premium_access_allowed"', code)
        self.assertNotIn("checkout.session", code)


if __name__ == "__main__":
    unittest.main()
