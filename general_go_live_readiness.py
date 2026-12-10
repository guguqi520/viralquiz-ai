"""Retained offline transaction-acceptance report for ViralQuiz Premium.

This is a READ-ONLY CI/operator audit, not a payment endpoint or authorization.
It never contacts Stripe/Supabase, charges, changes resources, or unlocks content.
This legacy checklist is not an inventory of deployed launch controls.
Operator authorization and live rollout are recorded separately in production.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
PLANS = {
    "general_pass_3d": ("one_time", 299, None),
    "general_premium_monthly": ("recurring", 999, "month"),
    "general_premium_annual": ("recurring", 7999, "year"),
}
LEGACY_LIVE_PRODUCTS = {
    "prod_VlNpJ7uY0Nbe8Q",  # Historical "ViralQuiz Premium"
    "prod_Vl9SKj5Y0nrsUH",  # Historical support/donation product
}
LEGACY_LIVE_PRICES = {
    "price_1Ujr3R6Y3OnFo1tHArDBJBKA",
    "price_1Ujd9O6Y3OnFo1tHzdsd0hbg",
}
ALLOWED_CHECKS = (
    "test_three_day_paid_and_expired",
    "test_monthly_paid_and_renewed",
    "test_annual_paid_and_renewed",
    "test_cancel_refund_dispute_failed_payment",
    "test_duplicate_and_out_of_order_events",
    "ordinary_entitlement_grant_and_revoke_tested",
    "adult_content_fully_isolated",
    "live_account_payments_and_payouts_verified",
    "live_merchant_tax_treatment_reviewed",
    "live_separate_prices_configured",
    "live_separate_webhook_verified",
    "privacy_terms_refund_consent_reviewed",
    "rollback_and_monitoring_verified",
)


def _read_json(path: Path) -> dict[str, Any]:
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError("Invalid project configuration")
    return value


def evaluate_live_readiness(
    gate: dict[str, Any],
    planned: dict[str, Any],
    test_catalog: dict[str, Any],
) -> dict[str, Any]:
    """Compute blockers from config. Never confer permission to charge.

    A checked box is operator-supplied evidence requiring independent review;
    passing this audit alone cannot authorize a live Stripe transaction.
    """
    blockers: list[str] = []

    def block_if(condition: bool, code: str) -> None:
        if condition:
            blockers.append(code)

    block_if(gate.get("schema_version") != 1 or gate.get("environment") != "live",
             "invalid_live_launch_config")
    block_if(gate.get("stripe_account_id") != "acct_1Ujciy6Y3OnFo1tH",
             "wrong_live_stripe_account")
    block_if(gate.get("status") != "blocked",
             "launch_gate_must_remain_blocked")
    block_if(gate.get("launch_approved") is not False,
             "explicit_launch_approval_missing_or_unexpected")
    for setting in (
        "live_checkout_enabled", "live_webhook_enabled",
        "live_entitlement_enabled", "adult_access_enabled",
    ):
        block_if(gate.get(setting) is not False,
                 "unsafe_live_flag_" + setting)
    block_if(gate.get("legacy_live_products_must_not_be_reused") is not True,
             "legacy_premium_not_isolated")
    block_if(gate.get("legacy_live_support_link_is_separate") is not True,
             "live_support_link_not_isolated")

    # Public catalog settings never grant membership. Production independently
    # enforces authorization, ownership and current provider payment proof.
    website_live = (planned.get("production_billing_enabled") is True and
                    planned.get("checkout_enabled") is True and
                    planned.get("status") == "available")
    website_closed = (planned.get("production_billing_enabled") is False and
                      planned.get("checkout_enabled") is False and
                      planned.get("status") == "planned_not_for_sale")
    block_if(not (website_live or website_closed) or
             planned.get("adult_entitlements_included") is not False,
             "invalid_public_catalog_configuration")
    authorization = gate.get("operator_launch_authorization")
    recorded_authorization = (isinstance(authorization, dict) and
        authorization.get("recorded_in_production") is True and
        authorization.get("reference") == "operator_chat_20261210" and
        authorization.get("status") == "authorized_with_live_e2e_deferred")
    block_if(website_live and not recorded_authorization,
             "public_catalog_missing_recorded_operator_authorization")
    block_if(test_catalog.get("mode") != "stripe_test" or
             test_catalog.get("checkout_enabled") is not False or
             test_catalog.get("entitlement_enabled") is not False,
             "test_catalog_must_remain_off")

    planned_rows = planned.get("plans")
    if not isinstance(planned_rows, list) or len(planned_rows) != 3:
        blockers.append("general_plans_not_exactly_three")
    else:
        seen = set()
        for row in planned_rows:
            if not isinstance(row, dict):
                blockers.append("malformed_general_plan")
                continue
            plan = row.get("id")
            if not isinstance(plan, str):
                blockers.append("malformed_general_plan_id")
                continue
            expected = PLANS.get(plan)
            if expected is None or plan in seen:
                blockers.append("unknown_or_duplicate_plan")
                continue
            seen.add(plan)
            if (row.get("billing"), row.get("amount_minor"),
                row.get("interval")) != expected or row.get("adult_access") is not False:
                blockers.append("general_plan_contract_changed")

    live_rows = gate.get("live_prices")
    if not isinstance(live_rows, list):
        blockers.append("malformed_live_prices")
    else:
        by_plan: dict[str, dict] = {}
        products: set[str] = set()
        prices: set[str] = set()
        test_ids: set[str] = set()
        test_rows = test_catalog.get("plans")
        if not isinstance(test_rows, list) or len(test_rows) != len(PLANS):
            blockers.append("malformed_test_catalog_plans")
        else:
            for row in test_rows:
                if not isinstance(row, dict):
                    blockers.append("malformed_test_catalog_plan")
                    continue
                for key, prefix in (("product_id", "prod_"), ("price_id", "price_")):
                    identifier = row.get(key)
                    if not isinstance(identifier, str) or not identifier.startswith(prefix) or identifier in test_ids:
                        blockers.append("malformed_test_catalog_identifier")
                        continue
                    test_ids.add(identifier)
        for row in live_rows:
            if not isinstance(row, dict):
                blockers.append("malformed_live_price_row")
                continue
            plan = row.get("plan_id")
            prod, price = row.get("product_id"), row.get("price_id")
            if not isinstance(plan, str):
                blockers.append("malformed_live_plan_id")
                continue
            expected = PLANS.get(plan)
            if expected is None or plan in by_plan:
                blockers.append("duplicate_or_unknown_live_plan")
                continue
            by_plan[plan] = row
            if (not isinstance(prod, str) or not prod.startswith("prod_") or
                not isinstance(price, str) or not price.startswith("price_") or
                prod in LEGACY_LIVE_PRODUCTS or price in LEGACY_LIVE_PRICES or
                prod in test_ids or price in test_ids or
                prod in products or price in prices):
                blockers.append("live_must_use_new_nonlegacy_production_ids")
            if isinstance(prod, str):
                products.add(prod)
            if isinstance(price, str):
                prices.add(price)
            if (row.get("billing"), row.get("amount_minor"), row.get("interval")) != expected or (
                row.get("currency") != "aud" or row.get("adult_access") is not False or
                row.get("livemode") is not True
            ):
                blockers.append("live_price_or_audience_mismatch")
        if set(by_plan) != set(PLANS):
            blockers.append("three_new_live_prices_not_configured")

    checks = gate.get("checklist")
    if not isinstance(checks, dict) or set(checks) != set(ALLOWED_CHECKS):
        blockers.append("required_live_checklist_incomplete")
    else:
        for item in ALLOWED_CHECKS:
            if checks[item] is not True:
                blockers.append("pending_" + item)

    # This report never reads deployed state or confers launch authorization.
    # Incomplete acceptance evidence is not a fresh deployment failure.
    blockers.append("production_deployment_not_evaluated_by_offline_report")
    blockers = sorted(set(blockers))
    return {
        "environment": "live",
        "decision": "BLOCKED",
        "report_scope": "retained_offline_transaction_acceptance_evidence",
        "production_deployment_evaluated": False,
        "public_catalog_advertises_purchase": website_live,
        "recorded_operator_authorization": recorded_authorization,
        "live_checkout_authorized": False,
        "premium_access_authorized": False,
        "adult_access_authorized": False,
        "blocker_count": len(blockers),
        "blockers": blockers,
        "note": "Offline acceptance evidence only, not current deployment availability. Real payment acceptance remains deferred by the operator. This report performs and authorizes no payment or membership action.",
    }


def load_local_report(root: Path = ROOT) -> dict[str, Any]:
    return evaluate_live_readiness(
        _read_json(root / "supabase/general-live-launch-gate.json"),
        _read_json(root / "general-plans.json"),
        _read_json(root / "supabase/general-test-catalog.json"),
    )


if __name__ == "__main__":
    print(json.dumps(load_local_report(), ensure_ascii=False, indent=2))
