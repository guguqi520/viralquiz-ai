"""Prepare a FREE-only daily release bundle from five explicitly reviewed AI drafts.

Fail-closed: never approves questions. No API, network, Stripe, private content
or public repository mutation. Output is a reviewable bundle outside the repo.
"""
from __future__ import annotations

import argparse
import csv
from datetime import date, datetime, timezone
import hashlib
import json
from pathlib import Path

from free_ai_draft_review_export import convert
from free_editorial_packet import FIELDS
from free_only_draft import validated_rows
from question_growth import clean, free_inventory

MAX_BYTES = 100_000
CHECKS = ("fact_check", "translation_check", "play_value_check")


def release_bundle(draft: Path, review: Path, destination: Path, root: Path) -> dict:
    root = root.resolve()
    draft, review, destination = draft.resolve(strict=True), review.resolve(strict=True), destination.resolve()
    if root == destination or root in destination.parents:
        raise ValueError("Release candidate must stay outside public repository")
    if destination.exists() or destination.is_symlink():
        raise FileExistsError("Release candidate destination already exists")
    if any(not p.is_file() or p.stat().st_size > MAX_BYTES or p.is_symlink()
           for p in (draft, review)):
        raise ValueError("Invalid or oversized draft or review")
    payload = json.loads(draft.read_bytes())
    day = payload.get("date")
    if (payload.get("schema_version") != 1 or payload.get("audience") != "free"
            or payload.get("status") != "AI_GENERATED_REQUIRES_HUMAN_EDITORIAL_REVIEW"
            or payload.get("publication_authorized") is not False
            or not isinstance(day, str) or date.fromisoformat(day).isoformat() != day
            or draft.name != "free-daily-ai-" + day + ".json"):
        raise ValueError("Not a validated unpublished free-only draft")
    existing = free_inventory(root)
    known = {clean(v) for v in existing["existing_stems"] + existing["existing_translated_stems"]}
    accepted = validated_rows(payload.get("questions"), known)
    digest = hashlib.sha256(draft.read_bytes()).hexdigest()
    with review.open("r", encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if reader.fieldnames != FIELDS:
            raise ValueError("Unexpected editorial columns")
        rows = list(reader)
    if len(rows) != 5 or any(None in row for row in rows):
        raise ValueError("Expected exactly five editorial rows")
    candidates = []
    for n, (item, row) in enumerate(zip(accepted, rows), 1):
        question = item["question"]
        options = item["options"]
        expected = {
            "candidate_id": hashlib.sha256((digest + ":" + str(n)).encode()).hexdigest()[:16],
            "source_batch": draft.name, "position": str(n),
            "category": item["category"], "difficulty": item["difficulty"],
            "question_en": question[0], "question_zh": question[1],
            "suggested_correct_option": "ABCD"[item["correct"]],
            "explanation_en": item["explanation"][0], "explanation_zh": item["explanation"][1],
        }
        for letter, pair in zip("abcd", options):
            expected["option_" + letter + "_en"] = pair[0]
            expected["option_" + letter + "_zh"] = pair[1]
        for key, value in expected.items():
            if row.get(key) != value:
                raise ValueError("Editorial draft changed: " + key)
        if any(row.get(key, "").strip().upper() != "PASS" for key in CHECKS):
            raise ValueError("Human editorial checks incomplete")
        if row.get("editor_decision", "").strip().upper() != "APPROVE":
            raise ValueError("Question lacks explicit editorial approval")
        if not isinstance(row.get("editor_notes"), str) or len(row["editor_notes"]) > 4096:
            raise ValueError("Unexpected editorial notes")
        candidates.append([question[0], question[1],
                           [a + "|" + b for a, b in options], item["correct"]])
    if len({clean(q[0]) for q in candidates}) != 5 or len({clean(q[1]) for q in candidates}) != 5:
        raise ValueError("Repeated approved question")
    current = json.loads((root / "ai-questions.json").read_text(encoding="utf-8"))
    if current.get("source") not in ("openai", "mixed-reviewed-general") or not isinstance(current.get("questions"), list):
        raise ValueError("Published AI bank invalid")
    bank = current["questions"] + candidates
    if len(bank) > 2000:
        raise ValueError("Published general bank reached the supported limit")
    review_hash = hashlib.sha256(review.read_bytes()).hexdigest()
    publication_id = hashlib.sha256((day + ":" + digest + ":" + review_hash).encode()).hexdigest()[:24]
    proposed = {
        "schema_version": 1, "status": "REVIEWED_FREE_RELEASE_CANDIDATE_NOT_PUBLISHED",
        "publication_authorized": False,
        "requires_separate_release_authorization": True,
        "source_day": day, "draft_sha256": digest, "review_sha256": review_hash,
        "publication_id": publication_id, "new_general_count": len(candidates),
        "public_ai_bank": {**current, "questions": bank},
        "general_daily_questions": {"schema_version": 2, "date": day,
                                    "publication_id": publication_id, "general": candidates},
        "general_daily_status": {"schema_version": 2, "status": "published",
                                 "date": day, "publication_id": publication_id,
                                 "counts": {"general": 5},
                                 "general_ids": [hashlib.sha256((publication_id + ":" + str(i)).encode()).hexdigest()[:24]
                                                 for i in range(5)]},
    }
    destination.parent.mkdir(parents=True, exist_ok=True)
    with destination.open("x", encoding="utf-8") as fd:
        json.dump(proposed, fd, ensure_ascii=False, indent=2)
        fd.write("\n")
    return {
        "status": proposed["status"], "new_questions": 5,
        "publication_authorized": False, "release_file_sha256": hashlib.sha256(destination.read_bytes()).hexdigest()
    }


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--draft", type=Path, required=True)
    p.add_argument("--review", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--root", type=Path, default=Path(__file__).resolve().parent)
    args = p.parse_args()
    print(json.dumps(release_bundle(args.draft, args.review, args.out, args.root), sort_keys=True))
