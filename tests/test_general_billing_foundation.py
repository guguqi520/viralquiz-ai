"""Static defense checks: general billing migration cannot unlock adult or live payment."""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261208_general_billing_test_only_foundation.sql").read_text()

class GeneralBillingFoundationTests(unittest.TestCase):
    def test_separate_private_schema_and_test_only_ledger(self):
        self.assertIn("create schema if not exists general_billing",SQL)
        self.assertIn("test_purchase_events",SQL)
        self.assertIn("provider='stripe_test'",SQL)
        self.assertIn("unique (provider, event_id)",SQL)
        self.assertIn("references auth.users(id)",SQL)
        self.assertIn("check (period_ends_at is null",SQL)

    def test_all_general_plans_off_and_no_adult_entitlement(self):
        for plan,amount in (("general_pass_3d",299),("general_premium_monthly",999),("general_premium_annual",7999)):
            self.assertIn("('"+plan+"','AUD',"+str(amount)+",",SQL)
        self.assertIn("check (enabled=false)",SQL)
        self.assertIn("check (grants_adult_access=false)",SQL)
        self.assertIn("values(true,false)",SQL)
        self.assertNotIn("premium_private.memberships",SQL)
        self.assertNotIn("premium_private.release_control",SQL)

    def test_private_rls_and_no_client_privileges_or_membership_mutation(self):
        for table in ("plan_catalog","test_purchase_events","release_control"):
            self.assertIn("alter table general_billing."+table+" enable row level security",SQL)
        self.assertIn("revoke all on schema general_billing from public, anon, authenticated",SQL)
        self.assertIn("revoke all on all tables in schema general_billing",SQL)
        self.assertNotIn("grant select",SQL.lower())
        self.assertNotIn("grant insert",SQL.lower())
        self.assertNotIn("security definer",SQL.lower())
        self.assertNotIn("create policy",SQL.lower())
        self.assertNotIn("stripe_secret",SQL.lower())

if __name__=="__main__":
    unittest.main()
