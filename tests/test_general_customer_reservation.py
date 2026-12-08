"""Ensure ordinary TEST customer reservation never exposes a Stripe create route."""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261208_general_test_customer_reservation.sql").read_text()
WORKFLOW=(ROOT/"supabase/functions/general-billing-test-webhook/general-test-customer.ts").read_text()

class GeneralCustomerReservationTests(unittest.TestCase):
    def test_private_table_has_unique_pending_reservation(self):
        self.assertIn("CREATE TABLE general_billing.test_customer_create_reservations",SQL)
        self.assertIn("PRIMARY KEY (user_id,stripe_account_id)",SQL)
        self.assertIn("ON CONFLICT (user_id,stripe_account_id) DO NOTHING",SQL)
        self.assertIn("RETURN 'requires_review'",SQL)
        self.assertIn("FOR UPDATE",SQL)
        self.assertIn("state='completed'",SQL)
        self.assertIn("ENABLE ROW LEVEL SECURITY",SQL)

    def test_database_only_owner_can_reserve_complete(self):
        statements="\n".join(line.split("--",1)[0] for line in SQL.splitlines()).upper()
        self.assertEqual(statements.count("SECURITY INVOKER"),2)
        self.assertEqual(statements.count("CURRENT_USER <> 'POSTGRES'"),2)
        self.assertIn("REVOKE ALL ON FUNCTION GENERAL_BILLING.RESERVE_TEST_CUSTOMER_CREATE",statements)
        self.assertIn("REVOKE ALL ON FUNCTION GENERAL_BILLING.COMPLETE_TEST_CUSTOMER_CREATE",statements)
        self.assertNotIn("GRANT EXECUTE",statements)
        self.assertNotIn("SECURITY DEFINER",statements)
        self.assertNotIn("UPDATE GENERAL_BILLING.RELEASE_CONTROL",statements)
        self.assertNotIn("PREMIUM_PRIVATE.",statements)

    def test_stripe_creation_not_called_until_after_db_reservation(self):
        self.assertLess(WORKFLOW.index("await repository.reserve("),WORKFLOW.index("await gateway.create("))
        self.assertLess(WORKFLOW.index("await gateway.create("),WORKFLOW.index("await gateway.retrieve(customer.id)"))
        self.assertLess(WORKFLOW.index("await gateway.retrieve(customer.id)"),WORKFLOW.index("await repository.complete("))
        self.assertIn("customerSetupEnabled !== true",WORKFLOW)
        self.assertIn('adult_access: "false"',WORKFLOW)
        self.assertIn("checkoutCreated: false",WORKFLOW)
        self.assertIn("entitlementGranted: false",WORKFLOW)
        self.assertNotIn("memberships",WORKFLOW)
        self.assertNotIn("premium_private",WORKFLOW)

if __name__=="__main__":
    unittest.main()
