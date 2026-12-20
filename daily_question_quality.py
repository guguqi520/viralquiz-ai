"""Pure quality gates for automatic, self-contained bilingual quiz publication.

Structural validation is only the first gate. A candidate needs a blind answer
check and a separate editorial check bound to its exact content before release.
This module performs no network requests, persistent writes, or publication.
"""
from __future__ import annotations

from collections import Counter
import copy
import difflib
from decimal import Decimal
import hashlib
import json
import math
import re
import unicodedata

from ai_audience import general_audience_issue
from ai_reasoning import general_reasoning_issue


CATEGORIES = ("logic", "math", "patterns", "science", "words", "trivia")
DIFFICULTIES = ("easy", "medium", "hard")
TIERS = ("free", "premium")
DAILY_TARGETS = {"free": 50, "premium": 100}
REQUIRED_FIELDS = frozenset((
    "id", "tier", "question", "options", "correct", "explanation", "category",
    "difficulty", "reasoning_key",
))
OPTIONAL_FIELDS = frozenset(("hints",))
_SAFE_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{5,79}$")
_HAN = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff]")
_NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
_NUMBER_WORD = re.compile(
    r"\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|"
    r"thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|"
    r"thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)\b", re.I)
_GENERIC_KEYS = frozenset(CATEGORIES + (
    "arithmetic", "reasoning", "logicpuzzle", "mathpuzzle", "patternpuzzle",
    "general", "generalknowledge", "selfcontained", "wordpuzzle",
))
_LATIN_WORD_OPTION = re.compile(r"[A-Za-z]{1,40}")
_LATIN_RUN = re.compile(r"[A-Za-z]+")
_SEMANTIC_WORD_TASK = re.compile(
    r"\b(?:synonyms?|antonyms?|translat(?:e|es|ed|ing|ion|ions)|mean(?:s|ing)?)\b"
    r"|同义|反义|词义|意思|翻译", re.I)
_LETTER_OPTION_RULES = tuple(re.compile(pattern, re.I) for pattern in (
    r"\bA1Z26\b|\bA\s*=\s*1\b[^.!?]{0,35}\bZ\s*=\s*26\b",
    r"\balphabet[ -]positions?\b|\bletter[ -](?:positions?|values?|numbers?)\b",
    r"\b(?:exactly|only|at least|at most|has|have|contains?|with)\s+"
    r"(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+"
    r"(?:(?:distinct|different|English)\s+)?(?:letters?|vowels?|consonants?)\b",
    r"\banagrams?\b",
    r"\b(?:strict )?alphabetical order\b|\bpalindrome\b|\b(?:repeated|repeating) letter\b",
    r"\b(?:word|token|spelling).{0,70}\b(?:reversed|rearranged)\b",
    r"\b(?:quoted English (?:word|token)s?)\b|字母表顺序|回文|重复字母",
    r"\b(?:remov(?:e|es|ed|ing)|delet(?:e|es|ed|ing)|mov(?:e|es|ed|ing)|"
    r"shift(?:s|ed|ing)?|rotat(?:e|es|ed|ing)|revers(?:e|es|ed|ing)|"
    r"rearrang(?:e|es|ed|ing)|swap(?:s|ped|ping)?|drop(?:s|ped|ping)?)\b"
    r"[^.!?]{0,60}\b(?:letters?|vowels?|consonants?)\b",
    r"(?:字母(?:序号|数值|位置)|A1Z26)|"
    r"(?:恰好|正好|包含|含有|只有|有)(?:有)?[零一二两三四五六七八九十百\d]+个?(?:元音|辅音|字母)|"
    r"(?:删除|去掉|删去|移动|调换|交换|重排|重新排列|反转|倒序).{0,20}(?:字母|元音|辅音)",
))


class QualityError(ValueError):
    """A stable rejection code without candidate text in logs."""

    def __init__(self, code: str):
        self.code = code
        super().__init__(code)


def normalize(text: str) -> str:
    """Ignore punctuation/formatting while retaining meaningful math symbols."""
    if not isinstance(text, str):
        raise QualityError("invalid_text")
    text = unicodedata.normalize("NFKC", text).casefold()
    return "".join(char for char in text
                   if unicodedata.category(char)[0] in "LNS" or char in "+-=/%")


