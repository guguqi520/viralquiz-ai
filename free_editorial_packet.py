"""Build a human editorial review packet for unpublished FREE candidates.

No API keys, network, Supabase, Stripe, generated answers or publication.
Output is a locally generated CSV review worksheet, not an approval record.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
from pathlib import Path
import sys
import question_growth as growth

ROOT = Path(__file__).resolve().parent
FIELDS = [
    "candidate_id", "source_batch", "position", "category", "difficulty",
    "question_en", "question_zh", "option_a_en", "option_a_zh",
    "option_b_en", "option_b_zh", "option_c_en", "option_c_zh",
    "option_d_en", "option_d_zh", "suggested_correct_option",
    "explanation_en", "explanation_zh",
    "fact_check", "translation_check", "play_value_check", "editor_decision",
    "editor_notes",
]


def rows_and_report(root: Path = ROOT) -> tuple[list[dict], list[dict]]:
    cfg = growth.load_config()
    inventory = growth.free_inventory(root)
    existing = list(inventory["existing_stems"])
    # English-only cross-bank comparisons miss identical translated stems
    # across separate candidate batches or the already published catalog.
    translated = {growth.clean(stem) for stem in inventory["existing_translated_stems"]}
    rows, summaries = [], []
    filenames = sorted((root / "drafts").glob("free-candidates-*.json"))
    if not filenames:
        raise ValueError("No free candidates to review")
    seen_ids = set()
    for file in filenames:
        if file.is_symlink() or file.resolve().parent != (root / "drafts").resolve():
            raise ValueError("Unsafe free candidate source")
        payload = json.loads(file.read_text(encoding="utf-8"))
        if payload.get("audience") != "free" or payload.get("publication_authorized") is not False:
            raise ValueError("Free review packets require explicitly unpublished source")
        assessment = growth.assess_batch(payload, "free", existing, cfg)
        if not assessment["passes_heuristic_gate"] or assessment["structurally_accepted"] != 50:
            raise ValueError("Candidate batch does not meet full structural gate: " + file.name)
        summaries.append({"batch": file.name, "submitted": assessment["submitted"],
                          "accepted_structurally": assessment["structurally_accepted"],
                          "requires_editorial_approval": True})
        for pos, item in enumerate(payload["questions"], 1):
            stem = item["question"][0]
            translated_stem = growth.clean(item["question"][1])
            if translated_stem in translated:
                raise ValueError("Duplicate translated stem across free banks: " + file.name)
            translated.add(translated_stem)
            candidate_id = hashlib.sha256(
                (file.name + "\\0" + str(pos) + "\\0" + stem).encode("utf-8")
            ).hexdigest()[:16]
            if candidate_id in seen_ids:
                raise ValueError("Duplicate editorial candidate ID")
            seen_ids.add(candidate_id)
            row = {
                "candidate_id": candidate_id,
                "source_batch": file.name,
                "position": pos,
                "category": item["category"],
                "difficulty": item["difficulty"],
                "question_en": item["question"][0],
                "question_zh": item["question"][1],
                "suggested_correct_option": "ABCD"[item["correct"]],
                "explanation_en": item["explanation"][0],
                "explanation_zh": item["explanation"][1],
                "fact_check": "PENDING",
                "translation_check": "PENDING",
                "play_value_check": "PENDING",
                "editor_decision": "PENDING",
                "editor_notes": "",
            }
            for label, option in zip("abcd", item["options"]):
                row["option_" + label + "_en"] = option[0]
                row["option_" + label + "_zh"] = option[1]
            rows.append(row)
            existing.append(stem)
    return rows, summaries


def export(directory: Path, root: Path = ROOT) -> dict:
    rows, summaries = rows_and_report(root)
    directory = directory.resolve()
    if directory == root.resolve() or root.resolve() in directory.parents:
        raise ValueError("Refusing to write review packets inside the public source repository")
    directory.mkdir(parents=True, exist_ok=True)
    destination = directory / "viralquiz_free_editorial_review.csv"
    manifest_path = directory / "review_manifest.json"
    # A rerun must never destroy a completed or partially completed human
    # worksheet. Exclusive creation also rejects dangling symlinks.
    if any(path.exists() or path.is_symlink()
           for path in (destination, manifest_path)):
        raise FileExistsError("Review packet already exists; choose a new output directory")
    with destination.open("x", encoding="utf-8-sig", newline="") as output:
        writer = csv.DictWriter(output, fieldnames=FIELDS, extrasaction="raise")
        writer.writeheader()
        writer.writerows(rows)
    manifest = {
        "status": "HUMAN_REVIEW_REQUIRED_NOT_PUBLISHED",
        "count": len(rows),
        "reviewed": 0,
        "approved": 0,
        "publication_authorized": False,
        "batches": summaries,
        "csv_sha256": hashlib.sha256(destination.read_bytes()).hexdigest(),
    }
    with manifest_path.open("x", encoding="utf-8") as output:
        output.write(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(export(args.output), ensure_ascii=False))


if __name__ == "__main__":
    main()
