"""Prepare, but NEVER publish, reviewed free quiz candidates.

Offline only. Stages only individually human-approved rows even when other
candidates remain pending; validates bilingual content and answer keys, and
writes the preview outside the source repository.
The resulting object is intentionally NOT an ai-questions.json payload.
"""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path

import free_editorial_packet as packet
from validate_free_editorial_review import validate_snapshot
from question_growth import clean

ROOT = Path(__file__).resolve().parent


def browser_safe_text(value: str) -> bool:
    """Match ai.js aiSafe: no unsafe markup, pipe or control chars."""
    return (isinstance(value, str) and bool(value.strip())
            and len(value) <= 350
            and not any(char in value for char in "<>&|")
            and not any(ord(char) < 32 for char in value))




def prepare(review_csv: Path, destination: Path,
            canonical_rows: list[dict] | None = None,
            root: Path = ROOT) -> dict:
    canonical = canonical_rows if canonical_rows is not None else packet.rows_and_report(root)[0]
    report, approved_ids, review_digest = validate_snapshot(review_csv, expected_rows=canonical)
    if report["approved"] < 1:
        raise ValueError("No approved free questions to stage")
    indexed = {row["candidate_id"]: row for row in canonical}
    approved = []
    # Consume only IDs from the exact validated worksheet snapshot.
    # Never reopen a mutable review file to decide which questions passed.
    for candidate_id in approved_ids:
        original = indexed[candidate_id]
        options = []
        for letter in "abcd":
            en, zh = original["option_" + letter + "_en"], original["option_" + letter + "_zh"]
            # Browser options use a single pipe as a bilingual delimiter.
            if not all(browser_safe_text(value) for value in (en, zh)):
                raise ValueError("Browser-incompatible bilingual option; editorial rewrite required")
            options.append(en + "|" + zh)
        english, chinese = original["question_en"], original["question_zh"]
        if not all(browser_safe_text(text) for text in (english, chinese)):
            raise ValueError("Browser-incompatible question text")
        selected = original["suggested_correct_option"]
        if selected not in "ABCD":
            raise ValueError("Unexpected approved answer key")
        preview = [english, chinese, options, "ABCD".index(selected)]
        approved.append({
            "candidate_id": original["candidate_id"],
            "category": original["category"],
            "question_preview": preview,
            "explanation_en": original["explanation_en"],
            "explanation_zh": original["explanation_zh"],
        })
    if len(approved) != report["approved"]:
        raise ValueError("Editorial summary disagrees with approved candidates")
    # Exclude duplicates within the proposed selection, even if an editor
    # inadvertently approved two equivalent normalized stems.
    stems = [clean(item["question_preview"][0]) for item in approved]
    if len(set(stems)) != len(stems):
        raise ValueError("Approved free questions contain repeated stems")
    # Last-mile safeguard: never stage two questions with the same translated
    # stem or a repeated option/answer structure, even after editorial review.
    translated_stems = [clean(item["question_preview"][1]) for item in approved]
    if len(set(translated_stems)) != len(translated_stems):
        raise ValueError("Approved free questions contain repeated translated stems")
    for item in approved:
        en, zh, options, answer = item["question_preview"]
        if not isinstance(answer, int) or not 0 <= answer < len(options):
            raise ValueError("Invalid staged answer index")
        for language in (0, 1):
            localized = [clean(option.split("|")[language]) for option in options]
            if not all(localized) or len(set(localized)) != len(localized):
                raise ValueError("Approved free question has repeated answer choices")
        for explanation in (item["explanation_en"], item["explanation_zh"]):
            if not isinstance(explanation, str) or not explanation.strip() or len(explanation) > 850:
                raise ValueError("Approved free question has invalid explanation")
    output = {
        "schema_version": 1,
        "status": "OFFLINE_STAGED_NOT_PUBLISHED",
        "source": "human_reviewed_candidates",
        "publication_authorized": False,
        "compatible_public_bank": False,
        "needs_separate_explicit_release_approval": True,
        "review_csv_sha256": review_digest,
        "approved_count": len(approved),
        "rejected_count": report["rejected"],
        "pending_count": report["pending"],
        "partial_human_review": not report["all_reviewed"],
        "proposed_items": approved,
    }
    destination = destination.resolve()
    root = root.resolve()
    if destination == root or root in destination.parents:
        raise ValueError("Never stage candidate output inside public repository")
    destination.parent.mkdir(parents=True, exist_ok=True)
    # No overwrites, including symlink targets: editorial work is immutable.
    with destination.open("x", encoding="utf-8") as fd:
        json.dump(output, fd, ensure_ascii=False, indent=2)
        fd.write("\n")
    return {
        "status": output["status"],
        "approved_count": len(approved),
        "rejected_count": report["rejected"],
        "pending_count": report["pending"],
        "partial_human_review": not report["all_reviewed"],
        "publication_authorized": False,
        "output_file_sha256": hashlib.sha256(destination.read_bytes()).hexdigest(),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--review-csv", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    print(json.dumps(prepare(args.review_csv, args.output), sort_keys=True))


if __name__ == "__main__":
    main()
