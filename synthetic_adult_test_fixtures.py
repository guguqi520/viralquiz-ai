"""Synthetic-only data for retired legacy adult publishing tests.

NO real Premium content and NO private user records are stored here. The
legacy combined writer is disabled in Actions; these fixtures allow its
offline safety contracts to remain tested without any adult question bank in
the public repository.
"""
from __future__ import annotations
import json
from pathlib import Path
from adult_bank_tools import CATEGORIES, write_bank

SOURCE = "https://www.healthdirect.gov.au/anatomy/urinary-system"

def synthetic_adult_bank(count: int = 125) -> dict:
    if not 1 <= count <= 200:
        raise ValueError("Invalid fixture count")
    questions = []
    for i in range(count):
        number = i + 1
        category = CATEGORIES[i % len(CATEGORIES)]
        is_daily = i >= 120
        questions.append({
            "id": (f"av-daily-fixture-{number:03d}" if is_daily
                   else f"fixture-curated-{number:03d}"),
            "category": category,
            "difficulty": "easy" if i % 2 == 0 else "medium",
            "question": [
                f"OFFLINE TEST FIXTURE {number}: select the recorded option one.",
                f"离线合成测试题第{number}题：请选择记录中的第一个选项。",
            ],
            "options": [
                [f"Option one {number}", f"第{number}题选项一"],
                [f"Option two {number}", f"第{number}题选项二"],
                [f"Option three {number}", f"第{number}题选项三"],
                [f"Option four {number}", f"第{number}题选项四"],
            ],
            "correct": 0,
            "explanation": [
                f"Synthetic test case {number}: option one is designated correct.",
                f"合成测试第{number}题：此夹具预设第一项正确。",
            ],
            "visual": {
                "kind": "care",
                "labels": [["Test", "测试"], ["Data", "数据"]],
            },
            "sources": [SOURCE],
        })
    return {"version": "3.5", "questions": questions}


def install_synthetic_adult_bank(root: Path, count: int = 125) -> None:
    root = Path(root)
    write_bank(synthetic_adult_bank(count), root)
    # Legacy array is parsed with ast.literal_eval, never executed.
    (root / "adult.js").write_text(
        "const adultQuestions = [['SYNTHETIC LEGACY FIXTURE: choose yes?', "
        "'合成旧版测试题：选择是吗？', ['Yes|是', 'No|否'], 0]];\n",
        encoding="utf-8",
    )
    (root / "adult.css").write_text("/* Synthetic offline fixture only */\n",
                                     encoding="utf-8")

def synthetic_source_registry(root: Path) -> dict:
    """Fixture whitelist from public citation URLs, not adult question text."""
    facts = json.loads((Path(root) / "daily-source-facts.json").read_text(
        encoding="utf-8"))["facts"]
    urls = sorted({fact["url"] for fact in facts})
    return {
        "checked_on": "2026-12-06",
        "scope": "Offline source-only test fixture, no adult questions",
        "sources": [
            {"sourceid": f"offline-source-{i:03d}",
             "title": f"Offline public citation {i}",
             "url": url,
             "topics": ["care"],
             "checked_at": "2026-12-06"}
            for i, url in enumerate(urls, 1)
        ],
    }


def install_synthetic_sources(destination: Path, source_root: Path) -> None:
    """Create ephemeral source registry for historical publisher tests."""
    destination = Path(destination)
    destination.mkdir(parents=True, exist_ok=True)
    (destination / "adult-sources.json").write_text(
        json.dumps(synthetic_source_registry(source_root), indent=2) + "\n",
        encoding="utf-8")
