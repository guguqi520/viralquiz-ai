'use strict';
// Actual Android-packaged clients with synthetic Auth, billing and age fixtures.
// No Play SDK, account, network, purchase, entitlement or database is exercised.
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os');
const path=require('node:path'),vm=require('node:vm'),{spawnSync}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..');
const SESSION=Object.freeze({token:'synthetic.management.jwt',refresh:'synthetic-management-refresh'});
const PROFILE=Object.freeze({age_band:null,age_policy_version:'2026-12-12',marketing_opt_in:false,
 preferred_categories:[],preferred_difficulty:'any',preferred_session_minutes:null});
const RECEIPT=Object.freeze({productId:'general_pass_3d_google',purchaseToken:'synthetic-receipt-not-a-real-token',quantity:1,state:'purchased'});
const response=(status,data)=>({ok:status>=200&&status<300,status,json:async()=>structuredClone(data)});
const settle=async()=>{for(let i=0;i<12;i++)await new Promise(setImmediate);};
let temporary,bundle;

before(()=>{
 temporary=fs.mkdtempSync(path.join(os.tmpdir(),'vq-age-management-'));
 const destination=path.join(temporary,'android-assets');
 const result=spawnSync('python3',['-c',
  'from pathlib import Path\nimport sys\nfrom mobile.prepare_app import prepare\nprepare(Path(sys.argv[1]))',destination],
  {cwd:ROOT,encoding:'utf8',timeout:30000});
 assert.equal(result.error,undefined,'The real Android asset preparation must run');
 assert.equal(result.status,0,result.stdout+'\n'+result.stderr);
 bundle=new Map(['member-login.html','member-login.js','player-client.js','native-billing.js',
  'native-runtime.js','native-member-state.js','native-login.js'].map(name=>[name,fs.readFileSync(path.join(destination,name),'utf8')]));
 const html=bundle.get('member-login.html');
 assert(html.includes('native-age-signals.js'),'The account package must include its age controller');
 assert(html.indexOf('native-age-signals.js')<html.indexOf('member-login.js'),'The age controller must precede the synchronous account client');
});
after(()=>{if(temporary)fs.rmSync(temporary,{recursive:true,force:true});});

