"""Read-only provenance audit linking an editorial CSV to a staged free batch.

Requires canonical repository drafts, at least one individually approved
question, and an exact review-snapshot digest. Pending rows never stage. Never publishes, approves, spends credits or writes files.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

from validate_free_editorial_review import validate_snapshot
from free_release_preflight import preflight
from free_editorial_packet import rows_and_report

ROOT = Path(__file__).resolve().parent


def audit(review_csv: Path, staged_file: Path, root: Path = ROOT,
          canonical_rows: list[dict] | None = None) -> dict:
    if canonical_rows is None:
        canonical_rows = rows_and_report(root)[0]
    review, ids, csv_digest = validate_snapshot(review_csv, expected_rows=canonical_rows)
    if review["approved"] < 1:
        raise ValueError("No individually approved question for staging")
    staged = preflight(staged_file, root=root)
    if staged["blocked"]:
        raise ValueError("Staged question preflight has blockers")
    # Bind the canonical-content check to the exact bytes preflight validated.
    staged_bytes = staged_file.read_bytes()
    if hashlib.sha256(staged_bytes).hexdigest() != staged["staging_sha256"]:
        raise ValueError("Staging changed after preflight")
    payload = json.loads(staged_bytes)
    if payload.get("review_csv_sha256") != csv_digest:
        raise ValueError("Staging does not match approved editorial snapshot")
    if payload.get("approved_count") != len(ids):
        raise ValueError("Approved count mismatch")
    # Pending and rejected rows remain excluded; do not misreport a partially
    # reviewed worksheet as fully reviewed or silently discard its status.
    if (payload.get("pending_count") != review["pending"]
            or payload.get("rejected_count") != review["rejected"]
            or payload.get("partial_human_review") is not (not review["all_reviewed"])):
        raise ValueError("Review decision counts or pending status mismatch")
    if set(ids) != {item["candidate_id"] for item in payload["proposed_items"]}:
        raise ValueError("Staged candidates differ from editorial approvals")
    canonical = {row["candidate_id"]: row for row in canonical_rows}
    for item in payload["proposed_items"]:
        row = canonical[item["candidate_id"]]
        correct = "ABCD".index(row["suggested_correct_option"])
        expected = [
            row["question_en"], row["question_zh"],
            [row["option_" + letter + "_en"] + "|" + row["option_" + letter + "_zh"]
             for letter in "abcd"], correct
        ]
        if item["question_preview"] != expected or (
            item["category"] != row["category"] or
            item["explanation_en"] != row["explanation_en"] or
            item["explanation_zh"] != row["explanation_zh"]
        ):
            raise ValueError("Staged content differs from canonical reviewed candidate")
    return {
        "status": "PROVENANCE_CHECKED_NOT_RELEASE_AUTHORIZED",
        "checked_approved_items": len(ids),
        "review_csv_sha256": csv_digest,
        "staging_sha256": staged["staging_sha256"],
        "publication_authorized": False,
        "requires_separate_release_authorization": True,
        "public_bank_written": False,
        "database_written": False,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--review-csv", required=True, type=Path)
    parser.add_argument("--staged", required=True, type=Path)
    args = parser.parse_args()
    print(json.dumps(audit(args.review_csv, args.staged), sort_keys=True))


if __name__ == "__main__":
    main()
