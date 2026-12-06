"""Novel evidence selection for adult education, with no AI or paid requests.

Public contract: evidence_cards(root, settings, date) returns dictionaries with
id/url/topic/text/mode, as consumed by daily_ai. source_excerpt is re-exported
from source_text for a compatible single-URL call.

This selector is a free prefilter, not a semantic guarantee. The generator's
cross-bank lexical/embedding checks and independent evidence review remain the
publication gate. Existing quiz explanations are never recycled as evidence.
"""
from __future__ import annotations

from collections import Counter, defaultdict
import datetime as dt
import hashlib
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlparse

from ai_dedupe import load_existing_records
from source_text import source_excerpt


MAX_FACT_CARDS = 18
MAX_FACT_AGE_DAYS = 180
MAX_FRESH_PAGES = 3
_TOPICS = {'consent', 'communication', 'prevention', 'testing', 'anatomy',
           'wellbeing', 'life-stages', 'care'}


class SourceEvidenceError(ValueError):
    """Malformed evidence or incomplete history must not start paid generation."""


def _read(path):
    try:
        return json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError) as error:
        raise SourceEvidenceError('Cannot read source evidence file: ' + Path(path).name) from error


def _normal(text):
    return re.sub(r'\s+', ' ', unicodedata.normalize('NFKC', text).casefold()).strip()


def _contains(haystack, needle):
    needle = _normal(needle)
    # Acronyms such as PEP must not match "pepper". Longer fragments allow
    # deliberate inflections such as "filter"/"filtering" and "stor"/"storage".
    if re.fullmatch(r'[a-z]{1,3}', needle):
        return bool(re.search(r'(?<![a-z])' + re.escape(needle) + r'(?![a-z])', haystack))
    return needle in haystack


def _record_text(record):
    if not isinstance(record, dict):
        raise SourceEvidenceError('Question history contains an invalid record')
    required = ('id', 'kind', 'en', 'zh', 'answer_en', 'answer_zh')
    if any(not isinstance(record.get(key), str) for key in required):
        raise SourceEvidenceError('Question history is incomplete for source selection')
    # Distractors and old explanations are deliberately excluded: a fact merely
    # mentioned there is not necessarily the objective the question assessed.
    return _normal(' '.join(record.get(key, '') for key in ('en', 'zh', 'answer_en', 'answer_zh', 'concept')))


def _all_records(root):
    try:
        records = load_existing_records(root)
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise SourceEvidenceError('All published banks are required for evidence selection') from error
    saved = root / '.ai-state' / 'history.json'
    if saved.exists():
        history = _read(saved)
        if not isinstance(history, dict) or history.get('schema_version') != 1 or not isinstance(history.get('records'), list):
            raise SourceEvidenceError('Permanent question history is invalid')
        records += history['records']
    for record in records:
        _record_text(record)
    return list({record['id']: record for record in records}.values())


def fact_is_covered(fact, records):
    """Conservative objective keywords supplement persistent concept/fact IDs.

    Every coverage group must match within ONE question + correct answer.
    Separate unrelated questions cannot jointly make an objective appear used.
    General and archived questions count, not only current adult image rows.
    """
    for record in records:
        if record.get('concept') in (fact['id'], fact['learning_objective']):
            return True
        used_ids = record.get('evidence_fact_ids', [])
        if isinstance(used_ids, list) and fact['id'] in used_ids:
            return True
        text = _record_text(record)
        if all(any(_contains(text, term) for term in group) for group in fact['coverage']):
            return True
    return False


def _catalogue(root, date, allowed):
    catalogue = _read(root / 'daily-source-facts.json')
    if not isinstance(catalogue, dict) or catalogue.get('schema_version') != 1 or not isinstance(catalogue.get('facts'), list):
        raise SourceEvidenceError('The source fact catalogue is invalid')
    try:
        checked = dt.date.fromisoformat(catalogue['checked_at'])
    except (ValueError, TypeError, KeyError) as error:
        raise SourceEvidenceError('Source facts need a valid checked date') from error
    age = (date - checked).days
    if age < 0:
        raise SourceEvidenceError('Source facts cannot be checked in the future')
    facts, identifiers, objectives = [], set(), set()
    for fact in catalogue['facts']:
        if not isinstance(fact, dict):
            raise SourceEvidenceError('Invalid source fact')
        for key in ('id', 'learning_objective'):
            if not isinstance(fact.get(key), str) or not re.fullmatch(r'[a-z0-9-]{5,100}', fact[key]):
                raise SourceEvidenceError('A source fact has an invalid identifier')
        if fact['id'] in identifiers or fact['learning_objective'] in objectives:
            raise SourceEvidenceError('Source facts repeat an objective')
        identifiers.add(fact['id'])
        objectives.add(fact['learning_objective'])
        if fact.get('url') not in allowed or fact.get('topic') not in _TOPICS:
            raise SourceEvidenceError('A source fact is outside the reviewed source registry')
        if not isinstance(fact.get('text'), str) or not 10 <= len(fact['text']) <= 900:
            raise SourceEvidenceError('A source fact has invalid evidence text')
        if not isinstance(fact.get('source_section'), str) or not fact['source_section'].strip():
            raise SourceEvidenceError('Source facts need a traceable page section')
        coverage = fact.get('coverage')
        if (not isinstance(coverage, list) or not 1 <= len(coverage) <= 5
                or any(not isinstance(group, list) or not 1 <= len(group) <= 15
                       or any(not isinstance(term, str) or not term.strip() for term in group)
                       for group in coverage)):
            raise SourceEvidenceError('Source facts need explicit objective coverage terms')
        if age <= MAX_FACT_AGE_DAYS:
            facts.append({**fact, 'checked_at': checked.isoformat()})
    # An expired checked snapshot is not evidence. Live registry pages can still
    # provide current source material; failures never revive old quiz answers.
    return facts


