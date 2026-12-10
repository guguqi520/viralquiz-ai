const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('player-insights.html','utf8');
const source=fs.readFileSync('player-insights.js','utf8');
const key='viralquiz_auth_tab_session';
class Element{
 constructor(tag='div'){this.tagName=tag;this.children=[];this.attrs={};this.events={};this.hidden=false;this.disabled=false;this.value='';this._text='';}
 set textContent(value){this._text=String(value);this.children=[];}
 get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}
 set innerHTML(_){throw Error('Private values must never be rendered as HTML');}
 append(...items){this.children.push(...items);}
 replaceChildren(...items){this._text='';this.children=items;}
 setAttribute(name,value){this.attrs[name]=String(value);}
 addEventListener(name,fn){this.events[name]=fn;}
 emit(name,event={}){return this.events[name]?.({...event,preventDefault(){}});}
}
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const payload={ok:true,days:30,generated_at:'2026-12-10T03:00:00Z',total_players:51,
 totals:{accounts:51,new_accounts:2,active_players:1,active_seconds:125,completed_rounds:1,started_rounds:2,marketing_opt_in_players:1,survey_respondents:1},
 categories:[{category:'logic',players:1,completed_rounds:1,rounds:2,active_seconds:125}],preferences:[{category:'logic',players:1}],
 players:[{email:'<img src=x onerror=bad()>@example.invalid',registered_at:'2026-12-10T00:00:00Z',last_seen_at:'2026-12-10T03:00:00Z',active_seconds:125,completed_rounds:1,rounds:2,answered_count:5,timeouts_count:1,top_categories:[{category:'logic',rounds:2,active_seconds:125}],preferred_categories:['logic'],preferred_difficulty:'hard',preferred_session_minutes:10,survey_updated_at:'2026-12-10T01:00:00Z',marketing_opt_in:true,marketing_opt_in_at:'2026-12-10T01:00:00Z',consent_version:'2026-12-10'}]};
function boot(fetcher,{session=true}={}){
 const ids=new Map([...html.matchAll(/id="([^"]+)"/g)].map(match=>[match[1],new Element()]));
 ids.get('days').value='30';ids.get('category').value='all';ids.get('consent').value='all';ids.get('dashboard').hidden=true;
 const saved=new Map(session?[[key,JSON.stringify({token:'old-session',refresh:'old-refresh'})]]:[]),calls=[],windowEvents={};
 const context={console,URL,URLSearchParams,Intl,Date,Number,JSON,Math,Set,Object,Array,Error,AbortSignal,
  sessionStorage:{getItem(name){return saved.get(name)??null},setItem(name,value){saved.set(name,value)},removeItem(name){saved.delete(name)}},
  document:{getElementById(id){assert(ids.has(id),'Missing HTML element '+id);return ids.get(id)},createElement(tag){return new Element(tag)}},
  window:{addEventListener(name,fn){windowEvents[name]=fn}},
  fetch:async(url,options)=>{calls.push({url,options,body:JSON.parse(options.body)});return fetcher(url,options,calls.length);},
 };
 vm.runInNewContext(source,context,{filename:'player-insights.js'});
 return {ids,calls,saved,windowEvents};
}
async function settle(){for(let i=0;i<5;i++)await new Promise(setImmediate);}
(async()=>{
 let app=boot(()=>{throw Error('No anonymous request allowed')},{session:false});await settle();
 assert.equal(app.calls.length,0);assert(app.ids.get('dashboard').hidden);assert.equal(app.ids.get('signin-link').hidden,false);
 console.log('PASS dashboard requires a saved authenticated session');

 app=boot(()=>response({ok:false,error:'admin_required'},403));await settle();
 assert(app.ids.get('dashboard').hidden);assert.equal(app.ids.get('players-body').children.length,0);assert.match(app.ids.get('access-title').textContent,/没有管理权限/);
 console.log('PASS normal account never renders private player data');

 app=boot(()=>response(payload));await settle();
 assert.equal(app.ids.get('dashboard').hidden,false);assert.equal(app.ids.get('metrics').children.length,8);
 assert.equal(app.ids.get('players-body').children.length,1);assert.match(app.ids.get('players-body').textContent,/<img src=x onerror=bad\(\)>/);
 assert.match(app.ids.get('players-body').textContent,/已明确同意/);assert.equal(app.calls[0].options.cache,'no-store');
 assert.equal(app.calls[0].options.referrerPolicy,'no-referrer');assert.equal(app.ids.get('categories-body').children.length,1);
 app.ids.get('days').value='7';app.ids.get('consent').value='opted_in';app.ids.get('search').value=' alice ';
 app.ids.get('filters').emit('submit');await settle();
 assert.equal(app.calls[1].body.days,7);assert.equal(app.calls[1].body.consent,'opted_in');assert.equal(app.calls[1].body.search,'alice');
 app.ids.get('next-page').emit('click');await settle();assert.equal(app.calls[2].body.offset,50);
 app.ids.get('previous-page').emit('click');await settle();assert.equal(app.calls[3].body.offset,0);
 console.log('PASS metrics, safe email text, filters and pagination render');

 let stage=0;
 app=boot((url,options)=>{
  stage++;
  if(stage===1)return response({ok:false},401);
  if(stage===2){assert.match(url,/grant_type=refresh_token/);assert.equal(JSON.parse(options.body).refresh_token,'old-refresh');return response({access_token:'renewed-session',refresh_token:'renewed-refresh'});}
  assert.equal(options.headers.Authorization,'Bearer renewed-session');return response(payload);
 });await settle();
 assert.equal(stage,3);assert.equal(JSON.parse(app.saved.get(key)).token,'renewed-session');assert.equal(app.ids.get('dashboard').hidden,false);
 console.log('PASS expired session refreshes once without sending login email');

 let revoked=false;
 app=boot(()=>revoked?response({ok:false,error:'admin_required'},403):response(payload));await settle();
 revoked=true;app.windowEvents.pagehide();assert.equal(app.ids.get('players-body').children.length,0);assert(app.ids.get('dashboard').hidden);
 app.windowEvents.pageshow({persisted:true});await settle();
 assert.equal(app.ids.get('players-body').children.length,0);assert.match(app.ids.get('access-title').textContent,/没有管理权限/);
 console.log('PASS cached-page restoration clears private data and rechecks authorization');
 console.log('5 private dashboard behavior tests passed; all fixture emails use example.invalid.');
})().catch(error=>{console.error(error);process.exitCode=1;});
