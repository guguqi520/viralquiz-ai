"""Validate a returned FREE editorial worksheet without publishing anything.

An editor may mark fact, translation, play value, and final decisions.
Canonical candidate text, answers, IDs, and batch positions are immutable.
No database, paid API, source edits, or website publishing is performed.
"""
from __future__ import annotations

import argparse
import collections
import csv
import hashlib
import io
import json
from pathlib import Path

from free_editorial_packet import FIELDS, rows_and_report

CHECKS = ("fact_check", "translation_check", "play_value_check")
DECISIONS = ("APPROVE", "REJECT", "PENDING")
CHECK_STATES = ("PASS", "FAIL", "PENDING")
EDITABLE = frozenset((*CHECKS, "editor_decision", "editor_notes"))
IDENTITY = frozenset(FIELDS) - EDITABLE
MAX_CELLS = 4096


def validate_snapshot(path: Path, expected_rows: list[dict] | None = None) -> tuple[dict, tuple[str, ...], str]:
    """Validate one bounded byte snapshot and return its approved IDs and digest."""
    if not path.is_file() or path.is_symlink() or path.stat().st_size > 2_000_000:
        raise ValueError("Invalid or oversized editorial worksheet")
    canonical = expected_rows if expected_rows is not None else rows_and_report()[0]
    expected = {row["candidate_id"]: row for row in canonical}
    if len(expected) != len(canonical):
        raise ValueError("Canonical ID collision")
    seen = set()
    approved_ids = []
    counts = collections.Counter()
    with path.open("rb") as source_file:
        snapshot = source_file.read(2_000_001)
    if len(snapshot) > 2_000_000:
        raise ValueError("Invalid or oversized editorial worksheet")
    with io.StringIO(snapshot.decode("utf-8-sig"), newline="") as stream:
        reader = csv.DictReader(stream)
        if reader.fieldnames != FIELDS:
            raise ValueError("Review worksheet columns changed")
        for item in reader:
            if not isinstance(item, dict) or None in item:
                raise ValueError("Unexpected review worksheet fields")
            if any(not isinstance(value, str) or len(value) > MAX_CELLS for value in item.values()):
                raise ValueError("Invalid editorial field")
            key = item["candidate_id"]
            if key not in expected or key in seen:
                raise ValueError("Unknown or duplicate candidate")
            seen.add(key)
            source = expected[key]
            for column in IDENTITY:
                if item[column] != str(source[column]):
                    raise ValueError("Candidate content or answer was modified: " + column)
            checks = [item[name].strip().upper() for name in CHECKS]
            decision = item["editor_decision"].strip().upper()
            if any(value not in CHECK_STATES for value in checks):
                raise ValueError("Invalid review check state")
            if decision not in DECISIONS:
                raise ValueError("Invalid editor decision")
            if decision == "APPROVE" and not all(v == "PASS" for v in checks):
                raise ValueError("Approval requires all three checks PASS")
            if decision == "REJECT" and not item["editor_notes"].strip():
                raise ValueError("Rejected question needs editorial notes")
            if decision == "APPROVE":
                counts["approved"] += 1
                approved_ids.append(key)
            elif decision == "REJECT":
                counts["rejected"] += 1
            else:
                counts["pending"] += 1
    if seen != set(expected):
        raise ValueError("Missing editorial candidates")
    report = {
        "status": "VALIDATED_EDITORIAL_INPUT_NOT_PUBLISHED",
        "total": len(expected),
        "approved": counts["approved"],
        "rejected": counts["rejected"],
        "pending": counts["pending"],
        "all_reviewed": counts["pending"] == 0,
        "publication_authorized": False,
        "database_written": False,
        "requires_separate_publication_authorization": True,
    }
    return report, tuple(approved_ids), hashlib.sha256(snapshot).hexdigest()


def validate(path: Path, expected_rows: list[dict] | None = None) -> dict:
    """Return the existing public summary without exposing candidate IDs."""
    return validate_snapshot(path, expected_rows)[0]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True,
                        help="Locally edited original bilingual free candidate CSV")
    args = parser.parse_args()
    print(json.dumps(validate(args.input), sort_keys=True))


if __name__ == "__main__":
    main()