function fixture({context=()=>response(200,{ok:true,active:true}),restored=true}={}){
 const nodes=new Map(),storage=new Map(),events=new Map(),documentEvents=new Map(),observers=[];
 const requests=[],signals=[],nativeCalls=[],ageCalls=[];
 let stored=restored?{...SESSION}:null,sequence=0,receiptList=[];
 const timers=new Map();
 const add=(map,type,handler)=>{if(!map.has(type))map.set(type,[]);map.get(type).push(handler);};
 class Element{
  constructor(tag='div'){
   this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.value='';this.textContent='';
   this.hidden=false;this.checked=false;this.disabled=false;this.listeners=new Map();
   const classes=new Set();
   const change=()=>{for(const item of observers)if(item.target===this)queueMicrotask(item.callback);};
   this.classList={contains:name=>classes.has(name),
    toggle(name,on){const next=on===undefined?!classes.has(name):!!on,prior=classes.has(name);if(next)classes.add(name);else classes.delete(name);if(next!==prior)change();return next;},
    add(...values){for(const value of values)this.toggle(value,true);},remove(...values){for(const value of values)this.toggle(value,false);}};
  }
  set id(value){this._id=value;nodes.set(value,this);}get id(){return this._id;}
  append(...values){this.children.push(...values);}prepend(...values){this.children.unshift(...values);}
  replaceChildren(...values){this.children=[...values];}remove(){}
  setAttribute(key,value){this[key]=String(value);}removeAttribute(key){delete this[key];}
  addEventListener(type,handler){add(this.listeners,type,handler);}
  querySelectorAll(){return [];}querySelector(){return null;}
  setCustomValidity(value){this.validityMessage=value;}reportValidity(){return true;}focus(){}
 }
 for(const match of bundle.get('member-login.html').matchAll(/<([a-z][a-z0-9-]*)\b([^>]*\bid="([^"]+)"[^>]*)>/gi)){
  const node=new Element(match[1]);node.id=match[3];
  const classes=match[2].match(/\bclass="([^"]*)"/);
  for(const value of classes?.[1].split(/\s+/)||[])if(value)node.classList.add(value);
 }
 const body=new Element('body'),intro=new Element('p');
 const document={body,documentElement:{lang:'en'},readyState:'complete',visibilityState:'visible',
  getElementById:id=>nodes.get(id)||null,createElement:tag=>new Element(tag),
  querySelectorAll:()=>[],querySelector:selector=>selector==='.account-intro'?intro:null,
  addEventListener:(type,handler)=>add(documentEvents,type,handler)};
 const billingPlugin={
  addListener(){return {remove(){}};},
  async restore(){nativeCalls.push('restore');return {purchases:receiptList.map(value=>({...value})),purchaseFlowFinished:true};},
  async readiness(){nativeCalls.push('readiness');throw Error('Account management must not prepare a new purchase');},
  async queryProducts(){nativeCalls.push('queryProducts');throw Error('Account management must not load new purchase offers');},
  async purchase(){nativeCalls.push('purchase');throw Error('No purchase may be launched by this fixture');},
 };
 const box={document,URL,URLSearchParams,Date,AbortController,Promise,
  location:{href:'https://localhost/member-login.html?access=manage',origin:'https://localhost',pathname:'/member-login.html',assign(){throw Error('No navigation expected');}},
  navigator:{onLine:true},
  sessionStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)},
  localStorage:{getItem:()=>null,setItem(){throw Error('No durable age or membership state is permitted');}},
  CustomEvent:class{constructor(type,options={}){this.type=type;this.detail=options.detail;}},
  MutationObserver:class{constructor(callback){this.callback=callback;}observe(target){observers.push({target,callback:this.callback});}},
  addEventListener:(type,handler)=>add(events,type,handler),
  removeEventListener(type,handler){const values=events.get(type)||[];events.set(type,values.filter(value=>value!==handler));},
  dispatchEvent(event){signals.push(event);for(const handler of events.get(event.type)||[])handler(event);},
  setTimeout:(fn,ms)=>{const id=++sequence;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id),
  setInterval:()=>++sequence,clearInterval(){},
  Capacitor:{isNativePlatform:()=>true,getPlatform:()=> 'android',registerPlugin:name=>{
   assert.equal(name,'ViralQuizBilling','Management must not request the real Age Signals plugin');return billingPlugin;
  }},
  VQLocale:{get:()=> 'en',t:en=>en,apply(){},withLocale:value=>value,message:key=>key},
  VQNativeMessages:{en:{}},
  VQNativeSession:{ready:Promise.resolve(),identityScope:'synthetic-management-scope',presentationRevision:'synthetic-management-revision',
   read:()=>stored?{...stored}:null,async save(value){stored={...value};},async clear(){stored=null;},
   async clearIf(){stored=null;return true;},async refresh(){throw Error('No session renewal is expected');}},
  // Deliberately restricted. These are synthetic decisions, never live SDK results.
  VQNativeAge:{enabled:true,allowed:()=>false,managementOnly:()=>true,message:key=>'synthetic-age:'+key,
   state:()=>({allowed:false,required:true,reason:'approvalPending',started:true}),
   async accountSignIn(){ageCalls.push('management-sign-in');return true;},
   require(){ageCalls.push('play');return false;},
   async guard(){ageCalls.push('guard');throw Object.assign(Error('native_age_required'),{nativeAge:true});},
   assertCurrent(){throw Error('Management must not acquire an age authorization');},show(){}},
  fetch:async(url,options={})=>{
   const body=options.body?JSON.parse(options.body):null;requests.push({url,body,authorization:options.headers?.Authorization});
   if(url.endsWith('/auth/v1/user'))return response(200,{id:'synthetic-management-user',email:'management@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z'});
   if(url.endsWith('/auth/v1/otp'))return response(200,{});
   if(url.endsWith('/auth/v1/verify'))return response(200,{access_token:SESSION.token,refresh_token:SESSION.refresh,
    user:{email:'management@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z'}});
   if(url.endsWith('/functions/v1/google-play-billing')){
    if(body?.action==='context')return context();
    if(body?.action==='verify'){assert.equal(body.purchaseToken,RECEIPT.purchaseToken);return response(200,{ok:true,status:'verified'});}
   }
   if(url.endsWith('/functions/v1/player-analytics')&&body?.action==='profile_get')return response(200,{ok:true,profile:PROFILE});
   throw Error('Unexpected synthetic management request: '+url+' '+body?.action);
  },
 };
 box.window=box;
 vm.createContext(box);
 for(const name of ['player-client.js','native-billing.js','member-login.js','native-runtime.js','native-member-state.js','native-login.js'])
  vm.runInContext(bundle.get(name),box,{filename:'prepared/'+name,timeout:2000});
 const get=id=>{const value=nodes.get(id);assert(value,'Missing packaged node '+id);return value;};
 function assertManagementOnly(){
  assert.equal(requests.some(value=>value.url.endsWith('/functions/v1/general-premium-game')),false,'Management must not request premium questions');
  assert.equal(requests.some(value=>['event_batch','age_update','profile_update'].includes(value.body?.action)),false,'Management cannot emit gameplay statistics or alter preferences');
  assert.equal(ageCalls.some(value=>value!=='management-sign-in'),false,'Restore and membership reads cannot acquire play authorization');
  assert.equal(nativeCalls.some(value=>value!=='restore'),false);
  assert.deepEqual(stored,SESSION);
 }
 return {box,get,requests,signals,nativeCalls,ageCalls,assertManagementOnly,
  setReceipts:values=>{receiptList=values;},
  status:()=>box.VQNativeMemberState.read().status,
  async refreshLegacy(){await vm.runInContext('refreshMembership()',box);},
  async restore(){await get('refresh-membership').onclick();await settle();},
  async submit(id){await get(id).onsubmit({preventDefault(){}});await settle();}};
}

