"""Offline-only ordinary Premium candidate to private-schema preflight.

Does NOT connect to Supabase, modify a database, publish, or output private
question text. Review input and private history stay outside the public repo.
This is a proposed import shape, not an import command.
"""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path
import re

from question_growth import ROOT, clean, load_private_history, load_config, assess_batch
from premium_learning_content import validate_ladder

CHECKS = ("fact_check", "translation_check", "answer_check", "source_check", "play_value_check")
SAFE_ID = re.compile(r"^gq-[a-z0-9][a-z0-9-]{6,63}$")


def safe_private_json(path: Path, maximum: int = 2_000_000):
    path = path.absolute()
    if path.is_symlink() or path.resolve().is_relative_to(ROOT.resolve()):
        raise ValueError("Private editorial sources cannot be stored in public repository")
    if not path.is_file() or path.stat().st_size > maximum:
        raise ValueError("Private editorial input missing or oversized")
    return json.loads(path.read_text(encoding="utf-8"))


def fingerprint(row: dict) -> str:
    return hashlib.sha256(json.dumps(
        row, sort_keys=True, ensure_ascii=False,
        separators=(",", ":")).encode("utf-8")).hexdigest()


def prepare_private_import(candidates: Path, review: Path, history: Path,
                           private_output: Path | None = None) -> dict:
    """Validate complete immutable private batch and return only non-sensitive counts."""
    batch = safe_private_json(candidates)
    decisions = safe_private_json(review)
    history_stems, history_zh = load_private_history(history)
    if not isinstance(batch, dict) or batch.get("audience") != "premium":
        raise ValueError("Only ordinary Premium candidate batches are permitted")
    rows = batch.get("questions")
    if not isinstance(rows, list) or not 1 <= len(rows) <= 50:
        raise ValueError("Require 1 to 50 private candidates")
    if not isinstance(decisions, dict) or decisions.get("content_bank") != "general_content":
        raise ValueError("Private review must explicitly target general_content")
    reviews = decisions.get("reviews")
    if not isinstance(reviews, list) or len(reviews) != len(rows):
        raise ValueError("Review decisions must exactly match all private candidates")
    # Use the strict 50-row gate for a normal batch, or the strict per-row
    # 1-49 private-only gate for smaller editorial cohorts.
    report = assess_batch(batch, "premium", history_stems, load_config(),
                          existing_translated=history_zh,
                          private_small_batch=len(rows) < 50)
    if not report["passes_heuristic_gate"]:
        raise ValueError("Premium batch failed original quality and dedupe gate")
    seen = set()
    approved = []
    rejected_count = 0
    pending_count = 0
    for pos, (row, decision) in enumerate(zip(rows, reviews)):
        if not isinstance(row, dict) or not isinstance(decision, dict):
            raise ValueError("Malformed candidate or review")
        if set(decision) != {"position", "candidate_sha256", "question_id",
                              "decision", *CHECKS, "review_notes"}:
            raise ValueError("Review schema must match exact candidate identity and checks")
        if type(decision["position"]) is not int or decision["position"] != pos:
            raise ValueError("Reordered or missing reviews")
        if decision["candidate_sha256"] != fingerprint(row):
            raise ValueError("Candidate changed after editorial review")
        qid = decision["question_id"]
        if (not isinstance(qid, str) or not SAFE_ID.fullmatch(qid)
                or qid != "gq-" + decision["candidate_sha256"][:24] or qid in seen):
            raise ValueError("Invalid or duplicate private question ID")
        seen.add(qid)
        if decision["decision"] not in ("APPROVE", "REJECT", "PENDING"):
            raise ValueError("Invalid editorial decision")
        # Reviews remain immutable even for rows not yet ready to be decided.
        # Partial checks are permitted for PENDING, but NEVER treated as approval.
        if decision["decision"] == "PENDING":
            if any(decision[key] not in ("PENDING", "PASS", "FAIL") for key in CHECKS):
                raise ValueError("Invalid incomplete editorial check")
            pending_count += 1
        if not isinstance(decision["review_notes"], str) or len(decision["review_notes"]) > 1000:
            raise ValueError("Invalid review notes")
        if decision["decision"] == "REJECT":
            if not decision["review_notes"].strip():
                raise ValueError("Rejected question must include a reason")
            rejected_count += 1
            continue
        if decision["decision"] == "PENDING":
            continue
        # A known novelty warning is not resolved by ticking human checks.
        # Keep the original candidate/QA evidence immutable; rewritten items
        # require fresh hashes and an independent editorial decision.
        if any(row.get(key) is not None and row.get(key) is not False and row.get(key) != ""
               for key in ("editorial_novelty_warning", "editorial_duplicate_warning")):
            raise ValueError("Unresolved Premium editorial duplicate warning")
        if any(decision[key] != "PASS" for key in CHECKS):
            raise ValueError("Approval requires all five human review checks PASS")
        question, options, explanation = row["question"], row["options"], row["explanation"]
        if row.get("audience_tag") != "general":
            raise ValueError("Adult content cannot enter general_content")
        if not all(isinstance(v, str) and 12 <= len(v.strip()) <= 350 for v in question[:1]):
            raise ValueError("Question incompatible with installed schema")
        if not 3 <= len(question[1].strip()) <= 350:
            raise ValueError("Question translation incompatible with installed schema")
        if not all(isinstance(v, str) and 12 <= len(v.strip()) <= 900 for v in explanation[:1]):
            raise ValueError("Explanation incompatible with installed schema")
        if not 3 <= len(explanation[1].strip()) <= 900:
            raise ValueError("Translation incompatible with installed schema")
        if not isinstance(row["correct"], int) or type(row["correct"]) is not int or not 0 <= row["correct"] < 4:
            raise ValueError("Answer index incompatible with installed schema")
        if not isinstance(options, list) or len(options) != 4 or any(
                not isinstance(pair, list) or len(pair) != 2 or
                any(not isinstance(value, str) or not value.strip() for value in pair)
                for pair in options):
            raise ValueError("Four nonempty bilingual options are required")
        # Tiered hints must survive private import; otherwise the Premium
        # learning experience would silently lose the paid teaching value.
        validate_ladder(row)
        sources = row.get("sources")
        if (not isinstance(sources,list) or not 1 <= len(sources) <= 3
                or any(not isinstance(url,str) or not url.startswith("https://")
                       for url in sources)):
            raise ValueError("Reviewed HTTPS method sources required")
        # In-memory DB shape only, deliberately never persisted or printed.
        approved.append({
            "question_id": qid, "audience": "general",
            "question_en": question[0], "question_zh": question[1],
            "options_en": [pair[0] for pair in options],
            "options_zh": [pair[1] for pair in options],
            "correct_index": row["correct"],
            "explanation_en": explanation[0],
            "explanation_zh": explanation[1],
            "hints_en": [hint[0] for hint in row["hints"]],
            "hints_zh": [hint[1] for hint in row["hints"]],
            "source_urls": sources,
            "editorial_status": "pending_review", "is_published": False,
        })
    staged = False
    if private_output is not None:
        if not approved:
            raise ValueError("Cannot stage an empty approved Premium batch")
        target = private_output.absolute()
        repo = ROOT.resolve()
        if target.is_symlink() or target.resolve().is_relative_to(repo):
            raise ValueError("Private staging cannot write inside public repository")
        package = {
            "schema_version": 1,
            "status": "PRIVATE_PENDING_SERVER_REVIEW_NOT_IMPORTABLE",
            "content_bank": "general_content",
            "source_sha256": hashlib.sha256(candidates.read_bytes()).hexdigest(),
            "review_sha256": hashlib.sha256(review.read_bytes()).hexdigest(),
            "human_approved_count": len(approved),
            "rejected_count": rejected_count,
            "pending_count": pending_count,
            "partial_human_review": pending_count > 0,
            "rows": approved,
            "database_written": False,
            "publication_authorized": False,
            "membership_access_granted": False,
            "adult_access": False,
        }
        target.parent.mkdir(parents=True, exist_ok=True)
        # No overwrite, including symlinks and concurrent executions.
        with target.open("x", encoding="utf-8") as f:
            json.dump(package, f, ensure_ascii=False, indent=2)
            f.write("\n")
        staged = True
    return {
        "status": "OFFLINE_PRIVATE_IMPORT_PREFLIGHT_ONLY",
        "content_bank": "general_content",
        "submitted": len(rows), "approved_by_editor": len(approved),
        "rejected_by_editor": rejected_count,
        "pending_by_editor": pending_count,
        "partial_human_review": pending_count > 0,
        "schema_compatible_rows": len(approved),
        "private_staging_written": staged,
        "database_written": False, "published": False,
        "membership_access_granted": False, "adult_access": False,
        "requires_separate_write_approval": True,
        "requires_independent_server_side_editorial_record": True,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidates", type=Path, required=True)
    parser.add_argument("--review", type=Path, required=True)
    parser.add_argument("--private-history", type=Path, required=True)
    parser.add_argument("--private-output", type=Path,
                        help="Optional private-only approved packet; never a DB import")
    a = parser.parse_args()
    print(json.dumps(prepare_private_import(a.candidates, a.review, a.private_history,
                                           a.private_output), sort_keys=True))


if __name__ == "__main__":
    main()
