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
from public_free_routing import PUBLIC_CATEGORIES, ROUTING_POLICY, public_category

SOURCES=("questions.js","featured-free.js","ai-questions.json")
EXPANSION_SOURCE="free-reviewed-expansion.json"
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


def reviewed_expansion(root: Path):
    """Read only the frozen, individually reviewed public supplement.

    Candidate prompts, reviewer notes and private banks are never inputs. The
    immutable row hash also binds the explanation and semantic destination.
    """
    path=root/EXPANSION_SOURCE
    if not path.exists():
        return {}
    if path.is_symlink() or not path.is_file() or path.stat().st_size>MAX_SOURCE_BYTES:
        raise ValueError("Untrusted reviewed Free supplement")
    body=json.loads(path.read_text(encoding="utf-8"))
    if (not isinstance(body,dict) or set(body)!={"schema_version","audience","release_id","review_policy","counts","rows"}
        or body["schema_version"]!=1 or body["audience"]!="free"
        or body["review_policy"]!="independent_editorial_review_v1"
        or not isinstance(body["release_id"],str) or not re.fullmatch(r"[a-z0-9-]{8,80}",body["release_id"])
        or not isinstance(body["counts"],dict) or not isinstance(body["rows"],list) or not body["rows"]):
        raise ValueError("Invalid reviewed Free supplement")
    result={};identities=set();counts={}
    for entry in body["rows"]:
        if (not isinstance(entry,dict) or set(entry)!={"id","category","question","explanation","approved_content_sha256"}
            or not isinstance(entry["id"],str) or not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_-]{5,79}",entry["id"])
            or entry["id"] in identities or entry["category"] not in PUBLIC_CATEGORIES
            or not isinstance(entry["explanation"],list) or len(entry["explanation"])!=2
            or any(not isinstance(value,str) or not 1<=len(value)<=2000 for value in entry["explanation"])):
            raise ValueError("Invalid reviewed Free row")
        question=_normalize_question(entry["question"])
        for locale in (0,1):
            choices=[]
            for option in question[2]:
                pair=option.split("|")
                if len(pair)!=2 or not all(part.strip() for part in pair):
                    raise ValueError("Reviewed Free options require both language versions")
                choices.append(pair[locale])
            if len(set(choices))!=len(choices):
                raise ValueError("Reviewed Free options must be distinct")
        approved=hashlib.sha256(json.dumps([entry["id"],entry["category"],question,entry["explanation"]],
            ensure_ascii=False,separators=(",",":")).encode("utf-8")).hexdigest()
        if entry["approved_content_sha256"]!=approved:
            raise ValueError("Reviewed Free content changed after review")
        code=fingerprint(question)
        if code in result:
            raise ValueError("Repeated reviewed Free question")
        result[code]=entry;identities.add(entry["id"])
        counts[entry["category"]]=counts.get(entry["category"],0)+1
    if counts!=body["counts"]:
        raise ValueError("Reviewed Free inventory does not match its manifest")
    return result


def validate_archive_extension(previous: dict, new: dict) -> None:
    """Partial archives can only append exact accepted rows; older formats stay immutable."""
    if previous == new:
        return
    if previous.get("schema_version") != 3 or new.get("schema_version") != 3:
        raise ValueError("An accepted daily archive is immutable")
    if ({k: v for k, v in previous.items() if k not in ("rows", "accepted_count")} !=
            {k: v for k, v in new.items() if k not in ("rows", "accepted_count")}):
        raise ValueError("An accepted daily archive is immutable")
    rows = {r["id"]: r for r in new["rows"]}
    if any(rows.get(r["id"]) != r for r in previous["rows"]):
        raise ValueError("An accepted daily archive is immutable")


def valid_archive_count(body: dict) -> bool:
    rows = body.get("rows")
    return (isinstance(rows, list) and type(body.get("accepted_count")) is int
            and body["accepted_count"] == len(rows)
            and (1 <= len(rows) <= 50 if body.get("schema_version") == 3 else len(rows) == 50))


