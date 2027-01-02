"""Publish narrowly scoped bilingual errata without changing accepted snapshots.

The dated Free archives and the publisher's rolling source bank remain byte-for-byte
replayable. The same reviewed projection feeds Pages, Android and the live proof.
"""
from __future__ import annotations

import json
from pathlib import Path
import re

from daily_free_publication import digest, encoded
from daily_question_quality import normalize

FIXES = "free-editorial-fixes.json"


def _text(value, limit):
    return (isinstance(value, str) and value.strip() and len(value) <= limit
            and not any(c in value for c in ("\n", "\r", "\x00", "<", ">", "|", "\ufffd")))


def _validate(entry, original):
    q, notes = entry["question"], entry["explanation"]
    if (not isinstance(q, list) or len(q) != 4 or not all(_text(t, 350) for t in q[:2])
            or not isinstance(q[2], list) or len(q[2]) != 4
            or type(q[3]) is not int or q[3] not in range(4) or q[3] != original[3]
            or not isinstance(notes, list) or len(notes) != 2
            or not all(_text(t, 2000) for t in notes)
            or q[0].strip() == q[1].strip() or notes[0].strip() == notes[1].strip()):
        raise ValueError("Invalid bilingual Free correction or changed answer index")
    options = [v.split("|") if isinstance(v, str) else [] for v in q[2]]
    if any(len(pair) != 2 or not all(_text(v, 350) for v in pair)
           or len("|".join(pair)) > 350 for pair in options):
        raise ValueError("Incomplete bilingual Free correction")
    for lang in (0, 1):
        labels = {normalize(pair[lang]) for pair in options}
        if "" in labels or len(labels) != 4:
            raise ValueError("Duplicate or empty Free correction option")


def corrections(root: Path) -> dict:
    """Bind each replacement to one original source ID AND exact bilingual row."""
    path = root / FIXES
    if path.is_symlink():
        raise ValueError("Untrusted Free corrections")
    if not path.exists():
        return {}
    if not path.is_file() or path.stat().st_size > 5_000_000:
        raise ValueError("Untrusted Free corrections")
    entries = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(entries, list):
        raise ValueError("Free corrections must be an array")
    if not entries:
        return {}
    from free_catalog_shards import archive_groups, fingerprint
    _, routes = archive_groups(root)
    by_id = {}
    for file in sorted((root / "free-daily-archive").glob("????-??-??.json")):
        for row in json.loads(file.read_text(encoding="utf-8"))["rows"]:
            if row["id"] in by_id:
                raise ValueError("Ambiguous archived Free source ID")
            by_id[row["id"]] = row["question"]
    # Use only the already verified, content-bound supplement. Its
    # approved source and category must remain intact under every erratum.
    from free_catalog_shards import reviewed_expansion
    for entry in reviewed_expansion(root).values():
        if entry["id"] in by_id:
            raise ValueError("Ambiguous reviewed Free source ID")
        by_id[entry["id"]] = entry["question"]
    # The pre-daily catalogue has no source IDs. Bind amendments to that
    # exact archived content, keeping its historic destination and answer key.
    legacy = root / "free-daily-archive" / "previously-reviewed.json"
    if legacy.is_file():
        for question in json.loads(legacy.read_text(encoding="utf-8"))["questions"]:
            source_id = "fq-legacy-" + fingerprint(question)[:32]
            if source_id in by_id:
                raise ValueError("Ambiguous legacy Free source ID")
            by_id[source_id] = question
    result, outputs = {}, set()
    for item in entries:
        if (not isinstance(item, dict) or set(item) != {"id", "source_sha256", "question", "explanation"}
                or not isinstance(item["id"], str) or item["id"] not in by_id
                or not isinstance(item["source_sha256"], str)
                or not re.fullmatch("[a-f0-9]{64}", item["source_sha256"])):
            raise ValueError("Unknown or invalid archived Free correction")
        old = by_id[item["id"]]
        key = digest(old)
        if key != item["source_sha256"] or key in result:
            raise ValueError("Stale or duplicate archived Free correction")
        _validate(item, old)
        new_code = fingerprint(item["question"])
        if new_code in outputs or (new_code in routes and routes[new_code]["source_id"] != item["id"]):
            raise ValueError("Correction duplicates another Free question")
        outputs.add(new_code)
        result[key] = item
    return result