def template_key(text: str) -> str:
    """Catch numeric parameter and short venue changes, preserving operators."""
    value = unicodedata.normalize("NFKC", text).casefold().strip()
    value = re.sub(r"^(?:at|in|during|inside|near)\s+(?:a|an|the)\s+[^,.!?]{3,55},\s*",
                   "setting, ", value)
    value = re.sub(r"^(?:在|于)[^，。！？]{2,24}[，,]\s*", "场景，", value)
    value = _NUMBER.sub(" numbertoken ", value)
    value = _NUMBER_WORD.sub(" numbertoken ", value)
    return normalize(value)


def _text(value: object, minimum: int, maximum: int, code: str) -> str:
    if (not isinstance(value, str) or not minimum <= len(value.strip()) <= maximum
            or not normalize(value)):
        raise QualityError(code)
    value = value.strip()
    if any(char in value for char in "<>&|\r\n") or any(
            unicodedata.category(char) in ("Cc", "Cf", "Cs") for char in value):
        raise QualityError("browser_incompatible_text")
    return value


def _review_text(value: object, minimum: int, maximum: int, code: str) -> str:
    """Validate private evidence without applying browser display restrictions."""
    if (not isinstance(value, str) or not minimum <= len(value.strip()) <= maximum
            or not normalize(value)):
        raise QualityError(code)
    for char in value:
        kind = unicodedata.category(char)
        if kind in ("Cf", "Cs") or (kind == "Cc" and char not in "\t\r\n"):
            raise QualityError("invalid_private_review_control")
    return value.strip()


def _pair(value: object, minimum_en: int, minimum_zh: int, maximum: int,
          code: str, *, language_required: bool = True) -> list[str]:
    if not isinstance(value, list) or len(value) != 2:
        raise QualityError(code)
    pair = [_text(value[0], minimum_en, maximum, code),
            _text(value[1], minimum_zh, maximum, code)]
    if language_required and (not re.search(r"[A-Za-z]", pair[0]) or not _HAN.search(pair[1])):
        raise QualityError("missing_english_or_chinese")
    return pair


def _check_letter_option_preservation(row: dict, *, new_candidate: bool = False) -> None:
    """Keep literal ASCII option tokens aligned for explicit spelling tasks.

    This deliberately covers only recognisable letter rules with four single
    Latin-word choices. Semantic vocabulary/translation tasks, numeric choices,
    phrases and other scripts still need the separate bilingual solver/editor.
    Chinese glosses may surround the same token, but cannot substitute a word,
    change its case/order, or hide another Latin token alongside it. NFKC permits
    full-width display characters; it does not equate different spellings.
    """
    question = " ".join(unicodedata.normalize("NFKC", text) for text in row["question"])
    spelling_rule = any(rule.search(question) for rule in _LETTER_OPTION_RULES)
    if new_candidate:
        spelling_rule |= bool(re.search(
            r"\b(?:[1-9]\d*[- ]letter (?:tokens?|words?|strings?)|"
            r"\d+(?:st|nd|rd|th) letters?|letters? (?:in|at) positions?)\b"
            r"|(?:字母|元音|辅音).{0,18}(?:重排|变换|移动|替换|倒序|交换|前移|后移)",
            question, re.I))
    if _SEMANTIC_WORD_TASK.search(question) or not spelling_rule:
        return
    tokens = []
    for option in row["options"]:
        token = unicodedata.normalize("NFKC", option[0]).strip().strip("\"'“”‘’")
        if not _LATIN_WORD_OPTION.fullmatch(token):
            return
        tokens.append(token)
    for token, option in zip(tokens, row["options"]):
        translated_tokens = _LATIN_RUN.findall(unicodedata.normalize("NFKC", option[1]))
        if translated_tokens != [token]:
            raise QualityError("letter_option_token_mismatch")