def archive_groups(root: Path, additional: dict | None = None):
    """Validate immutable archives and recover explicit routes/source IDs.

    Schema 1 keeps its historic ai destination. Only a newly written schema 2
    archive has routed destinations; old files and their local-history IDs do
    not move when the producer learns new category routing.
    """
    archive = root / "free-daily-archive"
    documents = {}
    if archive.exists():
        if archive.is_symlink() or not archive.is_dir():
            raise ValueError("Untrusted Free archive directory")
        for path in sorted(archive.iterdir()):
            if path.is_symlink() or not path.is_file() or path.stat().st_size > 500_000:
                raise ValueError("Untrusted Free archive file")
            documents[path.name] = json.loads(path.read_text(encoding="utf-8"))
    if additional is not None:
        name = str(additional.get("date", "")) + ".json"
        if name in documents:
            validate_archive_extension(documents[name], additional)
        documents[name] = additional
    groups, routes = [], {}
    for name, body in sorted(documents.items()):
        if body.get("schema_version") not in (1, 2, 3) or body.get("audience") != "free":
            raise ValueError("Non-free archive is forbidden")
        grouped = {}
        if name == "previously-reviewed.json":
            if (body.get("schema_version") != 1 or body.get("provenance") != "existing_published_bank"
                    or not isinstance(body.get("questions"), list)):
                raise ValueError("Invalid prior Free archive")
            grouped["ai"] = body["questions"]
        else:
            if (not re.fullmatch(r"\d{4}-\d{2}-\d{2}\.json", name) or body.get("date") != name[:-5]
                    or body.get("review_policy") != "ai_independent_review_v1"
                    or not valid_archive_count(body)):
                raise ValueError("Incomplete or unreviewed Free daily archive")
            routed = body["schema_version"] in (2, 3)
            if routed and body.get("routing_policy") != ROUTING_POLICY:
                raise ValueError("Unknown Free routing policy")
            identities = set()
            for record in body["rows"]:
                if (not isinstance(record, dict) or not isinstance(record.get("id"), str)
                        or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{5,79}", record["id"])
                        or record["id"] in identities):
                    raise ValueError("Invalid accepted Free source identity")
                identities.add(record["id"])
                row = _normalize_question(record["question"])
                category = public_category(record.get("category")) if routed else "ai"
                if routed and record.get("public_category") != category:
                    raise ValueError("Free destination does not match its reviewed content category")
                code = fingerprint(row)
                info = {"public_category": category, "source_id": record["id"],
                        "content_category": record.get("category"), "routed": routed}
                if code in routes and routes[code] != info:
                    raise ValueError("An archived Free source cannot acquire another identity or route")
                routes[code] = info
                grouped.setdefault(category, []).append(row)
        for category, rows in grouped.items():
            groups.append((category, rows, "published_reviewed_free_archive"))
    return groups, routes


def _rows(root: Path):
    def read(name):
        path=root/name
        if (path.is_symlink() or not path.is_file() or
            path.stat().st_size>MAX_SOURCE_BYTES):
            raise ValueError("Untrusted public input")
        return path.read_text(encoding="utf-8")

    from free_editorial import classic_copy
    base=_json_after(classic_copy(read("questions.js")),"const data = ")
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
    archived, routes = archive_groups(root)
    assigned = ai.get("question_categories")
    if assigned is not None and (ai.get("routing_policy") != ROUTING_POLICY or
            not isinstance(assigned, list) or len(assigned) != len(ai["questions"]) or
            any(category not in PUBLIC_CATEGORIES for category in assigned)):
        raise ValueError("Invalid quick-play category metadata")
    recent = {}
    for index, row in enumerate(ai["questions"]):
        category = routes.get(fingerprint(_normalize_question(row)), {}).get("public_category", "ai")
        if assigned is not None and assigned[index] != category:
            raise ValueError("Quick-play category differs from its immutable archive")
        recent.setdefault(category, []).append(row)
    for category, rows in recent.items():
        groups.append((category, rows, "published_mixed_general" if ai["source"] == "mixed-reviewed-general" else "published_ai"))
    groups.extend(archived)
    supplement=reviewed_expansion(root)
    existing={fingerprint(_normalize_question(q)) for _,rows,_ in groups for q in rows}
    additions={}
    for code,entry in supplement.items():
        if code in existing:
            raise ValueError("Reviewed Free expansion repeats an existing question")
        additions.setdefault(entry["category"],[]).append(entry["question"])
    groups.extend((category,rows,"published_reviewed_expansion") for category,rows in additions.items())
    return groups,non_scored_count


