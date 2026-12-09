"""Prepare an offline reviewed 1–50 FREE candidate release packet.

This is NOT publication: no GitHub write, payment, API, Supabase access, or
permissions. Every approved row is compared byte-for-byte with the original
unpublished bilingual draft and its stable editorial candidate ID.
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
from question_growth import clean, free_inventory

MAX_DRAFT_BYTES = 200_000
MAX_REVIEW_BYTES = 250_000
MAX_CANDIDATES = 50
CHECKS = ("fact_check", "translation_check", "play_value_check")


def prepare(draft: Path, review: Path, destination: Path, root: Path) -> dict:
    root = root.resolve()
    draft = draft.resolve(strict=True)
    review = review.resolve(strict=True)
    destination = destination.resolve()
    if root == destination or root in destination.parents:
        raise ValueError("Review packet output must be outside public source")
    if destination.exists() or destination.is_symlink():
        raise FileExistsError("Review packet destination exists")
    for path, limit in ((draft, MAX_DRAFT_BYTES), (review, MAX_REVIEW_BYTES)):
        if path.is_symlink() or not path.is_file() or path.stat().st_size > limit:
            raise ValueError("Invalid source artifact size or file type")

    raw = draft.read_bytes()
    payload = json.loads(raw)
    day = payload.get("date")
    if (not isinstance(day, str) or date.fromisoformat(day).isoformat() != day
            or draft.name != f"free-fifty-{day}.json"
            or payload.get("schema_version") != 1
            or payload.get("audience") != "free"
            or payload.get("publication_authorized") is not False
            or payload.get("status") != "AI_GENERATED_REQUIRES_HUMAN_EDITORIAL_REVIEW"):
        raise ValueError("Not an unpublished general free fifty-question draft")
    questions = payload.get("questions")
    if not isinstance(questions, list) or not 1 <= len(questions) <= MAX_CANDIDATES:
        raise ValueError("Invalid draft candidate count")

    baseline = free_inventory(root)
    known = {clean(text) for text in baseline["existing_stems"] +
             baseline["existing_translated_stems"]}
    accepted = []
    for item in questions:
        [valid] = validated_rows([item], known, expected_count=1)
        for language in valid["question"]:
            known.add(clean(language))
        accepted.append(valid)

    original_hash = hashlib.sha256(raw).hexdigest()
    with review.open("r", newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        if reader.fieldnames != FIELDS:
            raise ValueError("Editorial field names changed")
        editorial = list(reader)
    if len(editorial) != len(accepted) or any(None in row for row in editorial):
        raise ValueError("Editorial source must include every candidate without reordering")

    approved = []
    rejected = 0
    for index, (item, row) in enumerate(zip(accepted, editorial), 1):
        if set(row) != set(FIELDS):
            raise ValueError("Unexpected review columns")
        expected = {
            "candidate_id": hashlib.sha256(
                (original_hash + ":" + str(index)).encode()).hexdigest()[:16],
            "source_batch": draft.name, "position": str(index),
            "category": item["category"], "difficulty": item["difficulty"],
            "question_en": item["question"][0], "question_zh": item["question"][1],
            "suggested_correct_option": "ABCD"[item["correct"]],
            "explanation_en": item["explanation"][0],
            "explanation_zh": item["explanation"][1],
        }
        for letter, pair in zip("abcd", item["options"]):
            expected["option_" + letter + "_en"] = pair[0]
            expected["option_" + letter + "_zh"] = pair[1]
        if any(row.get(key) != value for key, value in expected.items()):
            raise ValueError("Edited question, answer, translation, ID or order in review")
        decision = row.get("editor_decision")
        notes = row.get("editor_notes")
        if not isinstance(notes, str) or len(notes) > 2000:
            raise ValueError("Invalid editorial notes")
        if decision == "REJECT":
            if not notes.strip():
                raise ValueError("Rejected question requires an editorial reason")
            rejected += 1
            continue
        if decision != "APPROVE":
            raise ValueError("Every candidate requires an explicit review decision")
        if any(row.get(check) != "PASS" for check in CHECKS):
            raise ValueError("All editorial checks must PASS before approval")
        approved.append({
            "candidate_id": expected["candidate_id"],
            "category": item["category"], "difficulty": item["difficulty"],
            "question": item["question"],
            "options": item["options"],
            "correct": item["correct"],
            "explanation": item["explanation"],
        })

    if not approved:
        raise ValueError("There are no fully approved questions for a release packet")
    # The output itself is never authorization. An owner-approved reviewed
    # publication step must verify the exact digest separately.
    packet = {
        "schema_version": 1,
        "status": "REVIEWED_FREE_FIFTY_RELEASE_CANDIDATE_NOT_PUBLISHED",
        "audience": "free", "publication_authorized": False,
        "requires_separate_release_authorization": True,
        "source_day": day, "source_sha256": original_hash,
        "editorial_sha256": hashlib.sha256(review.read_bytes()).hexdigest(),
        "submitted": len(questions),
        "approved_count": len(approved), "rejected_count": rejected,
        "general_questions": approved,
    }
    destination.parent.mkdir(parents=True, exist_ok=True)
    with destination.open("x", encoding="utf-8") as out:
        json.dump(packet, out, ensure_ascii=False, indent=2)
        out.write("\n")
    return {
        "status": packet["status"], "approved_count": len(approved),
        "rejected_count": rejected,
        "publication_authorized": False,
        "packet_sha256": hashlib.sha256(destination.read_bytes()).hexdigest(),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--draft", required=True, type=Path)
    parser.add_argument("--review", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parent)
    args = parser.parse_args()
    print(json.dumps(prepare(args.draft, args.review, args.output, args.root), sort_keys=True))


if __name__ == "__main__":
    main()
