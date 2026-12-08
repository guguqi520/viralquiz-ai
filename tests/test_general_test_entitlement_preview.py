"""General-only TEST membership preview never grants course rights."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261208_general_test_entitlement_preview.sql").read_text()
EDGE=(ROOT/"supabase/functions/general-billing-test-access/index.ts").read_text()
POLICY=(ROOT/"supabase/functions/general-billing-test-access/policy.ts").read_text()
STATEMENT="\n".join(line.split("--",1)[0] for line in SQL.splitlines()).upper()
CONFIG=(ROOT/"supabase/config.toml").read_text()

class GeneralTestEntitlementPreviewTests(unittest.TestCase):
    def test_refunded_pass_evidence_does_not_survive_preview(self):
        self.assertIn("CREATE TABLE GENERAL_BILLING.TEST_PASS_SUPPRESSIONS",STATEMENT)
        self.assertIn("TEST_PASS_SUPPRESSIONS ENABLE ROW LEVEL SECURITY",STATEMENT)
        self.assertIn("ON CONFLICT(EVENT_ID) DO NOTHING",STATEMENT)
        self.assertIn("RETURN 'ALREADY_RECORDED'",STATEMENT)
        self.assertIn("NOT EXISTS (\n        SELECT 1 FROM GENERAL_BILLING.TEST_PASS_SUPPRESSIONS",STATEMENT)
        self.assertIn("R.STATE='RECORDED'",STATEMENT)
        self.assertIn("E.FINANCIAL_STATUS='PAID'",STATEMENT)

    def test_subscription_cancellation_and_failed_renewal_excludes_candidate(self):
        self.assertIn("TEST_SUBSCRIPTION_INVOICE_RECEIPTS",STATEMENT)
        self.assertIn("NOT EXISTS (\n        SELECT 1 FROM GENERAL_BILLING.TEST_MEMBERSHIP_SUPPRESSIONS",STATEMENT)
        self.assertIn("E.EVENT_TYPE='INVOICE.PAID'",STATEMENT)
        self.assertIn("I.PERIOD_ENDS_AT>PG_CATALOG.NOW()",STATEMENT)
        self.assertIn("I.LIVEMODE=FALSE",STATEMENT)
        self.assertIn("P.ENABLED=FALSE AND P.GRANTS_ADULT_ACCESS=FALSE",STATEMENT)

    def test_database_read_and_write_owner_guard_and_permissions(self):
        self.assertIn("SECURITY INVOKER",STATEMENT)
        self.assertNotIn("SECURITY DEFINER",STATEMENT)
        self.assertIn("CURRENT_USER NOT IN ('POSTGRES','SERVICE_ROLE')",STATEMENT)
        self.assertIn("REVOKE ALL ON FUNCTION PUBLIC.GENERAL_TEST_MEMBER_PREVIEW(UUID)",STATEMENT)
        self.assertIn("GRANT EXECUTE ON FUNCTION PUBLIC.GENERAL_TEST_MEMBER_PREVIEW(UUID)",STATEMENT)
        self.assertIn("FROM PUBLIC,ANON,AUTHENTICATED",STATEMENT)
        self.assertIn("TO SERVICE_ROLE",STATEMENT)
        self.assertIn("'MEMBERSHIP_ACCESS_ALLOWED',FALSE",STATEMENT)
        self.assertIn("'ADULT_ACCESS_ALLOWED',FALSE",STATEMENT)
        for forbidden in ("PREMIUM_PRIVATE.","UPDATE GENERAL_BILLING.RELEASE_CONTROL",
                          "GRANT EXECUTE ON FUNCTION PUBLIC.GENERAL_TEST_MEMBER_PREVIEW(UUID) TO AUTHENTICATED"):
            self.assertNotIn(forbidden,STATEMENT)

    def test_edge_uses_only_verified_jwt_identity_and_no_stripe_creation(self):
        self.assertIn('withSupabase({auth:"user"}',EDGE)
        self.assertIn("ctx.userClaims?.id",EDGE)
        self.assertIn('p_user_id:userId',EDGE)
        self.assertIn('admin.rpc("general_test_member_preview"',EDGE)
        self.assertIn('req.headers.get("origin")!==SITE',EDGE)
        self.assertIn("entitlementGranted:false",EDGE)
        self.assertIn("adultAccess:false",EDGE)
        self.assertIn("safeTestEntitlementPreview(raw,Date.now())",EDGE)
        self.assertIn("membership_access_allowed!==false",EDGE)
        for forbidden in ("stripe.checkout.sessions.create(",
                          "stripe.customers.create(",
                          "stripe.charges.create(","premium_private.",
                          "service_role", "supabase/functions/stripe-premium"):
            self.assertNotIn(forbidden,EDGE)
        self.assertIn('release_enabled!==false',EDGE)
        self.assertIn('p.expires_at',POLICY)
        self.assertIn('release_enabled!==false',POLICY)
        self.assertIn('[functions.general-billing-test-access]\nverify_jwt = true',CONFIG)

if __name__=="__main__":
    unittest.main()
