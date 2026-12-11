"""Offline integrity checks for the privately held starter-course review pack.

This module never contacts a service, changes an approval, or publishes content.
The real questions and review evidence stay outside the public Git repository.
Three actual review roles and an exact database snapshot are still required.
"""
from __future__ import annotations

from collections import Counter
import hashlib
import json
import re

import daily_question_quality as quality

BATCH = "logic_numbers_starter_v1"
UNITS = {
    "logic-ordering": ("logic", 1, "logic-order"),
    "logic-exclusion": ("logic", 2, "logic-exclusion"),
    "logic-case-table": ("logic", 3, "logic-case-table"),
    "numbers-decomposition": ("numbers", 1, "numbers-split"),
    "numbers-compensation": ("numbers", 2, "numbers-compensation"),
    "numbers-cycles": ("numbers", 3, "numbers-cycle"),
}
# Keep the original catalog immutable for its existing review receipts. New
# batches declare an exact, separate set; a recognized unit cannot migrate
# between batches just because it is valid somewhere in the catalog.
FOUR_TRACKS_BATCH = "four_tracks_starter_v1"
FOUR_TRACKS_UNITS = {
    "patterns-differences": ("patterns", 1, "patterns-gaps"),
    "patterns-interleaving": ("patterns", 2, "patterns-alternate"),
    "patterns-rule-check": ("patterns", 3, "patterns-rules"),
    "probability-counting": ("probability", 1, "probability-outcomes"),
    "probability-complement": ("probability", 2, "probability-complement"),
    "probability-two-draws": ("probability", 3, "probability-without-replacement"),
    "planning-routes": ("planning", 1, "planning-routes"),
    "planning-states": ("planning", 2, "planning-states"),
    "planning-scheduling": ("planning", 3, "planning-scheduling"),
    "words-relations": ("words", 1, "words-analogy"),
    "words-quantifiers": ("words", 2, "words-qualifiers"),
    "words-conditionals": ("words", 3, "words-conditionals"),
}
BATCHES = {BATCH: UNITS, FOUR_TRACKS_BATCH: FOUR_TRACKS_UNITS}
ALL_UNITS = {**UNITS, **FOUR_TRACKS_UNITS}
TRACK_CATEGORIES = {
    "logic": "logic", "numbers": "math", "patterns": "patterns",
    "probability": "math", "planning": "logic", "words": "words",
}
EDITORIAL_CHECKS = (
    "answer", "translation", "method_fit", "difficulty", "hints",
    "self_contained", "unique_options", "explanation", "general_audience",
)


def canonical(value: object) -> bytes:
    return json.dumps(value, sort_keys=True, ensure_ascii=False,
                      separators=(",", ":"), allow_nan=False).encode("utf-8")


def digest(value: object) -> str:
    return hashlib.sha256(canonical(value)).hexdigest()


def question_digest(question: dict) -> str:
    return digest({key: value for key, value in question.items() if key != "id"})


def blind_input(question: dict) -> dict:
    return {key: question[key] for key in ("id", "question", "options")}


def validate_question(row: object) -> dict:
    if not isinstance(row, dict) or set(row) != {"unit_id", "pool", "position", "question"}:
        raise ValueError("Unexpected question assignment")
    if row["unit_id"] not in ALL_UNITS or row["pool"] not in ("guided", "checkpoint"):
        raise ValueError("Unknown unit or pool")
    if type(row["position"]) is not int or row["position"] not in range(1, 6):
        raise ValueError("Position must be 1 to 5")
    question = quality.validate_candidate(row["question"], "premium")
    if question != row["question"]:
        raise ValueError("Review the normalized candidate before binding it")
    expected_category = TRACK_CATEGORIES[ALL_UNITS[row["unit_id"]][0]]
    if question["category"] != expected_category or question["difficulty"] not in ("easy", "medium"):
        raise ValueError("Course category or difficulty mismatch")
    if question["id"] != "gq-course-" + question_digest(question)[:24]:
        raise ValueError("Question identity is not bound to its exact content")
    return row


