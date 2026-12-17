"""Pure routing and quota planning for the existing reviewed Free producer.

Content categories describe puzzles; public categories describe their existing
destination. No scheduler, network, model call or private question read here.
"""
from __future__ import annotations
import math
from pathlib import Path
import re

CONTENT_CATEGORIES = ("logic", "math", "patterns", "science", "words")
PUBLIC_CATEGORIES = ("logic", "trivia", "visual", "featured", "ai")
ROUTING_POLICY = "content-category-v1"
CONTENT_TO_PUBLIC = {
    "logic": "logic", "math": "ai", "patterns": "visual",
    "science": "trivia", "words": "featured",
    # Historic validator compatibility; the current generator uses science.
    "trivia": "trivia",
}
_VISIBLE_SYMBOL = re.compile("[\u2190-\u21ff\u25a0-\u25ff\u2600-\u26ff\u2700-\u27ff\U0001f300-\U0001faff]")


def public_category(content_category: str) -> str:
    if not isinstance(content_category, str) or content_category not in CONTENT_TO_PUBLIC:
        raise ValueError("Unknown Free content category")
    return CONTENT_TO_PUBLIC[content_category]


def visible_inventory(root: Path) -> dict[str, int]:
    """Count exactly the same global deduplicated rows as the public shards."""
    from free_catalog_shards import _rows, _normalize_question, fingerprint
    groups, _ = _rows(root)
    counts = dict.fromkeys(PUBLIC_CATEGORIES, 0)
    seen = set()
    for category, rows, _ in groups:
        if category not in counts:
            raise ValueError("Unknown public destination")
        for row in rows:
            identity = fingerprint(_normalize_question(row))
            if identity not in seen:
                seen.add(identity)
                counts[category] += 1
    return counts


def _counts(value, keys, *, allow_legacy=False):
    if not isinstance(value, dict):
        raise ValueError("Invalid category counts")
    if any(key not in keys and not (allow_legacy and key == "trivia") for key in value):
        raise ValueError("Unknown category count")
    if any(type(n) is not int or not 0 <= n <= 1_000_000 for n in value.values()):
        raise ValueError("Invalid category count")
    result = {key: value.get(key, 0) for key in keys}
    if allow_legacy:
        result["science"] += value.get("trivia", 0)
    return result


def daily_targets(visible: dict, accepted: dict, target: int = 50) -> dict[str, int]:
    """Preserve accepted work, guarantee daily breadth, then fill low inventory.

    The existing 40% per-day diversity cap remains. Already accepted rows can
    exceed a newly computed share after a checkpoint; never discard/relabel
    them or generate another day's quota to make a prettier distribution.
    """
    visible = _counts(visible, PUBLIC_CATEGORIES)
    planned = _counts(accepted, CONTENT_CATEGORIES, allow_legacy=True)
    if type(target) is not int or not 1 <= target <= 100 or sum(planned.values()) > target:
        raise ValueError("Invalid Free quota")
    maximum = max(1, math.ceil(target * .40))
    while sum(planned.values()) < target:
        missing = [category for category in CONTENT_CATEGORIES if planned[category] == 0]
        eligible = missing or [category for category in CONTENT_CATEGORIES if planned[category] < maximum]
        if not eligible:
            raise ValueError("No remaining bounded category allocation")
        category = min(eligible, key=lambda c: (
            visible[public_category(c)] + planned[c], CONTENT_CATEGORIES.index(c)))
        planned[category] += 1
    return planned


def next_batch(visible: dict, accepted: dict, target: int = 50, size: int = 5) -> list[str]:
    """Return a mixed category allocation inside the existing single batch."""
    visible = _counts(visible, PUBLIC_CATEGORIES)
    current = _counts(accepted, CONTENT_CATEGORIES, allow_legacy=True)
    planned = daily_targets(visible, accepted, target)
    if type(size) is not int or not 1 <= size <= 5:
        raise ValueError("Invalid batch size")
    result = []
    for _ in range(min(size, target - sum(current.values()))):
        eligible = [c for c in CONTENT_CATEGORIES if current[c] < planned[c]]
        missing = [c for c in eligible if current[c] == 0]
        category = min(missing or eligible, key=lambda c: (
            visible[public_category(c)] + current[c], CONTENT_CATEGORIES.index(c)))
        result.append(category)
        current[category] += 1
    return result


def visible_pattern(row: dict) -> bool:
    """Reject plain numeric/text sequences masquerading as visual inventory.

    This is a minimal display requirement, not a substitute for the independent
    category/play-value reviewer. The displayed symbol must matter to solving.
    """
    if row.get("category") != "patterns":
        return True
    try:
        return all(
            _VISIBLE_SYMBOL.search(row["question"][lang]) is not None
            and len(_VISIBLE_SYMBOL.findall(" ".join(
                [row["question"][lang], *[option[lang] for option in row["options"]]]))) >= 3
            for lang in (0, 1))
    except (KeyError, TypeError, IndexError):
        return False

def budget_batch(stock: dict, accepted: dict, target: int, size: int) -> list[str]:
    """Prefer the smallest current inventory even if today's budget stops early.

    Stock already includes today's materialized/accepted rows. Keep the
    existing 40% upper diversification cap, but do not force a minimum for
    every category before helping the most underrepresented category.
    """
    stock = _counts(stock, CONTENT_CATEGORIES)
    current = _counts(accepted, CONTENT_CATEGORIES, allow_legacy=True)
    if type(target) is not int or not 1 <= target <= 100 or sum(current.values()) > target:
        raise ValueError("Invalid quota safety ceiling")
    if type(size) is not int or not 1 <= size <= 5:
        raise ValueError("Invalid batch size")
    cap = max(1, math.ceil(target * .40))
    result = []
    for _ in range(min(size, target - sum(current.values()))):
        eligible = [c for c in CONTENT_CATEGORIES if current[c] < cap]
        if not eligible:
            break
        category = min(eligible, key=lambda c: (stock[c], current[c], CONTENT_CATEGORIES.index(c)))
        result.append(category)
        stock[category] += 1
        current[category] += 1
    return result
