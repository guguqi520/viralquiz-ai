"""Read-only 10-minute ViralQuiz public deployment health check.

Checks public HTTPS assets against the LIVE published manifest.
Does not inspect GitHub HEAD, private Premium content, databases, or keys.
"""
from __future__ import annotations
import hashlib
import json
import os
import re
import time
from datetime import date, datetime
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from zoneinfo import ZoneInfo

BASE = "https://playviralquiz.com/"
FILES = ("index.html", "questions.js", "ai-questions.json",
         "daily-status.json", "daily-questions.json",
         "premium-test.js")
PRIVATE_18_ASSETS = ("adult.js", "adult-bank.js", "adult-art.js",
                     "adult.css", "adult-questions.json", "adult-sources.json")
LIMIT = 12_000_000

def probe_private_assets(opener=urlopen) -> int:
    """HEAD-only check that old public adult content cannot be fetched.

    No body is ever downloaded. Redirects to public content are failures.
    Only confirmed HTTP 404 or 410 responses are accepted.
    """
    for name in PRIVATE_18_ASSETS:
        url = urljoin(BASE, name) + "?retired_check=" + str(int(time.time()))
        req = Request(url, method="HEAD", headers={
            "User-Agent": "ViralQuiz-private-asset-retirement/1.0",
            "Cache-Control": "no-cache",
        })
        try:
            with opener(req, timeout=9) as response:
                raise ValueError("Retired adult asset is still accessible: " + name +
                                 " (HTTP " + str(response.status) + ")")
        except HTTPError as exc:
            if exc.code not in (404, 410):
                raise ValueError("Private asset retirement not verified: " +
                                 name + " (HTTP " + str(exc.code) + ")") from None
    return len(PRIVATE_18_ASSETS)


def download(name: str) -> bytes:
    if name != "deployment.json" and name not in FILES:
        raise ValueError("Unexpected public asset")
    url = urljoin(BASE, name) + "?health=" + str(int(time.time()))
    parts = urlsplit(url)
    if parts.scheme != "https" or parts.hostname != "playviralquiz.com":
        raise ValueError("Unsafe site URL")
    request = Request(url, headers={
        "User-Agent": "ViralQuiz-readonly-watchdog/1.0",
        "Cache-Control": "no-cache",
        "Accept-Encoding": "identity",
    })
    with urlopen(request, timeout=12) as resp:
        result = resp.read(LIMIT + 1)
    if len(result) > LIMIT:
        raise ValueError("Public asset exceeds size limit")
    return result

def daily_workflow_health(runs: list[dict], today: date, hour: int) -> dict:
    """Inspect GitHub's completed schedule attempts; never start a paid job."""
    attempts = []
    for run in runs:
        if (not isinstance(run, dict) or
                run.get("name") != "Publish daily AI questions" or
                run.get("event") != "schedule"):
            continue
        stamp = run.get("created_at")
        if not isinstance(stamp, str):
            continue
        try:
            # GitHub timestamps are UTC; convert before matching Perth day.
            created = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
            local = created.astimezone(ZoneInfo("Australia/Perth"))
        except ValueError:
            continue
        if local.date() == today:
            attempts.append(run)
    results = [run.get("conclusion") for run in attempts]
    return {
        "scheduled_runs_today": len(attempts),
        "startup_failures_today": results.count("startup_failure"),
        "scheduled_success_today": "success" in results,
        "no_success_after_recovery": hour >= 11 and "success" not in results,
    }


def read_daily_schedule_runs(token: str) -> list[dict]:
    """Read GitHub metadata only. The ephemeral token is never logged."""
    from urllib.request import Request, urlopen
    # Scope the list to this workflow: frequent watchdog runs must not
    # displace the daily generator's schedule history from the result page.
    url = "https://api.github.com/repos/guguqi520/viralquiz-ai/actions/workflows/daily-ai.yml/runs?event=schedule&per_page=50"
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "ViralQuiz-readonly-workflow-watchdog/1.0",
    }
    if token:
        headers["Authorization"] = "Bearer " + token
    with urlopen(Request(url, headers=headers), timeout=12) as response:
        payload = json.loads(response.read(2_000_001))
    if not isinstance(payload, dict) or not isinstance(payload.get("workflow_runs"), list):
        raise ValueError("Invalid GitHub scheduled run response")
    return payload["workflow_runs"]


