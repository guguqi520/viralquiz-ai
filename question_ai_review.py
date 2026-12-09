"""Optional human-invoked OpenAI reviewer for 50-question candidate batches.

Not scheduled. Never generates/publishes questions, accesses Supabase,
modifies source banks, or changes entitlements. Explicit paid confirmation
and output OUTSIDE the public repository are required.
"""
from __future__ import annotations

import argparse
import collections
import json
import os
from pathlib import Path
import urllib.error
import urllib.request

from question_growth import ROOT, assess_batch, free_inventory, load_config, load_private_history

MODEL = "gpt-5.4-mini-2026-03-17"
INPUT_USD_PER_M = 0.75
OUTPUT_USD_PER_M = 4.50
MAX_OUTPUT_TOKENS = 12000
MAX_ESTIMATED_COST_USD = 0.25
MAX_INPUT_BYTES = 180000
ALLOWED_VERDICTS = {"review", "revise", "reject"}


def validate_reviews(value: object, count: int = 50) -> dict:
    if not isinstance(value, dict) or not isinstance(value.get("reviews"), list):
        raise ValueError("Review schema missing")
    reviews = value["reviews"]
    if len(reviews) != count:
        raise ValueError("Missing reviewer decisions")
    seen = set()
    for review in reviews:
        if not isinstance(review, dict) or set(review) != {
            "index", "play_score", "clarity_score", "originality_score",
            "factual_risk", "verdict", "improvement"
        }:
            raise ValueError("Unexpected reviewer fields")
        idx = review["index"]
        if type(idx) is not int or not 0 <= idx < count or idx in seen:
            raise ValueError("Repeated or invalid reviewer index")
        seen.add(idx)
        for field in ("play_score", "clarity_score", "originality_score"):
            n = review[field]
            if type(n) is not int or not 1 <= n <= 5:
                raise ValueError("Invalid reviewer score")
        if review["factual_risk"] not in ("low", "needs_source_check", "high"):
            raise ValueError("Invalid factual risk")
        if review["verdict"] not in ALLOWED_VERDICTS:
            raise ValueError("Invalid review verdict")
        if not isinstance(review["improvement"], str) or not 5 <= len(review["improvement"]) <= 450:
            raise ValueError("Invalid improvement comment")
    return value


def estimate_max_cost(payload: bytes) -> float:
    # Overestimate input tokens by bytes/2 plus fixed overhead.
    input_tokens = (len(payload) + 1) // 2 + 3000
    return (input_tokens * INPUT_USD_PER_M +
            MAX_OUTPUT_TOKENS * OUTPUT_USD_PER_M) / 1_000_000


def review_request(batch: dict, audience: str) -> dict:
    instructions = (
        "You are an exacting quiz editorial reviewer. Evaluate 50 proposed "
        "bilingual questions for playfulness, clarity, originality, fair "
        "difficulty, plausible answer distractors, sensitive-content risk, "
        "and whether claims require independent source verification. "
        "Do not invent facts, assert medical validity, or approve publishing. "
        "Only general-audience candidates are eligible; flag sensitive or "
        "adult material for rejection and independent review. "
        "For each index 0 through 49 give integer scores 1-5, factual_risk "
        "low/needs_source_check/high, verdict review/revise/reject, and "
        "one short practical improvement suggestion. "
        "A score is editorial triage ONLY and cannot grant publication. "
        "Never repeat full questions, answers, personal data or secrets."
    )
    item = {
        "type": "object",
        "properties": {
            "index": {"type": "integer"},
            "play_score": {"type": "integer"},
            "clarity_score": {"type": "integer"},
            "originality_score": {"type": "integer"},
            "factual_risk": {"type": "string", "enum": [
                "low", "needs_source_check", "high"]},
            "verdict": {"type": "string", "enum": [
                "review", "revise", "reject"]},
            "improvement": {"type": "string"},
        },
        "required": ["index", "play_score", "clarity_score",
                     "originality_score", "factual_risk",
                     "verdict", "improvement"],
        "additionalProperties": False,
    }
    schema = {
        "type": "object",
        "properties": {"reviews": {"type": "array", "items": item}},
        "required": ["reviews"],
        "additionalProperties": False,
    }
    # Send only fields needed for editorial scoring. Candidate rows may
    # carry local review notes, user identifiers, or other unrelated metadata.
    fields = ("question", "options", "correct", "explanation", "difficulty",
              "category") if audience == "free" else (
                  "question", "options", "correct", "explanation", "difficulty",
                  "audience_tag", "sources")
    content = [{field: row[field] for field in fields if field in row}
               for row in batch["questions"]]
    return {
        "model": MODEL,
        "store": False,
        "max_output_tokens": MAX_OUTPUT_TOKENS,
        "instructions": instructions,
        "input": json.dumps({
            "audience": audience,
            "content": content,
        }, ensure_ascii=False),
        "text": {
            "format": {
                "type": "json_schema",
                "name": "quiz_editorial_quality_review",
                "strict": True,
                "schema": schema,
            },
        },
    }


