"""Materialize independently accepted Free questions and verify deployed bytes.

Premium content never enters this adapter. Daily archives preserve the entire
Free bank while the legacy quick-play file stays a bounded recent window.
"""
from __future__ import annotations

from datetime import datetime, timezone
import hashlib
from collections import Counter
import json
from pathlib import Path
import re
import tempfile
import urllib.request

from daily_question_quality import QualityError, validate_candidate
from general_daily_publication import validate_general_publication
from public_free_routing import PUBLIC_CATEGORIES, ROUTING_POLICY, public_category

ARCHIVE_DIR = "free-daily-archive"
POLICY = "ai_independent_review_v1"


# The 2026-12-16 accepted Free batch was re-solved/editorially checked after
# the publisher incident. Immutable review snapshots with ambiguous answers or
# mistranslated choices stay private and unmarked, rather than being rewritten.
# Hashes, not unpublished question text or review bodies, identify these holds.
REVIEW_HOLDS_20261216 = {
    "0c05f4db8eef91a617d118e7e284a36879675fff0311672276a35732fb3e0747": "literal_word_translation",
    "e683065e81aaab05275cf503c7ed1e4c54943574290f4ff6c78d17d6ba292a41": "contradictory_grid_rule",
    "43f2b79ef2689c3a767055a4205e34cf7707d66c1f25af22e42d3e631436d50d": "unbounded_integer_domain",
    "a2ea20808a81151c6aba4b1fb88f923c8560db5a269ee7e18efb803b3f61b837": "literal_word_translation",
    "842e74a3012e2ccc0ee95eb67ec8cd9698b4c1bde196b6b86fc434891b83a344": "numeric_translation",
    "ef1ae79dd529b50c39e142338ba82cf97b5b0fe7fd6ecfc21f827d7ad6e74867": "nonunique_score_solution",
    "d1ebb07495b583e194f486531c4587a4a5f4d5ae632f213f147588bd93873f00": "numeric_translation",
    "548c63953d98bd60a8122b70bd4d842c5747ec0ad21e34fc48e8e2d7186741f5": "multiple_valid_options",
    "de138edaecd93eff23a717c60ba5319251ea6b129d00a12e9b7f548044ed477b": "literal_word_translation",
    "989fd7db44175c39d9cf434d3f7be719b28f57bf8eb494218ee57eb56cc4c8e5": "incorrect_word_meaning",
    "8e03a8f3616c361516a112fc280fd3efb1da6fee5f83b7a25cf30b5bc8867e9d": "literal_word_translation",
    "7a2172256783311b293a5465861301b093fc5705118b0c41cb17b32dc4bd8b45": "symbol_translation",
    "ae688bc7024686a1feeb532ea7c909650c9e9ecd41830021c6434925d8d4c620": "symbol_translation",
    "5c4592171b5e85e0d723c0ea2bada7e50c842fa4812183d42b0c961003d00420": "question_option_mismatch",
    "59c6243c687c899d4d95728f8cc5e9bbe0404d0cf11017b40dd457d49b0bb291": "ambiguous_sign",
    "a347922a820eb04391696f033edc38a4c77cee3e4b5ecefd03d50346ffb9616a": "literal_word_translation",
}


def partition_free(day: str, accepted: list) -> tuple[list, dict]:
    """Retain exact reviewed snapshots; quarantine only unpublished invalid rows.

    A previously published row must never be silently removed from an archive.
    A genuine duplicate or malformed acceptance identity is an integrity error.
    """
    eligible, held, seen = [], Counter(), set()
    for item in accepted:
        if not isinstance(item, dict) or not isinstance(item.get("id"), str):
            raise ValueError("Missing private acceptance record")
        candidate = item.get("question")
        if not isinstance(candidate, dict) or candidate.get("id") != item["id"] or item["id"] in seen:
            raise ValueError("Free acceptance identifiers do not match")
        if candidate.get("tier") != "free":
            raise ValueError("Non-free acceptance in Free publication")
        seen.add(item["id"])
        reason = REVIEW_HOLDS_20261216.get(digest(candidate)) if day == "2026-12-16" else None
        if not reason:
            try:
                validate_candidate(candidate, "free")
            except QualityError as error:
                reason = error.code
        if reason:
            if item.get("published_at"):
                raise ValueError("Existing published Free content requires manual review")
            held[reason] += 1
        else:
            eligible.append(item)
    return eligible, dict(sorted(held.items()))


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
    from free_editorial import corrections
    fixes = corrections(root)
    desired, revised_notes = {}, {}
    for original in expected["rows"]:
        key = digest(original["question"])
        fix = fixes.get(key)
        if fix:
            if fix["id"] != original["id"]:
                raise ValueError("Free correction source mismatch")
            key = digest(fix["question"])
            revised_notes[key] = dict(zip(("en", "zh-CN"), fix["explanation"]))
        desired[key] = original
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
                if code in revised_notes and row.get("explanation") != revised_notes[code]:
                    raise ValueError("Deployed Free correction explanation mismatch")
                found.add(code)
    if len(desired) != len(accepted) or found != set(desired):
        raise ValueError("Not all accepted Free questions are deployed" if len(accepted) != 50 else
                         "Not all fifty accepted Free questions are deployed")
    return {"day": day, "verified_free_questions": len(accepted), "commit": commit}

