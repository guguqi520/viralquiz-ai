"""Create an immutable-ID ordinary Premium human-review template, OFFLINE.

All inputs and output stay outside the public repository. Generates PENDING
decisions only; does not publish, approve, contact Supabase or spend AI tokens.
"""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path

from general_private_import_preflight import (
    CHECKS, fingerprint, safe_private_json,
)
from question_growth import ROOT, load_private_history


def prepare_review_template(
    candidates: Path, private_history: Path, output: Path,
) -> dict:
    batch = safe_private_json(candidates)
    # A history is mandatory even for an independently verified empty bank.
    load_private_history(private_history)
    if not isinstance(batch, dict) or batch.get("audience") != "premium":
        raise ValueError("Only ordinary Premium candidate batches allowed")
    questions = batch.get("questions")
    if not isinstance(questions, list) or not 1 <= len(questions) <= 50:
        raise ValueError("Between 1 and 50 candidate questions required for review")
    seen = set()
    reviews = []
    for pos, row in enumerate(questions):
        if (not isinstance(row, dict) or
                row.get("audience_tag") != "general" or
                not isinstance(row.get("question"), list) or
                len(row["question"]) != 2 or
                not all(isinstance(q, str) and q.strip() for q in row["question"]) or
                not isinstance(row.get("options"), list) or
                len(row["options"]) != 4 or
                not isinstance(row.get("explanation"), list) or
                len(row["explanation"]) != 2):
            raise ValueError("Unsafe or malformed ordinary candidate")
        digest = fingerprint(row)
        question_id = "gq-" + digest[:24]
        if question_id in seen:
            raise ValueError("Duplicate canonical candidate identity")
        seen.add(question_id)
        reviews.append({
            "position": pos,
            "candidate_sha256": digest,
            "question_id": question_id,
            "decision": "PENDING",
            **{key: "PENDING" for key in CHECKS},
            "review_notes": "",
        })
    review = {"content_bank": "general_content", "reviews": reviews}
    target = output.absolute()
    repo = ROOT.resolve()
    if target == repo or target.resolve().is_relative_to(repo):
        raise ValueError("Never store private editorial review in public repo")
    if target.is_symlink():
        raise ValueError("Cannot write through a symbolic link")
    # No existing output can be overwritten, including a race between checks.
    # Directory creation is confined to the explicitly chosen private path.
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("x", encoding="utf-8") as fd:
        json.dump(review, fd, ensure_ascii=False, indent=2)
        fd.write("\n")
    return {
        "status": "PRIVATE_EDITOR_REVIEW_TEMPLATE_PENDING_ONLY",
        "content_bank": "general_content",
        "candidate_count": len(reviews),
        "pending_reviews": len(reviews),
        "approved": 0,
        "published": False,
        "database_written": False,
        "output_sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidates", type=Path, required=True)
    parser.add_argument("--private-history", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(prepare_review_template(
        args.candidates, args.private_history, args.output,
    ), sort_keys=True))


if __name__ == "__main__":
    main()
