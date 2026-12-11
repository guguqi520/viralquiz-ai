"""Offline gates for privately authored, unit-aligned ongoing practice.

This is separate from the immutable introductory 5+5 course contract. It never
calls a model or a service and never writes approvals or publishes questions.
Real independent evidence and an exact database snapshot are required at import.
"""
from __future__ import annotations

from collections import Counter, defaultdict
import re

import curated_training_review as course
import daily_question_quality as quality

SCHEMA = "vq_curated_practice_v1"
BATCH = "foundation_practice_v1"
UNIT_COUNTS = {
    "logic-ordering": 10,
    "logic-exclusion": 10,
    "patterns-differences": 10,
    "patterns-interleaving": 10,
    "words-quantifiers": 10,
    "words-conditionals": 10,
}
EDITORIAL_CHECKS = course.EDITORIAL_CHECKS + (
    "family_identity", "novelty", "checkpoint_separation",
)
SQL_CHECKS = {
    "structure": "PASS", "answer": "PASS", "translation": "PASS",
    "source": "SELF_CONTAINED", "safety": "PASS", "play_value": "PASS",
    "novelty": "PASS", "unit_alignment": "PASS", "pool_separation": "PASS",
}
_IDENTITY = re.compile(r"^[a-z0-9][a-z0-9._:-]{2,159}$")
canonical = course.canonical
digest = course.digest
question_digest = course.question_digest
blind_input = course.blind_input


def validate_question(row: object) -> dict:
    fields = {"unit_id", "unit_version", "pool", "family_id", "base_problem_id",
              "stage", "question"}
    if not isinstance(row, dict) or set(row) != fields:
        raise ValueError("Unexpected practice assignment")
    if row["unit_id"] not in UNIT_COUNTS or row["pool"] != "practice":
        raise ValueError("Unknown unit or non-practice pool")
    if type(row["unit_version"]) is not int or row["unit_version"] != 1:
        raise ValueError("Unsupported unit version")
    if row["stage"] != "foundation":
        raise ValueError("This batch is only reviewed for foundation practice")
    for key in ("family_id", "base_problem_id"):
        if not isinstance(row[key], str) or not _IDENTITY.fullmatch(row[key]):
            raise ValueError("Invalid practice identity")
    question = quality.validate_candidate(row["question"], "premium")
    if question != row["question"]:
        raise ValueError("Review the normalized candidate before binding it")
    track = course.ALL_UNITS[row["unit_id"]][0]
    if (question["category"] != course.TRACK_CATEGORIES[track]
            or question["difficulty"] not in ("easy", "medium")):
        raise ValueError("Course category or difficulty mismatch")
    if question["id"] != "gq-practice-" + question_digest(question)[:24]:
        raise ValueError("Practice identity is not bound to exact bilingual content")
    return row


def validate_pack(pack: object, history: list | None = None) -> dict:
    if (not isinstance(pack, dict)
            or set(pack) != {"schema_version", "batch_id", "locales", "questions"}
            or pack["schema_version"] != SCHEMA or pack["batch_id"] != BATCH):
        raise ValueError("Unsupported practice pack")
    if pack["locales"] != ["en", "zh-CN"]:
        raise ValueError("Only the independently reviewed locales are supported")
    rows = pack["questions"]
    if not isinstance(rows, list) or len(rows) != sum(UNIT_COUNTS.values()):
        raise ValueError("The first practice batch requires exactly sixty questions")
    if history is not None and not isinstance(history, list):
        raise ValueError("Invalid prior history")
    prior = list(history or [])
    identifiers, bases, families = set(), set(), defaultdict(set)
    family_units, counts = {}, Counter()
    for row in rows:
        validate_question(row)
        question = row["question"]
        if question["id"] in identifiers or row["base_problem_id"] in bases:
            raise ValueError("A question or base problem is repeated")
        if (row["family_id"] in family_units
                and family_units[row["family_id"]] != row["unit_id"]):
            raise ValueError("A practice family is assigned to different methods")
        reason = quality.duplicate_reason(question, prior)
        if reason:
            raise ValueError("Content diversity check failed: " + question["id"] + ": " + reason)
        identifiers.add(question["id"])
        bases.add(row["base_problem_id"])
        families[row["unit_id"]].add(row["family_id"])
        family_units[row["family_id"]] = row["unit_id"]
        counts[row["unit_id"]] += 1
        prior.append(question)
    if dict(counts) != UNIT_COUNTS or any(len(families[u]) < 3 for u in UNIT_COUNTS):
        raise ValueError("Each declared unit requires ten exercises and at least three families")
    return {
        "batch_id": BATCH, "questions": len(rows), "units": len(counts),
        "families": len(family_units), "pack_sha256": digest(pack),
        "history_questions_checked": len(history or []),
        "structural_checks": "PASS", "independent_review_required": True,
        "published": False,
    }


def validate_editorial_assignment(row: dict, record: dict) -> None:
    if (record.get("id") != row["question"]["id"]
            or record.get("assignment_sha256") != digest(row)):
        raise ValueError("Editorial review is not bound to the exact practice assignment")
    if record.get("checks") != {key: "PASS" for key in EDITORIAL_CHECKS}:
        raise ValueError("Practice editorial checks are incomplete")
    notes = record.get("notes")
    if not isinstance(notes, str) or len(notes.strip()) < 20:
        raise ValueError("Specific editorial evidence is required")


def _records(report: dict, expected: set[str]) -> dict:
    rows = report.get("records")
    if not isinstance(rows, list) or len(rows) != len(expected):
        raise ValueError("Independent review does not cover the full batch")
    indexed = {}
    for row in rows:
        if not isinstance(row, dict) or row.get("id") not in expected or row["id"] in indexed:
            raise ValueError("Unknown or repeated independent review record")
        indexed[row["id"]] = row
    return indexed


def validate_release(pack: dict, history_snapshot: dict, reports: list[dict]) -> dict:
    """Validate actual review files; success is not a publication operation."""
    if (not isinstance(history_snapshot, dict)
            or not isinstance(history_snapshot.get("history"), list)
            or type(history_snapshot.get("count")) is not int
            or history_snapshot["count"] != len(history_snapshot["history"])
            or history_snapshot["count"] < 1
            or not isinstance(history_snapshot.get("captured_at"), str)):
        raise ValueError("An exact captured prior-history snapshot is required")
    result = validate_pack(pack, history_snapshot["history"])
    course.validate_provenance(reports)
    by_role = {report["role"]: report for report in reports}
    for role in ("author", "editorial"):
        if by_role[role].get("pack_sha256") != digest(pack):
            raise ValueError("Review is not bound to the final practice pack")
    if by_role["editorial"].get("history_sha256") != digest(history_snapshot):
        raise ValueError("Editorial novelty and checkpoint separation are not bound to the captured history")
    blind_questions = [blind_input(row["question"]) for row in pack["questions"]]
    if by_role["blind"].get("input_pack_sha256") != digest(blind_questions):
        raise ValueError("Blind report is not bound to the answerless input pack")
    expected = {row["question"]["id"] for row in pack["questions"]}
    blind_records = _records(by_role["blind"], expected)
    editorial_records = _records(by_role["editorial"], expected)
    for row in pack["questions"]:
        identifier = row["question"]["id"]
        course.validate_blind_answer(row["question"], blind_records[identifier])
        validate_editorial_assignment(row, editorial_records[identifier])
    return {
        **result, "independent_review_required": False,
        "independent_review": "PASS", "history_sha256": digest(history_snapshot),
        "evidence_sha256": {role: digest(report) for role, report in by_role.items()},
        "published": False,
    }
