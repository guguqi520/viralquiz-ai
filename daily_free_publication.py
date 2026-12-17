"""Materialize independently accepted Free questions and verify deployed bytes.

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
from public_free_routing import PUBLIC_CATEGORIES, ROUTING_POLICY, public_category

ARCHIVE_DIR = "free-daily-archive"
POLICY = "ai_independent_review_v1"


def encoded(value):
    return (json.dumps(value, ensure_ascii=False, sort_keys=True, indent=2) + "\n").encode("utf-8")


def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True,
                                    separators=(",", ":")).encode("utf-8")).hexdigest()


def archive_record(day: str, accepted: list, *, schema_version: int = 2) -> dict:
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day) or not 1 <= len(accepted) <= 50:
        raise ValueError("Between one and fifty accepted Free questions are required")
    if schema_version not in (1, 2, 3) or (schema_version in (1, 2) and len(accepted) != 50):
        raise ValueError("Unknown Free archive version")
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
        record = {"id": identifier, "question": row,
                  "explanation": candidate["explanation"],
                  "category": candidate["category"], "difficulty": candidate["difficulty"]}
        if schema_version in (2, 3):
            record["public_category"] = public_category(candidate["category"])
        records.append(record)
    records.sort(key=lambda row: row["id"])
    archive = {"schema_version": schema_version, "audience": "free", "date": day,
               "review_policy": POLICY, "accepted_count": len(records), "rows": records}
    if schema_version in (2, 3):
        archive["routing_policy"] = ROUTING_POLICY
    return archive


def archived_free_ids(root: Path) -> set[str]:
    """Read validated public source identities, never private question content."""
    from free_catalog_shards import archive_groups
    _, routes = archive_groups(root)
    return {r["source_id"] for r in routes.values()}


def materialize(root: Path, day: str, accepted: list) -> dict:
    path = root / ARCHIVE_DIR / (day + ".json")
    if path.is_symlink():
        raise ValueError("Archive must be a regular file")
    previous = json.loads(path.read_text()) if path.exists() else None
    version = previous.get("schema_version") if previous is not None else (2 if len(accepted) == 50 else 3)
    archive = archive_record(day, accepted, schema_version=version)
    from free_catalog_shards import validate_archive_extension
    if previous is not None:
        validate_archive_extension(previous, archive)
    bank = json.loads((root / "ai-questions.json").read_text())
    if bank.get("source") not in ("openai", "mixed-reviewed-general"):
        raise ValueError("Unknown existing public bank")
    legacy_path = root / ARCHIVE_DIR / "previously-reviewed.json"
    files = {}
    if not legacy_path.exists():
        files[str(legacy_path.relative_to(root))] = {
            "schema_version": 1, "audience": "free", "provenance": "existing_published_bank",
            "questions": bank["questions"]}
    if previous != archive:
        files[str(path.relative_to(root))] = archive
    existing = {digest(row) for row in bank["questions"]}
    appended = [r["question"] for r in archive["rows"] if digest(r["question"]) not in existing]
    combined = bank["questions"] + appended
    active_daily = json.loads((root / "daily-questions.json").read_text()).get("general", [])
    preserve_daily = len(archive["rows"]) < 5 or json.loads(
        (root / "daily-status.json").read_text()).get("date", "") >= day
    active = [row for row in active_daily if row in combined] if preserve_daily else []
    tail = combined[-2000:]
    missing = [row for row in active if row not in tail]
    if missing:
        # Reserve capacity for still-live daily rows; never duplicate them.
        for row in missing:
            # Replace the oldest non-daily row.
            index = next(i for i, other in enumerate(tail) if other not in active)
            tail[index] = row
    bank["questions"] = tail
    bank["source"] = "mixed-reviewed-general"
    bank["source_note"] = "Reviewed general puzzles, including independently checked OpenAI additions."
    from free_catalog_shards import archive_groups, fingerprint
    _, routes = archive_groups(root, additional=archive)
    # Keep source content in its original reviewed archive. The bounded
    # quick-play window carries aligned destinations instead of flattening all
    # new content into ai; old version-1 records retain their historic route.
    if any(route["routed"] for route in routes.values()):
        bank["routing_policy"] = ROUTING_POLICY
        bank["question_categories"] = [
            routes.get(fingerprint(row), {}).get("public_category", "ai") for row in bank["questions"]]
    files["ai-questions.json"] = bank
    old_status = json.loads((root / "daily-status.json").read_text())
    # Backlog recovery must not roll the live daily challenge back in time.
    if len(archive["rows"]) >= 5 and old_status.get("date", "") < day:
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
                  "automated_review": {"policy": POLICY, "free_added": len(archive["rows"]),
                                       "archive_sha256": digest(archive)}}
        files["daily-questions.json"] = daily
        files["daily-status.json"] = status
    elif old_status.get("schema_version") == 2 and old_status.get("date") == day:
        # Keep the existing live round, date, publication ID and timestamp.
        # Only its truthful bank count/current archive receipt can advance.
        old_status["bank_counts"] = {"general": len(bank["questions"])}
        if old_status.get("date") == day and old_status.get("automated_review", {}).get("policy") == POLICY:
            old_status["automated_review"].update(
                free_added=len(archive["rows"]), archive_sha256=digest(archive))
        files["daily-status.json"] = old_status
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
    return {"day": day, "ready": True, "accepted": len(archive["rows"]), "changed_files": changed}


def fetch(url: str):
    req = urllib.request.Request(url, headers={"Cache-Control": "no-cache",
        "Accept-Encoding": "identity", "User-Agent": "ViralQuiz-daily-publication/1"})
    with urllib.request.urlopen(req, timeout=30) as response:
        body = response.read(2_000_001)
    if len(body) > 2_000_000:
        raise ValueError("Public verification response exceeds bound")
    return body


def verify_deployment(root: Path, day: str, accepted: list, fetcher=fetch) -> dict:
    local = root / ARCHIVE_DIR / (day + ".json")
    if local.is_symlink() or not local.is_file():
        raise ValueError("Local immutable Free archive does not match acceptance")
    actual = json.loads(local.read_text())
    expected = archive_record(day, accepted, schema_version=actual.get("schema_version"))
    if actual != expected:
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
    desired = {digest(row["question"]): row for row in expected["rows"]}
    found = set()
    destinations = {row.get("public_category", "ai") for row in expected["rows"]}
    if not destinations.issubset(PUBLIC_CATEGORIES):
        raise ValueError("Invalid Free destination")
    for category in sorted(destinations):
        shards = manifest.get("categories", {}).get(category, {}).get("shards", [])
        for shard in shards:
            name = shard.get("name", "")
            if not re.fullmatch(re.escape(category) + r"-\d{4}\.json", name):
                raise ValueError("Invalid Free shard reference")
            body = fetcher("https://playviralquiz.com/free-catalog/" + name)
            if hashlib.sha256(body).hexdigest() != shard.get("sha256"):
                raise ValueError("Live Free shard digest mismatch")
            value = json.loads(body)
            if (value.get("schema_version") != 1 or value.get("audience") != "free"
                    or value.get("category") != category or not isinstance(value.get("rows"), list)
                    or len(value["rows"]) != shard.get("count")):
                raise ValueError("Invalid Free shard shape")
            for row in value["rows"]:
                code = digest(row.get("question"))
                source = desired.get(code)
                if source is None or source.get("public_category", "ai") != category:
                    continue
                if row.get("free_only") is not True:
                    raise ValueError("Non-free row cannot prove Free publication")
                if expected["schema_version"] in (2, 3) and (
                        row.get("source_id") != source["id"] or row.get("content_category") != source["category"]
                        or row.get("routing_policy") != ROUTING_POLICY):
                    raise ValueError("Deployed Free source identity or route mismatch")
                found.add(code)
    if len(desired) != len(accepted) or found != set(desired):
        raise ValueError("Not all accepted Free questions are deployed" if len(accepted) != 50 else
                         "Not all fifty accepted Free questions are deployed")
    return {"day": day, "verified_free_questions": len(accepted), "commit": commit}