# The 600-question release register verifies the verbatim wording of
# promoted drafts. Bind corrections to the entire source including its key.
# Only the two prompts change. Build both the client and the shards from it.
_PROMOTED_PROMPTS = {
    "0fa9b4c826b3fb85eb395d3b6612d65e21b87bf4090366714479dd93c2dd4635": (
        "A drawer holds five blue and five green socks. You take one at a time without looking or putting any back. What is the minimum number you need to take to guarantee two of the same colour?",
        "抽屉里有5只蓝袜和5只绿袜。闭眼一次取一只，取出后不放回。至少取几只，才能保证有两只同色？"),
    "eaf4fcbc7a2c959875b9952a83545670f37c2cb8de371614ea8447fe6690ea9e": (
        "Two trains leave towns 180 km apart at the same time and travel towards each other at 50 and 70 km/h. How long until they meet?",
        "两列火车从相距180千米的两地同时出发，相向而行。它们的时速分别是50千米和70千米。多久后两车相遇？"),
    "9c99a4a511036343382795fe6e80afd235275c3064b29bb1bd79236e4c629ec6": (
        "All 96 guests must be seated. Each table seats eight. How many tables will they fill?",
        "96人参加会议，每桌坐满8人。所有人都坐下，正好坐满几桌？"),
    "00409d721cb11cf661b6c87d1aa9e200e53a9042497fc5ed8ec67c61ba683fd3": (
        "A delivery truck travels 72 km in 90 minutes at a steady speed. What is its speed in km/h?",
        "货车匀速行驶90分钟，走了72千米。它每小时行驶多少千米？"),
    "4a9db0841f288708d41618360f35e35c5c7b103f550e3c56e7916433ff57662f": (
        "A box contains 12 equally likely numbered tokens from 1 to 12. What is the probability of selecting a number divisible by three or four (including numbers divisible by both)?",
        "盒中有12枚筹码，编号从1到12。随机抽一枚，每枚被抽到的机会相同。编号是3或4的倍数（含两者的公倍数）的概率是多少？"),
    "809822e986cf8d44641ad56815cfdefbb659dba93584e5a1195b29c9599f5b42": (
        "A triangle has sides of 7 cm, 24 cm and 25 cm. What is its area in square centimetres?",
        "三角形的三条边分别长7厘米、24厘米和25厘米。面积是多少平方厘米？"),
    "40daccc1030919764435b30a9aeb5595973f53b8afa60cb5a688b5edad64d59b": (
        "I add a quarter of my starting number to itself, then subtract 15. The result is 60. What number did I start with?",
        "我先给一个数加上它本身的四分之一，再减去15，得到60。原来的数是多少？"),
    "1fd0187e8ea4e935b6fadc4eb046388c542c1b0aea047d5316ff06d9b8a3b6d4": (
        "A booklet has pages numbered 1 to 70. There is a puzzle on every page numbered with a multiple of seven and nowhere else. How many pages have a puzzle?",
        "一本小册子的页码从1到70。页码是7的倍数的每一页都有谜题，其余页没有。共有几页有谜题？"),
    "c9ef25fbe3fff273a3adfe50e13902fc5e992fcaab48e1429bd8e0940963d2e4": (
        "Four identical machines make a total of 60 parts in five minutes. Each works at a constant rate. How many parts do six such machines make together in eight minutes?",
        "4台相同的机器同时工作，5分钟共生产60个零件。每台机器的生产速度不变。6台这样的机器同时工作8分钟，共能生产多少个零件？"),
    "1413bb4643d320bb4eddbff7afed8ca4ce1f3e5bc783ac3532a5b6d34c4a5bdc": (
        "A battery, a switch and a lamp are wired in one loop. What happens to the current when you open the switch?",
        "电池、开关和灯泡串联成一个回路。断开开关后，电路中的电流会怎样？"),
    "4fbafabfcf94d46b3c2d4cea5bdd224abf45122f6ead74f432fe53303a9414a6": (
        "Which property of a pure tone determines its pitch?",
        "纯音的音调高低取决于哪一项？"),
    "7e2bb8ef0571e577ad3d167986b4d11c91e53578a0d00d5dffa3df254fe6e818": (
        "Why is a shadow usually shorter near solar noon than early in the morning?",
        "为什么同一根直杆在太阳升到当天最高点时，影子通常比清晨短？"),
    "8a343a598a0b18ea25e575aac6f2046bbbd68a87e131cb0aa86aa7be305ed126": (
        "In a mechanical pendulum clock, what primarily sets the pendulum's period for small swings at a fixed location?",
        "在同一地点，机械摆钟的钟摆做小幅摆动时，什么主要决定它来回摆动一次所需的时间？"),
    "ec70ddc3b80c6c1b0a518ea4e40769b41a9aa4c64e570667191b4a383f117ff4": (
        "Why does a solar-powered calculator sometimes stop operating when its photovoltaic cell is covered?",
        "遮住太阳能计算器的光伏电池后，计算器有时会停止工作。最可能的原因是什么？"),
}