def validate_pack(pack: object) -> dict:
    if not isinstance(pack, dict) or pack.get("schema_version") != "vq_curated_course_v1" or pack.get("batch_id") not in BATCHES:
        raise ValueError("Unsupported course pack")
    batch_id = pack["batch_id"]
    catalog = BATCHES[batch_id]
    if pack.get("locales") != ["en", "zh-CN"]:
        raise ValueError("Only independently reviewed source languages are enabled")
    units = pack.get("units")
    if (not isinstance(units, list) or len(units) != len(catalog)
            or any(not isinstance(unit, dict) for unit in units)
            or {unit.get("id") for unit in units} != set(catalog)):
        raise ValueError("Exactly the declared batch units are required")
    for unit in units:
        track, order, lesson = catalog[unit["id"]]
        if (type(unit.get("sequence")) is not int
                or (unit.get("track_id"), unit.get("sequence"), unit.get("lesson_id")) != (track, order, lesson)):
            raise ValueError("Unit metadata differs from the published catalog")
        if "category" in unit and unit["category"] != TRACK_CATEGORIES[track]:
            raise ValueError("Unit category differs from the published catalog")
        if "prerequisite_unit_ids" in unit:
            predecessors = [identifier for identifier, data in catalog.items()
                            if data[0] == track and data[1] == order - 1]
            if unit["prerequisite_unit_ids"] != predecessors:
                raise ValueError("Unit prerequisites differ from the published catalog")
    rows = pack.get("questions")
    if not isinstance(rows, list) or len(rows) != len(catalog) * 10:
        raise ValueError("The batch requires exactly ten questions per unit")
    positions, identifiers, history = set(), set(), []
    counts = Counter()
    for row in rows:
        validate_question(row)
        if row["unit_id"] not in catalog:
            raise ValueError("A question belongs to a different course batch")
        key = (row["unit_id"], row["pool"], row["position"])
        question = row["question"]
        if key in positions or question["id"] in identifiers:
            raise ValueError("A question or pool position is reused")
        duplicate = quality.duplicate_reason(question, history)
        if duplicate:
            raise ValueError(f"Content diversity check failed: {question['id']}: {duplicate}")
        positions.add(key)
        identifiers.add(question["id"])
        counts[(row["unit_id"], row["pool"])] += 1
        history.append(question)
    if any(counts[(unit, pool)] != 5 for unit in catalog for pool in ("guided", "checkpoint")):
        raise ValueError("Every unit must have five guided and five checkpoint questions")
    return {"batch_id": batch_id, "questions": len(rows), "units": len(catalog),
            "pack_sha256": digest(pack), "structural_checks": "PASS",
            "independent_review_required": True, "published": False}


def validate_blind_answer(question: dict, record: dict) -> None:
    if record.get("id") != question["id"] or record.get("input_sha256") != digest(blind_input(question)):
        raise ValueError("Blind review is not bound to these questions and options")
    for language in ("en", "zh"):
        answer = record.get("answer_" + language)
        if type(answer) is not int or answer != question["correct"]:
            raise ValueError("Independent solution disagrees with the answer key")
        proof = record.get("proof_" + language)
        if not isinstance(proof, str) or len(proof.strip()) < 12:
            raise ValueError("An independent proof is required in both languages")
    if record.get("unique") is not True:
        raise ValueError("Unique answer not independently established")


def validate_editorial_assignment(row: dict, record: dict) -> None:
    if record.get("id") != row["question"]["id"] or record.get("assignment_sha256") != digest(row):
        raise ValueError("Editorial review is not bound to the exact course assignment")
    if record.get("checks") != {key: "PASS" for key in EDITORIAL_CHECKS}:
        raise ValueError("Editorial checks are incomplete")
    notes = record.get("notes")
    if not isinstance(notes, str) or len(notes.strip()) < 20:
        raise ValueError("Specific editorial evidence is required")


def validate_provenance(reports: list[dict]) -> None:
    if len(reports) != 3 or {report.get("role") for report in reports} != {"author", "blind", "editorial"}:
        raise ValueError("Three separate review roles are required")
    identifiers, agents = set(), set()
    for report in reports:
        identity = report.get("evidence_id", "")
        if not isinstance(identity, str) or not re.fullmatch(r"[a-zA-Z0-9_:/.-]{12,200}", identity):
            raise ValueError("Actual evidence identity is required")
        if not isinstance(report.get("model"), str) or not report["model"].strip():
            raise ValueError("Actual model identity is required")
        if not isinstance(report.get("agent"), str) or not report["agent"].startswith("/root"):
            raise ValueError("Actual reviewing agent is required")
        identifiers.add(identity)
        agents.add(report["agent"])
    if len(identifiers) != 3 or len(agents) != 3:
        raise ValueError("Author, blind solver and editor must be separate agents")