def validate_candidate(row: object, expected_tier: str | None = None) -> dict:
    """Return a detached normalized candidate; never grant publication approval."""
    if (not isinstance(row, dict) or not REQUIRED_FIELDS.issubset(row)
            or set(row) - REQUIRED_FIELDS - OPTIONAL_FIELDS):
        raise QualityError("unexpected_candidate_fields")
    if not isinstance(row["id"], str) or not _SAFE_ID.fullmatch(row["id"]):
        raise QualityError("invalid_candidate_id")
    tier = row["tier"]
    if not isinstance(tier, str) or tier not in TIERS or (
            expected_tier is not None and tier != expected_tier):
        raise QualityError("tier_mismatch")
    if not isinstance(row["category"], str) or row["category"] not in CATEGORIES:
        raise QualityError("invalid_category")
    if not isinstance(row["difficulty"], str) or row["difficulty"] not in DIFFICULTIES:
        raise QualityError("invalid_difficulty")
    if type(row["correct"]) is not int or not 0 <= row["correct"] < 4:
        raise QualityError("invalid_answer_index")
    result = copy.deepcopy(row)
    result["question"] = _pair(row["question"], 12, 3, 350, "invalid_bilingual_question")
    result["explanation"] = _pair(row["explanation"],
                                120 if tier == "premium" else 25,
                                45 if tier == "premium" else 10,
                                850, "invalid_bilingual_explanation")
    if not isinstance(row["options"], list) or len(row["options"]) != 4:
        raise QualityError("four_options_required")
    result["options"] = [_pair(option, 1, 1, 160, "invalid_bilingual_option",
                               language_required=False) for option in row["options"]]
    for lang in (0, 1):
        if len({normalize(option[lang]) for option in result["options"]}) != 4:
            raise QualityError("duplicate_options")
    _check_letter_option_preservation(result)
    # Pure-symbol options are literal, not translatable. This also catches
    # opposite arrows or substituted shapes in an otherwise valid translation.
    for en, zh in result["options"]:
        literal = normalize(en)
        if literal and all(not c.isalnum() for c in literal):
            if normalize(zh) != literal:
                raise QualityError("symbol_option_token_mismatch")
        # A literal number is the same in every edition. Avoid treating units,
        # spelled-out quantities or translated prose as plain numeric choices.
        numbers = [unicodedata.normalize("NFKC", x).strip().replace("−", "-") for x in (en, zh)]
        if all(re.fullmatch(r"[+-]?\d+(?:\.\d+)?", x) for x in numbers):
            if Decimal(numbers[0]) != Decimal(numbers[1]):
                raise QualityError("numeric_option_token_mismatch")
    result["reasoning_key"] = _text(row["reasoning_key"], 8, 160, "invalid_reasoning_key")
    if normalize(result["reasoning_key"]) in _GENERIC_KEYS:
        raise QualityError("reasoning_key_too_broad")
    hints = row.get("hints", [])
    if tier == "premium":
        if not isinstance(hints, list) or len(hints) != 3:
            raise QualityError("three_premium_hints_required")
        result["hints"] = [_pair(hint, en, zh, 350, "invalid_premium_hint")
                           for hint, en, zh in zip(hints, (14, 19, 24), (6, 9, 12))]
        for lang in (0, 1):
            values = [normalize(hint[lang]) for hint in result["hints"]]
            if len(set(values)) != 3:
                raise QualityError("repeated_premium_hints")
        hint_text = " ".join(text for pair in result["hints"] for text in pair)
        if re.search(r"\b(?:the answer is|correct option is)\b|答案是|正确选项是", hint_text, re.I):
            raise QualityError("hint_discloses_answer")
    elif hints != []:
        raise QualityError("unexpected_free_hints")
    else:
        result.pop("hints", None)
    text_row = {"question": result["question"], "options": result["options"],
                "explanation": result["explanation"] + [
                    text for pair in result.get("hints", []) for text in pair]}
    if general_audience_issue(text_row):
        raise QualityError("unsuitable_general_audience")
    if general_reasoning_issue(text_row):
        raise QualityError("unsupported_reasoning_genre")
    return result


_QUANTITY = re.compile(r"([+-]?\d+(?:\.\d+)?)\s*([A-Za-z\u3400-\u9fff]+)?[?？]?")
_COUNT_LABEL = re.compile(r"credits?|quarters?|points?|tokens?|coins?|积分|点数|枚|个|分", re.I)
_ENGLISH_CLAUSE = re.compile(
    r"\b(?:is|are|has|have|can|cannot|will|does|do|uses?|gets?|stays?|remains?|"
    r"increases?|decreases?|moves?|weighs?)\b")
_LITERAL_PHRASE = re.compile(
    r"\bEnglish (?:sentences?|phrases?|clauses?|quotes?|strings?|tokens?|words?)\b"
    r"|(?:保留|照抄|原样).{0,10}(?:英文|英语)|英文(?:原句|短语|词组|句子)", re.I)
