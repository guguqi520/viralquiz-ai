"""Checks for the read-only member billing preview. No network or DB access."""
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261207_member_billing_preview_status.sql").read_text()
JS=(ROOT/"member-login.js").read_text()
HTML=(ROOT/"member-login.html").read_text()

class BillingPreviewSafety(unittest.TestCase):
    def test_authenticated_user_scoped_only(self):
        self.assertIn("caller uuid := auth.uid()",SQL)
        self.assertIn("auth.role() IS DISTINCT FROM 'authenticated'",SQL)
        self.assertIn("WHERE s.user_id=caller",SQL)
        self.assertIn("WHERE c.user_id=caller",SQL)
        self.assertIn("REVOKE ALL ON FUNCTION public.premium_billing_preview_status() FROM PUBLIC,anon;",SQL)
        self.assertIn("GRANT EXECUTE ON FUNCTION public.premium_billing_preview_status() TO authenticated;",SQL)
    def test_no_identifiers_no_access_grant(self):
        self.assertIn("'paid_access_granted',false",SQL)
        self.assertIn("'billing_automated',false",SQL)
        self.assertIn("'course_release_enabled',false",SQL)
        self.assertNotIn("jsonb_build_object('stripe_customer_id'",SQL)
        self.assertNotIn("UPDATE premium_private.memberships",SQL)
        self.assertNotIn("INSERT INTO premium_private.memberships",SQL)
    def test_account_is_labeled_as_preview(self):
        self.assertIn('id="billing-preview"',HTML)
        self.assertIn('id="billing-status"',HTML)
        self.assertIn('Preview only. Not payment confirmation or premium access.',HTML)
        self.assertIn('premium_billing_preview_status',JS)
        self.assertIn('result.paid_access_granted!==false',JS)
        self.assertIn('await refreshBilling()',JS)
        self.assertIn('textContent=label[en?0:1]',JS)

if __name__=="__main__":
    unittest.main()
