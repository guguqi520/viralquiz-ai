"""Separate PostgreSQL sessions verify first-purchase idempotency in CI only."""
from concurrent.futures import ThreadPoolExecutor
import json
import subprocess


def sql(statement):
    result = subprocess.run(
        ["psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", statement],
        check=True, capture_output=True, text=True,
    )
    return result.stdout.strip()


if sql("SELECT current_database()") != "vq_live_staging_fixture":
    raise SystemExit("Disposable fixture database only")

USER = "00000000-0000-4000-8000-000000000039"


def reserve(plan):
    # Hold the real transaction lock briefly to overlap independently connected
    # clients. No direct table grant is available to the calling service role.
    output = sql(
        "BEGIN; SET LOCAL ROLE service_role; "
        "SELECT public.vq_live_public_checkout_control_v1("
        f"'{USER}','{plan}'); SELECT pg_sleep(0.1); COMMIT;"
    )
    return json.loads(output.splitlines()[0])


with ThreadPoolExecutor(max_workers=4) as workers:
    same = list(workers.map(reserve, ["general_pass_3d"] * 4))
assert all(row["ok"] for row in same), same
assert len({row["attempt_id"] for row in same}) == 1, same
assert len({row["expires_at"] for row in same}) == 1, same

# Close only the synthetic fixture intent to create a second independent race.
sql(
    "UPDATE general_billing.live_checkout_attempts_v1 "
    "SET attempt_state='expired',closed_at=statement_timestamp() "
    f"WHERE user_id='{USER}' AND attempt_state='pending'"
)
with ThreadPoolExecutor(max_workers=2) as workers:
    competing = list(workers.map(
        reserve, ["general_premium_monthly", "general_premium_annual"]
    ))
assert sum(row["ok"] for row in competing) == 1, competing
blocked = next(row for row in competing if not row["ok"])
winner = next(row for row in competing if row["ok"])
assert blocked["reason"] == "pending_checkout", blocked
assert blocked["pending_plan_id"] == winner["plan_id"], competing
assert sql(
    "SELECT count(*) FROM general_billing.live_checkout_attempts_v1 "
    f"WHERE user_id='{USER}' AND attempt_state='pending'"
) == "1"
assert sql("SELECT count(*) FROM general_billing.live_membership_periods") == "0"
assert sql("SELECT count(*) FROM general_billing.live_webhook_receipts") == "0"
print("PASS: four same-plan retries share one intent; concurrent plans produce one winner; no payment evidence created")
