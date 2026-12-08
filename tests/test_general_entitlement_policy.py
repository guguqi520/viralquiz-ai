"""Offline checks for three general membership tiers; no Stripe or Supabase."""
import unittest
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from general_entitlement_policy import load_general_plans, preview_eligibility

NOW = datetime(2026, 12, 8, 10, 0, tzinfo=timezone.utc)


def probe(plan_id="general_pass_3d", **changes):
    base = dict(
        plan_id=plan_id,
        amount_minor={"general_pass_3d": 299,
                      "general_premium_monthly": 999,
                      "general_premium_annual": 7999}.get(plan_id, 299) if isinstance(plan_id, str) else 299,
        currency="AUD", provider_mode="test",
        payment_status="paid" if plan_id == "general_pass_3d" else "active",
        ownership_verified=True, payment_proof_verified=True,
        started_at=NOW - timedelta(days=1),
        ends_at=(NOW - timedelta(days=1) + timedelta(days=3)
                 if plan_id == "general_pass_3d" else NOW + timedelta(days=20)),
        now=NOW, refund_or_dispute=False,
    )
    base.update(changes)
    return preview_eligibility(**base)


class GeneralEntitlementContractTests(unittest.TestCase):
    def test_all_plan_prices_and_no_adult_product(self):
        data = load_general_plans()
        self.assertFalse(data["checkout_enabled"])
        self.assertFalse(data["production_billing_enabled"])
        self.assertTrue(all(p["adult_access"] is False for p in data["plans"]))

    def test_three_day_pass_is_not_a_subscription(self):
        p = probe()
        self.assertTrue(p["billing_test_eligible"])
        self.assertFalse(p["premium_access_granted"])
        self.assertFalse(p["adult_access"])
        self.assertFalse(probe(ends_at=NOW)["billing_test_eligible"])
        self.assertFalse(probe(ends_at=NOW + timedelta(days=10))["billing_test_eligible"])

    def test_three_day_pass_uses_elapsed_utc_time_across_dst(self):
        zone = ZoneInfo("Australia/Sydney")
        for start in (datetime(2026, 10, 2, 12, tzinfo=zone),
                      datetime(2026, 4, 3, 12, tzinfo=zone)):
            with self.subTest(start=start):
                end = (start.astimezone(timezone.utc)
                       + timedelta(hours=72)).astimezone(zone)
                self.assertTrue(probe(started_at=start, ends_at=end,
                                      now=start)["billing_test_eligible"])
                self.assertFalse(probe(started_at=start,
                                       ends_at=start + timedelta(days=3),
                                       now=start)["billing_test_eligible"])
                self.assertFalse(probe(started_at=start, ends_at=end,
                                       now=end)["billing_test_eligible"])

    def test_invalid_preview_inputs_fail_closed(self):
        for changes in ({"plan_id": []}, {"payment_status": {}},
                        {"now": NOW.replace(tzinfo=None)},
                        {"started_at": datetime.min.replace(
                            tzinfo=timezone(timedelta(hours=10)))},
                        {"started_at": datetime.max.replace(tzinfo=timezone.utc),
                         "ends_at": datetime.max.replace(tzinfo=timezone.utc)}):
            with self.subTest(changes=changes):
                result = probe(**changes)
                self.assertFalse(result["billing_test_eligible"])
                self.assertFalse(result["premium_access_granted"])
                self.assertFalse(result["adult_access"])

    def test_monthly_and_annual_remain_only_test_previews(self):
        for id in ("general_premium_monthly", "general_premium_annual"):
            with self.subTest(plan=id):
                p = probe(id)
                self.assertTrue(p["billing_test_eligible"])
                self.assertFalse(p["premium_access_granted"])
                self.assertFalse(p["live_billing_enabled"])

    def test_failure_refund_dispute_live_and_wrong_customer_all_denied(self):
        cases = [
            {"provider_mode": "live"},
            {"payment_status": "canceled"},
            {"payment_status": "past_due"},
            {"payment_status": "refunded"},
            {"refund_or_dispute": True},
            {"ownership_verified": False},
            {"payment_proof_verified": False},
            {"currency": "USD"},
            {"amount_minor": 1999},
            {"started_at": NOW + timedelta(days=1)},
            {"ends_at": NOW - timedelta(seconds=1)},
            {"plan_id": "adult_plus"},
        ]
        for case in cases:
            with self.subTest(case=case):
                self.assertFalse(probe(**case)["billing_test_eligible"])

    def test_never_converts_test_payment_to_server_access(self):
        for id in ("general_pass_3d", "general_premium_monthly",
                   "general_premium_annual"):
            p = probe(id)
            self.assertFalse(p["premium_access_granted"])
            self.assertFalse(p["adult_access"])
            self.assertEqual(p["source"], "offline_preview_not_authorization")


if __name__ == "__main__":
    unittest.main()
