"""General billing test console must be nonpromoted, nonpaying and JWT-only."""
import unittest
from pathlib import Path
import build_site

ROOT=Path(__file__).resolve().parents[1]
PAGE=(ROOT/"general-test-console.html").read_text()
SCRIPT=(ROOT/"general-test-console.js").read_text()

class GeneralTestConsoleTests(unittest.TestCase):
    def test_not_promoted_as_public_membership_checkout(self):
        self.assertIn('name="robots" content="noindex,nofollow"',PAGE)
        self.assertIn('script src="general-test-console.js"',PAGE)
        self.assertNotIn("general-test-console.html",(ROOT/"index.html").read_text())
        self.assertIn("普通会员 Sandbox 测试控制台",PAGE)
        self.assertTrue(build_site.public_file(ROOT/"general-test-console.html"))
        self.assertTrue(build_site.public_file(ROOT/"general-test-console.js"))
        self.assertIn("general-test-console.js",build_site.VERIFY_FILES)

    def test_sample_is_noindex_all_ages_and_stays_separate_from_premium(self):
        sample=(ROOT/"general-sandbox-sample.js").read_text()
        api=(ROOT/"supabase/functions/general-billing-test-sample/index.ts").read_text()
        self.assertIn('id="sandbox-sample-check"',PAGE)
        self.assertIn('id="sandbox-sample-result"',PAGE)
        self.assertIn('src="general-sandbox-sample.js" defer',PAGE)
        self.assertIn("general-sandbox-sample.js",build_site.VERIFY_FILES)
        self.assertIn('"get_sample"',sample)
        self.assertIn("response.status===401",sample)
        self.assertIn("refreshTestSession()",sample)
        self.assertIn("response=await invoke(token)",sample)
        self.assertEqual(sample.count("response=await invoke(token)"),2)
        self.assertIn("不要再次付款",sample)

        self.assertIn("GENERAL_TEST_SAMPLE_ACCESS_ENABLED",api)
        self.assertIn("general_test_member_preview",api)
        # Project Auth validates legacy user JWTs independently; do not
        # substitute decoding of JWT claims or anonymous project keys.
        self.assertIn('API+"/auth/v1/user"',api)
        self.assertIn('await verifiedUser(jwt)',api)
        self.assertIn('GENERAL_TEST_ALLOWED_USER_ID',api)
        self.assertIn('GENERAL_TEST_SAMPLE_ACCESS_ENABLED',api)
        self.assertIn('general_test_member_preview',api)
        self.assertIn('SUPABASE_SECRET_KEYS',api)
        self.assertIn('SUPABASE_SERVICE_ROLE_KEY',api)
        self.assertIn('body:JSON.stringify({p_user_id:caller})',api)
        self.assertIn('entitlementGranted:false,adultAccess:false',api)
        self.assertNotIn("ctx.jwtClaims?.sub",api)
        self.assertNotIn("ctx.userClaims?.id",api)
        self.assertNotIn('createSupabaseContext',api)
        self.assertNotIn("JSON.parse(atob(",api)
        self.assertNotIn('admin.rpc("premium_course_',api)
        self.assertNotIn("premium_course_",sample)
        self.assertNotIn("adult-questions.json",api)
        self.assertNotIn("sk_test_",sample)
        self.assertNotIn("service_role",sample)

    def test_browser_uses_existing_tab_session_jwt_and_public_key_only(self):
        self.assertIn('viralquiz_auth_tab_session',SCRIPT)
        self.assertIn('"Authorization":"Bearer "+jwt',SCRIPT)
        self.assertIn('/auth/v1/token?grant_type=refresh_token',SCRIPT)
        self.assertIn('READ_ONLY_ACTIONS.has(action)',SCRIPT)
        self.assertNotIn('READ_ONLY_ACTIONS.add("prepare_test_customer")',SCRIPT)
        self.assertIn('sessionStorage.getItem(',SCRIPT)
        self.assertIn('general-billing-test-readiness',SCRIPT)
        self.assertIn('general-billing-test-customer',SCRIPT)
        self.assertIn('Stripe TEST',PAGE)
        self.assertNotIn('sk_test_',SCRIPT)
        self.assertNotIn('whsec_',SCRIPT)
        self.assertNotIn('service_role',SCRIPT)

    def test_three_tier_checkout_preflight_is_read_only(self):
        self.assertIn('id="check-checkout-preflight"',PAGE)
        self.assertIn('id="checkout-plan"',PAGE)
        for key in ("general_pass_3d","general_premium_monthly",
                    "general_premium_annual"):
            self.assertIn(key,PAGE)
        self.assertIn('"checkout_preflight"',SCRIPT)
        self.assertIn('"general-billing-test-checkout"',SCRIPT)
        self.assertIn('checkoutCreated!==false',SCRIPT)
        self.assertIn('paymentCompleted!==false',SCRIPT)
        self.assertIn('adultAccess!==false',SCRIPT)
        self.assertNotIn('"start_test_checkout"',SCRIPT)

    def test_paid_receipt_preview_never_unlocks_content(self):
        self.assertIn('id="test-access-preview"',PAGE)
        self.assertIn('id="test-access-preview-status"',PAGE)
        self.assertIn('"preview_test_membership"',SCRIPT)
        self.assertIn('"general-billing-test-access"',SCRIPT)
        self.assertIn('d.entitlementGranted!==false',SCRIPT)
        self.assertIn('d.adultAccess!==false',SCRIPT)
        self.assertIn('d.checkoutCreated!==false',SCRIPT)
        self.assertIn('d.paymentCreated!==false',SCRIPT)
        self.assertNotIn('"start_test_checkout"',SCRIPT)

    def test_test_receipt_status_requires_login_and_never_grants_paid_access(self):
        self.assertIn('id="receipt-readiness-check"',PAGE)
        self.assertIn('id="receipt-readiness-status"',PAGE)
        self.assertIn('general-test-receipt-status',SCRIPT)
        self.assertIn('currentSessionToken()',SCRIPT)
        self.assertIn('"Authorization":"Bearer "+token',SCRIPT)
        self.assertIn('data?.production_membership_granted!==false',SCRIPT)
        self.assertIn("data.test_candidate_eligible===true",SCRIPT)
        self.assertIn("data.test_candidate_plan",SCRIPT)
        self.assertIn('general_pass_3d:"3 天体验卡"',SCRIPT)
        self.assertIn('rows.length?rows.join(',SCRIPT)
        self.assertIn("测试资格无效或已撤权",SCRIPT)
        self.assertIn('data?.production_checkout_enabled!==false',SCRIPT)
        self.assertNotIn('checkout.sessions.create',SCRIPT)

    def test_test_receipt_sandbox_challenge_isolated_and_authenticated(self):
        for element in ('sandbox-challenge-start','sandbox-challenge-panel',
                        'sandbox-challenge-question','sandbox-challenge-options'):
            self.assertIn('id="'+element+'"',PAGE)
        self.assertIn('sandboxChallenge("sample_question")',SCRIPT)
        self.assertIn('sandboxChallenge("sample_answer",index)',SCRIPT)
        self.assertIn('currentSessionToken()',SCRIPT)
        self.assertIn('data?.production_access_granted!==false',SCRIPT)
        self.assertIn('data?.payment_created!==false',SCRIPT)
        self.assertNotIn('checkout.sessions.create',SCRIPT)

    def test_readonly_test_webhook_delivery_audit_requires_login(self):
        self.assertIn('id="delivery-audit-check"',PAGE)
        self.assertIn('id="delivery-audit-status"',PAGE)
        self.assertIn('/functions/v1/general-test-delivery-audit',SCRIPT)
        self.assertIn('currentSessionToken()',SCRIPT)
        self.assertIn('d.real_delivery_proven!==false',SCRIPT)
        self.assertIn('d.database.production_billing_enabled!==false',SCRIPT)
        self.assertIn('d.database.production_content_enabled!==false',SCRIPT)
        self.assertNotIn('checkout.sessions.create',SCRIPT)

    def test_delivery_audit_source_is_versioned_and_rejects_unauthorized_users(self):
        server=(ROOT/"supabase/functions/general-test-delivery-audit/index.js").read_text()
        for required in (
            'auth/v1/user', 'GENERAL_TEST_ALLOWED_USER_ID',
            'GENERAL_STRIPE_TEST_SECRET_KEY', 'sk_test_',
            'vq_general_test_delivery_snapshot_v1',
            'production_billing_enabled!==false',
            'production_content_enabled!==false',
            'real_delivery_proven:false',
            'configured_event_count',
        ):
            self.assertIn(required,server)
        self.assertNotIn('checkout.sessions.create',server)
        self.assertNotIn('production_membership_granted:true',server)

    def test_test_billing_portal_is_strictly_sandbox_and_user_initiated(self):
        self.assertIn('id="test-portal-open"',PAGE)
        self.assertIn('id="test-portal-status"',PAGE)
        self.assertIn('id="test-portal-link"',PAGE)
        self.assertIn('general-test-customer-portal',SCRIPT)
        self.assertIn('"open_test_customer_portal"',SCRIPT)
        self.assertIn('mount("test-portal-open","test-portal-status"',SCRIPT)
        self.assertIn('},true);',SCRIPT)
        self.assertIn('d.testMode!==true',SCRIPT)
        self.assertIn('d.livePayment!==false',SCRIPT)
        self.assertIn('d.checkoutCreated!==false',SCRIPT)
        self.assertIn('d.subscriptionCreated!==false',SCRIPT)
        self.assertIn('d.entitlementGranted!==false',SCRIPT)
        self.assertIn('target.hostname!=="billing.stripe.com"',SCRIPT)
        self.assertIn('!target.pathname.startsWith("/p/session/test_")',SCRIPT)
        self.assertNotIn('checkout.sessions.create',SCRIPT)
        self.assertNotIn('GENERAL_STRIPE_TEST_SECRET_KEY',SCRIPT)

    def test_customer_action_is_single_shot_and_payment_never_created(self):
        self.assertIn('confirm(',SCRIPT)
        self.assertIn('"prepare_test_customer"',SCRIPT)
        self.assertIn('},true);',SCRIPT)
        self.assertIn('paymentCreated!==false',SCRIPT)
        self.assertIn('adultAccess!==false',SCRIPT)
        self.assertNotIn('checkout.sessions.create',SCRIPT)
        self.assertNotIn('buy.stripe.com',PAGE)
        self.assertNotIn('stripe.checkout.com',PAGE)

if __name__=="__main__":
    unittest.main()
