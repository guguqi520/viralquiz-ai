"""Fail-closed monthly/annual TEST invoice ledger and signed Stripe intake."""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261208_general_subscription_invoice_receipts.sql").read_text()
ENTRY=(ROOT/"supabase/functions/general-billing-test-webhook/index.ts").read_text()
POLICY=(ROOT/"supabase/functions/general-billing-test-webhook/recurring-invoice-ingestion.ts").read_text()
ADAPTER=(ROOT/"supabase/functions/general-billing-test-webhook/recurring-invoice-stripe-adapter.ts").read_text()
DB=(ROOT/"supabase/functions/general-billing-test-webhook/recurring-invoice-db-adapter.ts").read_text()
STATEMENTS="\n".join(line.split("--",1)[0] for line in SQL.splitlines()).upper()

class GeneralRecurringTestInvoices(unittest.TestCase):
    def test_invoice_id_and_period_deduped_not_only_event_id(self):
        self.assertIn("INVOICE_ID TEXT PRIMARY KEY",STATEMENTS)
        self.assertIn("UNIQUE (\n    STRIPE_ACCOUNT_ID,STRIPE_SUBSCRIPTION_ID,PERIOD_STARTS_AT)",STATEMENTS)
        self.assertIn("ON CONFLICT(INVOICE_ID) DO NOTHING",STATEMENTS)
        self.assertIn("FOR UPDATE",STATEMENTS)
        self.assertIn("RETURN 'ALREADY_RECORDED'",STATEMENTS)
        self.assertIn("CONFLICTING TEST SUBSCRIPTION INVOICE REPLAY",STATEMENTS)
        self.assertIn("GENERAL_BILLING.RECORD_RECONCILED_TEST_EVENT",STATEMENTS)
        self.assertIn("V_RESULT <> 'RECORDED'",STATEMENTS)

    def test_service_only_no_adult_or_production_entitlement(self):
        self.assertIn("SECURITY INVOKER",STATEMENTS)
        self.assertNotIn("SECURITY DEFINER",STATEMENTS)
        self.assertIn("ENABLE ROW LEVEL SECURITY",STATEMENTS)
        self.assertIn("FROM PUBLIC,ANON,AUTHENTICATED",STATEMENTS)
        self.assertIn("TO SERVICE_ROLE",STATEMENTS)
        self.assertIn("R.STATE='RECORDED'",STATEMENTS)
        self.assertIn("B.VERIFIED_SOURCE='STRIPE_TEST_API_INDEPENDENT_LOOKUP'",STATEMENTS)
        self.assertIn("P.GRANTS_ADULT_ACCESS=FALSE",STATEMENTS)
        self.assertIn("P.ENABLED=FALSE",STATEMENTS)
        for banned in ("UPDATE PREMIUM_PRIVATE.","UPDATE GENERAL_BILLING.RELEASE_CONTROL",
                       "GRANT EXECUTE ON FUNCTION PUBLIC.GENERAL_TEST_RECORD_SUBSCRIPTION_INVOICE(\n  TEXT,TEXT,UUID,TEXT,TEXT,TEXT,TEXT,INTEGER,TIMESTAMPTZ,TIMESTAMPTZ)\n  TO AUTHENTICATED"):
            self.assertNotIn(banned,STATEMENTS)

    def test_signed_webhook_requires_off_by_default_flag_and_private_rpc(self):
        self.assertIn('GENERAL_TEST_RECURRING_INVOICES_INGEST_ENABLED',ENTRY)
        self.assertLess(ENTRY.index("constructEventAsync("),
                        ENTRY.index("recordSignedRecurringTestInvoice("))
        self.assertIn('event.type === "invoice.paid"',ENTRY)
        self.assertIn('status: 503',ENTRY)
        self.assertNotIn('premium_private.',ENTRY)
        self.assertIn("general_test_record_subscription_invoice",DB)
        self.assertIn("general_test_bound_user_for_customer",DB)
        self.assertIn("SUPABASE_SERVICE_ROLE_KEY",DB)
        self.assertNotIn("stripe.checkout.sessions.create(",ENTRY)

    def test_stripe_invoice_2026_tax_fields_fail_closed(self):
        # The actual Stripe API invoice uses total_taxes, not total_tax_amounts.
        # Missing tax evidence must continue to fail closed (-1).
        self.assertIn("totalTax:taxAmount(i.total_taxes)", ADAPTER)
        self.assertNotIn("totalTax:taxAmount(i.total_tax_amounts)", ADAPTER)
        self.assertIn("Array.isArray(values)?", ADAPTER)
        self.assertIn(":-1", ADAPTER)
        self.assertIn("inv.totalTax!==0", POLICY)

    def test_recurring_requires_invoice_payment_intent_and_charge(self):
        for value in (
            "invoicePayments(","stripe.invoicePayments.list(",
            "stripe.paymentIntents.retrieve(","stripe.charges.retrieve(",
            "stripe.invoices.retrieve(","stripe.invoices.listLineItems(",
            "stripe.subscriptions.retrieve(",
        ):
            self.assertIn(value,ADAPTER if value.startswith("stripe.") else POLICY)
        for value in ("inv.amountDue","inv.amountPaid","payment.status",
                      "payment.paymentIntentId","charge.refunded","charge.disputed",
                      "sub.items[0]" if False else "sub.items.length!==1",
                      "line.periodStart","sub.cancelAtPeriodEnd",
                      "grantAccess:false","adultAccess:false"):
            self.assertIn(value,POLICY)

if __name__=="__main__":
    unittest.main()