_ENGLISH_QUANTITIES = re.compile(
    r"[+-]?\d+(?:\.\d+)?\s*[A-Za-z°%µμ/²³]{0,12}\s+and\s+[+-]?\d+(?:\.\d+)?"
    r"\s*[A-Za-z°%µμ/²³]{0,12}")
_UNFINISHED_MATH = re.compile(
    r"[0-9)!]\s*[/÷×*+−-]\s*\?\s*(?:(?:no|oops|wait|sorry)\b|不对|等等|算错了)[,!:。]", re.I)
_ANSWER_LEAD = re.compile(
    r"\b(?:the )?(?:(?:correct|right|final) )?(?:choice|answer|option|solution|result)"
    r"(?: (?:is|equals|must (?:be|match)|has to be)(?: both)?\b|:)"
    r"|(?:正确|最终)?(?:答案|选项|结果)(?:为|是|应为|必须是|必须为|要同时对应|必须同时满足|:)", re.I)
_RIGHT_COUNT = re.compile(
    r"\bright\b[^.!?;]{0,22}\badds? (?:one|1) (?:(?:more|extra) )?(?:symbol|shape|dot)\b"
    r"|\bcount increases by (?:one|1)\b[^.!?;]{0,36}\bright\b"
    r"|向右[^。!?;]{0,12}(?:多一[个枚颗](?:符号|图形|点)|数量(?:加一|增加一))", re.I)
_SINGLETON_ROW = re.compile(
    r"(?:\brow\s*\d+|第\s*\d+\s*行)\s*:\s*[\u25a0-\u25ff]"
    r"(?:\s*[,、]\s*[\u25a0-\u25ff])+\s*(?=[;。.!\n]|$)", re.I)


def _check_new_copy(value: dict) -> None:
    """Only definite contradictions or direct disclosures. Leave inference to review."""
    for lang, option in enumerate(value["options"][value["correct"]]):
        question, explanation = (unicodedata.normalize("NFKC", value[key][lang])
                                 for key in ("question", "explanation"))
        if _UNFINISHED_MATH.search(explanation):
            raise QualityError("unfinished_solution_draft")
        # Require two complete, numbered, single-symbol rows. A partial row,
        # an ordinary rotation, or increasing runs of shapes are not evidence.
        if (_RIGHT_COUNT.search(question + "\n" + explanation)
                and len(_SINGLETON_ROW.findall(question)) >= 2):
            raise QualityError("inconsistent_grid_symbol_counts")
        answer = "".join(unicodedata.normalize("NFKC", option).split()).strip("\"'“”‘’")
        for pair in value.get("hints", []):
            clue = " ".join(unicodedata.normalize("NFKC", pair[lang]).split())
            for lead in _ANSWER_LEAD.finditer(clue):
                # Match the *entire* declared value, never a substring of an
                # intermediate number, fraction, equation or partial result.
                sentence = re.split(r"[。!;]|\.(?=\s|$)", clue[lead.end():], maxsplit=1)[0]
                tail = "".join(sentence.split()).strip(":\"'“”‘’")
                if answer and tail == answer:
                    raise QualityError("hint_discloses_answer")


_RANK_GAP = re.compile(
    r"\b([A-Z]) (?:is|finishes|ranks|comes) (?:exactly )?(one|two|three|[123]) places? (ahead of|behind) ([A-Z])\b"
)
_RANK_REL = re.compile(
    r"\b([A-Z]) (?:is|finishes|ranks|comes) (immediately |directly )?(before|after) ([A-Z])\b"
)


def _check_rank_choices(row: dict) -> None:
    """Test literal, positive finishing-order clues against the keyed permutation.

    Unsupported forms still go through the blind solver and independent editor.
    Passing these necessary conditions is never a uniqueness certificate.
    """
    en = row["question"][0]
    if not re.search(r"\b(?:finishing order|finish order|order of finish|final ranking|order from first to last|order from first to fourth)\b", en, re.I):
        return
    if re.search(r"\b(?:not|cannot|couldn't|or|false|wrong|incorrect|impossible|unless|lie|lies|if|except|either|claims?|says?)\b", en, re.I):
        return
    clues = []
    numbers = {"one": 1, "two": 2, "three": 3, "1": 1, "2": 2, "3": 3}
    for a, n, rel, b in _RANK_GAP.findall(en):
        clues.append((a, b, 1 if rel == "ahead of" else -1, numbers[n]))
    for a, adjacent, rel, b in _RANK_REL.findall(en):
        clues.append((a, b, 1 if rel == "before" else -1, 1 if adjacent else None))
    if not clues:
        return
    for option in row["options"][row["correct"]]:
        order = re.sub(r"[\s,，、→\-]+", "", option)
        if not re.fullmatch(r"[A-Z]{3,9}", order) or len(set(order)) != len(order):
            continue
        for a, b, direction, gap in clues:
            if a not in order or b not in order or a == b:
                continue
            distance = direction * (order.index(b) - order.index(a))
            if distance < 1 or (gap is not None and distance != gap):
                raise QualityError("ranking_clue_conflict")


