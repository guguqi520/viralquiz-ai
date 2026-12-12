"""Actual PostgreSQL campaign regression and concurrent-connection tests.

Run against a disposable local PostgreSQL service with standard PGHOST/PGPORT/
PGUSER/PGPASSWORD variables. The runner creates a randomly named fixture database
and drops it at exit. Only loopback hosts or an absolute Unix-socket path are
accepted. It never invokes an AI API, a publisher, or a hosted database.
"""
from __future__ import annotations

import concurrent.futures
import contextlib
import json
import os
from pathlib import Path
import subprocess
import time
import uuid


ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / "supabase/tests/daily_question_campaign_fixture.sql"


class LocalPostgres:
    def __init__(self):
        host = os.environ.get("PGHOST", "127.0.0.1")
        if host not in {"localhost", "127.0.0.1", "::1"} and not (
            host.startswith("/") and "," not in host and "\x00" not in host
        ):
            raise SystemExit("This fixture accepts only a local PostgreSQL service.")
        self.env = {k: v for k, v in os.environ.items() if not k.startswith("PG")}
        self.env.update({
            "PGHOST": host,
            "PGPORT": os.environ.get("PGPORT", "5432"),
            "PGUSER": os.environ.get("PGUSER", "postgres"),
            "PGPASSWORD": os.environ.get("PGPASSWORD", ""),
            "PGCONNECT_TIMEOUT": "5",
            "PGPASSFILE": "/dev/null",
        })
        self.name = "vq_campaign_fixture_" + uuid.uuid4().hex[:16]
        self.created = False

    @staticmethod
    def command():
        return ["psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1"]

    def environment(self, maintenance=False):
        return dict(self.env, PGDATABASE="postgres" if maintenance else self.name)

    def sql(self, statement, *, maintenance=False, timeout=30):
        result = subprocess.run(self.command() + ["-c", statement],
                                env=self.environment(maintenance), text=True,
                                capture_output=True, timeout=timeout)
        if result.returncode:
            raise AssertionError(result.stderr.strip() or "PostgreSQL statement failed")
        return result.stdout.strip()

    def json(self, statement):
        return json.loads(self.sql(statement).splitlines()[-1])

    def reserve_sql(self, key, amount=0.6):
        payload = json.dumps({"request_key": key, "stage": "generate",
                              "max_cost_usd": amount}, separators=(",", ":"))
        return "SELECT public.vq_daily_generation_gateway_v1('reserve_call','" + payload.replace("'", "''") + "'::jsonb);"

    def setup_campaign(self, budget=1):
        # This is a fresh local fixture database. No external records exist.
        self.sql(f"""
            TRUNCATE general_content.daily_api_calls_v1;
            UPDATE general_content.daily_automation_policy_v1 SET
              enabled=true,
              starts_on=timezone('Australia/Perth',clock_timestamp())::date,
              daily_budget_usd=3, monthly_budget_usd=93,
              campaign_started_at=clock_timestamp()-interval '1 hour',
              campaign_ends_at=clock_timestamp()+interval '1 day',
              campaign_budget_usd={budget};
        """)

    def create(self):
        self.sql(f'CREATE DATABASE "{self.name}";', maintenance=True)
        self.created = True
        result = subprocess.run(self.command() + ["-f", str(FIXTURE)],
                                env=self.environment(), text=True,
                                capture_output=True, timeout=90)
        if result.returncode:
            raise AssertionError(result.stderr.strip() or "SQL fixture failed")
        for line in result.stderr.splitlines():
            if "PASS:" in line:
                print(line.split("NOTICE:", 1)[-1].strip())

    def cleanup(self):
        if self.created:
            self.sql(f'DROP DATABASE "{self.name}" WITH (FORCE);', maintenance=True)

    def wait_for_waiters(self, minimum):
        end = time.monotonic() + 8
        while time.monotonic() < end:
            waiting = int(self.sql("""SELECT count(*) FROM pg_locks
              WHERE locktype='advisory' AND classid=867541 AND objid=50100 AND NOT granted;"""))
            if waiting >= minimum:
                return
            time.sleep(0.03)
        raise AssertionError("Concurrent calls did not reach the reservation lock")

    @contextlib.contextmanager
    def hold_gateway_lock(self):
        process = subprocess.Popen(self.command(), env=self.environment(), text=True,
                                   stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                   stderr=subprocess.PIPE, bufsize=1)
        released = False
        try:
            process.stdin.write("BEGIN;\nDO $hold$ BEGIN PERFORM pg_advisory_xact_lock(867541,50100); END $hold$;\n\\echo LOCK_HELD\n")
            process.stdin.flush()
            with concurrent.futures.ThreadPoolExecutor(max_workers=1) as reader:
                marker = reader.submit(process.stdout.readline)
                try:
                    assert marker.result(timeout=8).strip() == "LOCK_HELD"
                except BaseException:
                    process.kill()
                    raise

            def release():
                nonlocal released
                if not released:
                    process.stdin.write("COMMIT;\n\\q\n")
                    process.stdin.flush()
                    _, error = process.communicate(timeout=8)
                    released = True
                    assert process.returncode == 0, error

            yield release
            release()
        finally:
            if process.poll() is None:
                process.kill()
                process.communicate(timeout=8)


