"""Materialize an explicitly authorized reviewed FREE daily release into local files.

This never writes to the repository or deploys. A separate reviewed change
must copy the resulting three JSON files to main. No adult or private data.
"""
from __future__ import annotations
import argparse
from datetime import date, datetime, timezone
import hashlib
import json
from pathlib import Path

from free_only_draft import validated_rows
from question_growth import clean, free_inventory

FILES = ("ai-questions.json", "daily-questions.json", "daily-status.json")

def materialize(bundle: Path, output: Path, root: Path, expected_sha256: str,
                release_day: str, authorized: bool = False,
                published_at: str | None = None) -> dict:
    if not authorized:
        raise ValueError("Separate explicit release authorization is required")
    root = root.resolve()
    bundle = bundle.resolve(strict=True)
    output = output.resolve()
    if root == output or root in output.parents:
        raise ValueError("Release outputs must remain outside public repository")
    if output.exists() or output.is_symlink():
        raise FileExistsError("Release directory must not already exist")
    if (bundle.is_symlink() or not bundle.is_file()
            or bundle.stat().st_size > 500_000):
        raise ValueError("Invalid reviewed release bundle")
    raw = bundle.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if len(expected_sha256) != 64 or digest != expected_sha256:
        raise ValueError("Exact approved release digest mismatch")
    record = json.loads(raw)
    if (record.get("schema_version") != 1 or
            record.get("status") != "REVIEWED_FREE_RELEASE_CANDIDATE_NOT_PUBLISHED"
            or record.get("publication_authorized") is not False
            or record.get("requires_separate_release_authorization") is not True
            or record.get("new_general_count") != 5
            or not isinstance(record.get("publication_id"), str)
            or len(record["publication_id"]) != 24):
        raise ValueError("Untrusted review release bundle")
    try:
        stamp = date.fromisoformat(release_day)
        source = date.fromisoformat(record["source_day"])
    except (TypeError, ValueError):
        raise ValueError("Invalid release date") from None
    if stamp.isoformat() != release_day or stamp < source:
        raise ValueError("Release cannot predate approved source")
    if published_at is None:
        published_at = datetime.now(timezone.utc).isoformat()
    try:
        publication_time = datetime.fromisoformat(published_at.replace("Z", "+00:00"))
    except (AttributeError, ValueError):
        raise ValueError("Invalid publication timestamp") from None
    if publication_time.tzinfo is None:
        raise ValueError("Publication timestamp must have timezone offset")
    pending = record.get("general_daily_questions")
    status = record.get("general_daily_status")
    bank = record.get("public_ai_bank")
    if not all(isinstance(item, dict) for item in (pending, status, bank)):
        raise ValueError("Missing free release data")
    if (pending.get("schema_version") != 2 or status.get("schema_version") != 2
            or status.get("counts") != {"general": 5}
            or status.get("status") != "published"
            or pending.get("date") != record["source_day"]
            or status.get("date") != record["source_day"]
            or pending.get("publication_id") != record["publication_id"]
            or status.get("publication_id") != record["publication_id"]
            or any("adult" in str(key).lower() for document in (pending, status)
                   for key in document)):
        raise ValueError("Free-only release metadata mismatch")
    ids = status.get("general_ids")
    if (not isinstance(ids, list) or len(ids) != 5 or len(set(ids)) != 5 or
            ids != [hashlib.sha256((record["publication_id"] + ":" + str(i)).encode()).hexdigest()[:24]
                    for i in range(5)]):
        raise ValueError("Untrusted release question IDs")
    new = pending.get("general")
    if not isinstance(new, list) or len(new) != 5:
        raise ValueError("Expected five general questions")
    if bank.get("source") not in ("openai", "mixed-reviewed-general") or not isinstance(bank.get("questions"), list):
        raise ValueError("Invalid public bank")
    current = json.loads((root / "ai-questions.json").read_text(encoding="utf-8"))
    if current.get("source") not in ("openai", "mixed-reviewed-general") or not isinstance(current.get("questions"), list):
        raise ValueError("Invalid current published AI bank")
    if bank["source"] != current["source"]:
        raise ValueError("Candidate provenance differs from current main; regenerate review")
    if bank["questions"] != current["questions"] + new:
        raise ValueError("Candidate bank differs from current main; regenerate review")
    known = free_inventory(root)
    normalized = {clean(s) for s in known["existing_stems"] + known["existing_translated_stems"]}
    for lang in (0, 1):
        if len({clean(q[lang]) for q in new}) != 5:
            raise ValueError("Duplicate new questions")
    if any(clean(q[lang]) in normalized for q in new for lang in (0, 1)):
        raise ValueError("New questions already published")
    for q in new:
        if (not isinstance(q, list) or len(q) != 4 or
                not all(isinstance(x, str) and x.strip() for x in q[:2]) or
                not isinstance(q[2], list) or len(q[2]) != 4 or
                type(q[3]) is not int or q[3] not in range(4) or
                not all(isinstance(option, str) and option.count("|") == 1
                        for option in q[2])):
            raise ValueError("Invalid free question row")
    # Date represents when the questions actually became publicly available.
    today = {"schema_version": 2, "date": release_day,
             "publication_id": record["publication_id"], "general": new}
    info = {"schema_version": 2, "status": "published", "date": release_day,
            "publication_id": record["publication_id"], "published_at": published_at,
            "counts": {"general": 5}, "general_ids": ids}
    output.mkdir(parents=True)
    for filename, document in zip(FILES, (bank, today, info)):
        target = output / filename
        with target.open("x", encoding="utf-8") as f:
            json.dump(document, f, indent=2, ensure_ascii=False)
            f.write("\n")
    return {"status": "LOCAL_REVIEWED_FREE_FILES_READY_NOT_DEPLOYED",
            "files": list(FILES), "public_site_changed": False,
            "release_date": release_day, "source_sha256": digest}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parent)
    parser.add_argument("--expected-sha256", required=True)
    parser.add_argument("--release-day", required=True)
    parser.add_argument("--authorize-reviewed-release", action="store_true")
    args = parser.parse_args()
    print(json.dumps(materialize(args.bundle, args.output, args.root,
              args.expected_sha256, args.release_day,
              authorized=args.authorize_reviewed_release), sort_keys=True))
