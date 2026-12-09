"""Cross-workstream ordinary Premium web launch evidence gate.

Read-only evaluation of operator-verified aggregate facts. Never authenticates a
customer, grants entitlements, changes payment settings or publishes content.
Never treats synthetic TEST records as proof of production checkout delivery.
"""
from __future__ import annotations

from typing import Mapping

EXPECTED = {
    "human_reviewed_premium": "human_reviewed",
    "private_premium_content": "private_content_count",
    "production_entitlement_lifecycle": "verified_lifecycle_pass",
    "real_payment_ownership": "verified_customer_binding",
    "cancel_refund_revoke": "verified_revoke_events",
    "live_separate_products": "verified_live_prices",
    "iOS_android_inapp_purchase": "mobile_store_billing_ready",
    "mobile_signed_device_builds": "mobile_device_builds_verified",
}
BOOL_KEYS = {
    "verified_lifecycle_pass", "verified_customer_binding",
    "verified_revoke_events", "verified_live_prices",
    "mobile_store_billing_ready", "mobile_device_builds_verified",
}


def evaluate(evidence: Mapping) -> dict:
    if not isinstance(evidence, Mapping):
        raise ValueError("Only validated aggregate evidence accepted")
    content_count = evidence.get("private_content_count")
    reviewed = evidence.get("human_reviewed")
    if (type(content_count) is not int or content_count < 0 or
            type(reviewed) is not int or reviewed < 0 or reviewed > content_count or
            any(type(evidence.get(k)) is not bool for k in BOOL_KEYS)):
        raise ValueError("Malformed or unverified evidence snapshot")
    blockers = []
    if reviewed < 50:
        blockers.append("premium_first_50_not_human_approved")
    if content_count < 50:
        blockers.append("premium_private_50_not_installed")
    for code, field in EXPECTED.items():
        if field in ("human_reviewed", "private_content_count"):
            continue
        if evidence[field] is not True:
            blockers.append(code + "_not_verified")
    blockers.append("separate_explicit_live_release_authorization_required")
    return {
        "schema_version": 1, "ordinary_web_launch": "BLOCKED",
        "ordinary_mobile_store_launch": "BLOCKED",
        "premium_content_ready": reviewed >= 50 and content_count >= 50,
        "test_records_are_not_entitlements": True,
        "blocked_on": sorted(blockers),
        "live_payment_enabled": False, "database_written": False,
        "premium_access_granted": False, "adult_content": False,
    }