def _registry(root):
    source = _read(root / 'adult-sources.json')
    if not isinstance(source, dict) or not isinstance(source.get('sources'), list):
        raise SourceEvidenceError('The reviewed source registry is invalid')
    entries = {}
    for item in source['sources']:
        if not isinstance(item, dict) or not isinstance(item.get('url'), str):
            raise SourceEvidenceError('Invalid reviewed source URL')
        parsed = urlparse(item['url'])
        if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or parsed.port not in (None, 443):
            raise SourceEvidenceError('Only reviewed HTTPS source URLs are supported')
        entries[item['url']] = item
    if not entries:
        raise SourceEvidenceError('The reviewed source registry is empty')
    return entries


def _rotation(value, date):
    return hashlib.sha256((date + '\0' + value).encode()).hexdigest()


def _diverse_facts(facts, date):
    grouped = defaultdict(list)
    for fact in facts:
        grouped[fact['url']].append(fact)
    urls = sorted(grouped, key=lambda url: (-len(grouped[url]), _rotation(url, date)))
    for values in grouped.values():
        values.sort(key=lambda fact: _rotation(fact['id'], date))
    # Round-robin gives the model evidence across multiple subjects instead of
    # exhausting an arbitrary group of 12 already-asked explanations.
    selected = []
    while urls and len(selected) < MAX_FACT_CARDS:
        for url in list(urls):
            selected.append(grouped[url].pop(0))
            if not grouped[url]:
                urls.remove(url)
            if len(selected) == MAX_FACT_CARDS:
                break
    return selected


def _page_urls(registry, facts, date, limit):
    counts = Counter(fact['url'] for fact in facts)
    selected = sorted(counts, key=lambda url: (-counts[url], _rotation(url, date)))[:limit]
    # Once objectives on a page are consumed, it loses that priority. Unused
    # registry pages rotate deterministically through a complete cycle, avoiding
    # a permanent preference for only the sources of the original question bank.
    remaining = sorted(set(registry) - set(selected))
    if remaining:
        offset = (dt.date.fromisoformat(date).toordinal() * MAX_FRESH_PAGES) % len(remaining)
        remaining = remaining[offset:] + remaining[:offset]
    return (selected + remaining)[:limit]


def evidence_cards(root, settings, date, *, records=None, fetcher=None):
    """Return unused checked facts plus at most three fresh official excerpts.

    ``records`` and ``fetcher`` allow offline tests and reuse of the caller's
    already-loaded complete history. Supplying records requires ALL collections,
    including archived and queued accepted records. No file is ever mutated.
    Failed web retrieval leaves only non-expired, unused checked fact cards.
    """
    root = Path(root)
    try:
        day = dt.date.fromisoformat(date)
    except (ValueError, TypeError) as error:
        raise SourceEvidenceError('A calendar date is required for evidence selection') from error
    if not isinstance(settings, dict):
        raise SourceEvidenceError('Invalid daily evidence settings')
    limit = settings.get('fresh_source_pages', 3)
    if type(limit) is not int or not 0 <= limit <= MAX_FRESH_PAGES:
        raise SourceEvidenceError('Fresh source requests must stay within the three-page limit')
    registry = _registry(root)
    history = _all_records(root) if records is None else list(records)
    used_texts = tuple(_record_text(record) for record in history)
    available = [fact for fact in _catalogue(root, day, registry) if not fact_is_covered(fact, history)]
    selected = _diverse_facts(available, date)
    cards = [{key: fact[key] for key in ('id', 'url', 'topic', 'text', 'learning_objective', 'source_section', 'checked_at')}
             | {'mode': 'source-checked-fact'} for fact in selected]
    fetch = fetcher or source_excerpt
    for url in _page_urls(registry, available, date, limit):
        try:
            excerpt = fetch(url, date=date, avoid=used_texts)
        except (OSError, ValueError, TimeoutError):
            excerpt = None
        if not isinstance(excerpt, str) or not excerpt.strip():
            continue
        if len(excerpt) > 6000:
            # Do not silently cut a sentence, exception or safety qualifier.
            continue
        identifier = 'page-' + hashlib.sha256((date + '\0' + url).encode()).hexdigest()[:16]
        cards.append({'id': identifier, 'url': url, 'topic': 'source-page', 'text': excerpt,
                      'mode': 'retrieved-page', 'retrieved_for': date})
    return cards
