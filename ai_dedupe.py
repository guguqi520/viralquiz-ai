"""Pure, fail-closed duplicate checks for published and queued quiz questions.

Lexical matching catches exact and obvious reworded duplicates. Semantic matches
still require the generator's embedding and editorial-review stages; this module
does not claim that text similarity proves two questions have the same meaning.
No network requests, secrets, persistent writes or JavaScript execution occur.
"""
from __future__ import annotations

import ast
import difflib
import hashlib
import json
import math
from pathlib import Path
import re
import unicodedata


_GENERIC_CONCEPTS = {
    'general', 'science', 'geography', 'history', 'trivia', 'logic', 'maths',
    'mathematics', 'consent', 'communication', 'prevention', 'testing', 'anatomy',
    'wellbeing', 'lifestages', 'care', 'sexualhealth', 'health', 'privacy',
}
_STOP_WORDS = frozenset('''a an the this that these those of for in on at to from
    by with as is are was were be been being do does did which what who whom
    whose where when how can could would should will may might it its your you
    we our their they one called known name following please'''.split())
_NEGATIONS = frozenset(('not', 'no', 'never', 'without', 'except', 'cannot'))
_WORD_ALIASES = {'biggest': 'largest', 'tiniest': 'smallest'}


def normalise(value):
    """Casefold compatibility characters and remove formatting/punctuation.

    Letters, numbers and symbols remain (including older visual-quiz answers).
    Whitespace and zero-width
    formatting do not let an existing question bypass exact matching. Original
    strings are retained in records for display and semantic comparisons.
    """
    if not isinstance(value, str):
        raise TypeError('Expected text to normalise')
    folded = unicodedata.normalize('NFKC', value).casefold()
    return ''.join(ch for ch in folded
                   if unicodedata.category(ch)[0] in 'LNS')


def _text(value, field, *, allow_empty=False, limit=5000):
    if not isinstance(value, str) or len(value) > limit:
        raise ValueError(f'Invalid {field}')
    if not allow_empty and not normalise(value):
        raise ValueError(f'Empty {field}')
    return value.strip()


def _pair(value, field):
    if not isinstance(value, (list, tuple)) or len(value) != 2:
        raise ValueError(f'Invalid bilingual {field}')
    return (_text(value[0], field + ' English'),
            _text(value[1], field + ' Chinese'))


def make_record(kind, row, concept=''):
    """Create a stable content record from a current or legacy question.

    Legacy rows with three fields are personality questions with no objectively
    correct answer. Their stems are indexed and the answer fields remain empty.
    IDs depend on both question translations and the correct answer, never the
    option ordering, category, source ID, concept label or publication date.
    """
    if kind not in ('general', 'adult'):
        raise ValueError('Question kind must be general or adult')
    if isinstance(row, dict):
        en, zh = _pair(row.get('question'), 'question')
        answers = row.get('options')
        correct = row.get('correct')
        if not isinstance(answers, (list, tuple)) or len(answers) < 2:
            raise ValueError('Question needs answer choices')
        choices = [_pair(answer, 'answer') for answer in answers]
        if type(correct) is not int or not 0 <= correct < len(choices):
            raise ValueError('Invalid correct-answer index')
        answer_en, answer_zh = choices[correct]
        if not concept:
            concept = row.get('concept', '')
    elif isinstance(row, (list, tuple)) and len(row) >= 3:
        en = _text(row[0], 'question English')
        zh = _text(row[1], 'question Chinese')
        choices = row[2]
        if not isinstance(choices, (list, tuple)) or not choices:
            raise ValueError('Question needs answer choices')
        if len(row) == 3:
            answer_en = answer_zh = ''
        else:
            correct = row[3]
            if type(correct) is not int or not 0 <= correct < len(choices):
                raise ValueError('Invalid correct-answer index')
            answer = choices[correct]
            if not isinstance(answer, str):
                raise ValueError('Invalid legacy answer')
            parts = answer.split('|')
            if len(parts) == 1:
                answer_en = answer_zh = _text(parts[0], 'answer')
            elif len(parts) == 2:
                answer_en, answer_zh = _pair(parts, 'answer')
            else:
                raise ValueError('Legacy answer has extra language separators')
    else:
        raise ValueError('Unsupported question format')
    concept = _text(concept, 'concept', allow_empty=True, limit=300)
    material = json.dumps([normalise(text) for text in
                           (en, zh, answer_en, answer_zh)],
                          ensure_ascii=False, separators=(',', ':'))
    identifier = 'q-' + hashlib.sha256(material.encode('utf-8')).hexdigest()
    return {'id': identifier, 'kind': kind, 'en': en, 'zh': zh,
            'answer_en': answer_en, 'answer_zh': answer_zh, 'concept': concept}