def audit(fetch=download, today: date | None = None, local_hour: int | None = None) -> dict:
    manifest = json.loads(fetch("deployment.json"))
    if not isinstance(manifest, dict) or not re.fullmatch(
            r"[a-f0-9]{40}", str(manifest.get("commit", ""))):
        raise ValueError("Invalid published deployment manifest")
    files = manifest.get("files")
    if isinstance(files, dict) and any(name in files for name in PRIVATE_18_ASSETS):
        raise ValueError("Retired adult files are still in published deployment manifest")
    if not isinstance(files, dict) or any(name not in files for name in FILES):
        raise ValueError("Missing required public files in deployment manifest")
    contents = {}
    for name in FILES:
        raw = fetch(name)
        sha = files[name].get("sha256") if isinstance(files[name], dict) else None
        if not isinstance(sha, str) or hashlib.sha256(raw).hexdigest() != sha:
            raise ValueError("Live file hash does not match manifest: " + name)
        contents[name] = raw
    status = json.loads(contents["daily-status.json"])
    daily = json.loads(contents["daily-questions.json"])
    if not isinstance(status, dict) or not isinstance(daily, dict):
        raise ValueError("Invalid daily publication data")
    if (status.get("schema_version") != 1 or daily.get("schema_version") != 1
            or status.get("publication_id") != daily.get("publication_id")
            or status.get("date") != daily.get("date")):
        raise ValueError("Mixed or invalid daily publication")
    if status.get("status") == "published":
        counts = status.get("counts")
        if not isinstance(counts, dict) or any(
            not isinstance(daily.get(key), list)
            or len(daily[key]) != counts.get(group)
            for group, key in (("general", "general"), ("adult", "adult_ids"))
        ) or daily["adult_ids"] != status.get("adult_ids") or (
            len(set(daily["adult_ids"])) != len(daily["adult_ids"])
        ):
            raise ValueError("Published daily batch has mismatched question counts")
        # A consistent manifest alone cannot prove that the day's questions
        # actually exist in the public banks. Check those relationships too.
        ai = json.loads(contents["ai-questions.json"])
        ai_rows = ai.get("questions") if isinstance(ai, dict) else None
        if not isinstance(ai_rows, list):
            raise ValueError("Invalid public general bank")
        counts_record = status.get("bank_counts")
        if not isinstance(counts_record, dict) or counts_record.get("general") != len(ai_rows):
            raise ValueError("Public general bank counts do not match daily status")
        general_keys = [json.dumps(row, ensure_ascii=False, sort_keys=True)
                        for row in daily["general"]]
        if len(set(general_keys)) != len(general_keys):
            raise ValueError("Duplicate daily general questions")
        if any(row not in ai_rows for row in daily["general"]):
            raise ValueError("Daily general questions missing from public bank")
        # Adult IDs remain in historical metadata only; the 18+ bank is now
        # private and must NEVER be downloaded by the public watchdog.
    try:
        published = datetime.strptime(status["date"], "%Y-%m-%d").date()
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError("Invalid daily date") from exc
    perth_now = datetime.now(ZoneInfo("Australia/Perth"))
    local_today = today or perth_now.date()
    hour = local_hour if local_hour is not None else perth_now.hour
    if published > local_today:
        raise ValueError("Public daily batch has a future Perth date")
    # Publication may legitimately be delayed or stopped by its independent
    # content-quality/budget gate. An old batch is WARN only, never falsified.
    age = (local_today - published).days
    return {
        "deployment_commit": manifest["commit"],
        "verified_file_count": len(FILES),
        "daily_date": str(published),
        "daily_age_days": age,
        "daily_status": status.get("status"),
        "stale_daily_warning": age >= 2 or (age >= 1 and hour >= 11),
        "recovery_window_passed": age >= 1 and hour >= 11,
    }

if __name__ == "__main__":
    for attempt in range(2):
        try:
            result = audit()
            retired_count = probe_private_assets()
            result["retired_adult_urls_verified_unavailable"] = retired_count
            print(json.dumps(result, sort_keys=True))
            try:
                now_perth = datetime.now(ZoneInfo("Australia/Perth"))
                schedule = daily_workflow_health(
                    read_daily_schedule_runs(os.environ.get("GH_TOKEN", "")),
                    now_perth.date(), now_perth.hour,
                )
                print("Daily workflow schedule health: " +
                      json.dumps(schedule, sort_keys=True))
                if schedule["startup_failures_today"]:
                    print("::warning title=Daily AI scheduler startup failure::"
                          "GitHub scheduled AI publishing had a startup_failure;"
                          " no assumption of paid generation or publication.")
                if schedule["no_success_after_recovery"]:
                    print("::warning title=Daily AI schedule needs review::"
                          "No successful scheduled daily AI run after 11 AM Perth."
                          " Inspect Actions and the AI ledger; do not force paid retries.")
            except Exception as exc:
                # A GitHub API outage must not make a healthy public site fail.
                print("::warning title=Schedule status unavailable::"
                      "Read-only GitHub schedule inspection was unavailable ("
                      + type(exc).__name__ + ").")

            if result["stale_daily_warning"]:
                print("::warning title=ViralQuiz daily batch outdated::"
                      "Published daily batch is dated " + result["daily_date"] +
                      "; inspect the daily AI workflow and budget/quality ledger."
                      " No paid generation was requested.")
            summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
            if summary_path:
                with open(summary_path, "a", encoding="utf-8") as summary:
                    summary.write(
                        "### ViralQuiz public watchdog\\n"
                        + "- Deployed commit: `" + result["deployment_commit"] + "`\\n"
                        + "- Public files verified: " + str(result["verified_file_count"]) + "\\n"
                        + "- Daily question date: " + result["daily_date"] + "\\n"
                        + "- Daily batch outdated: " + str(result["stale_daily_warning"]) + "\\n"
                    )
            if attempt:
                print("Recovered after transient public network failure.")
            break
        except Exception as exc:
            if attempt:
                raise SystemExit("Public read-only watchdog FAILED: " + str(exc))
            print("Read-only site check retrying after transient error: " +
                  type(exc).__name__)
            time.sleep(8)
