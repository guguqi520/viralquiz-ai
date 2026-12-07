"""Manual-only private AI draft staging. Never inserts into course questions."""
import argparse, difflib, json, os, re, sys, urllib.request, urllib.error, uuid
from urllib.parse import urlparse

MODEL="gpt-5.4-mini-2026-03-17"
MAX_OUTPUT=5800
PRICE_INPUT=.75
PRICE_OUTPUT=4.5
RUN_ESTIMATE_CAP=1.50
N_MODULES=12
N_OLD=7
N_NEW=8

def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower())

def pair(v, limit):
    return isinstance(v,list) and len(v)==2 and all(isinstance(t,str) and 7<=len(t.strip())<=limit for t in v)

def valid(q,source,seen):
    if set(q)!={"question","options","correct","explanation","sources"}:
        raise ValueError("Unexpected fields")
    if not pair(q["question"],900) or not pair(q["explanation"],1500):
        raise ValueError("Incomplete translation")
    if not isinstance(q["options"],list) or len(q["options"])!=4 or not all(pair(x,350) for x in q["options"]):
        raise ValueError("Invalid options")
    if type(q["correct"]) is not int or not 0<=q["correct"]<4 or q["sources"]!=[source]:
        raise ValueError("Invalid answer or reference")
    stem=norm(q["question"][0])
    if not stem or any(stem==s or difflib.SequenceMatcher(None,stem,s).ratio()>=.84 for s in seen):
        raise ValueError("Duplicate scenario; no import")
    if len(set(norm(x[0]) for x in q["options"]))!=4:
        raise ValueError("Duplicate options")
    seen.add(stem)

def audit_existing_questions(old):
    """Fail closed if existing private history already has duplicate English stems.
    Check all modules before any OpenAI requests. Never log private content.
    """
    seen=set()
    total=0
    for chapter in sorted(old):
        for q in old[chapter]:
            pair=q.get("question") if isinstance(q,dict) else None
            if not isinstance(pair,list) or not pair or not isinstance(pair[0],str):
                raise ValueError("Private history is missing a valid question")
            stem=norm(pair[0])
            if len(stem)<12 or any(
                stem==previous or difflib.SequenceMatcher(
                    None,stem,previous).ratio()>=.84 for previous in seen
            ):
                raise ValueError("Private history contains duplicate/invalid questions")
            seen.add(stem)
            total+=1
    return seen,total

