"""Ordinary monthly/annual Checkout is only a controlled Stripe TEST UI."""
from pathlib import Path
import unittest
import build_site

ROOT=Path(__file__).resolve().parents[1]
PAGE=(ROOT/"general-test-console.html").read_text()
JS=(ROOT/"general-subscription-test-checkout.js").read_text()
SERVER=(ROOT/"supabase/functions/general-billing-test-checkout/index.ts").read_text()
PLANS=(ROOT/"general-plans.json").read_text()

class GeneralSubscriptionSandboxTests(unittest.TestCase):
    def test_noindex_page_and_verified_public_script(self):
        self.assertIn('name="robots" content="noindex,nofollow"', PAGE)
        self.assertIn('src="general-subscription-test-checkout.js" defer',PAGE)
        self.assertTrue(build_site.public_file(ROOT/"general-subscription-test-checkout.js"))
        self.assertIn("general-subscription-test-checkout.js",build_site.VERIFY_FILES)
        for html_id in ("subscription-test-plan","subscription-test-preflight",
                        "subscription-test-start","subscription-test-result"):
            self.assertIn('id="'+html_id+'"',PAGE)
        self.assertNotIn("general-test-console.html",(ROOT/"index.html").read_text())

    def test_only_general_recurring_test_plans_can_be_started(self):
        self.assertIn('general_premium_monthly',JS)
        self.assertIn('general_premium_annual',JS)
        self.assertNotIn('general_pass_3d',JS)
        self.assertIn('PLANS.has(plan)',JS)
        self.assertIn('plan_id:plan',JS)
        self.assertIn('start.disabled=true',JS)
        self.assertIn('safePreflight(result,plan)',JS)
        self.assertIn('plan!==verifiedPlan',JS)
        self.assertIn('window.confirm(',JS)
        self.assertIn('GENERAL_TEST_ALLOWED_USER_ID',SERVER)
        self.assertIn('GENERAL_TEST_CHECKOUT_ENABLED',SERVER)
        self.assertIn('"production_billing_enabled": false',PLANS)

    def test_one_shot_is_persisted_before_any_checkout_request(self):
        self.assertIn('const MARKER="viralquiz_general_subscription_test_checkout_attempted_v1"',JS)
        self.assertIn('sessionStorage.getItem(MARKER)',JS)
        self.assertIn('sessionStorage.setItem(MARKER,"attempted")',JS)
        self.assertLess(JS.index('jwt=await token()'),
                        JS.index('sessionStorage.setItem(MARKER,"attempted")'))
        self.assertLess(JS.index('sessionStorage.setItem(MARKER,"attempted")'),
                        JS.index('invoke("start_test_checkout",plan,jwt)'))
        self.assertIn('请检查记录，禁止重试',JS)
        self.assertIn('typeof currentSessionToken',JS)

    def test_denied_test_accounts_get_safe_nonretry_guidance(self):
        self.assertIn('describePreflightDenial(result)', JS)
        for reason in ('previous_test_purchase_requires_review',
                       'verified_test_customer_required',
                       'customer_verification_failed',
                       'test_user_not_allowed','test_checkout_disabled'):
            self.assertIn(reason, JS)
        self.assertIn('不要重试本账号', JS)
        self.assertIn('尚未完成受限 Stripe TEST Customer 绑定', JS)
        self.assertNotIn('sessionStorage.removeItem(MARKER)', JS)

    def test_new_checkout_fails_closed_until_complete_webhook_lifecycle(self):
        self.assertIn("GENERAL_TEST_LIFECYCLE_E2E_VERIFIED",SERVER)
        self.assertIn("stripe.webhookEndpoints.list({limit:100})",SERVER)
        for event in (
            "checkout.session.completed","invoice.paid","invoice.payment_failed",
            "customer.subscription.deleted","charge.refunded","charge.dispute.created"
        ):
            self.assertIn('"'+event+'"',SERVER)
        self.assertIn('return result("test_webhook_or_revocation_not_ready",409)',SERVER)
        self.assertLess(SERVER.index("requiredLifecycle=["),SERVER.index('admin.rpc("general_test_checkout_reserve"'))
        self.assertLess(SERVER.index('return result("test_webhook_or_revocation_not_ready",409)'),SERVER.index("stripe.checkout.sessions.create"))

    def test_stripe_origin_and_entitlement_fail_closed(self):
        self.assertIn('url.hostname!=="checkout.stripe.com"',JS)
        self.assertIn('url.protocol!=="https:"',JS)
        # Stripe Checkout's legitimate opaque URL fragment must be preserved.
        self.assertIn('!url.pathname.startsWith("/g/pay/cs_test_")',JS)
        self.assertNotIn('url.port||url.hash',JS)
        self.assertIn('return url.href',JS)
        self.assertIn('checkoutCreated!==true',JS)
        self.assertIn('paymentCompleted!==false',JS)
        self.assertIn('entitlementGranted!==false',JS)
        self.assertIn('adultAccess!==false',JS)
        self.assertIn('a.rel="noopener noreferrer"',JS)
        for bad in ('sk_test_','sk_live_','whsec_','service_role',
                    'adult-questions.json','stripe.checkout.sessions.create('):
            self.assertNotIn(bad,JS)

if __name__=="__main__":
    unittest.main()
