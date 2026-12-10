"""Stage a compact, public-only sharded FREE question catalog outside the repository.

Read-only input: currently published normal-audience questions.js,
featured-free.js and ai-questions.json.  The output is NOT deployed,
approved, or connected to Premium.  No adult data, network or server access.

Later reviewed free releases may enter only after the separate explicit
publication gate; this file is not that gate.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re

SOURCES=("questions.js","featured-free.js","ai-questions.json")
SHARD_SIZE=100
MAX_ROWS=150_000
MAX_SOURCE_BYTES=5_000_000
SAFE_CATEGORY=re.compile(r"^[a-z][a-z0-9_-]{0,40}$")


def _json_after(text: str, marker: str):
    location=text.find(marker)
    if location<0 or text.count(marker)!=1:
        raise ValueError("Unique known public bank marker missing")
    return json.JSONDecoder().raw_decode(text[location+len(marker):].lstrip())[0]


def _normalize_question(row):
    if (not isinstance(row,list) or len(row)!=4 or
        not all(isinstance(v,str) and 1<=len(v)<=350 for v in row[:2]) or
        not isinstance(row[2],list) or not 2<=len(row[2])<=16 or
        type(row[3]) is not int or not 0<=row[3]<len(row[2]) or
        any(not isinstance(v,str) or not v or len(v)>350 for v in row[2])):
        raise ValueError("Malformed existing published free puzzle")
    return row


def _rows(root: Path):
    def read(name):
        path=root/name
        if (path.is_symlink() or not path.is_file() or
            path.stat().st_size>MAX_SOURCE_BYTES):
            raise ValueError("Untrusted public input")
        return path.read_text(encoding="utf-8")

    base=_json_after(read("questions.js"),"const data = ")
    featured=_json_after(read("featured-free.js"),"const FREE_FEATURED_QUESTIONS = ")
    ai=json.loads(read("ai-questions.json"))
    if not isinstance(base,list) or not isinstance(featured,list) or not isinstance(ai,dict):
        raise ValueError("Invalid free catalog source")
    if ai.get("source") not in ("openai", "mixed-reviewed-general") or not isinstance(ai.get("questions"),list):
        raise ValueError("Unverified published free AI catalog")
    groups=[]
    non_scored_count=0
    for group in base:
        if (not isinstance(group,dict) or
            not isinstance(group.get("id"),str) or
            not SAFE_CATEGORY.fullmatch(group["id"]) or
            not isinstance(group.get("q"),list)):
            raise ValueError("Bad free category")
        if group["id"]=="adult" or group["id"].startswith("premium"):
            raise ValueError("Non-free bank accidentally present")
        if group["id"]=="personality":
            # Non-scored preference questions have no answer index.
            # Keep them in their separate existing entertainment renderer.
            non_scored_count+=len(group["q"])
            continue
        if group["id"] not in ("logic","trivia","visual"):
            raise ValueError("Unexpected scored public category")
        groups.append((group["id"],group["q"],"published_base"))
    groups.append(("featured",featured,"published_featured"))
    groups.append(("ai",ai["questions"],
                   "published_mixed_general" if ai["source"] == "mixed-reviewed-general" else "published_ai"))
    # Automatically reviewed Free additions are immutable daily archives.
    # They remain playable after the quick-play JSON rotates its recent window.
    archive = root / "free-daily-archive"
    if archive.exists():
        if archive.is_symlink() or not archive.is_dir():
            raise ValueError("Untrusted Free archive directory")
        for path in sorted(archive.iterdir()):
            if path.is_symlink() or not path.is_file() or path.stat().st_size > 500_000:
                raise ValueError("Untrusted Free archive file")
            body = json.loads(path.read_text(encoding="utf-8"))
            if body.get("schema_version") != 1 or body.get("audience") != "free":
                raise ValueError("Non-free archive is forbidden")
            if path.name == "previously-reviewed.json":
                if body.get("provenance") != "existing_published_bank" or not isinstance(body.get("questions"), list):
                    raise ValueError("Invalid prior Free archive")
                rows = body["questions"]
            else:
                if (not re.fullmatch(r"\d{4}-\d{2}-\d{2}\.json", path.name) or
                        body.get("date") != path.stem or
                        body.get("review_policy") != "ai_independent_review_v1" or
                        body.get("accepted_count") != 50 or
                        not isinstance(body.get("rows"), list) or len(body["rows"]) != 50):
                    raise ValueError("Incomplete or unreviewed Free daily archive")
                rows = [record["question"] for record in body["rows"]]
            groups.append(("ai", rows, "published_reviewed_free_archive"))
    return groups,non_scored_count


def fingerprint(q):
    # Preserve visual questions that share stems but have distinct symbols.
    return hashlib.sha256(json.dumps(
        [q[0].casefold().strip(),q[2],q[3]],ensure_ascii=False,
        separators=(",",":")).encode("utf-8")).hexdigest()


def stage(root: Path,output: Path,shard_size: int=SHARD_SIZE):
    root=root.resolve()
    output=output.resolve()
    if root==output or root in output.parents:
        raise ValueError("Never write staging catalog inside public repository")
    if output.exists() or output.is_symlink():
        raise FileExistsError("Staging output must be new")
    if type(shard_size) is not int or not 10<=shard_size<=250:
        raise ValueError("Invalid shard batch size")
    groups,non_scored_count=_rows(root)
    categories={}
    seen=set()
    duplicates=0
    count=0
    for category,items,provenance in groups:
        for item in items:
            row=_normalize_question(item)
            code=fingerprint(row)
            if code in seen:
                duplicates+=1
                continue
            seen.add(code)
            categories.setdefault(category,[]).append((row,provenance))
            count+=1
            if count>MAX_ROWS:
                raise ValueError("Public-only manifest capacity exceeded")
    if count<5:
        raise ValueError("Insufficient published public puzzles")
    # Output is immutable content shards with cryptographic digest references.
    manifest={
        "schema_version":1,"status":"PUBLIC_ONLY_CATALOG_STAGE_NOT_DEPLOYED",
        "audience":"free","source_inventory":list(SOURCES),
        "contains_premium":False,"contains_adult":False,
        "newly_generated_today":False,"publication_authorized":False,
        "question_count":count,"excluded_exact_duplicate_rows":duplicates,
        "excluded_non_scored_personality_rows":non_scored_count,
        "shard_size":shard_size,"categories":{},
    }
    prepared=[]
    for category,items in categories.items():
        records=[]
        for i,(question,provenance) in enumerate(items):
            records.append({
                "id":category+"-"+fingerprint(question)[:20],
                "source":provenance,
                "question":question,
                # This includes answers and is PUBLIC data ONLY.
                "free_only":True,
            })
        entries=[]
        for start in range(0,len(records),shard_size):
            subset=records[start:start+shard_size]
            name=f"{category}-{start//shard_size:04d}.json"
            content=(json.dumps({
                "schema_version":1,"audience":"free",
                "category":category,"rows":subset,
            },ensure_ascii=False,separators=(",",":"))+"\n").encode("utf-8")
            digest=hashlib.sha256(content).hexdigest()
            prepared.append((name,content))
            entries.append({"name":name,"count":len(subset),"sha256":digest})
        manifest["categories"][category]={
            "question_count":len(records),"shards":entries
        }
    output.mkdir(parents=True)
    for name,body in prepared:
        with (output/name).open("xb") as file:
            file.write(body)
    with (output/"manifest.json").open("x",encoding="utf-8") as handle:
        json.dump(manifest,handle,ensure_ascii=False,indent=2)
        handle.write("\n")
    return {
        "status":manifest["status"],"question_count":count,
        "exact_duplicate_excluded":duplicates,
        "non_scored_personality_kept_separate":non_scored_count,
        "shard_count":len(prepared),"category_count":len(categories),
        "output_not_deployed":True,
        "contains_adult":False,"contains_premium":False,
    }


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root",type=Path,default=Path(__file__).resolve().parent)
    p.add_argument("--output",required=True,type=Path)
    p.add_argument("--shard-size",type=int,default=SHARD_SIZE)
    args=p.parse_args()
    print(json.dumps(stage(args.root,args.output,args.shard_size),sort_keys=True))


if __name__=="__main__":
    main()
