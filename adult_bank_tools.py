"""Validate and build the static illustrated adult-education bank. No API calls."""
from __future__ import annotations

import argparse
import json
import pathlib
import re
from urllib.parse import urlparse

ROOT = pathlib.Path(__file__).resolve().parent
MAX_QUESTIONS = 500
CATEGORIES = ('consent', 'communication', 'prevention', 'testing', 'anatomy',
              'wellbeing', 'life-stages', 'care')
VISUAL_KINDS = ('barrier', 'test', 'anatomy-female', 'anatomy-male', 'calendar',
                'heart', 'care', 'privacy', 'communication', 'consent')


def normalized(value):
    return re.sub(r'[^\w]', '', value.casefold())


def plain(value, limit=600):
    return isinstance(value, str) and bool(value.strip()) and len(value) <= limit and not re.search(r'[<>\x00-\x1f]', value)


def pair(value, limit=600):
    return isinstance(value, list) and len(value) == 2 and all(plain(x, limit) for x in value)


def valid_source(value):
    if not isinstance(value, str) or len(value) > 350 or re.search(r'[<>\\\\\s]', value):
        return False
    try:
        u = urlparse(value)
        # Accessing port also rejects malformed or out-of-range port numbers.
        port = u.port
        host = u.hostname or ''
        labels = host.rstrip('.').split('.')
        domain_ok = len(labels) >= 2 and all(re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', label, re.I) for label in labels)
        return u.scheme == 'https' and domain_ok and not u.username and not u.password and port in (None, 443)
    except ValueError:
        return False


def validate_questions(rows, existing=(), expected_count=None, allowed_sources=None):
    """Reject malformed or repeated questions; exact bilingual duplicates are not appended."""
    if not isinstance(rows, list) or not rows or len(rows) > MAX_QUESTIONS:
        raise ValueError('Expected 1 to 500 illustrated questions')
    if expected_count is not None and len(rows) != expected_count:
        raise ValueError(f'Expected {expected_count} candidates')
    old_ids = {q['id'] for q in existing}
    english = {normalized(q['question'][0]) for q in existing}
    chinese = {normalized(q['question'][1]) for q in existing}
    ids = set(old_ids)
    required = {'id', 'category', 'question', 'options', 'correct', 'explanation', 'visual', 'sources', 'difficulty'}
    for number, q in enumerate(rows, 1):
        prefix = f'Question {number}'
        if not isinstance(q, dict) or set(q) != required:
            raise ValueError(prefix + ': unexpected or missing fields')
        if not isinstance(q['id'], str) or not re.fullmatch(r'[a-z0-9-]{3,80}', q['id']) or q['id'] in ids:
            raise ValueError(prefix + ': duplicate or invalid ID')
        if q['category'] not in CATEGORIES or q['difficulty'] not in ('easy', 'medium'):
            raise ValueError(prefix + ': invalid topic or difficulty')
        if not pair(q['question'], 350) or not pair(q['explanation'], 700):
            raise ValueError(prefix + ': invalid bilingual question or explanation')
        en, zh = (normalized(x) for x in q['question'])
        if not en or not zh or en in english or zh in chinese:
            raise ValueError(prefix + ': repeated English or Chinese question')
        answers = q['options']
        if not isinstance(answers, list) or len(answers) != 4 or not all(pair(x, 180) for x in answers):
            raise ValueError(prefix + ': four bilingual answers required')
        if any(len({normalized(a[lang]) for a in answers}) != 4 for lang in (0, 1)):
            raise ValueError(prefix + ': duplicate answer choices')
        if type(q['correct']) is not int or not 0 <= q['correct'] < 4:
            raise ValueError(prefix + ': invalid answer index')
        visual = q['visual']
        if not isinstance(visual, dict) or set(visual) != {'kind', 'labels'} or visual['kind'] not in VISUAL_KINDS:
            raise ValueError(prefix + ': invalid illustration')
        if not isinstance(visual['labels'], list) or not 2 <= len(visual['labels']) <= 3 or not all(
                pair(x, 20) and plain(x[1], 12) for x in visual['labels']):
            raise ValueError(prefix + ': visual labels require English <=20 and Chinese <=12 characters')
        if not isinstance(q['sources'], list) or not 1 <= len(q['sources']) <= 4 or not all(valid_source(u) for u in q['sources']):
            raise ValueError(prefix + ': source links must use HTTPS')
        if allowed_sources is not None and not set(q['sources']).issubset(allowed_sources):
            raise ValueError(prefix + ': an unreviewed source URL was generated')
        ids.add(q['id']); english.add(en); chinese.add(zh)
    if len(existing) + len(rows) > MAX_QUESTIONS:
        raise ValueError('Adult bank capacity reached')
    return rows


def write_bank(payload, destination):
    validate_questions(payload['questions'])
    destination = pathlib.Path(destination)
    destination.mkdir(parents=True, exist_ok=True)
    (destination / 'adult-questions.json').write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    data = json.dumps(payload['questions'], ensure_ascii=False, separators=(',', ':')).replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')
    (destination / 'adult-bank.js').write_text('// Source-backed illustrated learning questions. No browser API calls.\nconst ADULT_VISUAL_BANK = ' + data + ';\n', encoding='utf-8')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--input', type=pathlib.Path, default=ROOT / 'adult-questions.json')
    p.add_argument('--build', action='store_true', help='Rebuild adult-bank.js after reviewing the JSON')
    args = p.parse_args()
    payload = json.loads(args.input.read_text(encoding='utf-8'))
    rows = validate_questions(payload['questions'])
    if args.build:
        write_bank(payload, args.input.parent)
    print(json.dumps({'questions': len(rows), 'topics': {c: sum(q['category'] == c for q in rows) for c in CATEGORIES}}, ensure_ascii=False))


if __name__ == '__main__':
    main()
