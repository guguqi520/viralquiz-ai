"""ViralQuiz growth inventory and OFFLINE candidate quality gate.

Never generates, purchases API tokens, publishes, or accesses private Supabase.
Private candidate text stays on the machine where this command is executed.
Only counts and rejection codes are printed; no private questions/answers.
"""
from __future__ import annotations

import argparse
import collections
import difflib
import json
from pathlib import Path
import re
import unicodedata

ROOT = Path(__file__).resolve().parent
CONFIG = ROOT / "question-growth-config.json"
ALLOWED_CATEGORIES = {"logic", "trivia", "visual", "personality"}
ALLOWED_DIFFICULTY = {"easy", "medium", "hard"}
ALLOWED_PREMIUM_AUDIENCE = {"general"}
ID_SAFE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,47}$")


def clean(text: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFKC", text).casefold()
        if c.isalnum()
    )


def template(text: str) -> str:
    # Detect obvious templated numerical/choice spam; not semantic fact review.
    text = unicodedata.normalize("NFKC", text).casefold()
    text = re.sub(r"\d+", "#", text)
    return re.sub(r"\W+", "", text)


def reasoning_template(text: str) -> str:
    """Conservative repeated-solution-pattern key for ordinary Premium.

    Discards only the scene-setting opening and numerical parameters, while
    preserving the substantive puzzle instruction. This is a review signal,
    not a substitute for editorial judgment or semantic originality scoring.
    """
    value = unicodedata.normalize("NFKC", text).casefold().strip()
    value = re.sub(
        r"^(?:at|in|during|inside|near)\s+(?:a|an|the)\s+[^,.!?]{3,55},\s*",
        "at setting, ", value,
    )
    value = re.sub(r"\d+(?:\.\d+)?", "#", value)
    return re.sub(r"\W+", "", value)


def near_duplicate(first: str, second: str, threshold: float) -> bool:
    """Exact SequenceMatcher decision, with safe upper-bound short circuits.

    real_quick_ratio and quick_ratio can overestimate, but NEVER
    underestimate ratio. A rejected upper bound means full matching cannot
    reach the threshold; a passing bound still runs the original exact test.
    """
    matcher = difflib.SequenceMatcher(None, first, second)
    return (matcher.real_quick_ratio() >= threshold
            and matcher.quick_ratio() >= threshold
            and matcher.ratio() >= threshold)


def load_config() -> dict:
    config = json.loads(CONFIG.read_text(encoding="utf-8"))
    if config.get("schema_version") != 1:
        raise ValueError("Unsupported growth configuration")
    for audience in ("free", "premium"):
        section = config[audience]
        if section["initial_target"] < 1 or section["daily_candidate_target"] != 50:
            raise ValueError("Unexpected target configuration")
        if section["automatic_publication_enabled"] is not False or section["automatic_generation_enabled"] is not False:
            raise ValueError("Unsafe automatic growth flag; no review bypass")
    if (config["premium"].get("content_bank") != "general_content"
            or config["premium"].get("adult_18_plus_content_allowed_in_private_review") is not False):
        raise ValueError("Ordinary Premium growth must exclude legacy adult content")
    # Ordinary puzzles are for all ages. Age checks belong solely to a
    # separately governed adult service, never the general member catalog.
    if config["premium"].get("age_verification_required_for_access") is not False:
        raise ValueError("General Premium must not inherit adult age verification")
    if config["premium"].get("general_account_login_required") is not True:
        raise ValueError("General Premium must retain authenticated member login")
    return config