def _check_physical_assumptions(row: dict) -> None:
    # A mass cannot equal a weight. Disjoint paths alone do not guarantee
    # independence of every component. Keep unrelated probability tasks intact.
    en, zh = row["question"]
    if (re.search(r"\bmass (?:equals|is equal to) the weight of\b", en, re.I)
            or re.search(r"质量等于[^，。？！]{0,32}(?:重量|重力)", zh)):
        raise QualityError("inconsistent_physical_quantity")
    if (re.search(r"\bdisjoint (?:routes|paths)\b", en, re.I)
            and "success probabilit" in en.lower()
            and re.search(r"\bat least one\b", en, re.I)
            and "independen" not in en.lower() and "独立" not in zh
            and not re.search(r"\b(?:bounds?|determined|insufficient|joint|correlation)\b", en, re.I)
            and all(re.fullmatch(r"\d+\s*/\s*\d+", item[0]) for item in row["options"])):
        raise QualityError("route_independence_unspecified")


def validate_generated_candidate(row: object, expected_tier: str) -> dict:
    """Check new generations before paid review, keeping historical evidence replayable."""
    value = validate_candidate(row, expected_tier)
    _check_letter_option_preservation(value, new_candidate=True)
    _check_new_copy(value)
    _check_rank_choices(value)
    _check_physical_assumptions(value)
    copied_clauses = 0
    for en, zh in value["options"]:
        left, right = [unicodedata.normalize("NFKC", s).replace("−", "-") for s in (en, zh)]
        if _ENGLISH_QUANTITIES.fullmatch(right) and not _LITERAL_PHRASE.search(" ".join(value["question"])):
            raise QualityError("untranslated_quantity_connector")
        a, b = _QUANTITY.fullmatch(left), _QUANTITY.fullmatch(right)
        if a and b:
            # Compare the same units or a bare number and a count label. A
            # unit conversion such as 1 kg / 1000 克 needs bilingual review.
            u, v = a[2] or "", b[2] or ""
            if u == v or (not (u and v) and _COUNT_LABEL.fullmatch(u or v)):
                if Decimal(a[1]) != Decimal(b[1]):
                    raise QualityError("numeric_option_token_mismatch")
        if (left == right and _ENGLISH_CLAUSE.search(left)
                and len(_LATIN_RUN.findall(left)) >= 2):
            copied_clauses += 1
    if (copied_clauses >= 2 and all(en == zh for en, zh in value["options"])
            and not _LITERAL_PHRASE.search(" ".join(value["question"]))):
        raise QualityError("untranslated_option_sentences")
    return value


