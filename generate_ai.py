"""Manual, bounded OpenAI generation. Outputs are candidates, not auto-published."""
import os,json,urllib.request,urllib.error,pathlib,re,base64,argparse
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
def main():
    p=argparse.ArgumentParser();p.add_argument('--mode',choices=['quiz','media'],default='quiz');p.add_argument('--confirm-paid',action='store_true');a=p.parse_args()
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
    else:
        audio=request('audio/speech',{'model':os.getenv('OPENAI_TTS_MODEL','gpt-4o-mini-tts'),'voice':'coral','input':'Watch the blue circle. Count how many times it lights up.','instructions':'Natural friendly adult female narrator, conversational, clear and warm.','response_format':'mp3'},True)
        (OUT/'ai-orbit.mp3').write_bytes(audio)
        img=request('images/generations',{'model':os.getenv('OPENAI_IMAGE_MODEL','gpt-image-2.6-flare'),'prompt':'Premium playful abstract quiz game cover, glowing brain and colorful puzzle shapes, dark navy background, no text, no logos, family friendly.','size':'1024x1024','quality':'low','n':1})
        (OUT/'ai-cover.png').write_bytes(base64.b64decode(img['data'][0]['b64_json']))
    print('Candidate generated. Review before publishing.')
if __name__=='__main__':main()
