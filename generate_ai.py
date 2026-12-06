"""Manual, bounded OpenAI generation. Outputs are candidates, not auto-published."""
import os,json,urllib.request,urllib.error,pathlib,re,base64,argparse,datetime
from adult_bank_tools import CATEGORIES,VISUAL_KINDS,MAX_QUESTIONS,validate_questions,write_bank
ROOT=pathlib.Path(__file__).resolve().parent
OUT=ROOT/'candidate'
def request(path,body,binary=False):
    key=os.environ.get('OPENAI_API_KEY')
    if not key: raise SystemExit('Missing OPENAI_API_KEY')
    req=urllib.request.Request('https://api.openai.com/v1/'+path,data=json.dumps(body).encode(),headers={'Authorization':'Bearer '+key,'Content-Type':'application/json'})
    try:
        with urllib.request.urlopen(req,timeout=180) as r: return r.read() if binary else json.load(r)
    except urllib.error.HTTPError as e: raise SystemExit(f'API {path}: HTTP {e.code}; check model access, permissions and billing.')
def safe(s): return isinstance(s,str) and 0<len(s.strip())<=350 and not re.search(r'[<>&|\x00-\x1f]',s)
def validate(rows,existing):
    if not isinstance(rows,list) or len(rows)!=20: raise ValueError('Expected twenty questions')
    norm=lambda s: re.sub(r'[^\w]','',s.casefold())
    seen={norm(x) for x in existing}
    accepted=[]
    for q in rows:
        if not isinstance(q,list) or len(q)!=4 or not all(safe(x) for x in q[:2]): raise ValueError('Bad question')
        if norm(q[0]) in seen: continue
        a=q[2]
        if not isinstance(a,list) or len(a)!=4 or not all(isinstance(x,str) and len(x.split('|'))==2 and all(safe(y) for y in x.split('|')) for x in a) or len({norm(x.split('|')[0]) for x in a})!=4 or type(q[3]) is not int or not 0<=q[3]<4: raise ValueError('Bad options')
        seen.add(norm(q[0])); accepted.append(q)
    print(f'Accepted {len(accepted)} of {len(rows)} questions; skipped {len(rows)-len(accepted)} duplicates.')
    if not accepted: raise ValueError('No unique questions generated; no automatic retry')
    return accepted

def response_text(result):
    if result.get('status') != 'completed':
        raise ValueError('The response was incomplete; nothing was published and no retry was made')
    content=[c for item in result.get('output',[]) for c in item.get('content',[])]
    if any(c.get('type')=='refusal' for c in content):
        raise ValueError('The model declined the request; no candidate was written')
    raw=''.join(c['text'] for c in content if c.get('type')=='output_text')
    if not raw: raise ValueError('The response contained no question data')
    return raw

def adult_schema():
    bilingual={'type':'array','items':{'type':'string'},'minItems':2,'maxItems':2}
    short_label={'type':'array','items':{'type':'string','maxLength':20},'minItems':2,'maxItems':2}
    fields={
        'id':{'type':'string'},'category':{'type':'string','enum':list(CATEGORIES)},
        'question':bilingual,'options':{'type':'array','items':bilingual,'minItems':4,'maxItems':4},
        'correct':{'type':'integer','minimum':0,'maximum':3},'explanation':bilingual,
        'visual':{'type':'object','properties':{
            'kind':{'type':'string','enum':list(VISUAL_KINDS)},
            'labels':{'type':'array','items':short_label,'minItems':2,'maxItems':3}},
            'required':['kind','labels'],'additionalProperties':False},
        'sources':{'type':'array','items':{'type':'string'},'minItems':1,'maxItems':4},
        'difficulty':{'type':'string','enum':['easy','medium']}}
    item={'type':'object','properties':fields,'required':list(fields),'additionalProperties':False}
    return {'type':'object','properties':{'questions':{'type':'array','items':item,'minItems':20,'maxItems':20}},
            'required':['questions'],'additionalProperties':False}

