'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('member-login.js','utf8');
const settle=async()=>{for(let i=0;i<15;i++)await new Promise(setImmediate);};
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
function fixture({policy=true,ageBand=null,optIn=false,restored=false,ageFailure=false}={}){
 const nodes=new Map(),storage=new Map(),calls=[];let ageDelay=null;
 let profile={age_band:ageBand,marketing_opt_in:optIn,preferred_categories:[],preferred_difficulty:'any',preferred_session_minutes:null,
  ...(policy?{age_policy_version:'2026-12-12'}:{})};
 const element=id=>{if(!nodes.has(id)){const classes=new Set();nodes.set(id,{id,value:'',checked:false,disabled:false,hidden:false,dataset:{},textContent:'',innerHTML:'',
  classList:{toggle(name,on){if(on)classes.add(name);else classes.delete(name);},contains:name=>classes.has(name)},focus(){}});}return nodes.get(id);};
 const reply=(data,status=200)=>({ok:status===200,status,json:async()=>structuredClone(data)});
 if(restored)storage.set('viralquiz_auth_tab_session',JSON.stringify({token:'fixture.account-a.jwt',refresh:'fixture-account-a-refresh'}));
 const ctx={document:{documentElement:{},getElementById:element,querySelectorAll:()=>[]},window:{location:{href:'https://playviralquiz.com/member-login.html'}},
  localStorage:{getItem:()=>null,setItem(){}},sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)},
  VQPlayer:{continuation:()=>null,forget(){}},URL,Date,AbortController,setTimeout:()=>1,clearTimeout(){},
  fetch:async(url,options)=>{
   const body=options.body?JSON.parse(options.body):null;calls.push({url,body,authorization:options.headers.Authorization});
   if(url.endsWith('/auth/v1/otp'))return reply({});
   if(url.endsWith('/auth/v1/verify'))return reply({access_token:'fixture.account-a.jwt',refresh_token:'fixture-account-a-refresh',user:{email:'player@example.invalid',email_confirmed_at:'2026-12-12T00:00:00Z'}});
   if(url.endsWith('/auth/v1/user'))return reply({email:'player@example.invalid',email_confirmed_at:'2026-12-12T00:00:00Z'});
   if(url.endsWith('/functions/v1/general-premium-game'))return reply({reason:'entitlement_not_available'},403);
   if(url.endsWith('/functions/v1/player-analytics')){
    if(body.action==='age_update'){
     if(ageDelay)return ageDelay.promise;
     if(ageFailure)return reply({ok:false,error:'service_unavailable'},503);
     profile.age_band=body.age_band;if(body.age_band!=='18_or_over')profile.marketing_opt_in=false;
    }
    if(body.action==='profile_update'&&Object.hasOwn(body,'marketing_opt_in'))profile.marketing_opt_in=body.marketing_opt_in;
    return reply({ok:true,profile});
   }
   throw Error('Unexpected fixture request '+url);
  }
 };
 vm.createContext(ctx);vm.runInContext(source,ctx);
 return {ctx,calls,storage,get:element,profile:()=>structuredClone(profile),delayAge(){ageDelay=deferred();return ageDelay;},reply,
  async submit(id){await element(id).onsubmit({preventDefault(){}});await settle();},
  async login(age){element('email').value='player@example.invalid';element('login-age-band').value=age;await this.submit('request');element('code').value='123456';await this.submit('verify');}};
}
test('blank and under-13 choices do not request or create an email account',async()=>{
 const f=fixture();f.get('email').value='player@example.invalid';
 await f.submit('request');assert.equal(f.calls.length,0);assert.match(f.get('status').textContent,/Choose your age group/);
 f.get('login-age-band').value='under_13';await f.submit('request');assert.equal(f.calls.length,0);assert.match(f.get('status').textContent,/No sign-in email was requested/);
 assert.equal(f.storage.size,0);
});
test('teen declaration is saved only after verified login; forged marketing checkbox stays off',async()=>{
 const f=fixture();await f.login('13_17');
 const actions=f.calls.map(c=>c.body?.action||c.url.split('/').at(-1));
 assert(actions.indexOf('age_update')>actions.indexOf('verify'));
 const age=f.calls.find(c=>c.body?.action==='age_update');assert.deepEqual(age.body,{action:'age_update',age_band:'13_17',age_policy_version:'2026-12-12'});
 assert.equal(f.get('marketing-opt-in').disabled,true);assert.equal(f.get('marketing-opt-in').checked,false);
 f.get('marketing-opt-in').checked=true;await f.submit('preferences');
 assert.equal(f.calls.find(c=>c.body?.action==='profile_update').body.marketing_opt_in,false);
 assert.equal([...f.storage.keys()].some(k=>/age|birth/.test(k)),false);
});
test('adult declaration alone does not subscribe; explicit optional choice is separate',async()=>{
 const f=fixture();await f.login('18_or_over');assert.equal(f.get('marketing-opt-in').disabled,false);
 assert.equal(f.get('marketing-opt-in').checked,false);assert.equal(f.calls.filter(c=>c.body?.action==='profile_update').length,0);
 f.get('marketing-opt-in').checked=true;await f.submit('preferences');
 assert.equal(f.calls.find(c=>c.body?.action==='profile_update').body.marketing_opt_in,true);
});
test('existing account with unknown age restores and can play without enrolling in email offers',async()=>{
 const f=fixture({restored:true});await settle();
 assert.equal(f.get('account').classList.contains('hidden'),false);assert.equal(f.get('continue-play').href,'index.html');
 assert.equal(f.calls.some(c=>c.body?.action==='age_update'),false);assert.equal(f.get('marketing-opt-in').disabled,true);
 await f.submit('preferences');assert.equal(f.calls.find(c=>c.body?.action==='profile_update').body.marketing_opt_in,false);
});
test('legacy backend does not receive unsupported age mutations or silently rewritten consent',async()=>{
 const f=fixture({policy:false,optIn:true});await f.login('18_or_over');
 assert.equal(f.get('marketing-opt-in').disabled,true);assert.equal(f.get('account-age-fields').hidden,true);
 assert.equal(f.calls.some(c=>c.body?.action==='age_update'),false);
 await f.submit('preferences');const payload=f.calls.find(c=>c.body?.action==='profile_update').body;
 assert.equal(Object.hasOwn(payload,'marketing_opt_in'),false);assert.equal(Object.hasOwn(payload,'consent_version'),false);
 assert.match(f.get('preferences-status').textContent,/Email preferences are unavailable/);
});
test('failed age persistence does not permit a marketing write or claim the declaration was saved',async()=>{
 const f=fixture({ageBand:'13_17',restored:true,ageFailure:true});await settle();
 f.get('profile-age-band').value='18_or_over';f.get('profile-age-band').onchange();f.get('marketing-opt-in').checked=true;
 await f.submit('preferences');assert.equal(f.calls.some(c=>c.body?.action==='profile_update'),false);
 assert.match(f.get('preferences-status').textContent,/could not confirm the save/);
 assert.equal(f.get('continue-play').href,'index.html');
});
test('account switch while saving age cannot replay the following consent mutation as another account',async()=>{
 const f=fixture({ageBand:'13_17',restored:true});await settle();const held=f.delayAge();
 f.get('profile-age-band').value='18_or_over';f.get('profile-age-band').onchange();f.get('marketing-opt-in').checked=true;
 const operation=f.get('preferences').onsubmit({preventDefault(){}});await settle();
 vm.runInContext('clear();save({access_token:"fixture.account-b.jwt",refresh_token:"fixture-account-b-refresh"});profileGeneration++;',f.ctx);
 held.resolve(f.reply({ok:true,profile:{...f.profile(),age_band:'18_or_over'}}));await operation;await settle();
 assert.equal(f.calls.filter(c=>c.body?.action==='age_update').length,1);
 assert.equal(f.calls.find(c=>c.body?.action==='age_update').authorization,'Bearer fixture.account-a.jwt');
 assert.equal(f.calls.some(c=>c.body?.action==='profile_update'),false);
});
test('changing an adult choice to teen and back does not automatically recheck marketing',async()=>{
 const f=fixture({ageBand:'18_or_over',optIn:true,restored:true});await settle();assert.equal(f.get('marketing-opt-in').checked,true);
 f.get('profile-age-band').value='13_17';f.get('profile-age-band').onchange();assert.equal(f.get('marketing-opt-in').checked,false);
 await f.submit('preferences');assert.equal(f.profile().marketing_opt_in,false);assert.equal(f.profile().age_band,'13_17');
 f.get('profile-age-band').value='18_or_over';f.get('profile-age-band').onchange();assert.equal(f.get('marketing-opt-in').checked,false);
});
test('age markup has no preselected adult, no birth date, and cannot block an existing password login',()=>{
 const html=fs.readFileSync('member-login.html','utf8');
 assert.match(html,/id="login-age-fields"/);assert.match(html,/id="profile-age-band"/);
 const select=html.match(/<select id="login-age-band"[^>]*>.*?<\/select>/s)[0];
 assert.equal(/required|selected/.test(select),false);assert.equal(/date_of_birth|type="date"/.test(html),false);
 assert.match(html,/id="marketing-opt-in" type="checkbox" disabled/);
});
test('unsaved age choices and reload preserve existing server consent and declaration',async()=>{
 for(const original of [{ageBand:null,optIn:false},{ageBand:'13_17',optIn:false},{ageBand:'18_or_over',optIn:true}]){
  const f=fixture({...original,restored:true});await settle();const before=f.profile();
  for(const band of ['13_17','18_or_over','']){
   f.get('profile-age-band').value=band;f.get('profile-age-band').onchange();
   assert.equal(f.get('marketing-opt-in').checked,false);
   assert.equal(f.get('marketing-opt-in').disabled,band!=='18_or_over');
  }
  await f.get('retry-preferences').onclick();await settle();
  assert.deepEqual(f.profile(),before);assert.equal(f.get('profile-age-band').value,original.ageBand||'');
  assert.equal(f.get('marketing-opt-in').checked,original.optIn);
  assert.equal(f.calls.some(call=>['age_update','profile_update'].includes(call.body?.action)),false);
 }
});
test('a disposable adult-to-teen-to-adult save sequence never opts into marketing or sends email',async()=>{
 const f=fixture({restored:true});await settle();
 for(const band of ['18_or_over','13_17','18_or_over']){
  f.get('profile-age-band').value=band;f.get('profile-age-band').onchange();
  await f.submit('preferences');assert.equal(f.profile().age_band,band);assert.equal(f.profile().marketing_opt_in,false);
 }
 assert.deepEqual(f.calls.filter(call=>call.body?.action==='age_update').map(call=>call.body.age_band),['18_or_over','13_17','18_or_over']);
 assert.equal(f.calls.filter(call=>call.body?.action==='profile_update').length,3);
 assert(f.calls.filter(call=>call.body?.action==='profile_update').every(call=>call.body.marketing_opt_in===false));
 assert.equal(f.calls.some(call=>/\/auth\/v1\/(otp|verify|invite|recover)/.test(call.url)),false);
});
test('all seven locales include every account-age and privacy message',()=>{
 let catalog;vm.runInNewContext(fs.readFileSync('i18n-age.js','utf8'),{VQLocale:{register:(name,value)=>{assert.equal(name,'age');catalog=value;}}});
 const keys=Object.keys(catalog.en).sort();
 const required=['group','choose','under13','teen','adult','purpose','chooseRequired','blocked','unavailable','teenOff','adultOptional','beforeOptIn','surveySaved',
  'privacyUpdated','privacyTitle','privacyBody','privacyMarketing','privacyRetention'];
 for(const key of required)assert.ok(keys.includes(key),'Missing age message: '+key);
 for(const locale of ['en','zh-CN','es','pt-BR','ja','de','fr']){
  assert.deepEqual(Object.keys(catalog[locale]).sort(),keys);
  for(const value of Object.values(catalog[locale])){assert.equal(typeof value,'string');assert.ok(value.trim().length>0);}
 }
});
