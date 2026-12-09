"""Free general-audience AI puzzle drafts only. Never unlock or publish.

Only a GitHub workflow with a durable, pre-committed reservation should call
'generate --confirm-paid'. 'inspect' and validation never contact OpenAI.
"""
from __future__ import annotations
import argparse
from datetime import date, datetime
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import urllib.error
import urllib.request
from zoneinfo import ZoneInfo

from question_growth import clean, free_inventory, near_duplicate
from ai_audience import general_audience_issue
from ai_reasoning import general_reasoning_issue

ROOT = Path(__file__).resolve().parent
MODEL = "gpt-5.4-mini-2026-03-17"
INPUT_USD_PER_M = 0.75
OUTPUT_USD_PER_M = 4.50
MAX_OUTPUT_TOKENS = 3500
RESERVATION_USD = 0.035
TOTAL_RESERVED_CAP_USD = 5.0
MONTHLY_RESERVED_CAP_USD = 0.70
MAX_INPUT_BYTES = 16000
KINDS = ("logic", "trivia")
LEDGER = ".free-draft-state/ledger.json"
DATE_FORMAT = r"[0-9]{4}-[0-9]{2}-[0-9]{2}"


def valid_day(value: object) -> bool:
    if not isinstance(value, str) or not re.fullmatch(DATE_FORMAT, value):
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def perth_day() -> str:
    return datetime.now(ZoneInfo("Australia/Perth")).date().isoformat()


def public_baseline(root: Path) -> set[str]:
    known = free_inventory(root)
    stems = known["existing_stems"] + known["existing_translated_stems"]
    for path in sorted((root / "drafts").glob("free-*.json")) + sorted(
            (root / "drafts").glob("viral-original-puzzle-prototypes-*.json")):
        if path.is_symlink() or path.resolve().parent != (root / "drafts").resolve():
            raise ValueError("Unsafe candidate inventory path")
        value = json.loads(path.read_text(encoding="utf-8"))
        for item in value.get("questions", []):
            q = item.get("question", [])
            if isinstance(q, list) and len(q) == 2:
                stems += q
    return {clean(s) for s in stems}


def validated_rows(rows: object, known: set[str], expected_count: int = 5) -> list[dict]:
    if type(expected_count) is not int or not 1 <= expected_count <= 5:
        raise ValueError("Invalid bounded draft validation count")
    if not isinstance(rows, list) or len(rows) != expected_count:
        raise ValueError("Expected bounded draft puzzle count")
    seen = set()
    clean_rows = []
    for row in rows:
        if not isinstance(row, dict) or set(row) != {
            "question", "options", "correct", "explanation", "category", "difficulty"
        }:
            raise ValueError("Invalid general-audience puzzle fields")
        question, options, explanation = row["question"], row["options"], row["explanation"]
        if (not isinstance(question, list) or len(question) != 2 or
                not isinstance(explanation, list) or len(explanation) != 2 or
                not all(isinstance(v, str) and 6 <= len(v.strip()) <= 350 for v in question) or
                not all(isinstance(v, str) and 10 <= len(v.strip()) <= 850 for v in explanation) or
                not isinstance(options, list) or len(options) != 4 or
                any(not isinstance(o, list) or len(o) != 2 or
                    any(not isinstance(v, str) or not 1 <= len(v.strip()) <= 160 for v in o)
                    for o in options) or
                type(row["correct"]) is not int or not 0 <= row["correct"] <= 3 or
                row["category"] not in KINDS or
                row["difficulty"] not in ("easy", "medium", "hard")):
            raise ValueError("Malformed bilingual general-audience puzzle")
        normalized = [clean(value) for value in question]
        if (any(len(value) < 8 or value in known or value in seen for value in normalized) or
                any(near_duplicate(value, old, .94)
                    for value in normalized for old in known
                    if len(value) >= 18 and len(old) >= 18) or
                any(len({clean(o[lang]) for o in options}) != 4 for lang in range(2))):
            raise ValueError("Duplicate or ambiguous free puzzle")
        browser_row = [question[0], question[1],
                       [a + "|" + b for a,b in options], row["correct"]]
        if (general_audience_issue(browser_row, explanation) or
                general_reasoning_issue(browser_row, explanation)):
            raise ValueError("Unsafe or unsupported general-audience reasoning puzzle")
        # Fail closed on markup that browser renders as HTML and delimiter collisions.
        if any(any(ch in value for ch in "<>&|\r\n") for value in
               question + explanation + [text for pair in options for text in pair]):
            raise ValueError("Browser-incompatible puzzle text")
        seen.update(normalized)
        clean_rows.append(row)
    return clean_rows