def generate_adult():
    bank_path=ROOT/'adult-questions.json'
    payload=json.loads(bank_path.read_text(encoding='utf-8'))
    bank=validate_questions(payload['questions'])
    if len(bank)>MAX_QUESTIONS-20:
        raise SystemExit('Fewer than 20 adult question slots remain; no paid request made')
    allowed={u for q in bank for u in q['sources']}
    # These locally reviewed statements ground generation. The API does not invent or fetch sources.
    evidence=[{'category':q['category'],'fact':q['explanation'][0],'sources':q['sources']} for q in bank]
    existing=[q['question'] for q in bank]
    prompt=(
        'Write exactly 20 NEW bilingual adult EDUCATION multiple-choice questions for an 18+ learning site. '
        'All text must be clinical, respectful, non-erotic and inclusive. Every person in a scenario is an adult. '
        'Use ONLY the facts and exact source URLs in the supplied reviewed evidence cards. Do not invent references, '
        'new medical claims, legal rules, doses, screening schedules, diagnoses or treatments. '
        'Mix categories and practical short scenarios; do not repeat an existing question by swapping a word. '
        'Each bilingual pair is [English, Simplified Chinese]. Four distinct plausible choices; one unambiguous correct index. '
        'Question <=350 characters per language; explanation <=700; answer <=180. '
        'Set id to a unique temporary lowercase hyphenated name. Correct positions should vary. '
        'Illustrations use one allowed kind and 2 or 3 short scenario labels: English <=20 characters, Chinese <=12. '
        'Neither the labels nor the question should give away the answer. No HTML, videos, audio, photorealistic imagery '
        'or personal health questionnaires. Sources must directly support the explanation. '
        'Return JSON matching the schema. Reviewed evidence: '+json.dumps(evidence,ensure_ascii=False)+
        '\nExisting questions to avoid: '+json.dumps(existing,ensure_ascii=False))
    result=request('responses',{'model':os.getenv('OPENAI_TEXT_MODEL','gpt-5.4-mini'),'input':prompt,
        'max_output_tokens':20000,'text':{'format':{'type':'json_schema','name':'adult_image_quiz_batch',
        'strict':True,'schema':adult_schema()}},'store':False})
    rows=json.loads(response_text(result)).get('questions')
    if not isinstance(rows,list): raise ValueError('Missing adult question list')
    stamp=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%d%H%M%S')
    for i,row in enumerate(rows,1):
        if not isinstance(row,dict): raise ValueError('Malformed adult question')
        row['id']=f'av-ai-{stamp}-{i:02d}'
    validate_questions(rows,existing=bank,expected_count=20,allowed_sources=allowed)
    moderation=request('moderations',{'model':'omni-moderation-latest','input':json.dumps(rows,ensure_ascii=False)})
    decisions=moderation.get('results')
    if not isinstance(decisions,list) or not decisions or any(x.get('flagged') is not False for x in decisions):
        raise ValueError('Adult candidates require content review; nothing was written')
    new_payload={**payload,'source':'openai','review_status':'needs_review',
        'updated':datetime.datetime.now(datetime.timezone.utc).date().isoformat(),'questions':bank+rows}
    write_bank(new_payload,OUT)
    (OUT/'REVIEW_ADULT_CANDIDATES.txt').write_text(
        'Review the 20 newly appended questions, both languages, answer indices, illustration labels and source support.\n'
        'Moderation is not medical fact checking. Generated source URLs are restricted to the reviewed source bank.\n'
        'After review, publish adult-questions.json AND adult-bank.js together.\n'
        'No video or audio files are generated. Nothing is automatically committed or published.\n',encoding='utf-8')
    print(f'Created 20 adult candidates; candidate bank total: {len(bank)+20}. Review before publishing.')
def main():
    p=argparse.ArgumentParser();p.add_argument('--mode',choices=['quiz','adult','media'],default='quiz');p.add_argument('--confirm-paid',action='store_true');a=p.parse_args()
    if not a.confirm_paid: p.error('Explicit paid confirmation required')
    OUT.mkdir(exist_ok=True)
    if a.mode=='quiz':
        bank=json.loads((ROOT/'ai-questions.json').read_text()).get('questions',[])
        if len(bank)>=2000: raise SystemExit('Bank capacity reached; no paid request made')
        local=json.JSONDecoder().raw_decode((ROOT/'questions.js').read_text().split('=',1)[1].lstrip())[0]
        existing=[q[0] for g in local for q in g['q']]+[q[0] for q in bank]
        prompt='Create exactly twenty engaging family-friendly bilingual science, geography, history or everyday reasoning questions of varied difficulty, stable facts only, no health, sex, politics or current events. Return JSON object questions: array of [English question, Chinese question, ["English|Chinese" four distinct choices], zero-based correct index]. No markup. Avoid these previous questions: '+json.dumps(existing,ensure_ascii=False)
        result=request('responses',{'model':os.getenv('OPENAI_TEXT_MODEL','gpt-5.4-mini'),'input':prompt,'max_output_tokens':10000,'text':{'format':{'type':'json_object'}},'store':False})
        raw=''.join(c['text'] for item in result.get('output',[]) for c in item.get('content',[]) if c.get('type')=='output_text')
        rows=validate(json.loads(raw)['questions'],existing)[:2000-len(bank)]
        mod=request('moderations',{'model':'omni-moderation-latest','input':json.dumps(rows,ensure_ascii=False)})
        if any(x['flagged'] for x in mod['results']): raise ValueError('Moderation flagged candidate')
        (OUT/'ai-questions.json').write_text(json.dumps({'source':'openai','questions':bank+rows},ensure_ascii=False,indent=2))
    elif a.mode=='adult':
        generate_adult()
    else:
        audio=request('audio/speech',{'model':os.getenv('OPENAI_TTS_MODEL','gpt-4o-mini-tts'),'voice':'coral','input':'Watch the blue circle. Count how many times it lights up.','instructions':'Natural friendly adult female narrator, conversational, clear and warm.','response_format':'mp3'},True)
        (OUT/'ai-orbit.mp3').write_bytes(audio)
        img=request('images/generations',{'model':os.getenv('OPENAI_IMAGE_MODEL','gpt-image-2.6-flare'),'prompt':'Premium playful abstract quiz game cover, glowing brain and colorful puzzle shapes, dark navy background, no text, no logos, family friendly.','size':'1024x1024','quality':'low','n':1})
        (OUT/'ai-cover.png').write_bytes(base64.b64decode(img['data'][0]['b64_json']))
    print('Candidate generated. Review before publishing.')
if __name__=='__main__':main()
