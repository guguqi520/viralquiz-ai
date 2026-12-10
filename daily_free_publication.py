"""Materialize only the fifty accepted Free questions and verify deployed bytes.

Premium content never enters this adapter. Daily archives preserve the entire
Free bank while the legacy quick-play file stays a bounded recent window.
"""
from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import tempfile
import urllib.request

from daily_question_quality import validate_candidate
from general_daily_publication import validate_general_publication

ARCHIVE_DIR = "free-daily-archive"
POLICY = "ai_independent_review_v1"


def encoded(value):
    return (json.dumps(value, ensure_ascii=False, sort_keys=True, indent=2) + "\n").encode("utf-8")


def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True,
                                    separators=(",", ":")).encode("utf-8")).hexdigest()


def archive_record(day: str, accepted: list) -> dict:
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day) or len(accepted) != 50:
        raise ValueError("Exactly fifty accepted Free questions are required")
    records = []
    seen = set()
    for item in accepted:
        if not isinstance(item, dict) or not isinstance(item.get("id"), str):
            raise ValueError("Missing private acceptance record")
        candidate = validate_candidate(item.get("question"), "free")
        identifier = item["id"]
        if candidate["id"] != identifier or identifier in seen:
            raise ValueError("Free acceptance identifiers do not match")
        seen.add(identifier)
        row = candidate["question"] + [
            ["|".join(pair) for pair in candidate["options"]], candidate["correct"]]
        records.append({"id": identifier, "question": row,
                        "explanation": candidate["explanation"],
                        "category": candidate["category"], "difficulty": candidate["difficulty"]})
    records.sort(key=lambda row: row["id"])
    return {"schema_version": 1, "audience": "free", "date": day,
            "review_policy": POLICY, "accepted_count": 50, "rows": records}


def materialize(root: Path, day: str, accepted: list) -> dict:
    archive = archive_record(day, accepted)
    path = root / ARCHIVE_DIR / (day + ".json")
    if path.is_symlink():
        raise ValueError("Archive must be a regular file")
    if path.exists() and json.loads(path.read_text()) != archive:
        raise ValueError("An accepted daily archive is immutable")
    bank = json.loads((root / "ai-questions.json").read_text())
    if bank.get("source") not in ("openai", "mixed-reviewed-general"):
        raise ValueError("Unknown existing public bank")
    legacy_path = root / ARCHIVE_DIR / "previously-reviewed.json"
    files = {}
    if not legacy_path.exists():
        files[str(legacy_path.relative_to(root))] = {
            "schema_version": 1, "audience": "free", "provenance": "existing_published_bank",
            "questions": bank["questions"]}
    if not path.exists():
        files[str(path.relative_to(root))] = archive
    existing = {digest(row) for row in bank["questions"]}
    appended = [r["question"] for r in archive["rows"] if digest(r["question"]) not in existing]
    bank["questions"] = (bank["questions"] + appended)[-2000:]
    bank["source"] = "mixed-reviewed-general"
    bank["source_note"] = "Reviewed general puzzles, including independently checked OpenAI additions."
    files["ai-questions.json"] = bank
    old_status = json.loads((root / "daily-status.json").read_text())
    # Backlog recovery must not roll the live daily challenge back in time.
    if old_status.get("date", "") <= day:
        chosen = []
        categories = set()
        for row in archive["rows"]:
            if row["category"] not in categories:
                chosen.append(row)
                categories.add(row["category"])
            if len(chosen) == 5:
                break
        chosen.extend(row for row in archive["rows"] if row not in chosen)
        chosen = chosen[:5]
        publication_id = digest([POLICY, day, [r["id"] for r in chosen]])[:24]
        daily = {"schema_version": 2, "date": day, "publication_id": publication_id,
                 "general": [r["question"] for r in chosen],
                 "general_explanations": [r["explanation"] for r in chosen],
                 "review_policy": POLICY}
        previous_timestamp = old_status.get("published_at") if old_status.get("publication_id") == publication_id else None
        status = {"schema_version": 2, "status": "published", "date": day,
                  "published_at": previous_timestamp or datetime.now(timezone.utc).isoformat(),
                  "publication_id": publication_id, "counts": {"general": 5},
                  "bank_counts": {"general": len(bank["questions"])},
                  "general_ids": [hashlib.sha256(f"{publication_id}:{i}".encode()).hexdigest()[:24]
                                  for i in range(5)],
                  "content_sha256": digest(daily),
                  "automated_review": {"policy": POLICY, "free_added": 50,
                                       "archive_sha256": digest(archive)}}
        files["daily-questions.json"] = daily
        files["daily-status.json"] = status
    # Read-only validation of the full proposed daily round before writing.
    with tempfile.TemporaryDirectory(prefix="vq-daily-free-") as temp:
        staging = Path(temp)
        for name in ("ai-questions.json", "daily-questions.json", "daily-status.json"):
            value = files.get(name, json.loads((root / name).read_text()))
            (staging / name).write_bytes(encoded(value))
        validate_general_publication(staging, json.loads((staging / "daily-status.json").read_text()))
    changed = []
    for name, value in files.items():
        target = root / name
        if target.is_symlink():
            raise ValueError("Public target must be a regular file")
        body = encoded(value)
        if target.exists() and target.read_bytes() == body:
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(body)
        changed.append(name)
    return {"day": day, "ready": True, "accepted": 50, "changed_files": changed}


def fetch(url: str):
    req = urllib.request.Request(url, headers={"Cache-Control": "no-cache",
        "Accept-Encoding": "identity", "User-Agent": "ViralQuiz-daily-publication/1"})
    with urllib.request.urlopen(req, timeout=30) as response:
        body = response.read(2_000_001)
    if len(body) > 2_000_000:
        raise ValueError("Public verification response exceeds bound")
    return body


def verify_deployment(root: Path, day: str, accepted: list, fetcher=fetch) -> dict:
    expected = archive_record(day, accepted)
    local = root / ARCHIVE_DIR / (day + ".json")
    if not local.is_file() or json.loads(local.read_text()) != expected:
        raise ValueError("Local immutable Free archive does not match acceptance")
    deployment = json.loads(fetcher("https://playviralquiz.com/deployment.json"))
    commit = deployment.get("commit", "")
    if not isinstance(commit, str) or not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise ValueError("Invalid deployed revision")
    manifest_bytes = fetcher("https://playviralquiz.com/free-catalog/manifest.json")
    pointer = deployment.get("files", {}).get("free-catalog/manifest.json", {})
    if hashlib.sha256(manifest_bytes).hexdigest() != pointer.get("sha256"):
        raise ValueError("Live catalog differs from deployed revision")
    manifest = json.loads(manifest_bytes)
    desired = {digest(row["question"]) for row in expected["rows"]}
    found = set()
    shards = manifest.get("categories", {}).get("ai", {}).get("shards", [])
    for shard in shards:
        name = shard.get("name", "")
        if not re.fullmatch(r"ai-\d{4}\.json", name):
            raise ValueError("Invalid Free shard reference")
        body = fetcher("https://playviralquiz.com/free-catalog/" + name)
        if hashlib.sha256(body).hexdigest() != shard.get("sha256"):
            raise ValueError("Live Free shard digest mismatch")
        for row in json.loads(body).get("rows", []):
            code = digest(row.get("question"))
            if code in desired:
                found.add(code)
        if found == desired:
            break
    if len(desired) != 50 or found != desired:
        raise ValueError("Not all fifty accepted Free questions are deployed")
    return {"day": day, "verified_free_questions": 50, "commit": commit}