test('packaged restricted account restoration reads metadata without acquiring age or game content',async()=>{
 const f=fixture();await settle();
 assert.equal(f.get('account').classList.contains('hidden'),false);
 assert.equal(f.get('membership-status').textContent,'Active');
 assert.equal(f.status(),'active');
 assert(f.requests.filter(value=>value.body?.action==='context').length>=2,'Both account and shared presentation must read context');
 assert.equal(f.ageCalls.length,0,'Default account restoration does not query age');
 f.assertManagementOnly();
});

test('packaged Restore reconciles an existing receipt while restricted and requires a fresh context result',async()=>{
 let unavailable=false;
 const f=fixture({context:()=>unavailable?response(503,{ok:true,active:true}):response(200,{ok:true,active:true})});
 await settle();assert.equal(f.status(),'active');
 const prior=f.requests.length,restores=f.nativeCalls.length;
 f.setReceipts([RECEIPT]);unavailable=true;await f.restore();await f.refreshLegacy();
 assert.equal(f.nativeCalls.length,restores+1,'The explicit Restore reaches the native ownership query');
 const recent=f.requests.slice(prior);
 assert.equal(recent.filter(value=>value.body?.action==='verify').length,1,'Existing receipt is verified exactly once');
 assert(recent.some(value=>value.body?.action==='context'),'Restore must recheck server membership');
 assert.equal(f.status(),'unavailable','Neither a receipt event nor a failed context may report active or free');
 assert.equal(f.get('membership-status').textContent,'nativeShell.memberUnavailable');
 assert.equal(f.get('refresh-membership').disabled,false);
 f.assertManagementOnly();
});

test('packaged metadata requires an explicit successful boolean active; errors never become free',async()=>{
 const cases=[
  [200,{ok:true,active:false},'free','Not active'],
  [200,{ok:true},'unavailable','nativeShell.memberUnavailable'],
  [200,{ok:true,active:'false'},'unavailable','nativeShell.memberUnavailable'],
  [403,{ok:false,reason:'entitlement_not_available'},'unavailable','nativeShell.memberUnavailable'],
  [503,{ok:false},'unavailable','nativeShell.memberUnavailable'],
  [null,null,'unavailable','nativeShell.memberUnavailable'],
 ];
 for(const [status,body,expected,copy] of cases){
  const f=fixture({context:()=>{if(status===null)throw TypeError('synthetic_transport_failure');return response(status,body);}});await settle();
  assert.equal(f.status(),expected,JSON.stringify({status,body}));
  assert.equal(f.get('membership-status').textContent,copy);
  f.assertManagementOnly();
 }
});

test('packaged management OTP signs into an existing account without a new account or age write',async()=>{
 const f=fixture({restored:false});await settle();
 f.get('email').value='management@example.invalid';f.get('login-age-band').value='';
 await f.submit('request');
 const requested=f.requests.find(value=>value.url.endsWith('/auth/v1/otp'));
 assert.deepEqual(requested?.body,{email:'management@example.invalid',create_user:false});
 f.get('code').value='123456';await f.submit('verify');
 assert.equal(f.get('account').classList.contains('hidden'),false);
 assert.equal(f.get('login-age-fields').hidden,true);
 f.assertManagementOnly();
});
