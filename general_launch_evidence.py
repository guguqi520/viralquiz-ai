"""Independent evidence gates for ordinary web and native-app launches.

Pure read-only assessment. No Stripe/Supabase calls, no entitlement grants.
Even a passing evidence snapshot requires separate real-world authorization.
"""
from collections.abc import Mapping

WEB_FLAGS=(
    "verified_lifecycle_pass",
    "verified_customer_binding",
    "verified_revoke_events",
    "verified_live_prices",
)
APP_FLAGS=("mobile_store_billing_ready", "mobile_device_builds_verified")
ALL_FLAGS=WEB_FLAGS+APP_FLAGS


def evaluate(evidence: Mapping) -> dict:
    if not isinstance(evidence, Mapping):
        raise ValueError("Only validated aggregate evidence accepted")
    content=evidence.get("private_content_count")
    approved=evidence.get("human_reviewed")
    if (type(content) is not int or content<0 or
            type(approved) is not int or approved<0 or approved>content or
            any(type(evidence.get(k)) is not bool for k in ALL_FLAGS)):
        raise ValueError("Malformed or unverified evidence snapshot")

    web=[]
    if approved<50:web.append("premium_first_50_not_human_approved")
    if content<50:web.append("premium_private_50_not_installed")
    for field in WEB_FLAGS:
        if evidence[field] is not True:web.append(field+"_not_verified")
    web.append("separate_explicit_live_release_authorization_required")

    app=[*web]
    for field in APP_FLAGS:
        if evidence[field] is not True:app.append(field+"_not_verified")

    return {
        "schema_version":2,
        "ordinary_web_launch":"BLOCKED",
        "ordinary_mobile_store_launch":"BLOCKED",
        "premium_content_ready":approved>=50 and content>=50,
        "web_blocked_on":sorted(set(web)),
        "mobile_blocked_on":sorted(set(app)),
        # Retained for existing report consumers, scoped to web.
        "blocked_on":sorted(set(web)),
        "test_records_are_not_entitlements":True,
        "live_payment_enabled":False,"database_written":False,
        "premium_access_granted":False,"adult_content":False,
    }
