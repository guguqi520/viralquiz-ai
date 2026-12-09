"""Private offline editorial triage for 8/24/50 ordinary Premium candidates.

No network, publication, charges, database actions, or private question text
in the output. Editorial red flags are not automatic acceptance/rejection.
"""
from __future__ import annotations
import argparse
from collections import Counter
import json
from pathlib import Path
from urllib.parse import urlsplit
from question_growth import clean, reasoning_template

ROOT=Path(__file__).resolve().parent

def summarize(batch:dict)->dict:
    if not isinstance(batch,dict) or batch.get("audience")!="premium" or batch.get("content_bank")!="general_content":
        raise ValueError("Require ordinary, private Premium source")
    rows=batch.get("questions")
    if not isinstance(rows,list) or len(rows) not in (8,24,50):
        raise ValueError("Only approved pilot sizes: 8, 24 or 50 candidates")
    issues=Counter()
    category=Counter()
    template_counts=Counter()
    details=[]
    for pos,q in enumerate(rows,1):
        if not isinstance(q,dict) or q.get("audience_tag")!="general":
            raise ValueError("Private adult or malformed row")
        stems=q.get("question")
        explanation=q.get("explanation")
        options=q.get("options")
        if not isinstance(stems,list) or len(stems)!=2 or not all(isinstance(v,str) and clean(v) for v in stems):
            raise ValueError("Missing bilingual question")
        if not isinstance(options,list) or len(options)!=4 or any(not isinstance(o,list) or len(o)!=2 for o in options):
            raise ValueError("Missing options")
        if type(q.get("correct")) is not int or not 0<=q["correct"]<4:
            raise ValueError("Missing unambiguous key")
        flags=[]
        if any(len({clean(o[lang]) for o in options if isinstance(o[lang],str)})!=4
               for lang in (0,1)):
            flags.append("duplicate_options")
        if not isinstance(explanation,list) or len(explanation)!=2 or not all(isinstance(v,str) for v in explanation):
            flags.append("missing_bilingual_explanation")
        elif len(explanation[0].strip())<120 or len(explanation[1].strip())<45:
            flags.append("shallow_worked_solution")
        sources=q.get("sources")
        if not isinstance(sources,list) or not sources or not all(
                isinstance(v,str) and urlsplit(v).scheme=="https" and urlsplit(v).hostname for v in sources):
            flags.append("missing_or_invalid_reference")
        hints=q.get("hints")
        if not isinstance(hints,list) or len(hints)!=3 or any(
                not isinstance(h,list) or len(h)!=2 or not all(isinstance(t,str) and t.strip() for t in h)
                for h in hints):
            flags.append("missing_three_tier_hints")
        if q.get("answer_independently_checked") is not True:
            flags.append("answer_needs_independent_check")
        if q.get("difficulty")!="hard":
            flags.append("difficulty_needs_player_test")
        category[str(q.get("category","unknown"))]+=1
        key=reasoning_template(stems[0])
        template_counts[key]+=1
        for flag in flags:issues[flag]+=1
        details.append({"position":pos,"category":q.get("category","unknown"),
                        "issues":flags,"human_approved":False})
    for item,q in zip(details,rows):
        if template_counts[reasoning_template(q["question"][0])]>1:
            item["issues"].append("repeated_reasoning_template")
            issues["repeated_reasoning_template"]+=1
    return {
        "source":"private_local_only","content_bank":"general_content","candidate_count":len(rows),
        "categories":len(category),"issue_counts":dict(sorted(issues.items())),
        "needs_review":details,"human_approved_count":0,
        "published":False,"database_written":False,"ready_to_sell":False,
        "no_original_questions_exported":True,
    }

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--private-file",type=Path,required=True)
    args=parser.parse_args()
    p=args.private_file.absolute()
    if p.is_symlink() or p.resolve().is_relative_to(ROOT.resolve()) or p.stat().st_size>2_000_000:
        raise ValueError("Private candidates must reside outside public repository")
    print(json.dumps(summarize(json.loads(p.read_text(encoding="utf-8"))),
                     ensure_ascii=False,indent=2))

if __name__=="__main__":main()
