"""Deterministic audience separation for the general quiz and saved reserves.

The general bank is for broad-audience trivia/reasoning. Sexual/reproductive
education and clinical advice belong in the separate age-gated adult area.
This guard catches explicit vocabulary and common euphemisms in BOTH languages
and all answer choices. It complements required model audience review; a finite
lexicon cannot certify that every possible euphemism is suitable for everyone.

No network, persistent writes, automatic reclassification or external mutation.
"""
from __future__ import annotations

import copy
import re
import unicodedata


def _normalised_text(text):
    text = unicodedata.normalize('NFKD', text)
    text = ''.join(char for char in text if unicodedata.category(char) not in ('Cf', 'Mn', 'Me'))
    text = unicodedata.normalize('NFKC', text)
    return re.sub(r'\s+', ' ', text)


def _strings(value, field):
    if isinstance(value, str):
        return [value]
    if isinstance(value, (list, tuple)) and value:
        result = []
        for item in value:
            result.extend(_strings(item, field))
        return result
    raise ValueError('Invalid general audience text field: ' + field)


def _content(row, explanation=None):
    if isinstance(row, dict):
        parts = _strings(row.get('question'), 'question') + _strings(row.get('options'), 'options')
        if 'explanation' in row:
            parts.extend(_strings(row['explanation'], 'explanation'))
    elif isinstance(row, (list, tuple)) and len(row) >= 4:
        parts = _strings(row[:2], 'question') + _strings(row[2], 'options')
        if len(row) >= 5:
            parts.extend(_strings(row[4], 'explanation'))
    else:
        raise ValueError('Unsupported general audience question format')
    if explanation is not None:
        parts.extend(_strings(explanation, 'explanation'))
    if not all(part.strip() for part in parts) or sum(map(len, parts)) > 20_000:
        raise ValueError('General audience text is empty or too large')
    return _normalised_text(' \n '.join(parts))


# Explicit terms are matched as English words/phrases, never as substrings of
# Essex, sexagesimal, compass, an orbital period or other unrelated vocabulary.
_RULES = (
    ('sexual-health', 'sexual-health-en', r'\b(?:condoms?|contracepti(?:on|ve|ves)|birth[ -]?control|dental[ -]dams?|sex(?:es|ual(?:ly|ity)?)?|intercourse|orgasms?|libido|masturbat\w*|porn(?:ograph\w*)?|erectile|semen|sperm|ejaculat\w*|sex[ -]?toys?|aphrodisiacs?|asexual(?:ity)?)\b'),
    ('sexual-health', 'sexual-health-zh', r'避孕|安全套|保險套|保险套|性健康|性传播|性傳播|性病|性生活|性行为|性行為|性交|性欲|性慾|性功能|性高潮|自慰|手淫|色情|性愛|性爱|成人用品|情趣用品|精液|精子|射精|勃起|口交|肛交|无性恋|無性戀'),
    ('reproductive-health', 'reproductive-health-en', r'\b(?:vagin\w*|vulv\w*|peni(?:s|ses|le)|genitals?|testicl\w*|scrot\w*|uter(?:us|ine)|ovari(?:es|an)|ovulati\w*|menstru\w*|menopaus\w*|perimenopaus\w*|pregnan\w*|fertility|infertility|vasectom\w*|hysterectom\w*|pelvic[ -]floor|postpart\w*|prenatal|postnatal)\b'),
    ('reproductive-health', 'reproductive-health-zh', r'阴道|陰道|阴唇|陰唇|阴蒂|陰蒂|外阴|外陰|阴茎|陰莖|龟头|龜頭|睾丸|睪丸|阴囊|陰囊|生殖器|子宫|子宮|卵巢|排卵|月经|月經|经期|經期|更年期|绝经|絕經|怀孕|懷孕|妊娠|不孕|不育|盆底|产后|產後'),
    ('sexual-health', 'sti-acronym', r'\b(?:h[.\s_-]*i[.\s_-]*v|h[.\s_-]*p[.\s_-]*v|s[.\s_-]*t[.\s_-]*i|s[.\s_-]*t[.\s_-]*d)s?\b'),
    ('sexual-health', 'sti-names', r'\b(?:human immunodeficiency|human papillomavirus|sexually transmitted|chlamydia|gonorrh\w*|syphilis|genital herpes)\b|艾滋|愛滋|淋病|梅毒|衣原体|衣原體|乳头瘤|乳頭瘤'),
    ('intimate-relationships', 'intimate-context-en', r'\b(?:intimacy|intimate[ -](?:contact|activit\w*|relationship\w*|partner\w*|health|touch\w*)|romantic[ -](?:relationship\w*|partner\w*|attraction)|couples?[ -](?:counsell?ing|therap\w*))\b'),
    ('intimate-relationships', 'intimate-context-zh', r'亲密关系|親密關係|亲密接触|親密接觸|亲密行为|親密行為|亲密活动|親密活動|亲密健康|親密健康|性同意|两性关系|兩性關係|夫妻生活|伴侣.{0,30}(?:边界|邊界|性|亲密|親密)|(?:边界|邊界|亲密|親密).{0,30}伴侣'),
    ('clinical-health', 'clinical-health-en', r'\b(?:diagnos\w*|prescriptions?|medications?|antibiotics?|chemotherap\w*|antidepressants?|insulin|vaccin\w*|STI[ -]test\w*|hormone[ -](?:therap\w*|replacement)|medical[ -](?:advice|treatment|assessment|screening)|clinical[ -](?:advice|assessment|examination)|patients?|chaperones?)\b'),
    ('clinical-health', 'clinical-health-zh', r'诊断|診斷|处方|處方|药物|藥物|抗生素|疫苗|就医|就醫|就诊|就診|临床|臨床|医疗建议|醫療建議|医学评估|醫學評估|疾病筛查|疾病篩查|激素治疗|激素治療|性激素|胰岛素|胰島素'),
    ('sexual-health', 'barrier-lubrication-context', r'\b(?:latex|barrier)\b.{0,90}\blubric(?:ant|ation)s?\b|\blubric(?:ant|ation)s?\b.{0,90}\b(?:latex|barrier)\b|乳胶.{0,25}润滑|乳膠.{0,25}潤滑|润滑.{0,25}乳胶|潤滑.{0,25}乳膠'),
    ('intimate-relationships', 'consent-boundary-context', r'\b(?:consent|boundaries|pressure[ds]?)\b.{0,90}\b(?:kiss(?:ing)?|partner|date|touch(?:ing)?)\b|\b(?:kiss(?:ing)?|partner|date)\b.{0,90}\b(?:consent|boundaries|pressure[ds]?)\b'),
)
_COMPILED_RULES = [(category, name, re.compile(pattern, re.IGNORECASE)) for category, name, pattern in _RULES]


