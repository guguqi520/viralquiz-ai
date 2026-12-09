"""Read-only Stripe TEST reconciliation preflight using sanitized operator evidence.

Never handles live funds, never grants entitlements. Inspect independent
provider snapshots, matching ledger receipts and cancellation suppressions.
No IDs, question text or customer data are returned in the summary.
"""
from collections.abc import Mapping, Sequence

PLAN_AMOUNT={
    "general_pass_3d":299,
    "general_premium_monthly":999,
    "general_premium_annual":7999,
}


def inspect(rows:Sequence[Mapping]) -> dict:
    if not isinstance(rows,Sequence) or isinstance(rows,(str,bytes,bytearray)) or len(rows)!=3:
        raise ValueError("Expected exactly three independently verified TEST plan snapshots")
    seen=set()
    summary=[]
    for row in rows:
        if not isinstance(row,Mapping):
            raise ValueError("Invalid reconciliation row")
        key=row.get("plan_id")
        if key not in PLAN_AMOUNT or key in seen:
            raise ValueError("Invalid or duplicate plan")
        seen.add(key)
        values=("checkout_paid","checkout_livemode","recorded_receipt",
                "ledger_livemode","customer_binding_verified",
                "current_subscription_active","cancellation_suppressed",
                "refund_or_dispute")
        if any(type(row.get(k)) is not bool for k in values) or type(row.get("paid_amount_minor")) is not int:
            raise ValueError("Missing verified provider or ledger facts")
        check_paid=(row["checkout_paid"] and not row["checkout_livemode"]
                    and row["recorded_receipt"] and not row["ledger_livemode"]
                    and row["customer_binding_verified"]
                    and row["paid_amount_minor"]==PLAN_AMOUNT[key])
        if key=="general_pass_3d":
            candidate=check_paid and not row["refund_or_dispute"] and not row["cancellation_suppressed"]
            state="test_pass_receipt_verified" if candidate else "test_receipt_unverified_or_suppressed"
        else:
            candidate=(check_paid and row["current_subscription_active"]
                       and not row["cancellation_suppressed"]
                       and not row["refund_or_dispute"])
            state=("test_subscription_currently_active" if candidate
                   else "test_subscription_canceled_or_unverified")
        summary.append({"plan_id":key,"test_billing_candidate":candidate,
                        "state":state,"premium_access_granted":False,
                        "live_charge_authorized":False})
    return {"environment":"stripe_test","plan_count":3,
            "plans":sorted(summary,key=lambda x:x["plan_id"]),
            "production_entitlement_verified":False,"live_checkout_enabled":False,
            "needs_live_provider_reconciliation":True,
            "database_written":False,"adult_access":False}