def concurrent_cap(db):
    db.setup_campaign()
    with db.hold_gateway_lock() as release:
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            calls = [pool.submit(db.json, db.reserve_sql("campaign-race-" + label))
                     for label in ("alpha", "beta")]
            try:
                db.wait_for_waiters(2)
            finally:
                release()
            results = [call.result(timeout=10) for call in calls]
    assert sum(r.get("allowed") is True for r in results) == 1, results
    assert sum(r.get("reason") == "campaign_budget_cap" for r in results) == 1, results
    state = db.json("""SELECT json_build_object('calls',count(*),'used',sum(COALESCE(actual_cost_usd,max_cost_usd)))
                       FROM general_content.daily_api_calls_v1;""")
    assert state == {"calls": 1, "used": 0.6}, state
    print("PASS: independent connections cannot oversubscribe the cumulative cap")


def concurrent_duplicate(db):
    db.setup_campaign()
    with db.hold_gateway_lock() as release:
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            calls = [pool.submit(db.json, db.reserve_sql("campaign-race-identical"))
                     for _ in range(2)]
            try:
                db.wait_for_waiters(2)
            finally:
                release()
            results = [call.result(timeout=10) for call in calls]
    assert sum(r.get("allowed") is True for r in results) == 1, results
    assert sum(r.get("reason") == "already_reserved" and r.get("replayed") is True
               for r in results) == 1, results
    assert db.sql("SELECT count(*) FROM general_content.daily_api_calls_v1;") == "1"
    print("PASS: simultaneous request-key replay authorizes exactly one call")


def lock_wait_crosses_deadline(db):
    db.setup_campaign()
    with db.hold_gateway_lock() as release:
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            call = pool.submit(db.json, db.reserve_sql("campaign-delayed-cutoff"))
            try:
                db.wait_for_waiters(1)
                db.sql("""UPDATE general_content.daily_automation_policy_v1
                          SET campaign_ends_at=clock_timestamp()+interval '150 milliseconds';""")
                time.sleep(0.25)
            finally:
                release()
            result = call.result(timeout=10)
    assert result.get("reason") == "campaign_window_closed" and result.get("allowed") is False, result
    assert db.sql("SELECT count(*) FROM general_content.daily_api_calls_v1;") == "0"
    print("PASS: a request waiting across the deadline cannot reserve using an old statement time")


def owner_update_while_waiting(db):
    db.setup_campaign()
    with db.hold_gateway_lock() as release:
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            call = pool.submit(db.json, db.reserve_sql("campaign-policy-refresh"))
            try:
                db.wait_for_waiters(1)
                db.sql("UPDATE general_content.daily_automation_policy_v1 SET campaign_budget_usd=0.5;")
            finally:
                release()
            result = call.result(timeout=10)
    assert result.get("reason") == "campaign_budget_cap" and result.get("allowed") is False, result
    assert db.sql("SELECT count(*) FROM general_content.daily_api_calls_v1;") == "0"
    print("PASS: waiting caller observes a committed owner budget reduction")


def unsupported_snapshot(db):
    db.setup_campaign()
    for isolation in ("REPEATABLE READ", "SERIALIZABLE"):
        result = db.json("BEGIN ISOLATION LEVEL " + isolation + "; " +
                         db.reserve_sql("campaign-isolation-" + isolation.replace(" ", "-"), 0.1) + " COMMIT;")
        assert result.get("reason") == "reservation_isolation_unsupported" and result.get("allowed") is False, result
    assert db.sql("SELECT count(*) FROM general_content.daily_api_calls_v1;") == "0"
    print("PASS: stale-snapshot isolation cannot authorize new paid requests")


def billed_date_matches_wall_clock(db):
    db.setup_campaign()
    result = db.json(db.reserve_sql("campaign-current-billing-date", 0.1))
    assert result.get("allowed") is True, result
    assert db.sql("""SELECT billing_day=timezone('Australia/Perth',reserved_at)::date
                     FROM general_content.daily_api_calls_v1 WHERE request_key='campaign-current-billing-date';""") == "t"
    print("PASS: new reservation is accounted to its server wall-clock Perth day")


def main():
    db = LocalPostgres()
    try:
        db.create()
        print("PostgreSQL version:", db.sql("SHOW server_version;"))
        concurrent_cap(db)
        concurrent_duplicate(db)
        lock_wait_crosses_deadline(db)
        owner_update_while_waiting(db)
        unsupported_snapshot(db)
        billed_date_matches_wall_clock(db)
        print("PASS: all campaign SQL and multi-connection checks completed without external API calls")
    finally:
        db.cleanup()


if __name__ == "__main__":
    main()
