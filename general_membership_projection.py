"""Fail-closed ordinary recurring TEST membership projection.

Pure offline model for paid invoice and cancellation/refund reconciliation.
Never authorizes Premium content, never reads secrets or user-provided grants.
The real database audit view also hardcodes access_allowed=false.
"""
from datetime import datetime
from typing import Mapping, Sequence


def evaluate_test_membership(
    user_id: str,
    subscription_id: str,
    paid_periods: Sequence[Mapping],
    suppressions: Sequence[Mapping],
    now: datetime,
) -> dict:
    result = {
        "billing_test_candidate": False,
        "membership_access_allowed": False,
        "adult_access_allowed": False,
        "source": "offline_general_test_projection_not_authorization",
    }
    if not isinstance(now, datetime) or now.tzinfo is None or not now.utcoffset() and now.tzinfo is None:
        return result
    if not user_id or not subscription_id or not paid_periods:
        return result

    # An existing refund/dispute/cancel/failure for this subscription is a
    # permanent test suppression until an explicit, independently reviewed
    # recovery process is built. Later events cannot silently reinstate it.
    if any(s.get("user_id") == user_id and
           s.get("stripe_subscription_id") == subscription_id
           for s in suppressions):
        return result

    valid = [p for p in paid_periods
             if p.get("user_id") == user_id and
             p.get("stripe_subscription_id") == subscription_id and
             p.get("livemode") is False and
             p.get("plan_id") in
             ("general_premium_monthly", "general_premium_annual") and
             isinstance(p.get("period_starts_at"), datetime) and
             isinstance(p.get("period_ends_at"), datetime) and
             p["period_starts_at"].tzinfo is not None and
             p["period_ends_at"].tzinfo is not None]
    if not valid:
        return result
    newest = max(valid, key=lambda row: row["period_starts_at"])
    result["billing_test_candidate"] = (
        newest["period_starts_at"] <= now < newest["period_ends_at"]
    )
    return result
