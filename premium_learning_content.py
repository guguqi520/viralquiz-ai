"""Offline quality gate for future ordinary Premium hints.

This does not publish content or contact Supabase/Stripe. Private hints must
never be served as a full bundle to unpaid or unverified clients. Each hint
must be requested individually from an authenticated server after entitlement
verification. Human editorial review remains mandatory.
"""
from __future__ import annotations

import re
from question_growth import clean

LEVELS=3
MIN_EN=(14, 19, 24)
MIN_ZH=(6, 9, 12)


def validate_ladder(question: dict) -> dict:
    if not isinstance(question, dict) or question.get("audience_tag")!="general":
        raise ValueError("Ordinary Premium only")
    hints=question.get("hints")
    explanation=question.get("explanation")
    options=question.get("options")
    correct=question.get("correct")
    if not isinstance(hints,list) or len(hints)!=LEVELS:
        raise ValueError("Exactly three escalating bilingual hints required")
    if (not isinstance(options,list) or len(options)!=4
            or any(not isinstance(x,list) or len(x)!=2 for x in options)
            or type(correct) is not int or not 0<=correct<4):
        raise ValueError("Invalid locked answer")
    if (not isinstance(explanation,list) or len(explanation)!=2
            or any(not isinstance(x,str) for x in explanation)
            or len(explanation[0].strip())<120
            or len(explanation[1].strip())<45):
        raise ValueError("Premium requires a worked bilingual solution")
    for i,hint in enumerate(hints):
        if (not isinstance(hint,list) or len(hint)!=2
                or any(not isinstance(x,str) for x in hint)
                or len(hint[0].strip())<MIN_EN[i]
                or len(hint[1].strip())<MIN_ZH[i]):
            raise ValueError("Incomplete tiered hint")
    for lang in range(2):
        texts=[clean(h[lang]) for h in hints]
        if len(set(texts))!=LEVELS or not all(texts):
            raise ValueError("Hints must be distinct and nonempty")
        answer=options[correct][lang].strip()
        # Avoid an explicit answer phrase; additional semantic review is needed.
        if re.search(r"(?i)\b(?:the answer is|correct option is|答案是|正确选项是)\b", " ".join(h[lang] for h in hints)):
            raise ValueError("Answer disclosed before scoring")
        if len(clean(answer))>=3 and any(clean(answer)==text for text in texts):
            raise ValueError("Hint equals final answer")
    return {
        "content_bank":"general_content",
        "hints_count":LEVELS,
        "worked_solution":True,
        "needs_human_editorial_review":True,
        "server_entitlement_required":True,
        "ready_to_sell":False,
        "published":False,
        "database_written":False,
    }
