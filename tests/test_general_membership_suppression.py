"""Cancellation, refund, dispute and expiration never activate TEST membership."""
from datetime import datetime, timedelta, timezone, tzinfo
from zoneinfo import ZoneInfo
from pathlib import Path
import unittest

from general_membership_projection import evaluate_test_membership

ROOT = Path(__file__).resolve().parents[1]
SQL = (ROOT / "supabase/migrations/20261208_general_test_membership_suppressions.sql").read_text()
USER = "35d6d596-f993-4b6c-9c3e-55cd1f1d841f"
SUB = "sub_TESTGeneralRecurring"
NOW = datetime(2026, 12, 8, 12, 0, tzinfo=timezone.utc)
BASIC = dict(
    user_id=USER, stripe_subscription_id=SUB, livemode=False,
    plan_id="general_premium_monthly",
    period_starts_at=NOW - timedelta(days=3),
    period_ends_at=NOW + timedelta(days=27),
)


class GeneralTestMembershipSuppressionTests(unittest.TestCase):
    def probe(self, rows=None, negatives=None, now=NOW):
        return evaluate_test_membership(
            USER, SUB, [BASIC] if rows is None else rows,
            [] if negatives is None else negatives, now,
        )

    def test_paid_current_period_is_only_a_non_authorizing_candidate(self):
        value = self.probe()
        self.assertIs(value["billing_test_candidate"], True)
        self.assertIs(value["membership_access_allowed"], False)
        self.assertIs(value["adult_access_allowed"], False)
        self.assertIn("not_authorization", value["source"])

    def test_any_cancel_refund_dispute_or_failed_renewal_suppresses(self):
        for reason in ("subscription_cancelled", "invoice_payment_failed",
                       "charge_refunded", "charge_disputed"):
            with self.subTest(reason=reason):
                suppressed = {"user_id": USER,
                              "stripe_subscription_id": SUB,
                              "source_type": reason}
                value = self.probe(negatives=[suppressed])
                self.assertFalse(value["billing_test_candidate"])
                self.assertFalse(value["membership_access_allowed"])

    def test_expired_future_cross_user_cross_subscription_and_live_denied(self):
        self.assertFalse(self.probe(now=NOW + timedelta(days=28))["billing_test_candidate"])
        self.assertFalse(self.probe(now=NOW - timedelta(days=5))["billing_test_candidate"])
        for change in (
            {"user_id": "someone_else"},
            {"stripe_subscription_id": "sub_other"},
            {"livemode": True}, {"plan_id": "adult_access"},
        ):
            self.assertFalse(self.probe(rows=[dict(BASIC, **change)])["billing_test_candidate"])

    def test_later_invoice_cannot_undo_suppression(self):
        later = dict(BASIC, period_starts_at=NOW - timedelta(days=1),
                     period_ends_at=NOW + timedelta(days=30))
        negative = {"user_id": USER, "stripe_subscription_id": SUB,
                    "source_type": "charge_refunded"}
        self.assertFalse(self.probe(rows=[BASIC, later],
                                    negatives=[negative])["billing_test_candidate"])

    def test_matching_invalid_timestamps_fail_closed(self):
        class MissingOffset(tzinfo):
            def utcoffset(self, dt):
                return None

        for value in (NOW.replace(tzinfo=None), NOW.replace(tzinfo=MissingOffset()), "bad"):
            for field in ("period_starts_at", "period_ends_at"):
                with self.subTest(value=value, field=field):
                    row = dict(BASIC, **{field: value})
                    self.assertFalse(self.probe(rows=[BASIC, row])["billing_test_candidate"])
        self.assertFalse(self.probe(rows=[dict(BASIC, period_ends_at=BASIC["period_starts_at"])])["billing_test_candidate"])

    def test_fall_back_compares_actual_utc_instants(self):
        zone = ZoneInfo("America/New_York")
        start = datetime(2026, 11, 1, 1, 30, tzinfo=zone, fold=0)
        end = datetime(2026, 11, 1, 1, 15, tzinfo=zone, fold=1)
        now = datetime(2026, 11, 1, 1, 45, tzinfo=zone, fold=0)
        row = dict(BASIC, period_starts_at=start, period_ends_at=end)
        self.assertTrue(self.probe(rows=[row], now=now)["billing_test_candidate"])
        self.assertFalse(self.probe(rows=[row], now=end)["billing_test_candidate"])

    def test_conflicting_latest_periods_are_not_candidates(self):
        conflict = dict(BASIC, period_ends_at=NOW + timedelta(days=28))
        for rows in ([BASIC, conflict], [conflict, BASIC]):
            self.assertFalse(self.probe(rows=rows)["billing_test_candidate"])

    def test_incomplete_or_malformed_ledger_never_implies_no_suppression(self):
        malformed = (None, {}, "", [None], [{}], [""],
                     [{"user_id": USER}], [{"stripe_subscription_id": SUB}],
                     [{"user_id": [], "stripe_subscription_id": SUB}])
        for bad in malformed:
            with self.subTest(bad=bad):
                for rows, negatives in (([BASIC], bad), (bad, [])):
                    value = evaluate_test_membership(USER, SUB, rows, negatives, NOW)
                    self.assertFalse(value["billing_test_candidate"])
                    self.assertFalse(value["membership_access_allowed"])
                    self.assertFalse(value["adult_access_allowed"])
        for bad_identity in (None, "", " ", [], 1):
            self.assertFalse(evaluate_test_membership(
                bad_identity, SUB, [BASIC], [], NOW)["billing_test_candidate"])
            self.assertFalse(evaluate_test_membership(
                USER, bad_identity, [BASIC], [], NOW)["billing_test_candidate"])

    def test_unrelated_well_formed_suppression_does_not_block(self):
        self.assertTrue(self.probe(negatives=[
            {"user_id": "other", "stripe_subscription_id": "sub_other"}
        ])["billing_test_candidate"])


    def test_annual_candidate_is_independent_of_cancelled_monthly_subscription(self):
        annual_id = "sub_TESTGeneralAnnual"
        annual = dict(BASIC, stripe_subscription_id=annual_id,
                      plan_id="general_premium_annual",
                      period_ends_at=NOW + timedelta(days=362))
        cancellation = dict(user_id=USER, stripe_subscription_id=SUB,
                            source_type="subscription_cancelled")
        for rows in ([BASIC, annual], [annual, BASIC]):
            with self.subTest(rows=rows):
                monthly = evaluate_test_membership(USER, SUB, rows, [cancellation], NOW)
                yearly = evaluate_test_membership(USER, annual_id, rows, [cancellation], NOW)
                self.assertFalse(monthly["billing_test_candidate"])
                self.assertTrue(yearly["billing_test_candidate"])
                for value in (monthly, yearly):
                    self.assertIs(value["membership_access_allowed"], False)
                    self.assertIs(value["adult_access_allowed"], False)
        # A refund or dispute on the annual subscription must block it too.
        for reason in ("charge_refunded", "charge_disputed", "invoice_payment_failed"):
            annual_negative = dict(cancellation, stripe_subscription_id=annual_id,
                                   source_type=reason)
            value = evaluate_test_membership(
                USER, annual_id, [BASIC, annual], [cancellation, annual_negative], NOW)
            self.assertFalse(value["billing_test_candidate"])
            self.assertFalse(value["membership_access_allowed"])
        expired = evaluate_test_membership(
            USER, annual_id, [annual], [], annual["period_ends_at"])
        self.assertFalse(expired["billing_test_candidate"])

    def test_private_db_restrictions_and_invoice_charge_provenance(self):
        stmts = "\n".join(line.split("--", 1)[0] for line in SQL.splitlines()).upper()
        self.assertIn("ENABLE ROW LEVEL SECURITY", stmts)
        self.assertIn("SECURITY INVOKER", stmts)
        self.assertIn("WITH (SECURITY_INVOKER=TRUE)", stmts)
        self.assertIn("EVENT_ID TEXT PRIMARY KEY", stmts)
        self.assertIn("ON CONFLICT(EVENT_ID) DO NOTHING", stmts)
        self.assertIn("RETURN 'ALREADY_RECORDED'", stmts)
        self.assertIn("I.STRIPE_CHARGE_ID=P_SOURCE_OBJECT_ID", stmts)
        self.assertIn("FALSE AS MEMBERSHIP_ACCESS_ALLOWED", stmts)
        self.assertIn("FALSE AS ADULT_ACCESS_ALLOWED", stmts)
        self.assertIn("FROM PUBLIC,ANON,AUTHENTICATED", stmts)
        self.assertIn("TO SERVICE_ROLE", stmts)
        self.assertNotIn("SECURITY DEFINER", stmts)
        self.assertNotIn("UPDATE PREMIUM_PRIVATE.", stmts)
        self.assertNotIn("UPDATE GENERAL_BILLING.RELEASE_CONTROL", stmts)
        self.assertNotIn("GRANT EXECUTE ON FUNCTION PUBLIC.GENERAL_TEST_RECORD_MEMBERSHIP_SUPPRESSION(\n TEXT,UUID,TEXT,TEXT,TEXT,TEXT) TO AUTHENTICATED", stmts)


if __name__ == "__main__":
    unittest.main()