def _record(record):
    if not isinstance(record, dict):
        raise ValueError('Invalid history record')
    for key in ('id', 'en', 'zh'):
        _text(record.get(key), key)
    for key in ('answer_en', 'answer_zh'):
        _text(record.get(key), key, allow_empty=True)
    _text(record.get('concept', ''), 'concept', allow_empty=True, limit=300)
    return record


def _words(value):
    words = re.findall(r"[a-z0-9]+", unicodedata.normalize('NFKC', value).casefold())
    result = set()
    for word in words:
        if word in _STOP_WORDS:
            continue
        word = _WORD_ALIASES.get(word, word)
        if len(word) > 4 and word.endswith('s') and not word.endswith(('ss', 'us', 'is')):
            word = word[:-1]
        result.add(word)
    return result


def _jaccard(a, b):
    return len(a & b) / len(a | b) if a and b else 0.0


def _numbers(value):
    return tuple(re.findall(r'\d+(?:[.,]\d+)?', unicodedata.normalize('NFKC', value)))


def _meaningful_concept(value):
    key = normalise(value)
    return key if len(key) >= 8 and key not in _GENERIC_CONCEPTS else ''


def lexical_duplicate(record, history):
    """Return the strongest exact/obvious duplicate match, otherwise None.

    The result is {record_id, reason, score}. Either language can establish an
    exact match. Broad topic labels do not count as unique concepts. Near matches
    are deliberately conservative and do not replace embedding/editorial review.
    Invalid history raises an error rather than silently weakening the check.
    """
    _record(record)
    candidate = {lang: normalise(record[lang]) for lang in ('en', 'zh')}
    answers = {lang: normalise(record['answer_' + lang]) for lang in ('en', 'zh')}
    concept = _meaningful_concept(record.get('concept', ''))
    candidate_words = _words(record['en'])
    best = None
    for old in history:
        _record(old)
        normalized = {lang: normalise(old[lang]) for lang in ('en', 'zh')}
        for lang in ('en', 'zh'):
            if candidate[lang] == normalized[lang]:
                return {'record_id': old['id'], 'reason': 'exact-' + lang, 'score': 1.0}
        if concept and concept == _meaningful_concept(old.get('concept', '')):
            return {'record_id': old['id'], 'reason': 'same-concept', 'score': 1.0}
        scores = []
        old_words = _words(old['en'])
        numbers_equal = _numbers(record['en']) == _numbers(old['en'])
        negations_equal = candidate_words & _NEGATIONS == old_words & _NEGATIONS
        if numbers_equal and negations_equal:
            # Drop only question boilerplate, and require a matching answer for
            # token-set paraphrases. Generic overlaps alone are insufficient.
            overlap = _jaccard(candidate_words, old_words)
            enough_words = min(len(candidate_words), len(old_words)) >= 3
            specific_short_match = (min(len(candidate_words), len(old_words)) >= 2
                                    and overlap == 1.0 and len(answers['en']) >= 3
                                    and answers['en'] not in ('yes', 'true', 'false', 'none', 'all'))
            if (enough_words or specific_short_match) and overlap >= .82 and answers['en'] and answers['en'] == normalise(old['answer_en']):
                scores.append((overlap, 'wording-en'))
            ratio = difflib.SequenceMatcher(None, candidate['en'], normalized['en'], autojunk=False).ratio()
            if min(len(candidate['en']), len(normalized['en'])) >= 24 and ratio >= .93:
                scores.append((ratio, 'near-en'))
        if _numbers(record['zh']) == _numbers(old['zh']):
            ratio = difflib.SequenceMatcher(None, candidate['zh'], normalized['zh'], autojunk=False).ratio()
            matching_answer = answers['zh'] and answers['zh'] == normalise(old['answer_zh'])
            if min(len(candidate['zh']), len(normalized['zh'])) >= 12 and ratio >= .90 and matching_answer:
                scores.append((ratio, 'near-zh'))
        if scores:
            score, reason = max(scores)
            if best is None or score > best['score']:
                best = {'record_id': old['id'], 'reason': reason, 'score': score}
    return best


def _unit_vector(vector):
    if not isinstance(vector, (list, tuple)) or not vector:
        raise ValueError('Embedding must be a nonempty numeric array')
    if len(vector) > 8192:
        raise ValueError('Embedding dimension exceeds the supported limit')
    try:
        valid = all(type(x) in (int, float) and math.isfinite(x) for x in vector)
    except (OverflowError, TypeError):
        valid = False
    if not valid:
        raise ValueError('Embedding values must be finite numbers')
    scale = max(abs(x) for x in vector)
    if scale == 0:
        raise ValueError('A zero embedding cannot be compared')
    scaled = [x / scale for x in vector]
    norm = math.sqrt(math.fsum(x * x for x in scaled))
    return [x / norm for x in scaled]