def classic_copy(source: str) -> str:
    prefix = "const data = "
    if not source.startswith(prefix):
        return source
    groups, end = json.JSONDecoder().raw_decode(source, len(prefix))
    changed = False
    for group in groups if isinstance(groups, list) else ():
        if not isinstance(group, dict) or group.get("id") not in ("logic", "trivia"):
            continue
        if not isinstance(group.get("q"), list):
            continue
        for row in group["q"]:
            replacement = _PROMOTED_PROMPTS.get(digest(row))
            if replacement:
                row[:2] = replacement
                changed = True
    if not changed:
        return source
    return prefix + json.dumps(groups, ensure_ascii=False, separators=(",", ":")) + source[end:]


def public_copies(root: Path) -> dict[str, bytes]:
    """Project the published question text. Preserve daily session IDs and archive proof."""
    output = {}
    path = root / "questions.js"
    if path.is_file() and not path.is_symlink():
        original = path.read_text(encoding="utf-8")
        revised = classic_copy(original)
        if revised != original:
            output[path.name] = revised.encode("utf-8")
    fixes = corrections(root)
    if not fixes:
        return output
    bank = json.loads((root / "ai-questions.json").read_text(encoding="utf-8"))
    for i, raw in enumerate(bank["questions"]):
        fix = fixes.get(digest(raw))
        if fix:
            bank["questions"][i] = fix["question"]
    output["ai-questions.json"] = encoded(bank)
    if not (root / "daily-questions.json").is_file():
        return output
    daily = json.loads((root / "daily-questions.json").read_text(encoding="utf-8"))
    status = json.loads((root / "daily-status.json").read_text(encoding="utf-8"))
    if status.get("status") != "published" or "automated_review" not in status:
        return output
    changed = False
    for i, raw in enumerate(daily["general"]):
        fix = fixes.get(digest(raw))
        if fix:
            daily["general"][i] = fix["question"]
            daily["general_explanations"][i] = fix["explanation"]
            changed = True
    if changed:
        # Bind the unchanged archive receipt before projecting the daily five.
        day = status.get("date")
        if not isinstance(day, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
            raise ValueError("Invalid Free daily date")
        source = root / "free-daily-archive" / (day + ".json")
        if (not source.is_file() or source.is_symlink() or
                digest(json.loads(source.read_text(encoding="utf-8"))) !=
                status["automated_review"].get("archive_sha256")):
            raise ValueError("Free daily correction archive receipt mismatch")
        status["content_sha256"] = digest(daily)
        output["daily-status.json"] = encoded(status)
        output["daily-questions.json"] = encoded(daily)
    return output
