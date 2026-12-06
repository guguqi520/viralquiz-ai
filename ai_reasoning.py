"""Exclude truth/self-reference puzzle genres until a formal solver exists.

This is a narrow question-type gate, not a proof of correctness for other
questions. It checks both languages and every choice/explanation without
network calls, writes, answer changes or automatic reclassification.
"""
from __future__ import annotations

import re
import unicodedata


def _strings(value):
    if isinstance(value, str):
        return [value]
    if isinstance(value, (list, tuple)) and value:
        result = []
        for item in value:
            result.extend(_strings(item))
        return result
    raise ValueError('Invalid reasoning question text field')


def _parts(row, explanation):
    if isinstance(row, dict):
        parts = _strings(row.get('question')) + _strings(row.get('options'))
        if 'explanation' in row:
            parts += _strings(row['explanation'])
    elif isinstance(row, (list, tuple)) and len(row) >= 4:
        parts = _strings(row[:2]) + _strings(row[2])
        if len(row) >= 5:
            parts += _strings(row[4])
    else:
        raise ValueError('Unsupported reasoning question format')
    if explanation is not None:
        parts += _strings(explanation)
    if not all(part.strip() for part in parts) or sum(map(len, parts)) > 20_000:
        raise ValueError('Reasoning question text is empty or too large')
    for part in parts:
        part = unicodedata.normalize('NFKD', part)
        part = ''.join(c for c in part if unicodedata.category(c) not in ('Cf', 'Mn', 'Me'))
        part = unicodedata.normalize('NFKC', part)
        part = part.translate(str.maketrans({'‐': '-', '‑': '-', '‒': '-', '–': '-', '—': '-', '―': '-', '’': "'"}))
        # Match each field separately, not accidental phrases spanning choices.
        yield re.sub(r'\s+', ' ', part)


_RULES = (
    ('truth-cardinality-en',
     r'\b(?:exactly|only|precisely|at\s+(?:most|least))\s+(?:one|two|three|four|\d+)\b'
     r'[^.!?]{0,100}\b(?:statements?|claims?|sentences?|propositions?|assertions?)\b'
     r'[^.!?]{0,70}\b(?:true|false|correct|incorrect)\b'),
    ('truth-count-en',
     r'\b(?:exactly|only|precisely)\s+(?:one|two|three|four|\d+)'
     r'(?:\s+of\s+(?:them|these))?\s+(?:is|are|can\s+be|must\s+be)\s+(?:true|false)\b'),
    ('paired-truth-en',
     r'\b(?:one\s+(?:is\s+)?true[^.!?]{0,20}one\s+(?:is\s+)?false'
     r'|one\s+(?:is\s+)?false[^.!?]{0,20}one\s+(?:is\s+)?true)\b'),
    ('two-statements-en',
     r'\b(?:two|2|both|neither)\s+(?:of\s+)?(?:(?:these|the)\s+)?'
     r'(?:statements?|claims?|propositions?|assertions?)\b[^.!?]{0,70}\b(?:true|false)\b'),
    ('liar-self-reference-en',
     r'\b(?:self[ -]*referen(?:ce|ces|tial|cing)|liar(?:\x27s)?\s+paradox'
     r'|truth[ -]*tellers?|knights?\s+and\s+knaves?)\b'),
    ('always-truth-or-lies-en',
     r'\b(?:always|never)\s+(?:lies?|(?:tell|tells|telling|told)\s+(?:the\s+)?truth)\b'),
    ('this-statement-en',
     r'\b(?:this|previous|next|preceding|above|below)\s+(?:statement|sentence|claim|assertion|proposition)'
     r'\s+(?:itself\s+)?(?:is|was|must\s+be|cannot\s+be|can\x27t\s+be)\s+(?:not\s+)?(?:true|false)\b'),
    ('linked-statements-en',
     r'\b(?:statement|sentence|claim)\s+(?:[a-z]|\d+)\b[^.!?]{0,35}'
     r'\b(?:says?|states?|claims?)\b[^.!?]{0,70}\b(?:statement|sentence|claim|true|false)\b'),
    ('truth-cardinality-zh',
     r'(?:恰好|正好|只有|仅有|僅有|有且只有|至多|至少).{0,20}(?:一|二|两|兩|三|四|[1-4])'
     r'.{0,30}(?:陈述|陳述|说法|說法|句子|句[话話]?|命题|命題|断言|斷言)'
     r'.{0,30}(?:真|假|正确|正確|错误|錯誤)'),
    ('statement-truth-count-zh',
     r'(?:陈述|陳述|说法|說法|句子|命题|命題|断言|斷言|两句话|兩句話)'
     r'.{0,35}(?:恰好|正好|只有|仅有|僅有|有且只有).{0,10}(?:一|二|两|兩|三|四|[1-4])'
     r'.{0,12}(?:真|假|正确|正確|错误|錯誤)'),
    ('paired-truth-zh',
     r'一(?:句|个|個)?[为為是]?真.{0,12}一(?:句|个|個)?[为為是]?假'
     r'|一(?:句|个|個)?[为為是]?假.{0,12}一(?:句|个|個)?[为為是]?真'),
    ('liar-self-reference-zh',
     r'自我指涉|自指|自我引用|说谎者悖论|說謊者悖論|说谎人悖论|真假悖论|真假話悖論|真假话悖论'
     r'|真话者|真話者|骑士[与和]无赖|騎士[與和]無賴'
     r'|(?:总是|總是|永远|永遠)(?:说谎|說謊|说真话|說真話)|从不说谎|從不說謊'),
    ('this-statement-zh',
     r'(?:这|這|本|上一|下一|前一|后一|後一)(?:句[话話]?|个陈述|個陳述|条陈述|條陳述|个命题|個命題)'
     r'(?:本身)?(?:是|为|為|必为|必為)(?:真|假)'),
)
_COMPILED_RULES = [(name, re.compile(pattern, re.IGNORECASE)) for name, pattern in _RULES]


def general_reasoning_issue(row, explanation=None):
    """Return None or {code, rule, matched} for unsupported reasoning genres.

    Supports modern bilingual dictionaries and legacy [en, zh, choices, index]
    rows. Ordinary arithmetic, science and vocabulary are not rejected just
    because they contain "true", "false", "statement", "one" or "light".
    Schema and independent answer review remain the caller's responsibility.
    """
    for text in _parts(row, explanation):
        for name, pattern in _COMPILED_RULES:
            match = pattern.search(text)
            if match:
                return {'code': 'unverified-truth-logic', 'rule': name, 'matched': match.group(0)[:160]}
    return None