def free_inventory(root: Path = ROOT) -> dict:
    source = (root / "questions.js").read_text(encoding="utf-8")
    marker = "const data = "
    if not source.startswith(marker):
        raise ValueError("Cannot parse reviewed base question bank")
    categories, end = json.JSONDecoder().raw_decode(source[len(marker):])
    if not isinstance(categories, list) or not all(
        isinstance(group, dict) and isinstance(group.get("q"), list)
        for group in categories
    ):
        raise ValueError("Invalid base question bank")
    ai = json.loads((root / "ai-questions.json").read_text(encoding="utf-8"))
    if not isinstance(ai.get("questions"), list):
        raise ValueError("Invalid AI question bank")
    base_rows = [q for group in categories for q in group["q"]]
    ai_rows = ai["questions"]
    base = [q[0] for q in base_rows]
    new = [q[0] for q in ai_rows]
    if not all(isinstance(q, str) for q in base + new):
        raise ValueError("Invalid free questions")
    stem_counter = collections.Counter(clean(q) for q in base + new)
    # Visual puzzles may intentionally share "Tap the different symbol" but
    # have different image/symbol options and correct positions. A stem-only
    # count would falsely call 129 valid visual variations duplicates.
    fingerprints = []
    for group in categories:
        for row in group["q"]:
            # Personality polls intentionally have no correct answer.
            expected = 3 if group.get("id") == "personality" else 4
            if not isinstance(row, list) or len(row) != expected:
                raise ValueError("Malformed base free question")
            fingerprints.append(json.dumps([
                clean(row[0]), row[2], row[3] if len(row) == 4 else None],
                ensure_ascii=False, sort_keys=True))
    for row in ai_rows:
        if not isinstance(row, list) or len(row) != 4:
            raise ValueError("Malformed free AI question")
        fingerprints.append(json.dumps([clean(row[0]), row[2], row[3]],
                                      ensure_ascii=False, sort_keys=True))
    distinct_full = len(set(fingerprints))
    return {
        "base": len(base), "ai": len(new), "total": len(base) + len(new),
        "unique_normalized_stems": len(stem_counter),
        "shared_prompt_entries": sum(n-1 for n in stem_counter.values() if n>1),
        "distinct_full_question_fingerprints": distinct_full,
        "exact_full_question_duplicates": len(fingerprints)-distinct_full,
        "existing_stems": base + new,
        "existing_translated_stems": [row[1] for row in base_rows + ai_rows],
        "category_counts": {group["id"]: len(group["q"]) for group in categories},
    }


def adult_public_inventory(root: Path = ROOT) -> int:
    """Adult/18+ education has moved to the server-side private library.

    Never count offline legacy fixture files as public content. The public
    site build intentionally excludes all retired 18+ question data.
    """
    return 0


def load_private_history(path: Path) -> tuple[list[str], list[str]]:
    """Read a PRIVATE general-only history manifest without exposing content.
    An empty inventory is valid for a new bank. The caller must independently
    reconcile the declared count with the actual complete ordinary inventory.
    Legacy adult history is not an ordinary Premium inventory.
    """
    if path.resolve().is_relative_to(ROOT):
        raise ValueError("Premium history must live outside public repository")
    payload = json.loads(path.read_text(encoding="utf-8"))
    stems = payload.get("stems") if isinstance(payload, dict) else None
    translated = payload.get("translated_stems") if isinstance(payload, dict) else None
    if (not isinstance(payload, dict)
            or payload.get("content_bank") != "general_content"
            or type(payload.get("inventory_count")) is not int
            or not isinstance(stems, list)
            or payload["inventory_count"] != len(stems)
            or not all(isinstance(stem, str) and len(clean(stem)) >= 12 for stem in stems)
            or not isinstance(translated, list)
            or len(translated) != len(stems)
            or not all(isinstance(stem, str) and clean(stem) for stem in translated)):
        raise ValueError("Complete private Premium question history required")
    if any(len({clean(stem) for stem in values}) != len(values)
           for values in (stems, translated)):
        raise ValueError("Private Premium history contains duplicate stems")
    return stems, translated


def inventory_summary(root: Path = ROOT, config: dict | None = None) -> dict:
    config = config or load_config()
    free = free_inventory(root)
    return {
        "free_base": free["base"],
        "free_ai": free["ai"],
        "free_total": free["total"],
        "free_repeated_prompt_entries": free["shared_prompt_entries"],
        "free_exact_full_question_duplicates": free["exact_full_question_duplicates"],
        "free_distinct_content": free["distinct_full_question_fingerprints"],
        "free_to_initial_target_by_unique_content": max(0, config["free"]["initial_target"] - free["distinct_full_question_fingerprints"]),
        "public_adult_education_bank": adult_public_inventory(root),
        "private_premium_database": "NOT_READ_BY_THIS_TOOL",
        "premium_initial_target": config["premium"]["initial_target"],
        "daily_free_candidate_target": config["free"]["daily_candidate_target"],
        "daily_premium_candidate_target": config["premium"]["daily_candidate_target"],
        "automatic_generation_enabled": False,
        "automatic_publication_enabled": False,
    }


