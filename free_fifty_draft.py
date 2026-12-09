"""Fifty general-audience AI puzzle DRAFTS per calendar day, never auto-published.

Five API calls of ten original bilingual questions each. The whole day's
maximum possible modeled cost is durably reserved BEFORE the first request.
No retries, no adult material, no customer/billing or publication changes.
"""
from __future__ import annotations
import argparse
from datetime import date
import hashlib
import json
import math
import os
from pathlib import Path
import re
import subprocess
import urllib.request
from free_only_draft import (
    MODEL, INPUT_USD_PER_M, OUTPUT_USD_PER_M, validated_rows,
    public_baseline, perth_day, clean,
)

ROOT = Path(__file__).resolve().parent
LEDGER = ".free-fifty-state/ledger.json"
QUESTIONS_PER_BATCH = 10
BATCH_COUNT = 5
TARGET = QUESTIONS_PER_BATCH * BATCH_COUNT
MAX_TOKENS = 6500
MAX_INPUT_BYTES = 12500
RESERVED_DAY_USD = 0.18
CAP_MONTH_USD = 4.50
CAP_TOTAL_USD = 5.00


def valid_day(value: object) -> bool:
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        return False
    try:
        return date.fromisoformat(value).isoformat() == value
    except ValueError:
        return False


def ledger(root: Path) -> dict:
    path = root / LEDGER
    data = json.loads(path.read_text()) if path.is_file() else {"schema_version": 1, "days": {}}
    if data.get("schema_version") != 1 or not isinstance(data.get("days"), dict):
        raise ValueError("Invalid fifty-question budget ledger")
    fingerprints = data.get("fingerprints", [])
    if not isinstance(fingerprints, list) or len(fingerprints) > 5000 or len(fingerprints) != len(set(fingerprints)) or any(
        not isinstance(item, str) or not re.fullmatch(r"[0-9a-f]{64}", item)
        for item in fingerprints
    ):
        raise ValueError("Invalid previous unpublished free draft fingerprint history")
    for key, row in data["days"].items():
        if not valid_day(key) or not isinstance(row, dict) or row.get("reserved_usd") != RESERVED_DAY_USD or row.get("state") not in ("reserved", "generated", "failed"):
            raise ValueError("Invalid reserved daily spend record")
    return data


def inspect(root: Path = ROOT, day: str | None = None) -> dict:
    day = day or perth_day()
    if not valid_day(day):
        raise ValueError("Invalid generation date")
    records = ledger(root)["days"]
    total = round(sum(r["reserved_usd"] for r in records.values()), 6)
    month = round(sum(r["reserved_usd"] for d, r in records.items() if d[:7] == day[:7]), 6)
    output = root / "drafts" / f"free-fifty-{day}.json"
    permitted = (
        day not in records and not output.exists()
        and total + RESERVED_DAY_USD <= CAP_TOTAL_USD + 1e-9
        and month + RESERVED_DAY_USD <= CAP_MONTH_USD + 1e-9
    )
    return {
        "day": day, "target_unreviewed_questions": TARGET,
        "already_reserved": day in records,
        "can_reserve": permitted,
        "reserved_total_usd": total, "reserved_this_month_usd": month,
        "max_new_reservation_usd": RESERVED_DAY_USD,
        "public_publishing_allowed": False,
        "adult_or_premium_content_allowed": False,
    }


def reserve(root: Path = ROOT, day: str | None = None) -> dict:
    day = day or perth_day()
    if not inspect(root, day)["can_reserve"]:
        raise ValueError("Already reserved, existing artifact, or hard spending cap reached")
    records = ledger(root)
    records["days"][day] = {"reserved_usd": RESERVED_DAY_USD, "state": "reserved"}
    dest = root / LEDGER
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(records, indent=2) + "\n", encoding="utf-8")
    return {"day": day, "reserved_usd": RESERVED_DAY_USD, "published": False}