def fingerprint(q):
    # Preserve visual questions that share stems but have distinct symbols.
    return hashlib.sha256(json.dumps(
        [q[0].casefold().strip(),q[2],q[3]],ensure_ascii=False,
        separators=(",",":")).encode("utf-8")).hexdigest()


def featured_explanations(root: Path) -> dict:
    """Read the published curated bank's bilingual explanations, not private data."""
    path = root / "featured-free.js"
    source = path.read_text(encoding="utf-8")
    marker = "const FREE_FEATURED_EXPLANATIONS = new Map("
    if marker not in source:  # Legacy isolated fixtures without answer explanations.
        return {}
    rows = _json_after(source, marker)
    bank = _json_after(source, "const FREE_FEATURED_QUESTIONS = ")
    by_prompt = {}
    for entry in rows:
        if (not isinstance(entry, list) or len(entry) != 2
                or not isinstance(entry[0], str) or entry[0] in by_prompt
                or not isinstance(entry[1], list) or len(entry[1]) != 2
                or any(not isinstance(value, str) or not 1 <= len(value) <= 2000 for value in entry[1])):
            raise ValueError("Invalid featured explanation")
        by_prompt[entry[0]] = dict(zip(("en", "zh-CN"), entry[1]))
    if set(by_prompt) != {question[0] for question in bank}:
        raise ValueError("Featured explanation coverage mismatch")
    return by_prompt


def stage(root: Path,output: Path,shard_size: int=SHARD_SIZE):
    root=root.resolve()
    output=output.resolve()
    if root==output or root in output.parents:
        raise ValueError("Never write staging catalog inside public repository")
    if output.exists() or output.is_symlink():
        raise FileExistsError("Staging output must be new")
    if type(shard_size) is not int or not 10<=shard_size<=250:
        raise ValueError("Invalid shard batch size")
    from free_editorial import corrections, digest as question_digest
    fixes = corrections(root)
    applied = set()
    groups,non_scored_count=_rows(root)
    _, source_routes = archive_groups(root)
    supplement=reviewed_expansion(root)
    featured_notes=featured_explanations(root)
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
        "audience":"free","source_inventory":list(SOURCES)+([EXPANSION_SOURCE] if supplement else []),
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
            # Keep previous players' completion history for the translated
            # 45-45-90 square correction. Deduplication still uses actual content.
            public_id=fingerprint(question)
            if provenance=="published_featured" and public_id=="c8a369b15225532b8876e174573b2227b109b0295badcc467387806744103c4d":
                public_id="659748595860ea29ca95ac57112e74fe21ec4fd2c673c20275105c50c109456b"
            record={
                "id":category+"-"+public_id[:20],
                "source":provenance,
                "question":question,
                # This includes answers and is PUBLIC data ONLY.
                "free_only":True,
            }
            if provenance == "published_featured" and question[0] in featured_notes:
                record["explanation"] = featured_notes[question[0]]
            original = source_routes.get(fingerprint(question))
            if original and original["routed"]:
                record.update({"source_id": original["source_id"],
                               "content_category": original["content_category"],
                               "routing_policy": ROUTING_POLICY})
            reviewed=supplement.get(fingerprint(question))
            if reviewed:
                record.update({"source_id":reviewed["id"],"explanation":{"en":reviewed["explanation"][0],"zh-CN":reviewed["explanation"][1]}})
            # Keep original identity, route and local-history key for an erratum.
            fix = fixes.get(question_digest(question)) if fixes else None
            if fix:
                expected_source = original["source_id"] if original else None
                if reviewed and provenance == "published_reviewed_expansion":
                    expected_source = reviewed["id"]
                if not original and category == "ai" and provenance in (
                        "published_mixed_general", "published_reviewed_free_archive"):
                    expected_source = "fq-legacy-" + fingerprint(question)[:32]
                if expected_source != fix["id"]:
                    raise ValueError("Free correction lost its original route")
                record["question"] = fix["question"]
                record["explanation"] = dict(zip(("en", "zh-CN"), fix["explanation"]))
                applied.add(fix["id"])
            records.append(record)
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
    if len(applied) != len(fixes):
        raise ValueError("An approved Free correction did not reach the catalog")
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
