"""Convert an isolated FREE AI draft into a review-only CSV artifact.

No approval, publication, paid request, Supabase, Stripe or private content.
Output is generated outside the public repository by the workflow.
"""
from __future__ import annotations

import argparse
import csv
from datetime import date
import hashlib
import json
from pathlib import Path

from free_editorial_packet import FIELDS
from free_only_draft import validated_rows
from question_growth import free_inventory, clean

MAX_INPUT_BYTES = 100_000


def convert(source: Path, destination: Path, root: Path) -> dict:
    root = root.resolve()
    source = source.resolve(strict=True)
    destination = destination.resolve()
    if not source.is_file() or source.stat().st_size > MAX_INPUT_BYTES:
        raise ValueError("Invalid free draft")
    if root == destination or root in destination.parents:
        raise ValueError("Review worksheet cannot be written into public repository")
    if destination.exists() or destination.is_symlink():
        raise FileExistsError("Review worksheet already exists")
    raw = source.read_bytes()
    payload = json.loads(raw)
    day = payload.get("date")
    if (payload.get("schema_version") != 1
            or payload.get("audience") != "free"
            or payload.get("status") != "AI_GENERATED_REQUIRES_HUMAN_EDITORIAL_REVIEW"
            or payload.get("publication_authorized") is not False
            or not isinstance(day, str)
            or date.fromisoformat(day).isoformat() != day
            or source.name not in ("free-daily-ai-" + day + ".json",
                                      "free-fifty-" + day + ".json")):
        raise ValueError("Not an unpublished free-only AI draft")
    inventory = free_inventory(root)
    known = {clean(q) for q in
             inventory["existing_stems"] + inventory["existing_translated_stems"]}
    candidates = payload.get("questions")
    is_fifty = source.name.startswith("free-fifty-")
    maximum = 50 if is_fifty else 5
    if (not isinstance(candidates, list) or
            not (1 <= len(candidates) <= maximum if is_fifty
                 else len(candidates) == 5)):
        raise ValueError("Wrong count for unpublished free AI draft")
    if not is_fifty:
        # Preserve the five-row historical release contract: it checks
        # duplicates against the published catalog and within the batch.
        questions = validated_rows(candidates, known)
    else:
        questions = []
        for item in candidates:
            accepted = validated_rows([item], known, expected_count=1)
            questions.extend(accepted)
            for row in accepted:
                known.update(clean(text) for text in row["question"])
    digest = hashlib.sha256(raw).hexdigest()
    rows = []
    for position, item in enumerate(questions, 1):
        q_en, q_zh = item["question"]
        row = {field: "" for field in FIELDS}
        row.update({
            "candidate_id": hashlib.sha256(
                (digest + ":" + str(position)).encode()).hexdigest()[:16],
            "source_batch": source.name,
            "position": position,
            "category": item["category"],
            "difficulty": item["difficulty"],
            "question_en": q_en, "question_zh": q_zh,
            "suggested_correct_option": "ABCD"[item["correct"]],
            "explanation_en": item["explanation"][0],
            "explanation_zh": item["explanation"][1],
            "fact_check": "PENDING",
            "translation_check": "PENDING",
            "play_value_check": "PENDING",
            "editor_decision": "PENDING",
        })
        for label, pair in zip("abcd", item["options"]):
            row["option_" + label + "_en"] = pair[0]
            row["option_" + label + "_zh"] = pair[1]
        rows.append(row)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with destination.open("x", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(rows)
    return {
        "status": "FREE_EDITORIAL_REVIEW_PENDING_NOT_PUBLISHED",
        "candidate_count": len(rows),
        "pending_review": len(rows),
        "source_sha256": digest,
        "publication_authorized": False,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parent)
    args = parser.parse_args()
    print(json.dumps(convert(args.input, args.output, args.root), sort_keys=True))
