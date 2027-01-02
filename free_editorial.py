"""Publish narrowly scoped bilingual errata without changing accepted snapshots.

The dated Free archives and the publisher's rolling source bank remain byte-for-byte
replayable. The same reviewed projection feeds Pages, Android and the live proof.
"""
from __future__ import annotations

import json
from pathlib import Path
import re

from daily_free_publication import digest, encoded
from daily_question_quality import normalize

FIXES = "free-editorial-fixes.json"


def _text(value, limit):
    return (isinstance(value, str) and value.strip() and len(value) <= limit
            and not any(c in value for c in ("\n", "\r", "\x00", "<", ">", "|", "\ufffd")))


def _validate(entry, original):
    q, notes = entry["question"], entry["explanation"]
    if (not isinstance(q, list) or len(q) != 4 or not all(_text(t, 350) for t in q[:2])
            or not isinstance(q[2], list) or len(q[2]) != 4
            or type(q[3]) is not int or q[3] not in range(4) or q[3] != original[3]
            or not isinstance(notes, list) or len(notes) != 2
            or not all(_text(t, 2000) for t in notes)
            or q[0].strip() == q[1].strip() or notes[0].strip() == notes[1].strip()):
        raise ValueError("Invalid bilingual Free correction or changed answer index")
    options = [v.split("|") if isinstance(v, str) else [] for v in q[2]]
    if any(len(pair) != 2 or not all(_text(v, 350) for v in pair)
           or len("|".join(pair)) > 350 for pair in options):
        raise ValueError("Incomplete bilingual Free correction")
    for lang in (0, 1):
        labels = {normalize(pair[lang]) for pair in options}
        if "" in labels or len(labels) != 4:
            raise ValueError("Duplicate or empty Free correction option")


def corrections(root: Path) -> dict:
    """Bind each replacement to one original source ID AND exact bilingual row."""
    path = root / FIXES
    if path.is_symlink():
        raise ValueError("Untrusted Free corrections")
    if not path.exists():
        return {}
    if not path.is_file() or path.stat().st_size > 5_000_000:
        raise ValueError("Untrusted Free corrections")
    entries = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(entries, list):
        raise ValueError("Free corrections must be an array")
    if not entries:
        return {}
    from free_catalog_shards import archive_groups, fingerprint
    _, routes = archive_groups(root)
    by_id = {}
    for file in sorted((root / "free-daily-archive").glob("????-??-??.json")):
        for row in json.loads(file.read_text(encoding="utf-8"))["rows"]:
            if row["id"] in by_id:
                raise ValueError("Ambiguous archived Free source ID")
            by_id[row["id"]] = row["question"]
    # Use only the already verified, content-bound supplement. Its
    # approved source and category must remain intact under every erratum.
    from free_catalog_shards import reviewed_expansion
    for entry in reviewed_expansion(root).values():
        if entry["id"] in by_id:
            raise ValueError("Ambiguous reviewed Free source ID")
        by_id[entry["id"]] = entry["question"]
    # The pre-daily catalogue has no source IDs. Bind amendments to that
    # exact archived content, keeping its historic destination and answer key.
    legacy = root / "free-daily-archive" / "previously-reviewed.json"
    if legacy.is_file():
        for question in json.loads(legacy.read_text(encoding="utf-8"))["questions"]:
            source_id = "fq-legacy-" + fingerprint(question)[:32]
            if source_id in by_id:
                raise ValueError("Ambiguous legacy Free source ID")
            by_id[source_id] = question
    result, outputs = {}, set()
    for item in entries:
        if (not isinstance(item, dict) or set(item) != {"id", "source_sha256", "question", "explanation"}
                or not isinstance(item["id"], str) or item["id"] not in by_id
                or not isinstance(item["source_sha256"], str)
                or not re.fullmatch("[a-f0-9]{64}", item["source_sha256"])):
            raise ValueError("Unknown or invalid archived Free correction")
        old = by_id[item["id"]]
        key = digest(old)
        if key != item["source_sha256"] or key in result:
            raise ValueError("Stale or duplicate archived Free correction")
        _validate(item, old)
        new_code = fingerprint(item["question"])
        if new_code in outputs or (new_code in routes and routes[new_code]["source_id"] != item["id"]):
            raise ValueError("Correction duplicates another Free question")
        outputs.add(new_code)
        result[key] = item
    return result


def public_copies(root: Path) -> dict[str, bytes]:
    """Return changed public JSON only. Preserve daily session IDs and archive proof."""
    fixes = corrections(root)
    if not fixes:
        return {}
    output = {}
    bank = json.loads((root / "ai-questions.json").read_text(encoding="utf-8"))
    for i, raw in enumerate(bank["questions"]):
        fix = fixes.get(digest(raw))
        if fix:
            bank["questions"][i] = fix["question"]
    output["ai-questions.json"] = encoded(bank)
    if not (root / "daily-questions.json").is_file():
        return output
    daily = json.loads((root / "daily-questions.json").read_text(encoding="utf-8"))
    status = json.loads((root / "daily-status.json").read_text(encoding="utf-8"))
    if status.get("status") != "published" or "automated_review" not in status:
        return output
    changed = False
    for i, raw in enumerate(daily["general"]):
        fix = fixes.get(digest(raw))
        if fix:
            daily["general"][i] = fix["question"]
            daily["general_explanations"][i] = fix["explanation"]
            changed = True
    if changed:
        # Bind the unchanged archive receipt before projecting the daily five.
        day = status.get("date")
        if not isinstance(day, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
            raise ValueError("Invalid Free daily date")
        source = root / "free-daily-archive" / (day + ".json")
        if (not source.is_file() or source.is_symlink() or
                digest(json.loads(source.read_text(encoding="utf-8"))) !=
                status["automated_review"].get("archive_sha256")):
            raise ValueError("Free daily correction archive receipt mismatch")
        status["content_sha256"] = digest(daily)
        output["daily-status.json"] = encoded(status)
        output["daily-questions.json"] = encoded(daily)
    return output