def _history_record(row: object) -> dict:
    """Read current, historic bilingual, flat DB, or public legacy question data."""
    if isinstance(row, dict) and "question_en" in row:
        question = [row.get("question_en"), row.get("question_zh")]
        options = row.get("options")
        if options is None and isinstance(row.get("options_en"), list) and isinstance(row.get("options_zh"), list):
            if len(row["options_en"]) != len(row["options_zh"]):
                raise QualityError("invalid_history_options")
            options = [list(pair) for pair in zip(row["options_en"], row["options_zh"])]
        correct = row.get("correct_index")
        explanation = [row.get("explanation_en", ""), row.get("explanation_zh", "")]
    elif isinstance(row, dict):
        question, options, correct = row.get("question"), row.get("options"), row.get("correct")
        explanation = row.get("explanation", ["", ""])
    elif isinstance(row, (list, tuple)) and len(row) in (3, 4):
        question, options = list(row[:2]), row[2]
        correct = row[3] if len(row) == 4 else None
        explanation = ["", ""]
        if not isinstance(options, list) or not all(isinstance(value, str) for value in options):
            raise QualityError("invalid_history_options")
        options = [value.split("|") if "|" in value else [value, value] for value in options]
    else:
        raise QualityError("invalid_history_record")
    if (not isinstance(question, list) or len(question) != 2
            or any(not isinstance(value, str) or not normalize(value) for value in question)):
        raise QualityError("invalid_history_question")
    # History may deliberately project only bilingual stems so private answer
    # material is not loaded by a public worker. Missing choices are valid only
    # for that explicit minimal record; malformed supplied choices fail closed.
    minimal = options is None and correct is None and isinstance(row, dict)
    if minimal:
        options = []
    if (not isinstance(options, list) or (not minimal and len(options) < 2)
            or any(not isinstance(pair, list) or len(pair) != 2
                   or any(not isinstance(value, str) or not normalize(value) for value in pair)
                   for pair in options)):
        raise QualityError("invalid_history_options")
    if correct is not None and (type(correct) is not int or not 0 <= correct < len(options)):
        raise QualityError("invalid_history_answer")
    if (not isinstance(explanation, list) or len(explanation) != 2
            or any(not isinstance(value, str) for value in explanation)):
        raise QualityError("invalid_history_explanation")
    key = row.get("reasoning_key", "") if isinstance(row, dict) else ""
    if not isinstance(key, str):
        raise QualityError("invalid_history_reasoning_key")
    return {"question": question, "options": options, "correct": correct,
            "explanation": explanation, "reasoning_key": key}


def content_fingerprint(row: object) -> str:
    """A cross-tier identity unaffected by ID, category, or choice reordering."""
    value = _history_record(row)
    material = {
        "question": [normalize(text) for text in value["question"]],
        "options": sorted([normalize(text) for text in pair] for pair in value["options"]),
        "answer": [normalize(text) for text in value["options"][value["correct"]]]
        if value["correct"] is not None else None,
    }
    return hashlib.sha256(json.dumps(material, sort_keys=True, ensure_ascii=False,
                                     separators=(",", ":")).encode()).hexdigest()


def snapshot_fingerprint(row: dict) -> str:
    """Bind a machine review to every field, including explanations and hints."""
    value = validate_candidate(row)
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False,
                                     separators=(",", ":")).encode()).hexdigest()


def duplicate_reason(candidate: dict, history: list) -> str | None:
    """Check both languages and parameter/venue/solution clones across all tiers.

    The caller supplies complete Free + private Premium + accepted-in-run history.
    These conservative lexical checks cannot prove semantic originality.
    """
    current = _history_record(candidate)
    if not isinstance(history, list):
        raise QualityError("invalid_history")
    stems = [normalize(text) for text in current["question"]]
    masks = [template_key(text) for text in current["question"]]
    key = normalize(current["reasoning_key"])
    for old in history:
        previous = _history_record(old)
        for lang in (0, 1):
            old_stem = normalize(previous["question"][lang])
            if stems[lang] == old_stem:
                return "duplicate_" + ("english" if lang == 0 else "chinese")
            if masks[lang] == template_key(previous["question"][lang]):
                return "repeated_numeric_or_scenario_template"
            if min(len(stems[lang]), len(old_stem)) >= (24 if lang == 0 else 12):
                matcher = difflib.SequenceMatcher(None, stems[lang], old_stem, autojunk=False)
                if matcher.real_quick_ratio() >= .94 and matcher.quick_ratio() >= .94 and matcher.ratio() >= .94:
                    return "near_duplicate_" + ("english" if lang == 0 else "chinese")
        if len(key) >= 12 and key not in _GENERIC_KEYS and key == normalize(previous["reasoning_key"]):
            return "repeated_reasoning_key"
        if candidate.get("tier") == "premium":
            for lang, minimum in ((0, 100), (1, 40)):
                explanation = current["explanation"][lang]
                old_explanation = previous["explanation"][lang]
                if min(len(explanation), len(old_explanation)) >= minimum and template_key(explanation) == template_key(old_explanation):
                    return "repeated_solution_template"
    return None


def _schema(properties: dict) -> dict:
    return {"type": "object", "properties": {"results": {
        "type": "array", "items": {"type": "object", "properties": properties,
        "required": list(properties), "additionalProperties": False}}},
        "required": ["results"], "additionalProperties": False}


