import unittest
from general_test_receipt_reconciliation import inspect


def row(plan):
    amounts={"general_pass_3d":299,"general_premium_monthly":999,
             "general_premium_annual":7999}
    return {"plan_id":plan,"checkout_paid":True,"checkout_livemode":False,
            "recorded_receipt":True,"ledger_livemode":False,
            "customer_binding_verified":True,"paid_amount_minor":amounts[plan],
            "current_subscription_active":True,"cancellation_suppressed":False,
            "refund_or_dispute":False}


class TestReceiptReconciliation(unittest.TestCase):
    def test_canceled_monthly_paid_receipt_never_unlocks_access(self):
        rows=[row(p) for p in ("general_pass_3d","general_premium_monthly",
                              "general_premium_annual")]
        rows[1]["current_subscription_active"]=False
        rows[1]["cancellation_suppressed"]=True
        result=inspect(rows)
        by_plan={r["plan_id"]:r for r in result["plans"]}
        self.assertFalse(by_plan["general_premium_monthly"]["test_billing_candidate"])
        self.assertTrue(by_plan["general_premium_annual"]["test_billing_candidate"])
        self.assertTrue(by_plan["general_pass_3d"]["test_billing_candidate"])
        self.assertTrue(all(r["premium_access_granted"] is False for r in result["plans"]))
        self.assertFalse(result["live_checkout_enabled"])
        self.assertFalse(result["production_entitlement_verified"])

    def test_refund_wrong_amount_live_receipts_and_unverified_ownership_deny(self):
        for key,value in (("refund_or_dispute",True),
                          ("paid_amount_minor",998),
                          ("checkout_livemode",True),
                          ("ledger_livemode",True),
                          ("customer_binding_verified",False),
                          ("recorded_receipt",False)):
            rows=[row(p) for p in ("general_pass_3d","general_premium_monthly",
                                  "general_premium_annual")]
            rows[2][key]=value
            with self.subTest(key=key):
                result=inspect(rows)
                by_plan={r["plan_id"]:r for r in result["plans"]}
                self.assertFalse(by_plan["general_premium_annual"]["test_billing_candidate"])

    def test_malformed_and_forged_statements_fail_closed(self):
        for bad in ([], {}, [row("general_pass_3d")], [None,None,None]):
            with self.subTest(bad=str(bad)[:24]),self.assertRaises(ValueError):
                inspect(bad)
        rows=[row(p) for p in ("general_pass_3d","general_premium_monthly",
                              "general_premium_annual")]
        rows[0]["checkout_paid"]="true"
        with self.assertRaises(ValueError):
            inspect(rows)


if __name__=="__main__":
    unittest.main()
