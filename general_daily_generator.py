"""Publish five new, independently solved general puzzles without API spending.

This is procedural generation from ten reviewed reasoning mechanisms, not a
claim of a fresh external AI response or of a new reasoning mechanism daily.
Every selected answer is checked by a second implementation. All publication
files are validated together before a Git commit can deploy them atomically.
"""
from __future__ import annotations

import argparse
from collections import Counter, deque
from datetime import date, datetime, timezone
import hashlib
from itertools import combinations
import json
from math import comb, gcd
import os
from pathlib import Path
import random
import tempfile
from zoneinfo import ZoneInfo

from ai_audience import general_audience_issue
from ai_reasoning import general_reasoning_issue
from question_growth import clean, free_inventory

ROOT = Path(__file__).resolve().parent
HISTORY = ".general-daily-state/history.json"
GENERATOR = "verified-procedural-v1"
KINDS = ("balance", "grid", "remainders", "rotation", "toggles",
         "tokens", "queue", "sets", "pairs", "squares")
DIRECTIONS = (("north", "北"), ("northeast", "东北"), ("east", "东"),
              ("southeast", "东南"), ("south", "南"), ("southwest", "西南"),
              ("west", "西"), ("northwest", "西北"))


def digest(value: object) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True,
                                    separators=(",", ":")).encode()).hexdigest()


def scheduled_day(now: datetime | None = None) -> str:
    return (now or datetime.now(timezone.utc)).astimezone(
        ZoneInfo("Australia/Perth")).date().isoformat()


def valid_day(day: str) -> str:
    if not isinstance(day, str) or date.fromisoformat(day).isoformat() != day:
        raise ValueError("Invalid publication date")
    return day


def make_spec(kind: str, rng: random.Random) -> dict:
    if kind == "balance":
        p = rng.sample(range(2, 21), 2)
    elif kind == "grid":
        w, h = rng.randint(3, 6), rng.randint(3, 6)
        p = [w, h, rng.randint(1, w - 1), rng.randint(1, h - 1)]
    elif kind == "remainders":
        a, b = rng.sample(range(5, 13), 2)
        while gcd(a, b) != 1:
            a, b = rng.sample(range(5, 13), 2)
        n = rng.randint(30, 110)
        p = [n, a, b, max(1, n - rng.randint(5, 12)), n + rng.randint(5, 12)]
    elif kind == "rotation":
        p = [rng.randrange(8)] + [rng.randint(1, 7) for _ in range(3)]
    elif kind == "toggles":
        p = rng.sample(range(1, 128), 3)
    elif kind == "tokens":
        count = rng.randint(8, 16)
        p = [rng.randint(2, 5), rng.randint(6, 9), count, rng.randint(1, count - 1)]
    elif kind == "queue":
        n = rng.randint(5, 8)
        p = [rng.randint(1, n - 1), rng.randint(1, n)] + rng.sample(range(1, 10), n)
    elif kind == "sets":
        both, only_a, only_b, neither = [rng.randint(2, 12) for _ in range(4)]
        p = [both + only_a + only_b + neither, both + only_a, both + only_b, both]
    elif kind == "pairs":
        while True:
            numbers = sorted(rng.sample(range(1, 21), 6))
            repeated = [s for s, count in Counter(a+b for a,b in combinations(numbers, 2)).items()
                        if count >= 2]
            if repeated:
                p = [rng.choice(repeated)] + numbers
                break
    elif kind == "squares":
        p = sorted([rng.randint(3, 12), rng.randint(3, 15)])
    else:
        raise ValueError("Unknown general puzzle mechanism")
    return {"kind": kind, "parameters": p}


