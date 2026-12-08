"""Offline GENERAL membership plan / entitlement policy contract.

A pure simulator for future server-side Stripe / mobile provider verification.
DOES NOT grant access, query a payment provider, authenticate users, or publish
content. Never consume this output directly as an authorization token.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json
from pathlib import Path

CONFIG = Path(__file__).with_name("general-plans.json")
ALLOWED_IDS = frozenset({
    "general_pass_3d", "general_premium_monthly",
    "general_premium_annual",
})
PAID_STATES = frozenset({"paid", "active"})
DENIED_STATES = frozenset({
    "pending", "unpaid", "past_due", "incomplete", "canceled",
    "refunded", "disputed", "chargeback", "expired",
})


def load_general_plans(path: Path = CONFIG) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    plans = data.get("plans", [])
    if (data.get("schema_version") != 1
            or data.get("status") != "planned_not_for_sale"
            or data.get("checkout_enabled") is not False
            or data.get("production_billing_enabled") is not False
            or data.get("adult_entitlements_included") is not False
            or data.get("currency") != "AUD"
            or not isinstance(plans, list)
            or len(plans) != 3
            or {p.get("id") for p in plans} != ALLOWED_IDS
            or any(p.get("adult_access") is not False for p in plans)):
        raise ValueError("General plan contract must remain disabled and adult-free")
    amounts = {p["id"]: p["amount_minor"] for p in plans}
    if amounts != {"general_pass_3d": 299,
                   "general_premium_monthly": 999,
                   "general_premium_annual": 7999}:
        raise ValueError("Unexpected plan prices")
    return data


def preview_eligibility(
    *,
    plan_id: str,
    amount_minor: int,
    currency: str,
    provider_mode: str,
    payment_status: str,
    ownership_verified: bool,
    payment_proof_verified: bool,
    started_at: datetime,
    ends_at: datetime,
    now: datetime,
    refund_or_dispute: bool = False,
) -> dict:
    """Compute only billing eligibility for test planning, NEVER an access grant.

    A real implementation must verify all provider assertions server-side,
    link the payment to the authenticated user, and enforce idempotent receipts.
    """
    plans = {p["id"]: p for p in load_general_plans()["plans"]}
    eligible = False
    # Compare instants, not local wall-clock times: a three-day pass is
    # exactly 72 elapsed hours even across daylight-saving transitions.
    try:
        times = (started_at, ends_at, now)
        if all(isinstance(t, datetime) and t.tzinfo is not None
               and t.utcoffset() is not None for t in times):
            started_at, ends_at, now = (
                t.astimezone(timezone.utc) for t in times)
            valid_times = True
        else:
            valid_times = False
    except (TypeError, ValueError, OverflowError):
        valid_times = False
    if (valid_times
            and isinstance(plan_id, str)
            and isinstance(payment_status, str)
            and plan_id in plans
            and type(amount_minor) is int
            and amount_minor == plans[plan_id]["amount_minor"]
            and currency == "AUD"
            and provider_mode == "test"
            and payment_status in PAID_STATES
            and ownership_verified is True
            and payment_proof_verified is True
            and refund_or_dispute is False
            and started_at <= now < ends_at):
        if plan_id == "general_pass_3d":
            eligible = (ends_at - started_at == timedelta(days=3)
                        and payment_status == "paid")
        else:
            eligible = payment_status == "active"
    return {
        "billing_test_eligible": bool(eligible),
        "plan_id": plan_id if isinstance(plan_id, str) and plan_id in ALLOWED_IDS else "unrecognized",
        "currency": "AUD",
        "adult_access": False,
        "premium_access_granted": False,
        "live_billing_enabled": False,
        "source": "offline_preview_not_authorization",
    }
