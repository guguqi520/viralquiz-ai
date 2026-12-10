"""Read-only Stripe LIVE merchant capability audit. Never authorizes charges.

This intentionally distinguishes provider account settings from end-to-end
ViralQuiz Premium purchase, payout, webhook delivery and membership evidence.
"""
from __future__ import annotations

import json
from collections.abc import Mapping
from pathlib import Path

ROOT = Path(__file__).resolve().parent

def evaluate_account_capabilities(provider: Mapping, gate: Mapping) -> dict:
    if not isinstance(provider, Mapping) or not isinstance(gate, Mapping):
        raise ValueError("Expected independent provider and launch gate records")
    facts = provider.get("merchant_capabilities")
    if not isinstance(facts, Mapping):
        return {
            "account_capabilities_verified": False,
            "live_payout_success_verified": False,
            "live_premium_payment_verified": False,
            "live_checkout_authorized": False,
            "blockers": ["missing_connected_stripe_capability_evidence"],
        }
    matching = (
        provider.get("source") == "connected_stripe_read_only"
        and provider.get("environment") == "live"
        and provider.get("stripe_account_id") == "acct_1Ujciy6Y3OnFo1tH"
        and facts.get("source") == "connected_stripe_live_api_readonly"
        and facts.get("observed_on") == provider.get("observed_on")
        and facts.get("account_matches_expected") is True
        and facts.get("country") == "AU"
    )
    verified = (
        matching
        and facts.get("charges_enabled") is True
        and facts.get("payouts_enabled") is True
        and facts.get("details_submitted") is True
        and type(facts.get("requirements_currently_due_count")) is int
        and facts["requirements_currently_due_count"] == 0
        and type(facts.get("requirements_past_due_count")) is int
        and facts["requirements_past_due_count"] == 0
        and facts.get("requirements_disabled_reason") is None
        and facts.get("card_payments") == "active"
        and facts.get("transfers") == "active"
    )
    blockers = []
    if not verified:
        blockers.append("live_merchant_capabilities_unverified")
    if (type(facts.get("live_payment_intents_seen")) is not int
        or type(facts.get("live_payouts_seen")) is not int
        or facts["live_payment_intents_seen"] < 0
        or facts["live_payouts_seen"] < 0):
        blockers.append("actual_live_payment_payout_counts_not_verified")
    if gate.get("status") != "blocked" or gate.get("launch_approved") is not False:
        blockers.append("unexpected_launch_authorization_state")
    for key in ("live_checkout_enabled", "live_webhook_enabled", "live_entitlement_enabled"):
        if gate.get(key) is not False:
            blockers.append("unexpected_live_switch_" + key)
    for p in gate.get("live_prices", []):
        if not isinstance(p, Mapping) or p.get("active") is not True:
            blockers.append("unexpected_inactive_premium_price")
    if len(gate.get("live_prices", [])) != 3:
        blockers.append("incomplete_three_tier_prices")
    # These are separate and require transactional evidence, not account flags.
    return {
        "account_capabilities_verified": bool(verified),
        "live_payout_success_verified": False,
        "live_premium_payment_verified": False,
        "live_checkout_authorized": False,
        "premium_access_authorized": False,
        "provider_observed_on": facts.get("observed_on"),
        "blockers": sorted(set(blockers)),
        "note": "Provider capability readiness only. Never an instruction to turn on payments.",
    }

def load_report(root: Path = ROOT) -> dict:
    provider = json.loads((root / "supabase/general-live-provider-observation.json").read_text())
    gate = json.loads((root / "supabase/general-live-launch-gate.json").read_text())
    return evaluate_account_capabilities(provider, gate)

if __name__ == "__main__":
    print(json.dumps(load_report(), ensure_ascii=False, indent=2))