def render(spec: dict) -> tuple[list, list, int]:
    if not isinstance(spec, dict) or set(spec) != {"kind", "parameters"}:
        raise ValueError("Invalid verified puzzle specification")
    k, p = spec["kind"], spec["parameters"]
    if k not in KINDS or not isinstance(p, list) or not all(type(x) is int and 0 <= x <= 200 for x in p):
        raise ValueError("Invalid bounded puzzle parameters")
    if k == "balance":
        x, y = p
        a, b, answer = 2*x+y, x+2*y, x+y
        en = f"Two triangles plus one circle total {a}. One triangle plus two circles total {b}. Each shape has a fixed value. What is one triangle plus one circle?"
        zh = f"两个三角形加一个圆的值为{a}，一个三角形加两个圆的值为{b}。每种图形的值固定。一个三角形加一个圆的值是多少？"
        explanation = [f"Add the two equations: three of each shape total {a+b}. Divide by 3 to get {answer}.", f"把两个等式相加，三个三角形加三个圆等于{a+b}，再除以3，得到{answer}。"]
    elif k == "grid":
        w, h, x, y = p
        if not (1 <= x < w <= 6 and 1 <= y < h <= 6):
            raise ValueError("Invalid grid")
        answer = comb(w+h, w) - comb(x+y, x)*comb(w-x+h-y, w-x)
        en = f"A robot travels from (0,0) to ({w},{h}), moving one square right or up each step. It cannot visit ({x},{y}). How many routes are possible?"
        zh = f"机器人从(0,0)走到({w},{h})，每步只能向右或向上走一格，不能经过({x},{y})。共有多少条路线？"
        explanation = [f"There are {comb(w+h,w)} unrestricted routes. Exactly {comb(x+y,x)*comb(w-x+h-y,w-x)} pass through the blocked point. Subtract to get {answer}.", f"不设障碍时有{comb(w+h,w)}条路线，其中{comb(x+y,x)*comb(w-x+h-y,w-x)}条经过禁行点，相减后为{answer}条。"]
    elif k == "remainders":
        n, a, b, lo, hi = p
        answer = n
        en = f"An integer code is between {lo} and {hi}, inclusive. Dividing it by {a} leaves remainder {n%a}; dividing it by {b} leaves remainder {n%b}. What is the code?"
        zh = f"一个整数密码在{lo}到{hi}之间（含两端）。它除以{a}余{n%a}，除以{b}余{n%b}。密码是多少？"
        explanation = [f"Check integers in the stated interval against both remainder conditions. Only {n} satisfies both.", f"逐个检查范围内的整数，只有{n}同时满足两个余数条件。"]
    elif k == "rotation":
        start, a, b, c = p
        answer = (start+a-b+c) % 8
        en = f"An arrow points {DIRECTIONS[start][0]}. Turn it {a*45} degrees clockwise, {b*45} degrees counterclockwise, then {c*45} degrees clockwise. Where does it point?"
        zh = f"箭头最初朝{DIRECTIONS[start][1]}。依次顺时针转{a*45}度、逆时针转{b*45}度、顺时针转{c*45}度，最后朝哪边？"
        explanation = [f"Clockwise turns add and counterclockwise turns subtract. The net turn is {(a-b+c)*45} degrees, so the final direction is {DIRECTIONS[answer][0]}.", f"顺时针加、逆时针减，总转角为{(a-b+c)*45}度，因此最后朝{DIRECTIONS[answer][1]}。"]
    elif k == "toggles":
        if len(p) != 3 or not all(1 <= mask < 128 for mask in p):
            raise ValueError("Invalid light switches")
        groups = [[i+1 for i in range(7) if mask & (1 << i)] for mask in p]
        shown = [", ".join(map(str, group)) for group in groups]
        answer = (p[0] ^ p[1] ^ p[2]).bit_count()
        en = f"Seven lights start off. Toggle lights [{shown[0]}], then [{shown[1]}], then [{shown[2]}]. Each toggle reverses a light's state. How many finish on?"
        zh = f"7盏灯最初都关闭。依次切换灯[{shown[0]}]、[{shown[1]}]、[{shown[2]}]。切换一次就改变一次开关状态。最后有几盏灯亮着？"
        explanation = [f"A light finishes on exactly when it is toggled an odd number of times. Counting those lights gives {answer}.", f"被切换奇数次的灯最后亮着，被切换偶数次的灯最后关闭。统计后共有{answer}盏灯亮着。"]
    elif k == "tokens":
        low, high, count, n = p
        if not (1 <= low < high and 0 < n < count):
            raise ValueError("Invalid token puzzle")
        total = low*(count-n)+high*n
        answer = (total-low*count)//(high-low)
        en = f"A game has {count} tokens worth either {low} or {high} points each. Their total value is {total} points. How many tokens are worth {high} points?"
        zh = f"游戏中有{count}枚代币，每枚值{low}分或{high}分，总共{total}分。值{high}分的代币有几枚？"
        explanation = [f"If all tokens were worth {low}, the total would be {low*count}. Each upgrade adds {high-low}, so ({total} - {low*count}) / {high-low} = {answer}.", f"假设全是{low}分代币，总分为{low*count}。每换一枚高分代币增加{high-low}分，所以({total}-{low*count})÷{high-low}={answer}。"]
    elif k == "queue":
        steps, position, *digits = p
        if len(set(digits)) != len(digits) or not (1 <= steps < len(digits) and 1 <= position <= len(digits)):
            raise ValueError("Invalid card queue")
        result = list(reversed(digits[steps:]+digits[:steps]))
        answer = result[position-1]
        shown = ", ".join(map(str, digits))
        repetitions = "once" if steps == 1 else f"{steps} times"
        en = f"Cards read [{shown}] from left to right. Move the leftmost card to the right end {repetitions}, then reverse the whole row. Which number is in position {position} from the left?"
        zh = f"卡片从左到右为[{shown}]。把最左边的卡片移到最右边，重复{steps}次，再将整排倒序。从左数第{position}张是什么数字？"
        explanation = [f"After moving and reversing, the row is {', '.join(map(str,result))}. Position {position} contains {answer}.", f"移动再倒序后依次为{', '.join(map(str,result))}，所以第{position}张是{answer}。"]
    elif k == "sets":
        total, blue, round_, both = p
        if not (0 <= both <= min(blue, round_) and blue+round_-both <= total):
            raise ValueError("Invalid shape counts")
        answer = blue+round_-2*both
        en = f"Of {total} tiles, {blue} are blue, {round_} are circles, and {both} are blue circles. How many tiles are blue or circles, but not both?"
        zh = f"{total}块拼片中，{blue}块是蓝色，{round_}块是圆形，其中{both}块既是蓝色又是圆形。只有蓝色或圆形一种特征的拼片共有几块？"
        explanation = [f"Blue-only tiles: {blue}-{both}={blue-both}. Circle-only tiles: {round_}-{both}={round_-both}. Add to get {answer}.", f"仅蓝色有{blue}-{both}={blue-both}块，仅圆形有{round_}-{both}={round_-both}块，相加为{answer}块。"]
    elif k == "pairs":
        target, *numbers = p
        if len(numbers) != 6 or len(set(numbers)) != 6:
            raise ValueError("Invalid pair collection")
        found = [(a,b) for a,b in combinations(numbers,2) if a+b == target]
        answer = len(found)
        shown = ", ".join(map(str,numbers))
        en = f"Choose two different numbers from [{shown}]. How many unordered pairs have a sum of {target}? Count each pair only once."
        zh = f"从[{shown}]中选两个不同的数，有多少组数的和等于{target}？每组只算一次，不区分先后。"
        pairs = "; ".join(f"{a}+{b}" for a,b in found)
        explanation = [f"The matching pairs are {pairs}, giving {answer} pairs.", f"符合条件的组合为{pairs}，共有{answer}组。"]
    else:
        rows, cols = p
        answer = sum((rows-k+1)*(cols-k+1) for k in range(1,min(rows,cols)+1))
        en = f"A rectangular grid has {rows} rows and {cols} columns of unit squares. How many squares of all sizes have edges along the grid lines?"
        zh = f"一个方格网有{rows}行、{cols}列单位小方格。沿网格线一共能数出多少个不同大小的正方形？"
        explanation = [f"For each side length k, count ({rows}-k+1) × ({cols}-k+1) placements, then add all side lengths to get {answer}.", f"边长为k的正方形有({rows}-k+1)×({cols}-k+1)个，将所有可行边长的数量相加，得到{answer}个。"]
    if secondary_answer(spec) != answer:
        raise ValueError("Independent solutions disagree")
    rng = random.Random(digest(spec)+":options")
    if k == "rotation":
        distractors = rng.sample([n for n in range(8) if n != answer], 3)
    elif k == "toggles":
        distractors = rng.sample([n for n in range(8) if n != answer], 3)
    elif k == "tokens":
        distractors = rng.sample([n for n in range(p[2]+1) if n != answer], 3)
    elif k == "queue":
        distractors = rng.sample([n for n in p[2:] if n != answer], 3)
    elif k == "remainders":
        distractors = rng.sample([n for n in range(p[3],p[4]+1) if n != answer], 3)
    elif k == "pairs":
        distractors = [n for n in range(4) if n != answer]
    else:
        distractors = rng.sample([n for n in range(max(0,answer-7), answer+8) if n != answer], 3)
    choices = distractors + [answer]
    rng.shuffle(choices)
    options = ["|".join(DIRECTIONS[n]) if k == "rotation" else f"{n}|{n}" for n in choices]
    row = [en, zh, options, choices.index(answer)]
    if general_audience_issue(row, explanation) or general_reasoning_issue(row, explanation):
        raise ValueError("Puzzle did not pass general reasoning checks")
    return row, explanation, answer