def create(module_title,source,existing,key):
    schema={
      "type":"object","properties":{"questions":{"type":"array","items":{
        "type":"object","properties":{
          "question":{"type":"array","items":{"type":"string"}},
          "options":{"type":"array","items":{"type":"array","items":{"type":"string"}}},
          "correct":{"type":"integer"},
          "explanation":{"type":"array","items":{"type":"string"}},
          "sources":{"type":"array","items":{"type":"string"}}},
        "required":["question","options","correct","explanation","sources"],
        "additionalProperties":False}}},
      "required":["questions"],"additionalProperties":False}
    notes=[{"question":q["question"][0],"reasoning":q.get("explanation",[""])[0]} for q in existing]
    prompt=json.dumps({"module":module_title,"source_to_cite_exactly":source,
        "curated_reference_examples":notes[-7:],"count":N_NEW},ensure_ascii=False)
    body={"model":MODEL,"store":False,"max_output_tokens":MAX_OUTPUT,
      "instructions":(
       "Generate exactly eight NEW case-based non-explicit adult sexual-health education "
       "multiple-choice questions, for adults, bilingually English and Chinese. "
       "Each question and explanation is a [English,Chinese] pair, each of four options is a pair. "
       "Use detailed practical decision-making and respectful clinical language. "
       "Keep correct a zero-based index 0-3 and vary its position across questions. "
       "Sources MUST be a single-element array containing the provided URL verbatim. "
       "Do not invent medical evidence or treatments. Stick to the supplied curated "
       "evidence examples without copying their scenarios, vary cases and choices. "
       "No diagnoses, explicit erotic material or unverified clinical promises. "
       "Clinical and reference review is mandatory before publication."),
      "input":prompt,
      "text":{"format":{"type":"json_schema","name":"private_cases",
          "strict":True,"schema":schema}}}
    request=urllib.request.Request("https://api.openai.com/v1/responses",
      data=json.dumps(body).encode(),method="POST",
      headers={"Authorization":"Bearer "+key,"Content-Type":"application/json"})
    try:
        with urllib.request.urlopen(request,timeout=180) as response:
            result=json.load(response)
    except urllib.error.HTTPError as exc:
        raise RuntimeError("OpenAI API failed: HTTP "+str(exc.code)) from None
    if result.get("status")!="completed":
        raise ValueError("Incomplete response; no private import")
    output="".join(c.get("text","") for x in result.get("output",[])
       for c in x.get("content",[]) if c.get("type")=="output_text")
    rows=json.loads(output).get("questions")
    if not isinstance(rows,list) or len(rows)!=N_NEW:
        raise ValueError("Unexpected case count")
    usage=result.get("usage",{})
    it,ot=usage.get("input_tokens"),usage.get("output_tokens")
    if type(it) is not int or type(ot) is not int:
        raise ValueError("Usage unavailable; refuse more calls")
    return rows,(it*PRICE_INPUT+ot*PRICE_OUTPUT)/1000000

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--mode",required=True,choices=["check","generate"])
    p.add_argument("--confirm-paid",default="")
    a=p.parse_args()
    if a.mode=="generate" and a.confirm_paid!="GENERATE_96_PRIVATE":
        raise ValueError("Exact paid confirmation required")
    dsn=os.getenv("SUPABASE_DB_URL","")
    if not dsn.startswith(("postgresql://","postgres://")):
        raise ValueError("Missing SUPABASE_DB_URL GitHub Actions secret")
    host=(urlparse(dsn).hostname or "").lower()
    if not (host.endswith(".pooler.supabase.com") or host=="db.trfnodkchvztuomvvtkm.supabase.co"):
        raise ValueError("Unexpected database host")
    if a.mode=="generate" and not os.getenv("OPENAI_API_KEY"):
        raise ValueError("Existing OpenAI API secret missing")
    import psycopg
    with psycopg.connect(dsn,connect_timeout=25,sslmode="require") as db:
      with db.cursor() as cur:
        cur.execute("SELECT enabled FROM premium_private.release_control WHERE singleton=true")
        flag=cur.fetchone()
        if not flag or flag[0] is not False:
            raise ValueError("Private content release is not disabled")
        cur.execute("SELECT position,id,title_en FROM premium_private.modules ORDER BY position")
        modules=cur.fetchall()
        if len(modules)!=N_MODULES or [x[0] for x in modules]!=list(range(1,13)):
            raise ValueError("Module structure differs from approved layout")
        cur.execute("""SELECT m.position,q.question_data FROM premium_private.questions q
                    JOIN premium_private.modules m ON m.id=q.module_id""")
        old={i:[] for i in range(1,13)}
        for i,q in cur.fetchall():old[i].append(q)
        counts=[len(old[i]) for i in range(1,13)]
        if counts!=[N_OLD]*12:
            raise ValueError("Expected exactly 84 original cases, 7 per chapter")
        seen,history_count=audit_existing_questions(old)
        if history_count!=84:
            raise ValueError("Private question inventory changed")
        original_seen=seen.copy()
        # Isolated table installation is a prerequisite to any OpenAI calls.
        # Old versions inserted into premium_private.questions directly;
        # this version ONLY inserts into question_drafts, never publishes.
        cur.execute("SELECT to_regclass('premium_private.question_drafts')")
        if not cur.fetchone()[0]:
            raise ValueError("Private draft staging table not installed")
        cur.execute("SELECT count(*) FROM premium_private.question_drafts")
        draft_count=cur.fetchone()[0]
        if draft_count==96:
            print("96 staged private review drafts already exist. No API calls.");return
        if draft_count!=0:
            raise ValueError("Existing staged draft count is not an approved batch")
        if a.mode=="check":
            print("PREFLIGHT PASS: 84 unique original cases, empty private draft staging, release off. No API calls.");return

        new=[];spent=0
        reserved=(7000*PRICE_INPUT+MAX_OUTPUT*PRICE_OUTPUT)/1000000
        if 12*reserved>RUN_ESTIMATE_CAP:
            raise ValueError("Maximum reservation exceeds internal budget estimate")
        for chapter,module_id,title in modules:
            if spent+reserved>RUN_ESTIMATE_CAP:
                raise ValueError("Run cost guard reached")
            examples=old[chapter]
            urls=[q["sources"][0] for q in examples if q.get("sources")]
            if not urls or not urls[0].startswith("https://"):
                raise ValueError("Source constraints missing")
            source=urls[0]
            cases,fee=create(title,source,examples,os.environ["OPENAI_API_KEY"])
            spent+=fee
            for item in cases:
                valid(item,source,seen)
                code=uuid.uuid5(uuid.NAMESPACE_URL,"premium-"+str(chapter)+"-"+norm(item["question"][0]))
                new.append((code,module_id,json.dumps(item,ensure_ascii=False)))
            print("Validated chapter %d of 12; estimated usage USD %.3f"%(chapter,spent),flush=True)
        if len(new)!=96:
            raise ValueError("Batch incomplete")
        # Exit the earlier SELECT transaction before starting the atomic insert.
        db.commit()
        with db.transaction():
          with db.cursor() as cur:
            cur.execute("SELECT enabled FROM premium_private.release_control WHERE singleton=true FOR UPDATE")
            if cur.fetchone()[0] is not False:raise ValueError("Release changed")
            # Prevent simultaneous writes while checking the full original
            # question inventory. Count-only checks miss edits/swaps.
            cur.execute("LOCK TABLE premium_private.questions IN SHARE ROW EXCLUSIVE MODE")
            cur.execute("""SELECT m.position,q.question_data FROM premium_private.questions q
                           JOIN premium_private.modules m ON m.id=q.module_id""")
            latest={i:[] for i in range(1,13)}
            for chapter,data in cur.fetchall():
                latest[chapter].append(data)
            latest_seen,latest_count=audit_existing_questions(latest)
            if latest_count!=84 or latest_seen!=original_seen:
                raise ValueError("Private questions changed during generation")
            cur.execute("LOCK TABLE premium_private.question_drafts IN SHARE ROW EXCLUSIVE MODE")
            cur.execute("SELECT count(*) FROM premium_private.question_drafts")
            if cur.fetchone()[0]!=0:
                raise ValueError("Private draft staging changed during generation")
            batch_id=uuid.uuid4()
            for qid,mod,data in new:
                cur.execute("""INSERT INTO premium_private.question_drafts
                        (id,batch_id,module_id,question_data,review_state)
                        VALUES (%s,%s,%s,%s::jsonb,'pending_review')""",
                        (qid,batch_id,mod,data))
        print("STAGED: 96 private review-only AI drafts. Original 84 questions unchanged.")
        print("Review each case and its medical sources before any separate publication.")

if __name__=="__main__":
    try:main()
    except Exception as exc:
        # Do not echo connection strings or question content into public logs.
        msg=str(exc)
        if "://" in msg or len(msg)>150:msg="Private generation stopped safely"
        print("Stopped: "+msg,file=sys.stderr)
        sys.exit(1)