def read_ledger(root: Path) -> dict:
    path = root / LEDGER
    value = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {
        "schema_version": 1, "reservations": {}
    }
    if not isinstance(value, dict) or value.get("schema_version") != 1 or not isinstance(
            value.get("reservations"), dict):
        raise ValueError("Free draft spend ledger invalid")
    for date, record in value["reservations"].items():
        if not valid_day(date) or not isinstance(record, dict) or (
                record.get("reserved_usd") != RESERVATION_USD) or (
                record.get("state") not in ("reserved", "generated", "failed")):
            raise ValueError("Untrusted free draft spend reservation")
    history = value.get("fingerprints", [])
    if (not isinstance(history, list) or len(history) > 5000 or
            any(not isinstance(item, str) or
                not re.fullmatch(r"[0-9a-f]{64}", item) for item in history) or
            len(history) != len(set(history))):
        raise ValueError("Invalid previous free draft fingerprint history")
    return value


def inspect(root: Path = ROOT, day: str | None = None) -> dict:
    day = day or perth_day()
    if not valid_day(day):
        raise ValueError("Invalid date")
    ledger = read_ledger(root)
    entries = ledger["reservations"]
    total = round(sum(v["reserved_usd"] for v in entries.values()), 6)
    month = round(sum(v["reserved_usd"] for k,v in entries.items()
                      if k.startswith(day[:7])), 6)
    existing = (root / "drafts" / ("free-daily-ai-" + day + ".json")).exists()
    return {
        "date": day, "already_reserved": day in entries,
        "already_exists": existing, "estimated_max_reserved_total_usd": total,
        "estimated_max_reserved_month_usd": month,
        "can_reserve": (day not in entries and not existing and
                        total + RESERVATION_USD <= TOTAL_RESERVED_CAP_USD + 1e-8 and
                        month + RESERVATION_USD <= MONTHLY_RESERVED_CAP_USD + 1e-8),
        "public_publishing_allowed": False,
        "premium_or_adult_generation_allowed": False,
    }


def reserve(root: Path = ROOT, day: str | None = None) -> dict:
    day = day or perth_day()
    status = inspect(root, day)
    if not status["can_reserve"]:
        raise ValueError("Free AI draft is already reserved or budget capped")
    ledger = read_ledger(root)
    ledger["reservations"][day] = {
        "reserved_usd": RESERVATION_USD, "state": "reserved"
    }
    path = root / LEDGER
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(ledger, indent=2) + "\n", encoding="utf-8")
    return {"date": day, "reserved_usd": RESERVATION_USD, "published": False}


def request_body(day: str) -> bytes:
    schema = {"type": "object", "properties": {"questions": {
        "type": "array", "items": {
            "type": "object", "properties": {
                "question": {"type": "array", "items": {"type": "string"}},
                "options": {"type": "array", "items": {
                    "type": "array", "items": {"type": "string"}}},
                "correct": {"type": "integer"},
                "explanation": {"type": "array", "items": {"type": "string"}},
                "category": {"type": "string", "enum": list(KINDS)},
                "difficulty": {"type": "string", "enum": ["easy", "medium", "hard"]},
            },
            "required": ["question","options","correct","explanation",
                         "category","difficulty"],
            "additionalProperties": False,
        }},
        }, "required": ["questions"], "additionalProperties": False}
    prompt = (
        "Generate exactly 5 NEW, independently authored, fair, original bilingual "
        "EN/Chinese five-minute brain teasers for ViralQuiz. Categories logic or trivia. "
        "Make each puzzle self-contained with one provably correct answer and three "
        "plausible, distinct distractors; vary reasoning types. Provide each question, "
        "each option and explanation as [English, Simplified Chinese]. "
        "Return EXACTLY four options, an integer correct index 0..3. "
        "No adult/18+, sexual, medical, violent, personal, financial advice, "
        "licensed franchise, trademarked character or copied viral puzzle text. "
        "No fake popularity statistics. All questions must be understandable alone. "
        "The editorial day seed is " + day + ". This is UNPUBLISHED HUMAN-REVIEW MATERIAL."
    )
    data = {"model": MODEL, "store": False, "max_output_tokens": MAX_OUTPUT_TOKENS,
            "instructions": prompt, "input": "Draft five entirely original quizzes.",
            "text": {"format": {"type": "json_schema",
                    "name": "unpublished_free_bilingual_puzzles",
                    "strict": True, "schema": schema}}}
    encoded = json.dumps(data, ensure_ascii=False).encode("utf-8")
    # Conservative byte-as-token over-estimation before any paid call.
    maximum = (len(encoded) * INPUT_USD_PER_M +
               MAX_OUTPUT_TOKENS * OUTPUT_USD_PER_M) / 1_000_000
    if len(encoded) > MAX_INPUT_BYTES or maximum > RESERVATION_USD:
        raise ValueError("Unsafe request budget estimate")
    return encoded


