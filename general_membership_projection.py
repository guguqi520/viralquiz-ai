"""Fail-closed ordinary recurring TEST membership projection.

Pure offline model for paid invoice and cancellation/refund reconciliation.
Never authorizes Premium content, never reads secrets or user-provided grants.
The real database audit view also hardcodes access_allowed=false.
"""
from datetime import datetime, timezone
from typing import Mapping, Sequence


def _utc_instant(value):
    if not isinstance(value, datetime) or value.tzinfo is None:
        return None
    try:
        if value.utcoffset() is None:
            return None
        return value.astimezone(timezone.utc)
    except (TypeError, ValueError, OverflowError):
        return None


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
    now = _utc_instant(now)
    if now is None:
        return result
    if (not isinstance(user_id, str) or not user_id.strip()
            or not isinstance(subscription_id, str) or not subscription_id.strip()):
        return result

    # An incomplete or malformed ledger response is not proof that no
    # suppression exists. Reject it before selecting any paid period.
    for rows in (paid_periods, suppressions):
        if (not isinstance(rows, Sequence)
                or isinstance(rows, (str, bytes, bytearray))):
            return result
        for row in rows:
            if (not isinstance(row, Mapping)
                    or not isinstance(row.get("user_id"), str)
                    or not row["user_id"].strip()
                    or not isinstance(row.get("stripe_subscription_id"), str)
                    or not row["stripe_subscription_id"].strip()):
                return result
    if not paid_periods:
        return result

    # An existing refund/dispute/cancel/failure for this subscription is a
    # permanent test suppression until an explicit, independently reviewed
    # recovery process is built. Later events cannot silently reinstate it.
    if any(s.get("user_id") == user_id and
           s.get("stripe_subscription_id") == subscription_id
           for s in suppressions):
        return result

    valid = []
    for p in paid_periods:
        if (p.get("user_id") != user_id or
                p.get("stripe_subscription_id") != subscription_id or
                p.get("livemode") is not False or
                p.get("plan_id") not in
                ("general_premium_monthly", "general_premium_annual")):
            continue
        start = _utc_instant(p.get("period_starts_at"))
        end = _utc_instant(p.get("period_ends_at"))
        # A malformed matching receipt is not evidence of an active period.
        if start is None or end is None or start >= end:
            return result
        valid.append((start, end))
    if not valid:
        return result
    newest_start = max(start for start, _ in valid)
    newest_ends = {end for start, end in valid if start == newest_start}
    if len(newest_ends) != 1:
        return result
    result["billing_test_candidate"] = newest_start <= now < newest_ends.pop()
    return result
