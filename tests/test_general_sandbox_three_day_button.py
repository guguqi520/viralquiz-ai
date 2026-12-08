"""The optional TEST Checkout button is one-shot and cannot bypass billing."""
import unittest
from pathlib import Path
import build_site

ROOT=Path(__file__).resolve().parents[1]
PAGE=(ROOT/"general-test-console.html").read_text()
CLIENT=(ROOT/"general-three-day-test-checkout.js").read_text()
EXISTING=(ROOT/"general-test-console.js").read_text()
GENERAL=(ROOT/"general-plans.json").read_text()
CATALOG=(ROOT/"supabase/general-test-catalog.json").read_text()
SERVER=(ROOT/"supabase/functions/general-billing-test-checkout/index.ts").read_text()

class GeneralSandboxThreeDayCheckoutUITests(unittest.TestCase):
    def test_separate_unlinked_noindex_jwt_testing_page(self):
        self.assertIn('name="robots" content="noindex,nofollow"',PAGE)
        self.assertIn('script src="general-three-day-test-checkout.js" defer',PAGE)
        self.assertNotIn("general-test-console.html",(ROOT/"index.html").read_text())
        self.assertTrue(build_site.public_file(ROOT/"general-three-day-test-checkout.js"))
        self.assertIn("general-three-day-test-checkout.js",build_site.VERIFY_FILES)
        self.assertIn('id="three-day-test-preflight"',PAGE)
        self.assertIn('id="three-day-test-start" disabled',PAGE)
        self.assertIn('id="three-day-test-result"',PAGE)

    def test_only_one_fixed_ordinary_test_plan_is_allowed(self):
        self.assertIn('const PLAN = "general_pass_3d"',CLIENT)
        self.assertIn('"start_test_checkout"',CLIENT)
        self.assertIn('"checkout_preflight"',CLIENT)
        self.assertIn('checkoutEnabled === true',CLIENT)
        self.assertIn('plan_id: PLAN',CLIENT)
        self.assertIn('"Authorization": "Bearer " + token',CLIENT)
        self.assertIn('"viralquiz_auth_tab_session"',CLIENT)
        self.assertNotIn('"general_premium_monthly"',CLIENT)
        self.assertNotIn('"general_premium_annual"',CLIENT)
        self.assertNotIn('"start_test_checkout"',EXISTING)
        self.assertIn('"GENERAL_TEST_ALLOWED_USER_ID"',SERVER)
        self.assertIn('"GENERAL_TEST_CHECKOUT_ENABLED"',SERVER)
        self.assertIn('userId.toLowerCase()!==allowed.toLowerCase()',SERVER)

    def test_one_shot_checkout_uses_shared_refresh_before_network_request(self):
        # Both preflight and single-use Checkout need a fresh session JWT.
        # The old path used a stale token and could consume the one-shot marker
        # while Supabase rejected the request at its authentication gateway.
        self.assertIn('async function currentSessionToken()', EXISTING)
        self.assertIn('let refreshInFlight=null', EXISTING)
        self.assertIn('await currentSessionToken()', CLIENT)
        self.assertIn('const token = typeof currentSessionToken === "function"', CLIENT)
        self.assertLess(CLIENT.index('await currentSessionToken()'),
                        CLIENT.index('const res = await fetch(API, {'))
        self.assertIn('sessionStorage.setItem(ONE_SHOT, "attempted")', CLIENT)
        self.assertLess(CLIENT.index('sessionStorage.setItem(ONE_SHOT, "attempted")'),
                        CLIENT.index('requestTestCheckout("start_test_checkout", token)'))
        self.assertNotIn('refreshTestSession()', CLIENT,
                         "Checkout must share the console single-flight refresh")

    def test_failed_local_refresh_does_not_consume_checkout_marker(self):
        # Refresh must complete before ONE_SHOT is persisted. Once the request
        # is sent, the marker remains durable even if its response is lost.
        self.assertIn('try { token = await resolveFreshToken(); }', CLIENT)
        self.assertIn('requestTestCheckout("start_test_checkout", token)', CLIENT)
        self.assertLess(CLIENT.index('try { token = await resolveFreshToken(); }'),
                        CLIENT.index('sessionStorage.setItem(ONE_SHOT, "attempted")'))
        self.assertLess(CLIENT.index('sessionStorage.setItem(ONE_SHOT, "attempted")'),
                        CLIENT.index('requestTestCheckout("start_test_checkout", token)'))
        self.assertIn('if (hasAttempted()) {', CLIENT)
        self.assertIn('未发送付款请求', CLIENT)

    def test_implicit_charges_and_repeat_requests_are_disallowed(self):
        self.assertIn("window.confirm(",CLIENT)
        self.assertIn("sessionStorage.setItem(ONE_SHOT",CLIENT)
        self.assertIn("sessionStorage.getItem(ONE_SHOT)",CLIENT)
        self.assertLess(CLIENT.index("sessionStorage.setItem(ONE_SHOT"),
                        CLIENT.index('requestTestCheckout("start_test_checkout", token)'))
        self.assertIn('start.disabled = true;',CLIENT)
        self.assertIn('preflight.disabled = true;',CLIENT)
        self.assertIn("if (!verified || start.disabled || hasAttempted()) return;",CLIENT)
        self.assertIn("checkoutCreated !== true",CLIENT)
        self.assertIn("response.testMode !== true",CLIENT)
        self.assertIn("response.paymentCompleted !== false",CLIENT)
        self.assertIn("response.entitlementGranted !== false",CLIENT)
        self.assertIn("response.adultAccess !== false",CLIENT)
        self.assertIn('url.hostname !== "checkout.stripe.com"',CLIENT)
        self.assertIn('url.protocol !== "https:"',CLIENT)
        self.assertIn('link.rel = "noopener noreferrer"',CLIENT)
        self.assertIn('document.createElement("a")',CLIENT)
        self.assertNotIn("window.location =",CLIENT)
        self.assertNotIn("eval(",CLIENT)
        self.assertNotIn("stripe.checkout.sessions.create",CLIENT)

    def test_no_live_or_18_and_payment_switches_remain_off(self):
        for bad in ("sk_test_","sk_live_","rk_test_","whsec_","service_role",
                    "premium_private","payment_intent.succeeded",
                    "adult-questions.json"):
            self.assertNotIn(bad,CLIENT)
        self.assertIn('"checkout_enabled": false',CATALOG)
        self.assertIn('"entitlement_enabled": false',CATALOG)
        self.assertIn('"adult_entitlements_included": false',GENERAL)
        self.assertIn('"production_billing_enabled": false',GENERAL)

if __name__=="__main__":
    unittest.main()