def bilingual_pair(value: object, max_chars: int, min_chars: int = 3) -> bool:
    return isinstance(value, list) and len(value) == 2 and all(
        isinstance(s, str) and min_chars <= len(s.strip()) <= max_chars
        for s in value
    )


def assess_batch(payload: dict, audience: str,
                 existing: list[str], config: dict, *,
                 existing_translated: list[str] | None = None,
                 existing_explanations: list[list[str]] | None = None,
                 private_small_batch: bool = False) -> dict:
    """Review proposals without publishing. Ordinary default is exactly 50.

    A 1-49-row mode exists exclusively for an isolated, private Premium
    editorial preflight. It preserves ALL per-row checks and requires 100%
    structural acceptance; it only skips batch-mix quotas that cannot be
    meaningfully evaluated for a small number of questions.

    Human review of correctness, sources, safety and play value remains required.
    A reject reason is a machine-readable code, never the draft body.
    """
    if audience not in ("free", "premium") or payload.get("audience") != audience:
        raise ValueError("Candidate audience does not match requested bank")
    rows = payload.get("questions")
    small_private = (private_small_batch is True and audience == "premium"
                     and isinstance(rows, list) and 1 <= len(rows) < 50)
    if not isinstance(rows, list) or (len(rows) != 50 and not small_private):
        raise ValueError("Exactly 50 proposed questions required unless private small Premium review")
    known = {clean(q) for q in existing}
    # Cross-bank fuzzy protection (not only exact hashes). This is read-only
    # and performed BEFORE any API review or publication.
    known_long = [stem for stem in known if len(stem) >= 18]
    # Cross-batch template reuse is as important as word-for-word dedupe.
    # A new venue and different numbers do not turn the same arithmetic
    # recipe into an independently novel Premium challenge.
    known_templates = {template(text) for text in existing}
    known_reasoning_templates = {reasoning_template(text) for text in existing}
    templates = set()
    reasoning_templates = set()
    premium_solution_templates = [set(), set()]
    if audience == "premium" and existing_explanations is not None:
        if not isinstance(existing_explanations, list) or not all(
            bilingual_pair(pair, 850) and all(clean(part) for part in pair)
            for pair in existing_explanations
        ):
            raise ValueError("Invalid private historical Premium explanations")
        for pair in existing_explanations:
            for lang, part in enumerate(pair):
                mask = template(part)
                if len(mask) >= 48:
                    premium_solution_templates[lang].add(mask)
    accepted = []
    reasons = collections.Counter()
    positions = collections.Counter()
    difficulty = collections.Counter()
    audit_stems: list[str] = []
    translated_stems: set[str] = {clean(s) for s in (existing_translated or [])}

    def reject(code: str):
        reasons[code] += 1

    for row in rows:
        if not isinstance(row, dict):
            reject("invalid_object"); continue
        stem_pair, explanation = row.get("question"), row.get("explanation")
        if not bilingual_pair(stem_pair, 350) or not bilingual_pair(explanation, 850):
            reject("missing_bilingual_question_or_explanation"); continue
        options = row.get("options")
        if not isinstance(options, list) or len(options) != 4 or not all(
            bilingual_pair(v, 220, min_chars=1) for v in options
        ):
            reject("invalid_bilingual_options"); continue
        if any(len({clean(v[lang]) for v in options}) != 4 or
               any(not clean(v[lang]) for v in options)
               for lang in (0, 1)):
            reject("duplicate_options"); continue
        index = row.get("correct")
        if type(index) is not int or not 0 <= index < 4:
            reject("invalid_answer_index"); continue
        level = row.get("difficulty")
        if not isinstance(level, str) or level not in ALLOWED_DIFFICULTY:
            reject("invalid_difficulty"); continue
        if audience == "free":
            category = row.get("category")
            if not isinstance(category, str) or category not in ALLOWED_CATEGORIES:
                reject("invalid_free_category"); continue
            if row.get("audience_tag", "general") != "general":
                reject("free_must_be_general_audience"); continue
        else:
            audience_tag = row.get("audience_tag")
            if not isinstance(audience_tag, str) or audience_tag not in ALLOWED_PREMIUM_AUDIENCE:
                reject("invalid_premium_audience"); continue
            source = row.get("sources")
            if not isinstance(source, list) or not 1 <= len(source) <= 3 or not all(
                isinstance(s, str) and re.fullmatch(r"https://[^\s]+", s)
                for s in source
            ):
                reject("missing_source_urls"); continue
        stem = clean(stem_pair[0])
        translated_stem = clean(stem_pair[1])
        if not translated_stem or any(not clean(v) for v in explanation):
            reject("empty_normalized_translation_or_explanation"); continue
        if translated_stem in translated_stems:
            reject("duplicate_translated_stem"); continue
        if len(stem) < 18 or stem in known:
            reject("exact_duplicate_or_short"); continue
        if any(near_duplicate(stem, old, .94)
               for old in known_long):
            reject("near_duplicate_in_existing_bank"); continue
        if any(near_duplicate(stem, old, .89)
               for old in audit_stems):
            reject("near_duplicate_in_candidate_batch"); continue
        # Guard against changing only digits in an identical puzzle template.
        mask = template(stem_pair[0])
        if mask in known_templates:
            reject("template_reused_from_history"); continue
        if mask in templates:
            reject("repeated_template"); continue
        reasoning_mask = reasoning_template(stem_pair[0]) if audience == "premium" else mask
        if audience == "premium" and reasoning_mask in known_reasoning_templates:
            reject("scenario_reused_from_history"); continue
        if audience == "premium" and reasoning_mask in reasoning_templates:
            reject("repeated_scenario_template"); continue
        if audience == "premium":
            # Distinct stems can conceal a copied solution method. Reject
            # substantive, near-verbatim bilingual explanation templates
            # even when arithmetic parameters change. Short generic
            # explanations are left for manual editorial review.
            solution_masks = [template(part) for part in explanation]
            if any(len(mask) >= 48 and mask in premium_solution_templates[lang]
                   for lang, mask in enumerate(solution_masks)):
                reject("repeated_solution_explanation_template"); continue
            for lang, mask in enumerate(solution_masks):
                if len(mask) >= 48:
                    premium_solution_templates[lang].add(mask)
        reasoning_templates.add(reasoning_mask)
        known.add(stem)
        audit_stems.append(stem)
        translated_stems.add(translated_stem)
        templates.add(mask)
        accepted.append(row)
        positions[index] += 1
        difficulty[level] += 1

    n = len(accepted)
    quality = config["quality"]
    minimum = int(50 * quality["minimum_accepted_candidate_ratio"])
    balanced = n > 0 and max(positions.values(), default=0) <= (
        n * quality["maximum_answer_position_share"]
    )
    enough_templates = len(templates) >= quality["minimum_distinct_question_templates"]
    required_mix = config[audience]["difficulty_mix"]
    balanced_difficulty = all(difficulty[level] >= int(target * .6)
        for level, target in required_mix.items())
    # A mixed-audience batch must never pass the ordinary Premium gate,
    # even if enough of its other questions meet the numerical threshold.
    isolated = audience != "premium" or all(
        isinstance(row, dict) and row.get("audience_tag") == "general" for row in rows
    )
    passes = n >= minimum and balanced and enough_templates and balanced_difficulty and isolated
    if small_private:
        # No 50-question category / answer-position quota can sensibly
        # certify a short editorial set. Every row MUST instead survive
        # all structural, bilingual and cross-history dedupe checks.
        # Content quality, source truth, and human approval remain separate.
        passes = n == len(rows) and isolated
    return {
        "audience": audience,
        "submitted": len(rows),
        "structurally_accepted": n,
        "rejected": len(rows) - n,
        "rejection_codes": dict(reasons),
        "answer_positions": dict(positions),
        "difficulty_mix": dict(difficulty),
        "distinct_templates": len(templates),
        "passes_heuristic_gate": passes,
        "private_small_batch": small_private,
        "requires_human_fact_source_and_engagement_review": True,
        "published": False,
        "database_written": False,
    }



