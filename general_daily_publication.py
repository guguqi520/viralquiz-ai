"""Validate an isolated general-only daily publication before building Pages.

Pure read-only validation. No adult metadata, network, billing, or approvals.
"""
from __future__ import annotations
from datetime import date, datetime
import hashlib
import json
import re
from pathlib import Path

from ai_audience import general_audience_issue
from ai_reasoning import general_reasoning_issue
from question_growth import clean
from daily_question_quality import normalize as normalize_option

TOKEN = re.compile(r"^[a-zA-Z0-9_-]{1,100}$")


def validate_general_publication(root: Path, status: dict) -> None:
    if not isinstance(status, dict) or status.get("schema_version") != 2:
        raise ValueError("Not a general-only daily publication")
    daily = json.loads((root / "daily-questions.json").read_text(encoding="utf-8"))
    bank = json.loads((root / "ai-questions.json").read_text(encoding="utf-8"))
    if not isinstance(daily, dict) or daily.get("schema_version") != 2:
        raise ValueError("General daily question schema mismatch")
    if any("adult" in str(k).lower() for d in (status, daily) for k in d):
        raise ValueError("Adult metadata is forbidden in general daily publication")
    if status.get("status") != "published" or status.get("counts") != {"general": 5}:
        raise ValueError("Invalid general daily publication state")
    published = status.get("published_at")
    try:
        timestamp = datetime.fromisoformat(published.replace("Z", "+00:00"))
        day = date.fromisoformat(status["date"])
    except (TypeError, ValueError, KeyError, AttributeError):
        raise ValueError("Invalid general publication date") from None
    if timestamp.tzinfo is None or day.isoformat() != status["date"]:
        raise ValueError("Invalid general publication timestamp")
    if daily.get("date") != status["date"]:
        raise ValueError("General daily publication dates differ")
    identifier = status.get("publication_id")
    if (not isinstance(identifier, str) or not TOKEN.fullmatch(identifier)
            or daily.get("publication_id") != identifier):
        raise ValueError("General daily publication identifier mismatch")
    rows = daily.get("general")
    current = bank.get("questions") if isinstance(bank, dict) and bank.get("source") in (
        "openai", "mixed-reviewed-general") else None
    if not isinstance(rows, list) or len(rows) != 5 or not isinstance(current, list):
        raise ValueError("Invalid general-only daily questions or published bank")
    ids = status.get("general_ids")
    expected_ids = [hashlib.sha256((identifier + ":" + str(i)).encode()).hexdigest()[:24]
                    for i in range(5)]
    if ids != expected_ids:
        raise ValueError("General daily question identifiers differ")
    normalized = [set(), set()]
    for q in rows:
        if (not isinstance(q, list) or len(q) != 4 or not all(
                isinstance(x, str) and x.strip() and len(x) <= 350 and
                not any(c in x for c in ("<", ">", "&", "|", chr(13), chr(10))) for x in q[:2])
                or not isinstance(q[2], list) or len(q[2]) != 4 or
                type(q[3]) is not int or q[3] not in range(4) or
                not all(isinstance(v, str) and v.count("|") == 1 and
                        all(s.strip() and len(s) <= 350 for s in v.split("|"))
                        for v in q[2])):
            raise ValueError("Malformed general daily question")
        for lang in (0, 1):
            key = clean(q[lang])
            if key in normalized[lang]:
                raise ValueError("Repeated general daily question")
            normalized[lang].add(key)
            if len({normalize_option(option.split("|")[lang]) for option in q[2]}) != 4:
                raise ValueError("Repeated general daily answer option")
        if q not in current or general_audience_issue(q) or general_reasoning_issue(q):
            raise ValueError("Unpublished or unsuitable general daily question")
    # New procedural rounds carry replayable specifications and independent
    # solutions. A changed question/key cannot pass on metadata alone.
    if "generation" in status or "verification_specs" in daily:
        from general_daily_generator import verify_publication
        verify_publication(daily, status)
    if "automated_review" in status or "review_policy" in daily:
        from daily_free_publication import digest
        evidence = status.get("automated_review", {})
        if (daily.get("review_policy") != "ai_independent_review_v1" or
                evidence.get("policy") != "ai_independent_review_v1" or
                (type(evidence.get("free_added")) is not int or not 5 <= evidence["free_added"] <= 50) or
                not re.fullmatch(r"[0-9a-f]{64}", str(evidence.get("archive_sha256", ""))) or
                status.get("content_sha256") != digest(daily)):
            raise ValueError("Automatic review publication receipt mismatch")