def make_review(batch_path: Path, output_path: Path, audience: str,
                confirm_paid: bool,
                premium_history: Path | None = None) -> dict:
    if not confirm_paid:
        raise ValueError("Paid review requires explicit confirmation")
    if output_path.suffix != ".json" or output_path.resolve().is_relative_to(ROOT):
        raise ValueError("Review output must be a private JSON path outside repository")
    if output_path.exists():
        raise ValueError("Refusing to overwrite existing review")
    config = load_config()
    batch = json.loads(batch_path.read_text(encoding="utf-8"))
    if audience == "premium":
        if premium_history is None:
            raise ValueError("Paid Premium review requires private history")
        if batch_path.resolve().is_relative_to(ROOT):
            raise ValueError("Premium candidates must live outside public repository")
        known, translated = load_private_history(premium_history)
    else:
        free = free_inventory()
        known, translated = free["existing_stems"], free["existing_translated_stems"]
    local = assess_batch(batch, audience, known, config, existing_translated=translated)
    # The offline gate tolerates some rejected candidates for triage. The
    # paid reviewer sends the original full batch, so require every row to
    # pass locally before sending any content to an external service.
    if (not local["passes_heuristic_gate"] or
            local["structurally_accepted"] != 50 or local["rejected"] != 0):
        raise ValueError("Candidate quality gate failed; no paid request")
    body = json.dumps(review_request(batch, audience),
                      ensure_ascii=False).encode("utf-8")
    if len(body) > MAX_INPUT_BYTES or estimate_max_cost(body) > MAX_ESTIMATED_COST_USD:
        raise ValueError("AI review request over estimated budget cap")
    key = os.environ.get("OPENAI_API_KEY", "")
    if not key:
        raise ValueError("OpenAI key missing")
    req = urllib.request.Request(
        "https://api.openai.com/v1/responses",
        data=body, method="POST",
        headers={"Authorization": "Bearer " + key,
                 "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            response = json.load(r)
    except urllib.error.HTTPError as e:
        raise ValueError("Review API rejected request: HTTP " + str(e.code)) from None
    if response.get("status") != "completed":
        raise ValueError("AI reviewer did not complete; no file written")
    raw = "".join(
        part.get("text", "")
        for item in response.get("output", [])
        for part in item.get("content", [])
        if part.get("type") == "output_text"
    )
    result = validate_reviews(json.loads(raw))
    usage = response.get("usage", {})
    in_tok, out_tok = usage.get("input_tokens"), usage.get("output_tokens")
    if (type(in_tok) is not int or type(out_tok) is not int or
            (in_tok * INPUT_USD_PER_M +
             out_tok * OUTPUT_USD_PER_M) / 1_000_000 > MAX_ESTIMATED_COST_USD):
        raise ValueError("AI review usage unavailable or beyond budget")
    report = {
        "audience": audience,
        "automatically_published": False,
        "human_review_required": True,
        "clinical_source_verification_required": audience == "premium",
        "estimated_api_cost_usd": round(
            (in_tok * INPUT_USD_PER_M + out_tok * OUTPUT_USD_PER_M) / 1_000_000, 5),
        "summary": dict(collections.Counter(r["verdict"] for r in result["reviews"])),
        "reviews": result["reviews"],
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    # Sensitive editorial feedback is saved only outside the web repository.
    with output_path.open("x", encoding="utf-8") as file:
        json.dump(report, file, ensure_ascii=False, indent=2)
    os.chmod(output_path, 0o600)
    return {
        "review_count": len(result["reviews"]),
        "summary": report["summary"],
        "published": False,
        "output_saved_privately": True,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--audience", choices=["free", "premium"], required=True)
    parser.add_argument("--confirm-paid", action="store_true")
    parser.add_argument("--premium-history-file", type=Path)
    args = parser.parse_args()
    try:
        print(json.dumps(make_review(args.input, args.output,
                                     args.audience, args.confirm_paid,
                                     args.premium_history_file)))
    except (ValueError, OSError, json.JSONDecodeError) as error:
        # Do not print draft content, API key or private report paths.
        raise SystemExit("Private AI review aborted: " +
                         str(error).split("://")[0][:120]) from None


if __name__ == "__main__":
    main()