def cosine_similarity(a, b):
    """Cosine similarity with strict shape/finite checks and stable scaling."""
    first, second = _unit_vector(a), _unit_vector(b)
    if len(first) != len(second):
        raise ValueError('Embedding dimensions do not match')
    return max(-1.0, min(1.0, math.fsum(x * y for x, y in zip(first, second))))


def nearest_records(vector, records, embedding_map, limit=5):
    """Return {record, score} neighbors; missing embeddings fail closed.

    embedding_map is a mapping from stable content ID to a numeric vector. Every
    supplied history record must have a valid vector of the query's dimension.
    Ties are stable by ID. Identical repeated IDs appear only once.
    """
    if type(limit) is not int or limit < 1:
        raise ValueError('Neighbor limit must be a positive integer')
    if not isinstance(embedding_map, dict):
        raise ValueError('Expected an embedding map')
    query = _unit_vector(vector)
    matches, visited = [], set()
    for record in records:
        _record(record)
        identifier = record['id']
        if identifier in visited:
            continue
        visited.add(identifier)
        if identifier not in embedding_map:
            raise ValueError('History embedding is missing: ' + identifier)
        old = _unit_vector(embedding_map[identifier])
        if len(query) != len(old):
            raise ValueError('History embedding dimensions do not match')
        score = max(-1.0, min(1.0, math.fsum(x * y for x, y in zip(query, old))))
        matches.append({'record': record, 'score': score})
    matches.sort(key=lambda match: (-match['score'], match['record']['id']))
    return matches[:limit]


def embedding_text(record):
    """Stable bilingual meaning text, excluding distractor ordering and IDs."""
    _record(record)
    return (f"English question: {record['en']}\nChinese question: {record['zh']}\n"
            f"Correct answer (English): {record['answer_en']}\n"
            f"Correct answer (Chinese): {record['answer_zh']}")


def _array_literal(source, start):
    """Read one bracket-balanced literal, never executing JavaScript."""
    while start < len(source) and source[start].isspace():
        start += 1
    if start >= len(source) or source[start] != '[':
        raise ValueError('Expected a literal question array')
    depth, quote, escaped = 0, None, False
    for pos in range(start, len(source)):
        ch = source[pos]
        if quote:
            if escaped:
                escaped = False
            elif ch == '\\':
                escaped = True
            elif ch == quote:
                quote = None
            continue
        if ch in ('"', "'"):
            quote = ch
        elif ch == '`':
            raise ValueError('Template expressions are not literal question data')
        elif ch == '[':
            depth += 1
        elif ch == ']':
            depth -= 1
            if depth == 0:
                text = source[start:pos + 1]
                try:
                    value = json.loads(text)
                except json.JSONDecodeError:
                    try:
                        value = ast.literal_eval(text)
                    except (SyntaxError, ValueError) as error:
                        raise ValueError('Question array is not a safe literal') from error
                if not isinstance(value, list):
                    raise ValueError('Question data must be an array')
                return value
    raise ValueError('Unterminated question array')


def _declared_array(source, variable):
    match = re.search(r'\b(?:const|let|var)\s+' + re.escape(variable) + r'\s*=\s*', source)
    if not match:
        raise ValueError('Question declaration not found: ' + variable)
    return _array_literal(source, match.end())


def load_existing_records(root):
    """Bootstrap all published banks, including legacy text and visual stems.

    Repeated content IDs already present in older banks are collapsed. This does
    not delete old published questions; it makes all past content available to
    future duplicate checks without repeatedly embedding identical content.
    Missing/malformed banks abort the bootstrap, so an incomplete history can
    never be mistaken for a fresh empty history.
    """
    root = Path(root)
    groups = _declared_array((root / 'questions.js').read_text(encoding='utf-8'), 'data')
    records = []
    for group in groups:
        if not isinstance(group, dict) or not isinstance(group.get('q'), list):
            raise ValueError('Malformed general question group')
        records.extend(make_record('general', row) for row in group['q'])
    general = json.loads((root / 'ai-questions.json').read_text(encoding='utf-8'))
    adults = json.loads((root / 'adult-questions.json').read_text(encoding='utf-8'))
    for kind, payload in [('general', general), ('adult', adults)]:
        if not isinstance(payload, dict) or not isinstance(payload.get('questions'), list):
            raise ValueError('Malformed published ' + kind + ' bank')
        records.extend(make_record(kind, row) for row in payload['questions'])
    source = (root / 'adult.js').read_text(encoding='utf-8')
    legacy = _declared_array(source, 'adultQuestions')
    pushes = list(re.finditer(r'\badultQuestions\s*\.\s*push\s*\(', source))
    for match in pushes:
        spread = re.match(r'\s*\.\.\.\s*', source[match.end():])
        if not spread:
            raise ValueError('Unsupported legacy adult question append')
        legacy.extend(_array_literal(source, match.end() + spread.end()))
    records.extend(make_record('adult', row) for row in legacy)
    return list({record['id']: record for record in records}.values())