def audit_private_premium_batches(batch_paths: list[Path],
                                  private_history: Path,
                                  config: dict | None = None) -> dict:
    """Read-only cross-batch audit. All draft files stay outside public repo.

    Count every earlier submitted draft as prior art, even if a prior batch
    failed its gate. Never return questions, explanations or answers.
    """
    if not batch_paths or len(batch_paths) > 100:
        raise ValueError("Require 1 to 100 private Premium candidate batches")
    if any(path.is_symlink() or path.resolve().is_relative_to(ROOT) or
           not path.is_file() or path.stat().st_size > 2_000_000
           for path in batch_paths):
        raise ValueError("Premium batch audit requires bounded private files")
    if len({str(path.resolve()) for path in batch_paths}) != len(batch_paths):
        raise ValueError("Repeated Premium input paths")
    existing, translated = load_private_history(private_history)
    explanations: list[list[str]] = []
    reports = []
    for position, path in enumerate(batch_paths, 1):
        payload = json.loads(path.read_text(encoding="utf-8"))
        report = assess_batch(
            payload, "premium", existing, config or load_config(),
            existing_translated=translated,
            existing_explanations=explanations,
        )
        reports.append({
            "batch_index": position,
            "submitted": report["submitted"],
            "structurally_accepted": report["structurally_accepted"],
            "rejection_codes": report["rejection_codes"],
            "passes_heuristic_gate": report["passes_heuristic_gate"],
        })
        # Include every previously submitted structurally well-formed question
        # in subsequent history; this is conservative and never authorizes it.
        for row in payload["questions"]:
            if not isinstance(row, dict):
                continue
            pair, explanation = row.get("question"), row.get("explanation")
            if bilingual_pair(pair, 350):
                existing.append(pair[0])
                translated.append(pair[1])
            if bilingual_pair(explanation, 850):
                explanations.append(explanation)
    return {
        "content_bank": "general_content",
        "batch_count": len(reports),
        "submitted": sum(row["submitted"] for row in reports),
        "structurally_accepted": sum(row["structurally_accepted"] for row in reports),
        "rejected": sum(row["submitted"] - row["structurally_accepted"] for row in reports),
        "all_batches_pass_heuristic_gate": all(row["passes_heuristic_gate"] for row in reports),
        "batches": reports,
        "requires_private_human_review": True,
        "published": False,
        "database_written": False,
    }