def secondary_answer(spec: dict) -> int:
    """Different algorithms check arithmetic, direction and combinatorial keys."""
    k, p = spec["kind"], spec["parameters"]
    if k == "balance":
        x,y = p
        solutions = [a+b for a in range(1,41) for b in range(1,41)
                     if 2*a+b == 2*x+y and a+2*b == x+2*y]
        if len(solutions) != 1: raise ValueError("Ambiguous shape equations")
        return solutions[0]
    if k == "grid":
        w,h,x,y = p
        counts = [[0]*(h+1) for _ in range(w+1)]
        counts[0][0] = 1
        for a in range(w+1):
            for b in range(h+1):
                if (a,b) == (x,y): counts[a][b] = 0
                elif (a,b) != (0,0):
                    counts[a][b] = (counts[a-1][b] if a else 0)+(counts[a][b-1] if b else 0)
        return counts[w][h]
    if k == "remainders":
        n,a,b,lo,hi = p
        values = [v for v in range(lo,hi+1) if v%a == n%a and v%b == n%b]
        if len(values) != 1: raise ValueError("Ambiguous remainder puzzle")
        return values[0]
    if k == "rotation":
        start,a,b,c = p
        ring = deque(range(8)); ring.rotate(-start)
        for steps in (a,-b,c):
            direction = -1 if steps > 0 else 1
            for _ in range(abs(steps)): ring.rotate(direction)
        return ring[0]
    if k == "toggles":
        lights = [False]*7
        for mask in p:
            for i in range(7):
                if mask & (1 << i): lights[i] = not lights[i]
        return sum(lights)
    if k == "tokens":
        low,high,count,n = p
        total = low*(count-n)+high*n
        solutions = [v for v in range(count+1) if v*high+(count-v)*low == total]
        if len(solutions) != 1: raise ValueError("Ambiguous token count")
        return solutions[0]
    if k == "queue":
        steps,position,*digits = p
        cards = deque(digits)
        for _ in range(steps): cards.append(cards.popleft())
        return list(cards)[-position]
    if k == "sets":
        _,a,b,both = p
        blue = set(range(a))
        round_ = set(range(both)) | set(range(a,a+b-both))
        return len(blue.symmetric_difference(round_))
    if k == "pairs":
        target,*numbers = p
        return sum(1 for n in numbers if target-n in numbers and n < target-n)
    if k == "squares":
        rows,cols = p
        return sum(1 for top in range(rows) for left in range(cols)
                   for bottom in range(top+1,rows+1) if left+(bottom-top) <= cols)
    raise ValueError("Unknown verification algorithm")