def request(day: str, number: int) -> bytes:
    if not valid_day(day) or not 0 <= number < BATCH_COUNT:
        raise ValueError("Invalid generation batch")
    schema = {"type": "object", "properties": {"questions": {
        "type": "array", "items": {"type": "object", "properties": {
            "question": {"type": "array", "items": {"type": "string"}},
            "options": {"type": "array", "items": {"type": "array", "items": {"type": "string"}}},
            "correct": {"type": "integer"},
            "explanation": {"type": "array", "items": {"type": "string"}},
            "category": {"type": "string", "enum": ["logic", "trivia"]},
            "difficulty": {"type": "string", "enum": ["easy", "medium", "hard"]},
        }, "required": ["question", "options", "correct", "explanation", "category", "difficulty"],
        "additionalProperties": False}
    }}, "required": ["questions"], "additionalProperties": False}
    categories = ["logic and spatial reasoning", "lateral thinking and practical reasoning",
                  "trivia and scientific reasoning", "reasoning puzzles and combinatorics",
                  "general knowledge and playful word reasoning"]
    instructions = (
        f"Draft exactly TEN ORIGINAL general-audience bilingual puzzles for ViralQuiz. "
        f"Day {day}, batch {number+1} of 5, theme {categories[number]}. "
        "Each puzzle self-contained, genuinely varied, short, entertaining, clear, with one "
        "provably correct choice and three plausible but false options. "
        "Use four DISTINCT options. Fields: question [English, Simplified Chinese], "
        "options list of 4 [English, Chinese] pairs, correct index 0..3, "
        "explanation [English, Chinese], category logic or trivia, difficulty easy/medium/hard. "
        "Avoid simplistic repeated arithmetic, ambiguous trick questions and unverifiable claims. "
        "Do not copy famous copyrighted riddle wording or use brands, celebrity names, "
        "medical, adult, sexual, violent, harmful, financial or personalized predictive advice. "
        "No HTML, markdown, vertical bars, or line breaks within values. "
        "Output 10 only, in the JSON schema, unpublished material requiring editorial approval."
    )
    data = {
        "model": MODEL, "store": False, "max_output_tokens": MAX_TOKENS,
        "instructions": instructions, "input": "Produce exactly ten independently solvable puzzles.",
        "text": {"format": {"type": "json_schema", "name": "free_fifty_draft",
                             "strict": True, "schema": schema}}
    }
    payload = json.dumps(data, ensure_ascii=False).encode("utf-8")
    if len(payload) > MAX_INPUT_BYTES:
        raise ValueError("Input exceeds safe request limit")
    worst = (len(payload) * INPUT_USD_PER_M + MAX_TOKENS * OUTPUT_USD_PER_M) / 1_000_000
    if BATCH_COUNT * worst > RESERVED_DAY_USD:
        raise ValueError("Worst-case five-request budget exceeds durable reservation")
    return payload


def extract(response: dict) -> list:
    if response.get("status") != "completed":
        raise ValueError("OpenAI response was incomplete")
    content = "".join(part.get("text", "") for item in response.get("output", [])
                      for part in item.get("content", []) if part.get("type") == "output_text")
    body = json.loads(content)
    result = body.get("questions")
    if not isinstance(result, list) or len(result) != QUESTIONS_PER_BATCH:
        raise ValueError("Exactly ten returned questions required")
    return result


def preflight(root: Path = ROOT, day: str | None = None) -> dict:
    """Non-spending readiness check before any budget ledger reservation.

    Does not contact OpenAI or echo credentials. Checks the same local
    snapshot and request ceilings used by the scheduled generator.
    """
    day = day or perth_day()
    status = inspect(root, day)
    if not status["can_reserve"]:
        return {"ready": False, "reason": "budget_or_day_reserved",
                "paid_request_made": False, "ledger_changed": False}
    key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not key.startswith("sk-") or len(key) < 20:
        return {"ready": False, "reason": "api_key_missing_or_invalid",
                "paid_request_made": False, "ledger_changed": False}
    try:
        bodies = [request(day, i) for i in range(BATCH_COUNT)]
        known = public_baseline(root)
        if not known or len(bodies) != BATCH_COUNT:
            raise ValueError("Free public baseline not usable")
    except (ValueError, OSError, KeyError, TypeError):
        return {"ready": False, "reason": "request_or_public_bank_invalid",
                "paid_request_made": False, "ledger_changed": False}
    return {"ready": True, "reason": "offline_preflight_passed",
            "request_batch_count": BATCH_COUNT, "target": TARGET,
            "max_reserved_usd": RESERVED_DAY_USD,
            "paid_request_made": False, "ledger_changed": False}