def generate(root: Path = ROOT, day: str | None = None, confirm_paid: bool = False,
             sender=None) -> dict:
    day = day or perth_day()
    if not confirm_paid:
        raise ValueError("Paid draft generation requires approval flag")
    ledger = read_ledger(root)
    entry = ledger["reservations"].get(day)
    if not entry or entry["state"] != "reserved":
        raise ValueError("No current unused pre-committed reservation")
    if os.environ.get("GITHUB_ACTIONS") == "true":
        expected = os.environ.get("FREE_DRAFT_RESERVATION_COMMIT", "")
        if not re.fullmatch("[a-f0-9]{40}", expected):
            raise ValueError("Prepaid draft reservation commit missing")
        head = subprocess.check_output(["git","rev-parse","HEAD"],
                                       cwd=root,text=True).strip()
        if head != expected:
            raise ValueError("Draft reservation not checked out at committed HEAD")
    key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not key or not key.startswith("sk-"):
        raise ValueError("Missing configured OpenAI key")
    path = root / "drafts" / ("free-daily-ai-" + day + ".json")
    if path.exists():
        raise ValueError("Free draft already exists")
    body = request_body(day)
    # Mark the reservation used BEFORE the network request; never retry it.
    entry["state"] = "failed"
    (root / LEDGER).write_text(json.dumps(ledger,indent=2)+"\n",encoding="utf-8")
    request = urllib.request.Request(
        "https://api.openai.com/v1/responses",data=body,method="POST",
        headers={"Authorization":"Bearer "+key,"Content-Type":"application/json"})
    try:
        sender = sender or urllib.request.urlopen
        with sender(request,timeout=120) as response:
            payload = json.load(response)
        if payload.get("status") != "completed":
            raise ValueError("Generation not completed")
        content = "".join(part.get("text","") for item in payload.get("output",[])
                          for part in item.get("content",[])
                          if part.get("type") == "output_text")
        parsed = json.loads(content)
        accepted = validated_rows(parsed["questions"], public_baseline(root))
        previous = set(ledger.get("fingerprints", []))
        fingerprints = [hashlib.sha256(clean(text).encode("utf-8")).hexdigest()
                        for row in accepted for text in row["question"]]
        if any(fp in previous for fp in fingerprints):
            raise ValueError("Already generated free puzzle repeated across days")
        usage = payload.get("usage", {})
        i, o = usage.get("input_tokens"), usage.get("output_tokens")
        if (type(i) is not int or type(o) is not int or i < 0 or o < 0 or
                (i*INPUT_USD_PER_M+o*OUTPUT_USD_PER_M)/1_000_000 >
                RESERVATION_USD):
            raise ValueError("Unexpected API usage; draft not saved")
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_text(json.dumps({
            "schema_version":1, "audience":"free",
            "publication_authorized":False,
            "status":"AI_GENERATED_REQUIRES_HUMAN_EDITORIAL_REVIEW",
            "date":day,"questions":accepted,
            "estimated_api_cost_usd":round(
                (i*INPUT_USD_PER_M+o*OUTPUT_USD_PER_M)/1_000_000,6),
        },ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
        entry["state"]="generated"
        ledger["fingerprints"] = sorted(previous.union(fingerprints))
        (root/LEDGER).write_text(json.dumps(ledger,indent=2)+"\n",encoding="utf-8")
        return {"drafted":len(accepted),"published":False,
                "estimated_api_cost_usd":round(
                    (i*INPUT_USD_PER_M+o*OUTPUT_USD_PER_M)/1_000_000,6)}
    except (urllib.error.HTTPError, urllib.error.URLError) as exc:
        raise ValueError("Free-only AI request failed (no retry): "+
                         type(exc).__name__) from None


def main() -> None:
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command",choices=("inspect","reserve","generate"))
    parser.add_argument("--confirm-paid",action="store_true")
    args=parser.parse_args()
    try:
        if args.command=="inspect": result=inspect()
        elif args.command=="reserve": result=reserve()
        else: result=generate(confirm_paid=args.confirm_paid)
        print(json.dumps(result,sort_keys=True))
    except (OSError,ValueError,KeyError,TypeError) as exc:
        raise SystemExit("Free-only draft stopped: "+str(exc)[:180]) from None


if __name__=="__main__":
    main()
