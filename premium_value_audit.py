"""Read-only ordinary Premium value gate; never publishes, charges or unlocks.

Private candidate input must stay outside the public repository. Results contain
aggregate counts only, not private questions, answers, sources or identities.
Machine heuristics are preliminary; independent human review is always required.
"""
from __future__ import annotations
import argparse
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit
import json
import re
import zipfile

from question_growth import clean, reasoning_template

ROOT = Path(__file__).resolve().parent


def review(rows: list[dict]) -> dict:
    if not isinstance(rows, list) or not rows:
        raise ValueError("Premium candidates required")
    counts, templates, categories, domains = Counter(), Counter(), Counter(), Counter()
    for row in rows:
        if not isinstance(row, dict) or row.get("audience_tag") != "general":
            raise ValueError("Ordinary Premium requires general-audience rows only")
        q, ex, opts = row.get("question"), row.get("explanation"), row.get("options")
        if (not isinstance(q, list) or len(q) != 2 or
            not all(isinstance(x, str) and clean(x) for x in q) or
            not isinstance(ex, list) or len(ex) != 2 or
            not all(isinstance(x, str) and clean(x) for x in ex) or
            not isinstance(opts, list) or len(opts) != 4 or
            type(row.get("correct")) is not int or row["correct"] not in range(4)):
            raise ValueError("Invalid bilingual candidate structure")
        for lang in (0, 1):
            if any(not isinstance(o, list) or len(o) != 2 or
                   not isinstance(o[lang], str) or not clean(o[lang]) for o in opts):
                raise ValueError("Invalid bilingual option")
            if len({clean(o[lang]) for o in opts}) != 4:
                counts["ambiguous_options"] += 1
                break
        if len(ex[0].strip()) >= 85 and len(ex[1].strip()) >= 32:
            counts["substantive_explanations"] += 1
        if row.get("difficulty") == "hard":
            counts["hard_label"] += 1
        category = row.get("category")
        if not isinstance(category, str) or not re.fullmatch(r"[a-z][a-z0-9_]{1,48}", category):
            raise ValueError("Invalid Premium category")
        categories[category] += 1
        templates[reasoning_template(q[0])] += 1
        sources = row.get("sources")
        if not isinstance(sources, list) or not sources:
            counts["missing_sources"] += 1
        else:
            for url in sources:
                if not isinstance(url, str) or urlsplit(url).scheme != "https" or not urlsplit(url).hostname:
                    counts["invalid_sources"] += 1
                    continue
                domains[urlsplit(url).hostname.lower()] += 1
    n = len(rows)
    ex = counts["substantive_explanations"]
    novelty = len(templates)
    top_category = max(categories.values(), default=0)
    top_domain = max(domains.values(), default=0)
    domain_count = max(1, sum(domains.values()))
    issues = sum(counts[key] for key in ("ambiguous_options", "missing_sources", "invalid_sources"))
    measures = {
        "explanation_depth": {"ratio": round(ex/n, 4), "target": 0.80, "passes": ex/n >= 0.80},
        "distinct_reasoning_templates": {"ratio": round(novelty/n, 4), "target": 0.65, "passes": novelty/n >= 0.65},
        "hard_difficulty_mix_provisional": {"ratio": round(counts["hard_label"]/n, 4), "target": 0.45, "passes": counts["hard_label"]/n >= 0.45},
        "category_concentration": {"ratio": round(top_category/n, 4), "maximum": 0.35, "passes": top_category/n <= 0.35},
        "source_domain_concentration": {"ratio": round(top_domain/domain_count, 4), "maximum": 0.85, "passes": top_domain/domain_count <= 0.85},
        "option_and_source_structure": {"issues": issues, "passes": issues == 0},
    }
    blockers = [name for name, value in measures.items() if not value["passes"]]
    return {
        "content_bank": "general_content", "audience": "general",
        "candidate_count": n, "distinct_approx_reasoning_templates": novelty,
        "repeated_approx_template_instances": n-novelty,
        "substantive_bilingual_explanations": ex,
        "category_count": len(categories), "source_domain_count": len(domains),
        "measures": measures, "blockers": blockers,
        "automated_quality_gate_passed": not blockers,
        "requires_independent_answer_source_translation_and_play_review": True,
        "human_approved": False, "ready_to_sell": False, "database_written": False,
        "published": False, "adult_access": False,
    }


def inspect_private_zip(path: Path) -> dict:
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 20_000_000:
        raise ValueError("Invalid private candidate archive")
    if path.resolve().is_relative_to(ROOT.resolve()):
        raise ValueError("Private Premium archive cannot reside in public repository")
    with zipfile.ZipFile(path) as archive:
        batches = sorted(name for name in archive.namelist()
                         if re.fullmatch(r"premium_candidates_\d{2}\.json", name))
        if len(batches) != 20 or len(set(batches)) != 20:
            raise ValueError("Expected 20 private Premium batches")
        rows = []
        for name in batches:
            if archive.getinfo(name).file_size > 2_000_000:
                raise ValueError("Oversized private batch")
            payload = json.loads(archive.read(name))
            if (not isinstance(payload, dict) or payload.get("audience") != "premium"
                    or not isinstance(payload.get("questions"), list)
                    or len(payload["questions"]) != 50):
                raise ValueError("Invalid Premium batch")
            rows.extend(payload["questions"])
        return review(rows)


def main() -> None:
    parser = argparse.ArgumentParser(description="Private ordinary Premium read-only value audit")
    parser.add_argument("--private-zip", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(inspect_private_zip(args.private_zip), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
