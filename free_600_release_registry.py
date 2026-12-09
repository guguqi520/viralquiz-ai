"""Read-only provenance check for the owner-authorized 600-free catalog release.

Published rows are not silently re-entered into an unpublished editorial queue.
No human approval or private Premium authorization is inferred from this record.
"""
from __future__ import annotations

import json
from pathlib import Path

import question_growth as growth

ROOT = Path(__file__).resolve().parent
MANIFEST = "free-600-promotion-manifest.json"
BATCHES = {"a", "b", "c"}


def verify(root: Path = ROOT) -> dict:
    root = Path(root)
    manifest = json.loads((root / MANIFEST).read_text(encoding="utf-8"))
    counts = manifest.get("original_base_counts")
    if (manifest.get("schema_version") != 1
            or manifest.get("release_id") != "free-600-2026-12-09"
            or manifest.get("authorized_to_publish_by_owner") is not True
            or counts != {"logic": 235, "trivia": 80, "personality": 10, "visual": 130}):
        raise ValueError("Invalid free 600 release provenance")

    raw = (root / "questions.js").read_text(encoding="utf-8")
    prefix = "const data = "
    if not raw.startswith(prefix):
        raise ValueError("Invalid published free bank")
    groups, _ = json.JSONDecoder().raw_decode(raw[len(prefix):])
    by_cat = {g["id"]: g["q"] for g in groups}
    if set(by_cat) != set(counts) or any(len(by_cat[k]) < n for k, n in counts.items()):
        raise ValueError("Free bank was reordered or truncated")

    ai = json.loads((root / "ai-questions.json").read_text(encoding="utf-8"))
    if not isinstance(ai.get("questions"), list):
        raise ValueError("Free AI bank is invalid")
    published = [q for g in groups for q in g["q"]] + ai["questions"]
    published_by_en = {q[0]: q for q in published if isinstance(q, list) and len(q) == 4}
    published_en = {growth.clean(q[0]) for q in published}
    published_zh = {growth.clean(q[1]) for q in published}
    inventory = growth.free_inventory(root)
    if inventory["distinct_full_question_fingerprints"] < 600:
        raise ValueError("Free catalog is below the authorized 600 target")

    released_keys = manifest.get("promoted_source_positions")
    if (not isinstance(released_keys, list) or len(released_keys) != 119
            or len(set(released_keys)) != 119):
        raise ValueError("Expected exactly 119 promoted draft source positions")
    released = set(released_keys)
    currency_stem = manifest.get("modified_translation_stem")
    source_drafts = {}
    for suffix in sorted(BATCHES):
        source_name = f"free-candidates-2026-12-08-{suffix}.json"
        path = root / "drafts" / source_name
        payload = json.loads(path.read_text(encoding="utf-8"))
        if (payload.get("audience") != "free"
                or payload.get("publication_authorized") is not False
                or not isinstance(payload.get("questions"), list)
                or len(payload["questions"]) != 50):
            raise ValueError("Invalid historical review source")
        source_drafts[suffix] = payload["questions"]

    matched = set()
    for key in released:
        if not isinstance(key, str) or len(key.split(":")) != 2:
            raise ValueError("Malformed free promotion ID")
        suffix, pos = key.split(":")
        if suffix not in BATCHES or not pos.isdigit() or not 1 <= int(pos) <= 50:
            raise ValueError("Free promotion points outside canonical sources")
        source = source_drafts[suffix][int(pos) - 1]
        original = source["question"][0]
        public = published_by_en.get(original)
        if public is None or source["correct"] != public[3]:
            raise ValueError("Promoted source does not match public question")
        expected_en = [option[0] for option in source["options"]]
        actual_en = [option.split("|", 1)[0] for option in public[2]]
        if expected_en != actual_en:
            raise ValueError("Promoted public answer options were changed")
        if original == currency_stem:
            if (public[1] != "一件夹克原价80美元，打七五折后售价是多少美元？"
                    or [option.split("|", 1)[1] for option in public[2]]
                       != ["20美元", "75美元", "55美元", "60美元"]):
                raise ValueError("Unverified currency correction")
        elif (public[1] != source["question"][1]
              or public[2] != [option[0] + "|" + option[1] for option in source["options"]]):
            raise ValueError("Promoted translation or choices mismatch")
        matched.add(original)

    independent = manifest.get("independent_new_english_stem")
    if (not isinstance(independent, str)
            or independent not in published_by_en
            or not independent.startswith("Four cards show A, K, 4 and 7.")):
        raise ValueError("Independent replacement puzzle missing")
    if any(independent == q["question"][0] for rows in source_drafts.values() for q in rows):
        raise ValueError("Independent puzzle already exists in sources")
    if len(matched) != 119:
        raise ValueError("Missing promoted free puzzles")

    # Retain the original 455 base questions plus the currently published AI
    # questions for checking the historical 50-question editorial batches.
    legacy_en = [q[0] for g in groups for q in g["q"][:counts[g["id"]]]]
    legacy_zh = [q[1] for g in groups for q in g["q"][:counts[g["id"]]]]
    legacy_en += [q[0] for q in ai["questions"]]
    legacy_zh += [q[1] for q in ai["questions"]]
    return {
        "released_keys": released,
        "legacy_en": legacy_en,
        "legacy_zh": legacy_zh,
        "published_en": published_en,
        "published_zh": published_zh,
    }
