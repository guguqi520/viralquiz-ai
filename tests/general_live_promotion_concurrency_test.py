"""Competing full-price/discount requests in independent disposable DB sessions."""
from concurrent.futures import ThreadPoolExecutor
import json
import subprocess
import uuid


def sql(statement):
    return subprocess.run(["psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", statement],
                          check=True, capture_output=True, text=True).stdout.strip()


if sql("SELECT current_database()") != "vq_live_staging_fixture":
    raise SystemExit("Disposable fixture database only")

USER = "00000000-0000-4000-8000-000000000054"
attempt = json.loads(sql("SELECT public.vq_live_public_checkout_control_v1("
                         f"'{USER}','general_pass_3d')"))["attempt_id"]
sql("SELECT public.vq_live_public_checkout_control_v1("
    f"'{USER}','general_pass_3d','bind_customer','{attempt}','cus_promorace')")
# This disposable fixture changes its own control only; migration defaults OFF.
sql("UPDATE general_billing.live_promotion_control_v1 SET enabled=true,"
    "installed_at=statement_timestamp()-interval '1 minute'")
selection = json.dumps({"version": 1, "promotion_id": "promo_race", "coupon_id": "fixture_coupon",
                        "code_fingerprint": "a" * 64, "gross": 299, "kind": "amount", "value": 100,
                        "duration": "once", "duration_months": None}, separators=(",", ":"))


def reserve(discounted):
    choice = "'" + selection + "'::jsonb" if discounted else "NULL"
    result = sql("BEGIN; SET LOCAL ROLE service_role; SELECT public.vq_live_checkout_promotion_v1("
                 f"'reserve','{USER}','general_pass_3d','{attempt}','cus_promorace',{choice}); "
                 "SELECT pg_sleep(0.1); COMMIT;")
    return json.loads(result.splitlines()[0])


with ThreadPoolExecutor(max_workers=4) as workers:
    results = list(workers.map(reserve, [False, True, False, True]))
assert sum(row["ok"] for row in results) == 2, results
assert all(row.get("reason") == "promotion_code_conflict" for row in results if not row["ok"])
assert sql("SELECT count(*) FROM general_billing.live_checkout_promotions_v1 "
           f"WHERE attempt_id='{attempt}'") == "1"

# A different attempt proves the provider creation claim has only one owner.
USER = "00000000-0000-4000-8000-000000000055"
attempt = json.loads(sql("SELECT public.vq_live_public_checkout_control_v1("
                         f"'{USER}','general_pass_3d')"))["attempt_id"]
sql("SELECT public.vq_live_public_checkout_control_v1("
    f"'{USER}','general_pass_3d','bind_customer','{attempt}','cus_claimrace')")
sql("SELECT public.vq_live_checkout_promotion_v1("
    f"'reserve','{USER}','general_pass_3d','{attempt}','cus_claimrace','{selection}'::jsonb)")
tokens = [str(uuid.uuid4()) for _ in range(4)]


def claim(token):
    result = sql("BEGIN; SET LOCAL ROLE service_role; SELECT public.vq_live_checkout_promotion_v1("
                 f"'claim','{USER}','general_pass_3d','{attempt}','cus_claimrace',NULL,'{token}'); "
                 "SELECT pg_sleep(0.1); COMMIT;")
    return json.loads(result.splitlines()[0])


with ThreadPoolExecutor(max_workers=4) as workers:
    results = list(workers.map(claim, tokens))
assert sum(row["ok"] for row in results) == 1, results
assert all(row.get("reason") == "promotion_code_pending" for row in results if not row["ok"])
loser = next(tokens[i] for i, result in enumerate(results) if not result["ok"])
result = json.loads(sql("BEGIN; SET LOCAL ROLE service_role; SELECT public.vq_live_checkout_promotion_v1("
                       f"'reject','{USER}','general_pass_3d','{attempt}','cus_claimrace',NULL,'{loser}'); COMMIT;"))
assert result["reason"] == "promotion_code_conflict"
assert sql("SELECT attempt_state FROM general_billing.live_checkout_attempts_v1 "
           f"WHERE attempt_id='{attempt}'") == "pending"
assert sql("SELECT count(*) FROM general_billing.live_membership_periods") == "0"
assert sql("SELECT count(*) FROM general_billing.live_webhook_receipts") == "0"
sql("UPDATE general_billing.live_promotion_control_v1 SET enabled=false")
print("PASS: concurrent requests freeze one choice and one provider creator; other creators cannot release it; no access granted")