def history(root: Path) -> dict:
    path = root/HISTORY
    state = json.loads(path.read_text()) if path.exists() else {"schema_version":1,"publications":{}}
    if state.get("schema_version") != 1 or not isinstance(state.get("publications"),dict):
        raise ValueError("Invalid general publication history")
    for day, entry in state["publications"].items():
        valid_day(day)
        if not isinstance(entry,dict) or len(entry.get("specs",[])) != 5 or len(entry.get("stems",[])) != 10:
            raise ValueError("Incomplete publication history")
        if any(not isinstance(s,str) or not s for s in entry["stems"]):
            raise ValueError("Invalid historical question fingerprint")
    return state


def build_round(root: Path, day: str) -> tuple[list,list,list]:
    valid_day(day)
    inventory = free_inventory(root)
    known = {clean(s) for s in inventory["existing_stems"]+inventory["existing_translated_stems"]}
    state = history(root)
    used_specs = set()
    for entry in state["publications"].values():
        known.update(entry["stems"])
        used_specs.update(digest(s) for s in entry["specs"])
    rng = random.Random(GENERATOR+":"+day)
    kinds = list(KINDS); rng.shuffle(kinds)
    rows, explanations, specs = [], [], []
    for kind in kinds:
        for _ in range(128):
            spec = make_spec(kind,rng)
            if digest(spec) in used_specs: continue
            row, explanation, _ = render(spec)
            stems = [clean(row[0]),clean(row[1])]
            if any(stem in known for stem in stems): continue
            rows.append(row); explanations.append(explanation); specs.append(spec)
            known.update(stems); used_specs.add(digest(spec))
            break
        if len(rows) == 5: break
    if len(rows) != 5: raise ValueError("Insufficient new verified mechanisms; retained previous publication")
    return rows, explanations, specs