_COMMON_REVIEW = {"id": {"type": "string"}, "candidate_sha256": {"type": "string"}}
_BLIND_PROPERTIES = {
    **_COMMON_REVIEW,
    "answer_en": {"type": "integer", "enum": [-1, 0, 1, 2, 3]},
    "answer_zh": {"type": "integer", "enum": [-1, 0, 1, 2, 3]},
    "unique_en": {"type": "boolean"}, "unique_zh": {"type": "boolean"},
    "self_contained": {"type": "boolean"},
    "confidence": {"type": "string", "enum": ["high", "medium", "low"]},
    "brief_proof_en": {"type": "string"}, "brief_proof_zh": {"type": "string"},
}
BLIND_REVIEW_SCHEMA = _schema(_BLIND_PROPERTIES)
_EDITORIAL_FLAGS = (
    "translation_match", "options_semantically_distinct", "explanation_correct",
    "explanation_complete", "self_contained", "general_audience", "not_trivial",
    "category_appropriate", "difficulty_suitable", "hints_useful", "hints_no_answer_leak",
)
_EDITORIAL_PROPERTIES = {
    **_COMMON_REVIEW, **{key: {"type": "boolean"} for key in _EDITORIAL_FLAGS},
    "play_score": {"type": "integer", "enum": [1, 2, 3, 4, 5]},
    "confidence": {"type": "string", "enum": ["high", "medium", "low"]},
    "verdict": {"type": "string", "enum": ["accept", "reject"]},
    "notes": {"type": "string"},
}
EDITORIAL_REVIEW_SCHEMA = _schema(_EDITORIAL_PROPERTIES)


def _candidates(rows: list[dict]) -> dict[str, dict]:
    if not isinstance(rows, list) or not rows:
        raise QualityError("empty_review_batch")
    values = {}
    for row in rows:
        value = validate_candidate(row)
        if value["id"] in values:
            raise QualityError("duplicate_review_candidate_id")
        values[value["id"]] = value
    return values


def blind_review_input(rows: list[dict]) -> list[dict]:
    """Hide the claimed answer, explanation, hints, and reasoning key from solver."""
    return [{"id": row["id"], "candidate_sha256": snapshot_fingerprint(row),
             "question": row["question"], "options": row["options"]}
            for row in _candidates(rows).values()]


def editorial_review_input(rows: list[dict]) -> list[dict]:
    return [{**row, "candidate_sha256": snapshot_fingerprint(row)}
            for row in _candidates(rows).values()]


def _review_rows(payload: object, candidates: list[dict], fields: dict) -> list[tuple[dict, dict]]:
    expected = _candidates(candidates)
    if (not isinstance(payload, dict) or set(payload) != {"results"}
            or not isinstance(payload["results"], list)
            or len(payload["results"]) != len(expected)):
        raise QualityError("incomplete_review_results")
    seen, result = set(), []
    for review in payload["results"]:
        if not isinstance(review, dict) or set(review) != set(fields):
            raise QualityError("unexpected_review_fields")
        identifier = review["id"]
        if not isinstance(identifier, str) or identifier not in expected or identifier in seen:
            raise QualityError("unknown_or_duplicate_review_id")
        seen.add(identifier)
        candidate = expected[identifier]
        if review["candidate_sha256"] != snapshot_fingerprint(candidate):
            raise QualityError("review_snapshot_mismatch")
        if review["confidence"] not in ("high", "medium", "low"):
            raise QualityError("invalid_review_confidence")
        result.append((candidate, review))
    return result


def validate_blind_results(payload: object, candidates: list[dict]) -> dict[str, dict]:
    decisions = {}
    for row, review in _review_rows(payload, candidates, _BLIND_PROPERTIES):
        for field in ("unique_en", "unique_zh", "self_contained"):
            if type(review[field]) is not bool:
                raise QualityError("invalid_review_boolean")
        for field in ("answer_en", "answer_zh"):
            if type(review[field]) is not int or not -1 <= review[field] < 4:
                raise QualityError("invalid_solver_answer")
        _review_text(review["brief_proof_en"], 20, 1200, "missing_solver_proof")
        _review_text(review["brief_proof_zh"], 8, 850, "missing_solver_proof")
        reasons = []
        if review["answer_en"] != row["correct"] or review["answer_zh"] != row["correct"]:
            reasons.append("independent_answer_disagrees")
        if not review["unique_en"] or not review["unique_zh"]:
            reasons.append("ambiguous_answer")
        if not review["self_contained"]:
            reasons.append("external_evidence_required")
        if review["confidence"] != "high":
            reasons.append("solver_uncertain")
        decisions[row["id"]] = {"passed": not reasons, "reason_codes": reasons}
    return decisions