def main():
    parser = argparse.ArgumentParser(description="Read-only question growth QA")
    parser.add_argument("command", choices=("inventory", "review", "audit-premium"))
    parser.add_argument("--audience", choices=("free", "premium"))
    parser.add_argument("--input", type=Path)
    parser.add_argument("--premium-history-file", type=Path)
    parser.add_argument("--batch-dir", type=Path)
    args = parser.parse_args()
    config = load_config()
    if args.command == "audit-premium":
        if not args.batch_dir or not args.premium_history_file:
            parser.error("audit-premium requires --batch-dir and --premium-history-file")
        paths = sorted(args.batch_dir.glob("*.json"))
        if len(paths) != 20:
            raise ValueError("Exactly 20 private 50-question batches required")
        report = audit_private_premium_batches(paths, args.premium_history_file, config)
        print(json.dumps(report, indent=2))
        if not report["all_batches_pass_heuristic_gate"]:
            raise SystemExit(2)
        return
    if args.command == "inventory":
        print(json.dumps(inventory_summary(config=config), indent=2))
        return
    if not args.input or not args.audience:
        parser.error("review requires --input and --audience")
    # Never use a submitted free candidate bank as an instruction to publish.
    if args.audience == "premium" and args.input.resolve().is_relative_to(ROOT):
        raise ValueError("Premium candidates must live outside public repository")
    proposals = json.loads(args.input.read_text(encoding="utf-8"))
    if args.audience == "premium":
        if not args.premium_history_file:
            raise ValueError("Premium review requires --premium-history-file")
        existing, translated = load_private_history(args.premium_history_file)
    else:
        free = free_inventory()
        existing = free["existing_stems"]
        translated = free["existing_translated_stems"]
    report = assess_batch(proposals, args.audience, existing, config,
                          existing_translated=translated)
    print(json.dumps(report, indent=2))
    if not report["passes_heuristic_gate"]:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
