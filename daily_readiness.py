"""ViralQuiz daily AI readiness snapshot: entirely read-only, no paid requests.

This tool deliberately DOES NOT invoke daily_ai.prepare (which writes state),
run, or finalize. It never logs private question bodies, keys, or identities.
"""
from __future__ import annotations
import argparse
from datetime import date, datetime
import json
import math
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent
STATUS_VALUES = {"reserved", "running", "interrupted", "published",
                 "failed", "configuration-error"}


def load_json(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("Invalid read-only status/config file")
    return data


def inspect(root: Path = ROOT, today: date | None = None) -> dict:
    root = root.resolve()
    today = today or datetime.now(ZoneInfo("Australia/Perth")).date()
    config = load_json(root / "daily-ai-config.json")
    ledger = load_json(root / ".ai-state" / "ledger.json")
    status = load_json(root / "daily-status.json")
    if config.get("schema_version") != 1 or config.get("timezone") != "Australia/Perth":
        raise ValueError("Unexpected daily AI configuration")
    if ledger.get("schema_version") != 1 or not isinstance(ledger.get("days"), dict):
        raise ValueError("Invalid AI ledger")
    for key in ("reservation_per_attempt_usd", "max_daily_estimated_usd",
                "max_monthly_estimated_usd"):
        number = config.get(key)
        if (not isinstance(number, (int, float)) or isinstance(number, bool) or
                not math.isfinite(number) or number < 0):
            raise ValueError("Invalid AI budget configuration")
    today_key = today.isoformat()
    day = ledger["days"].get(today_key, {"attempts": []})
    if not isinstance(day, dict) or not isinstance(day.get("attempts"), list):
        raise ValueError("Invalid daily attempt history")
    attempts = day["attempts"]
    if not all(isinstance(a, dict) and a.get("status") in STATUS_VALUES
               for a in attempts):
        raise ValueError("Invalid attempt status")
    def charge(a: dict) -> float:
        spent = a.get("accounted_usd", 0)
        reserved = a.get("reserved_usd", 0)
        if not all(isinstance(n, (int, float)) and not isinstance(n, bool)
                   and math.isfinite(n) and n >= 0 for n in (spent, reserved)):
            raise ValueError("Invalid AI ledger budget value")
        return reserved if a.get("status") in ("reserved", "running", "interrupted") else spent
    month_total = 0.0
    for day_key, item in ledger["days"].items():
        if not isinstance(item, dict) or not isinstance(item.get("attempts"), list):
            raise ValueError("Invalid historical ledger entry")
        if day_key.startswith(today_key[:7]):
            month_total += sum(charge(a) for a in item["attempts"])
    daily_total = sum(charge(a) for a in attempts)
    published_date = status.get("date") if status.get("status") == "published" else None
    if published_date is not None:
        date.fromisoformat(published_date)
    paused = config.get("enabled") is not True
    reserved_budget = config["reservation_per_attempt_usd"]
    limit = config.get("max_attempts_per_day")
    if type(limit) is not int or limit < 1:
        raise ValueError("Invalid max daily attempts")
    limit_reached = sum(a.get("status") != "configuration-error" for a in attempts) >= limit
    budget_block = (daily_total + reserved_budget > config["max_daily_estimated_usd"] + 1e-9 or
                    month_total + reserved_budget > config["max_monthly_estimated_usd"] + 1e-9)
    return {
        "date_perth": today_key,
        "last_publication_date": published_date,
        "already_published_today": published_date == today_key,
        "configured_enabled": not paused,
        "attempt_count_today": len(attempts),
        "attempt_status_counts": {s: sum(a["status"] == s for a in attempts) for s in sorted(STATUS_VALUES)},
        "max_attempts_reached": limit_reached,
        "estimated_budget_block_if_paid_request_needed": budget_block,
        "estimated_daily_usage_usd": round(daily_total, 6),
        "estimated_monthly_usage_usd": round(month_total, 6),
        "would_be_unsafe_to_force_generation": True,
        "note": "Diagnostics only. Queue sufficiency, human review, external API and schedule startup not proven.",
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    args = parser.parse_args()
    try:
        print(json.dumps(inspect(args.root), sort_keys=True))
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise SystemExit("Daily AI readiness check failed (no changes): " + type(exc).__name__)