def verify_publication(daily: dict, status: dict) -> None:
    specs = daily.get("verification_specs")
    if not isinstance(specs,list) or len(specs) != 5 or len({s.get("kind") for s in specs if isinstance(s,dict)}) != 5:
        raise ValueError("Daily puzzle mechanisms are not distinct")
    checked = [render(spec) for spec in specs]
    if daily.get("general") != [r[0] for r in checked] or daily.get("general_explanations") != [r[1] for r in checked]:
        raise ValueError("Daily questions or answers differ from solved specifications")
    if status.get("content_sha256") != digest(daily):
        raise ValueError("Daily publication content digest mismatch")
    if status.get("generation") != {"method":GENERATOR,"external_api_calls":0,"api_spend_usd":0}:
        raise ValueError("Incorrect generation provenance")


def publish(root: Path = ROOT, day: str | None = None, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None: raise ValueError("Timezone-aware time required")
    day = valid_day(day or scheduled_day(now))
    if day != scheduled_day(now):
        raise ValueError("Only the current scheduled day may be published")
    old_status = json.loads((root/"daily-status.json").read_text())
    if old_status.get("date","") > day:
        raise ValueError("Cannot replace a newer daily publication")
    if old_status.get("date") == day:
        from general_daily_publication import validate_general_publication
        validate_general_publication(root,old_status)
        return {"date":day,"changed":False,"reason":"already_published","api_spend_usd":0}
    state = history(root)
    if day in state["publications"]:
        raise ValueError("Date was already published; explicit recovery required")
    rows, explanations, specs = build_round(root,day)
    publication_id = digest([GENERATOR,day,rows])[:24]
    daily = {"schema_version":2,"date":day,"publication_id":publication_id,
             "general":rows,"general_explanations":explanations,"verification_specs":specs}
    bank = json.loads((root/"ai-questions.json").read_text())
    if bank.get("source") not in ("openai","mixed-reviewed-general"):
        raise ValueError("Unknown published question provenance")
    bank["source"] = "mixed-reviewed-general"
    bank["source_note"] = "Previously reviewed OpenAI questions plus independently solved procedural general puzzles."
    bank["questions"] = (bank["questions"]+rows)[-2000:]
    status = {"schema_version":2,"status":"published","date":day,
              "published_at":now.astimezone(timezone.utc).isoformat(),"publication_id":publication_id,
              "counts":{"general":5},"bank_counts":{"general":len(bank["questions"])},
              "general_ids":[hashlib.sha256(f"{publication_id}:{i}".encode()).hexdigest()[:24] for i in range(5)],
              "content_sha256":digest(daily),
              "generation":{"method":GENERATOR,"external_api_calls":0,"api_spend_usd":0}}
    state["publications"][day] = {"publication_id":publication_id,"specs":specs,
        "stems":[clean(row[lang]) for row in rows for lang in (0,1)],"content_sha256":digest(daily)}
    files = {"ai-questions.json":bank,"daily-questions.json":daily,"daily-status.json":status,HISTORY:state}
    with tempfile.TemporaryDirectory(prefix="general-daily-") as temp:
        stage = Path(temp)
        for name,value in files.items():
            path = stage/name; path.parent.mkdir(parents=True,exist_ok=True)
            path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
        from general_daily_publication import validate_general_publication
        validate_general_publication(stage,status)
        history(stage)
        for name in files:
            target = root/name
            if target.is_symlink(): raise ValueError("Publication target must not be a symlink")
        for name in files:
            target = root/name; target.parent.mkdir(parents=True,exist_ok=True)
            temporary = target.with_name(target.name+".next")
            temporary.write_bytes((stage/name).read_bytes())
            os.replace(temporary,target)
    return {"date":day,"changed":True,"questions":5,"distinct_mechanisms":5,
            "api_spend_usd":0,"publication_id":publication_id}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command",choices=("publish","verify"))
    parser.add_argument("--day")
    args = parser.parse_args()
    if args.command == "verify":
        from general_daily_publication import validate_general_publication
        validate_general_publication(ROOT,json.loads((ROOT/"daily-status.json").read_text()))
        result = {"valid":True,"api_spend_usd":0}
    else:
        result = publish(day=args.day)
    print(json.dumps(result,sort_keys=True))


if __name__ == "__main__":
    main()