def general_audience_issue(row, explanation=None):
    """Return None or {code, category, rule, matched} for unsuitable general text.

    Supports modern question dictionaries and legacy [en, zh, choices, correct]
    rows. Callers must ALSO apply their schema and model-review checks. Metadata
    such as IDs, source URLs and topic labels is not used as evidence of audience.
    """
    text = _content(row, explanation)
    for category, name, pattern in _COMPILED_RULES:
        match = pattern.search(text)
        if match:
            return {'code': 'adult-topic-in-general', 'category': category,
                    'rule': name, 'matched': match.group(0)[:120]}
    # Preserve ordinary "aids", "prep" and "pep" while catching the specific
    # disease/prophylaxis acronyms. Other clinical context is caught above.
    match = re.search(r'\b(?:AIDS|PrEP|PEP)\b', text)
    if match:
        return {'code': 'adult-topic-in-general', 'category': 'sexual-health',
                'rule': 'clinical-acronym', 'matched': match.group(0)}
    return None


def quarantine_general_queue(queue):
    """Partition general reserves without mutating input or approving adult rows.

    Returns (clean_queue, quarantined_entries). Each quarantined entry preserves
    the whole original item and its reason; the caller persists these for audit.
    Misclassified general items are never silently moved to the adult bank.
    Malformed objects raise ValueError for the normal fail-closed queue path.
    """
    if not isinstance(queue, dict) or not all(isinstance(queue.get(kind), list) for kind in ('general', 'adult')):
        raise ValueError('Malformed question queue')
    clean = copy.deepcopy(queue)
    clean['general'] = []
    quarantined = []
    for item in queue['general']:
        if not isinstance(item, dict) or 'row' not in item:
            raise ValueError('Malformed general queue item')
        issue = general_audience_issue(item['row'], item.get('explanation'))
        if issue:
            quarantined.append({'reason': issue, 'item': copy.deepcopy(item)})
        else:
            clean['general'].append(copy.deepcopy(item))
    return clean, quarantined