def generate(root: Path = ROOT, day: str | None = None, confirm_paid: bool = False, sender=None) -> dict:
    day = day or perth_day()
    if not confirm_paid:
        raise ValueError("Explicit paid generation flag required")
    state = ledger(root)
    row = state["days"].get(day)
    if not row or row["state"] != "reserved":
        raise ValueError("Missing unused durable reservation")
    if os.getenv("GITHUB_ACTIONS") == "true":
        expected = os.getenv("FREE_FIFTY_RESERVATION_COMMIT", "")
        if not re.fullmatch("[0-9a-f]{40}", expected):
            raise ValueError("Precommitted reservation SHA required")
        head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip()
        if head != expected:
            raise ValueError("Runner checkout differs from reserved commit")
    key = os.getenv("OPENAI_API_KEY", "").strip()
    if not key.startswith("sk-"):
        raise ValueError("OpenAI API key unavailable")
    output = root / "drafts" / f"free-fifty-{day}.json"
    recovery = root / "drafts" / f"free-fifty-recovery-{day}.json"
    if output.exists() or recovery.exists():
        raise ValueError("Daily fifty draft already present")
    bodies = [request(day, i) for i in range(BATCH_COUNT)]
    # Reservation is consumed before any network call and never automatically retried.
    row["state"] = "failed"
    (root / LEDGER).write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
    sender = sender or urllib.request.urlopen
    known = public_baseline(root)
    previous_fingerprints = set(state.get("fingerprints", []))
    newly_generated_fingerprints = set()
    generated = []
    rejected = 0
    used_usd = 0.0
    for i, payload in enumerate(bodies):
        req = urllib.request.Request(
            "https://api.openai.com/v1/responses", data=payload, method="POST",
            headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
        with sender(req, timeout=120) as resp:
            result = json.load(resp)
        usage = result.get("usage", {})
        inp, out = usage.get("input_tokens"), usage.get("output_tokens")
        if type(inp) is not int or type(out) is not int or inp < 0 or out < 0:
            raise ValueError("Unverifiable paid API usage")
        price = (inp * INPUT_USD_PER_M + out * OUTPUT_USD_PER_M) / 1_000_000
        used_usd += price
        if used_usd > RESERVED_DAY_USD + 1e-9:
            raise ValueError("AI usage exceeded fixed reservation; abort")
        candidates = extract(result)
        # One malformed or repeated puzzle must never discard the other valid
        # drafts that were already paid for. Every accepted row passes the
        # exact same audience, answer and bilingual checks as the five-row path.
        for candidate in candidates:
            try:
                approved = validated_rows([candidate], known, expected_count=1)
                q = approved[0]
                new_keys = [clean(value) for value in q["question"]]
                hashes = [hashlib.sha256(key.encode("utf-8")).hexdigest()
                          for key in new_keys]
                if any(h in previous_fingerprints or h in newly_generated_fingerprints
                       for h in hashes):
                    raise ValueError("Previously generated free question repeated")
            except (ValueError, TypeError, KeyError, IndexError):
                rejected += 1
                continue
            newly_generated_fingerprints.update(hashes)
            known.update(new_keys)
            generated.append(q)
        # The paid request has already happened. Preserve successfully
        # validated unpublished questions after EVERY completed batch so a
        # later timeout cannot erase paid work. This is recovery-only data:
        # neither editorial release tooling nor the public site accepts it.
        if generated:
            recovery.parent.mkdir(parents=True, exist_ok=True)
            recovery.write_text(json.dumps({
                "schema_version": 1, "audience": "free",
                "status": "INCOMPLETE_FREE_AI_DRAFT_RECOVERY_NOT_PUBLISHABLE",
                "publication_authorized": False,
                "requires_manual_recovery_review": True,
                "date": day, "requested_count": TARGET,
                "completed_batches": i + 1,
                "accepted_count": len(generated),
                "rejected_count": rejected,
                "questions": generated,
                "estimated_api_cost_usd": round(used_usd, 6),
            }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if not generated:
        raise ValueError("All generated candidates rejected; no review artifact")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps({
        "schema_version": 1, "audience": "free", "status": "AI_GENERATED_REQUIRES_HUMAN_EDITORIAL_REVIEW",
        "publication_authorized": False, "date": day, "questions": generated,
        "requested_count": TARGET, "accepted_count": len(generated),
        "rejected_count": rejected,
        "estimated_api_cost_usd": round(used_usd, 6),
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    row["state"] = "generated"
    state["fingerprints"] = sorted(previous_fingerprints | newly_generated_fingerprints)
    (root / LEDGER).write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
    recovery.unlink(missing_ok=True)  # Final complete draft supersedes recovery.
    return {"drafted": len(generated), "rejected": rejected, "target": TARGET, "published": False, "estimated_api_cost_usd": round(used_usd, 6)}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["inspect", "preflight", "reserve", "generate"])
    parser.add_argument("--confirm-paid", action="store_true")
    args = parser.parse_args()
    try:
        if args.command == "inspect": result = inspect()
        elif args.command == "preflight": result = preflight()
        elif args.command == "reserve": result = reserve()
        else: result = generate(confirm_paid=args.confirm_paid)
        print(json.dumps(result, sort_keys=True))
    except (ValueError, OSError, KeyError, TypeError) as exc:
        raise SystemExit("Fifty free drafts stopped: " + type(exc).__name__) from None


if __name__ == "__main__":
    main()
