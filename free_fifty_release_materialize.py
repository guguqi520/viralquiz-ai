"""Prepare FREE-only publication files after an explicit reviewed bundle approval.

This function never writes to the repository or deploys. It emits 3 files
under a new external directory; a separate owner-authorized change is required
before any public site changes. All 1–50 approved rows enter the public bank
in the proposed output; the daily landing round features five of them.
"""
from __future__ import annotations

from datetime import date, datetime, timezone
import argparse
import hashlib
import json
from pathlib import Path

from free_only_draft import validated_rows
from question_growth import free_inventory, clean
from general_daily_publication import validate_general_publication

FILES=("ai-questions.json","daily-questions.json","daily-status.json")
MAX_BUNDLE_BYTES=220_000


def prepare(
    bundle: Path, output: Path, root: Path, expected_sha256: str,
    release_day: str, authorized: bool=False, published_at: str|None=None,
) -> dict:
    if not authorized:
        raise ValueError("Separate explicit reviewed release authorization is required")
    root=root.resolve()
    bundle=bundle.resolve(strict=True)
    output=output.resolve()
    if root==output or root in output.parents:
        raise ValueError("Output must remain outside public repository")
    if output.exists() or output.is_symlink():
        raise FileExistsError("Release output already exists")
    if bundle.is_symlink() or not bundle.is_file() or bundle.stat().st_size>MAX_BUNDLE_BYTES:
        raise ValueError("Unsafe reviewed release bundle")
    raw=bundle.read_bytes()
    digest=hashlib.sha256(raw).hexdigest()
    if expected_sha256!=digest or len(digest)!=64:
        raise ValueError("Exact reviewed release hash mismatch")
    packet=json.loads(raw)
    if (packet.get("schema_version")!=1 or packet.get("audience")!="free"
        or packet.get("status")!="REVIEWED_FREE_FIFTY_RELEASE_CANDIDATE_NOT_PUBLISHED"
        or packet.get("publication_authorized") is not False
        or packet.get("requires_separate_release_authorization") is not True):
        raise ValueError("Untrusted reviewed release status")
    day=date.fromisoformat(release_day)
    source=date.fromisoformat(packet["source_day"])
    if day.isoformat()!=release_day or day<source:
        raise ValueError("Invalid release date")
    if published_at is None:
        published_at=datetime.now(timezone.utc).isoformat()
    timestamp=datetime.fromisoformat(published_at.replace("Z","+00:00"))
    if timestamp.tzinfo is None or timestamp.date()<day:
        raise ValueError("Invalid publication timestamp")
    originals=packet.get("general_questions")
    if not isinstance(originals,list) or not 1<=len(originals)<=50:
        raise ValueError("One to fifty approved all-ages puzzles required")
    if packet.get("approved_count")!=len(originals):
        raise ValueError("Approval total mismatch")
    current=json.loads((root/"ai-questions.json").read_text(encoding="utf-8"))
    if current.get("source") not in ("openai", "mixed-reviewed-general") or not isinstance(current.get("questions"),list):
        raise ValueError("Invalid previous public AI bank")
    inventory=free_inventory(root)
    known={clean(x) for x in inventory["existing_stems"]+inventory["existing_translated_stems"]}
    new=[]
    candidate_ids=set()
    for row in originals:
        cid=row.get("candidate_id") if isinstance(row,dict) else None
        if (not isinstance(cid,str) or len(cid)!=16
            or any(c not in "0123456789abcdef" for c in cid)
            or cid in candidate_ids):
            raise ValueError("Invalid or repeated approved candidate identity")
        candidate_ids.add(cid)
        fields={"question","options","correct","explanation","category","difficulty","candidate_id"}
        if set(row)!=fields:
            raise ValueError("Unexpected approved question fields")
        candidate={k:v for k,v in row.items() if k!="candidate_id"}
        [safe]=validated_rows([candidate],known,expected_count=1)
        for text in safe["question"]:
            known.add(clean(text))
        en,zh=safe["question"]
        options=[a+"|"+b for a,b in safe["options"]]
        new.append([en,zh,options,safe["correct"]])
    bank=current["questions"]+new
    if len(bank)>2000:
        raise ValueError("Current public AI bank reached page payload limit; shard first")
    publication_id=hashlib.sha256(
        (digest+":"+release_day).encode("utf-8")).hexdigest()[:24]
    # A batch with 1–4 genuinely approved questions is worth publishing.
    # Complete the daily five with already-public general questions; no
    # unapproved candidate is ever pulled from the rejected/pending rows.
    featured=list(new[:5])
    if len(featured)<5:
        import random
        pool=[q for q in current["questions"]
              if isinstance(q,list) and len(q)==4 and q not in featured]
        rng=random.Random(int(publication_id[:16],16))
        rng.shuffle(pool)
        featured.extend(pool[:5-len(featured)])
    if len(featured)!=5:
        raise ValueError("Not enough previously published Free questions to complete daily five")
    status={
        "schema_version":2,"status":"published",
        "date":release_day,"publication_id":publication_id,
        "published_at":published_at,"counts":{"general":5},
        "new_general_count":len(new),"reused_public_general_count":5-min(len(new),5),
        "general_ids":[hashlib.sha256(
            (publication_id+":"+str(i)).encode("utf-8")).hexdigest()[:24]
            for i in range(5)],
    }
    daily={"schema_version":2,"date":release_day,
           "publication_id":publication_id,"general":featured}
    output.mkdir(parents=True)
    for name,data in zip(FILES,({**current,"questions":bank},daily,status)):
        with (output/name).open("x",encoding="utf-8") as handle:
            json.dump(data,handle,ensure_ascii=False,indent=2)
            handle.write("\n")
    # Validate the assembled public payload just as GitHub Pages would,
    # before returning anything that could be submitted for release.
    validate_general_publication(output,status)
    return {
        "status":"LOCAL_REVIEWED_FREE_FIFTY_FILES_READY_NOT_DEPLOYED",
        "approved_added_to_proposed_bank":len(new),
        "daily_featured_question_count":5,
        "public_site_changed":False,
        "requires_separate_publication":True,
        "release_date":release_day,"source_sha256":digest,
    }


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle",required=True,type=Path)
    parser.add_argument("--output",required=True,type=Path)
    parser.add_argument("--root",type=Path,default=Path(__file__).resolve().parent)
    parser.add_argument("--expected-sha256",required=True)
    parser.add_argument("--release-day",required=True)
    parser.add_argument("--authorize-reviewed-release",action="store_true")
    args=parser.parse_args()
    print(json.dumps(prepare(
        args.bundle,args.output,args.root,args.expected_sha256,
        args.release_day,args.authorize_reviewed_release
    ),sort_keys=True))


if __name__=="__main__":
    main()