def validate_editorial_results(payload: object, candidates: list[dict]) -> dict[str, dict]:
    decisions = {}
    for row, review in _review_rows(payload, candidates, _EDITORIAL_PROPERTIES):
        for field in _EDITORIAL_FLAGS:
            if type(review[field]) is not bool:
                raise QualityError("invalid_review_boolean")
        if type(review["play_score"]) is not int or not 1 <= review["play_score"] <= 5:
            raise QualityError("invalid_play_score")
        if review["verdict"] not in ("accept", "reject"):
            raise QualityError("invalid_editorial_verdict")
        _review_text(review["notes"], 5, 600, "missing_editorial_notes")
        reasons = [field for field in _EDITORIAL_FLAGS if not review[field]]
        if review["play_score"] < (4 if row["tier"] == "premium" else 3):
            reasons.append("insufficient_play_value")
        if review["confidence"] != "high":
            reasons.append("editorial_uncertain")
        if review["verdict"] != "accept":
            reasons.append("editorial_rejected")
        decisions[row["id"]] = {"passed": not reasons, "reason_codes": reasons}
    return decisions


def quota_remaining(rows: list[dict], targets: dict[str, int] | None = None) -> dict[str, int]:
    """Only persisted, unique accepted rows count; reruns cannot inflate quotas."""
    targets = DAILY_TARGETS if targets is None else targets
    if (not isinstance(targets, dict) or set(targets) != set(TIERS)
            or any(type(value) is not int or value < 0 for value in targets.values())):
        raise QualityError("invalid_daily_targets")
    if not isinstance(rows, list):
        raise QualityError("invalid_accepted_rows")
    counts, identifiers, fingerprints = Counter(), set(), set()
    for row in rows:
        value = validate_candidate(row)
        fingerprint = content_fingerprint(value)
        if value["id"] in identifiers or fingerprint in fingerprints:
            raise QualityError("duplicate_accepted_row")
        identifiers.add(value["id"])
        fingerprints.add(fingerprint)
        counts[value["tier"]] += 1
    if any(counts[tier] > targets[tier] for tier in TIERS):
        raise QualityError("daily_quota_exceeded")
    return {tier: targets[tier] - counts[tier] for tier in TIERS}


def diversity_report(rows: list[dict], target: int) -> dict:
    """Report tier-local progress and deficits without treating a shortfall as done."""
    if type(target) is not int or target < 1 or not isinstance(rows, list):
        raise QualityError("invalid_diversity_target")
    validated = list(_candidates(rows).values()) if rows else []
    tiers = {row["tier"] for row in validated}
    if len(tiers) > 1:
        raise QualityError("mixed_tier_diversity_batch")
    if len(validated) > target:
        raise QualityError("daily_quota_exceeded")
    if len({content_fingerprint(row) for row in validated}) != len(validated):
        raise QualityError("duplicate_accepted_row")
    category = Counter(row["category"] for row in validated)
    difficulty = Counter(row["difficulty"] for row in validated)
    positions = Counter(row["correct"] for row in validated)
    max_category = max(1, math.ceil(target * .40))
    max_position = max(1, math.ceil(target * .40))
    min_categories = min(4, target)
    min_hard = math.ceil(target * .40) if tiers == {"premium"} else 0
    blockers = []
    if len(validated) != target:
        blockers.append("quota_incomplete")
    if len(category) < min_categories:
        blockers.append("category_diversity")
    if max(category.values(), default=0) > max_category:
        blockers.append("category_concentration")
    if max(positions.values(), default=0) > max_position:
        blockers.append("answer_position_concentration")
    if difficulty["hard"] < min_hard:
        blockers.append("premium_difficulty_mix")
    return {"passed": not blockers, "blockers": blockers,
            "accepted": len(validated), "target": target,
            "remaining": target - len(validated), "categories": dict(category),
            "difficulties": dict(difficulty), "answer_positions": dict(positions),
            "minimum_categories": min_categories, "maximum_per_category": max_category,
            "maximum_per_answer_position": max_position,
            "hard_questions_still_needed": max(0, min_hard - difficulty["hard"])}

