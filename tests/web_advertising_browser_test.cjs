/* Actual website assets in Chromium, with every HTTP request intercepted.
 * Account replies, CMP APIs and the ad response are explicitly local fixtures.
 * This verifies DOM, navigation, race and layout behavior. It is not a Google
 * CMP, real-account, ad-serving, site-approval or revenue acceptance test. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),ORIGIN='https://playviralquiz.com';
const API='https://trfnodkchvztuomvvtkm.supabase.co',SESSION='viralquiz_auth_tab_session';
const OUTPUT=path.resolve(process.env.VQ_WEB_ADS_OUTPUT||'/tmp/vq-web-ads-browser');
const original=JSON.parse(fs.readFileSync(path.join(ROOT,'monetization-config.json'),'utf8'));
const checks=[],contexts=new Set();let browser,activePage,checkpoint='launch';
fs.mkdirSync(OUTPUT,{recursive:true});
function save(name,value){fs.writeFileSync(path.join(OUTPUT,name),JSON.stringify(value,null,2)+'\n');}
function deferred(){let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};}
const free=()=>({ok:true,verified:true,isAdFree:false,activeMembership:false,reason:'none',expiresAt:null,environment:'production',checkedAt:new Date().toISOString()});
const fixtureIdentity=key=>({id:'offline-web-ads-'+key,email:key+'@example.invalid',email_confirmed_at:'2026-12-01T00:00:00Z'});

// Replace the Google tag only at the intercepted network boundary. The real
// website controller still owns its queue, DOM, checks and event listeners.
function localGoogleBoundary(options){return '('+function(options){
 const trace=window.__offlineWebAds={pushes:[],revocations:0,revocationDecisions:[],automaticDecisions:[]};
 let tc=options.consent==='reject'?{
  gdprApplies:true,cmpStatus:'loaded',eventStatus:'useractioncomplete',isServiceSpecific:true,tcString:'OFFLINE-REJECT-FIXTURE',
  purpose:{consents:{},legitimateInterests:{}},vendor:{consents:{755:false},legitimateInterests:{755:false},disclosedVendors:{755:true}},publisher:{restrictions:{}}
 }:{
  gdprApplies:true,cmpStatus:'loaded',eventStatus:'tcloaded',isServiceSpecific:true,tcString:'OFFLINE-CONSENT-FIXTURE',
  purpose:{consents:Object.fromEntries([1,2,3,4,7,9,10].map(p=>[p,true])),legitimateInterests:Object.fromEntries([2,7,9,10].map(p=>[p,true]))},
  vendor:{consents:{755:true},legitimateInterests:{755:true},disclosedVendors:{755:true}},publisher:{restrictions:{}}
 };
 const tcListeners=[],gppListeners=[],fc=window.googlefc,initial=fc.callbackQueue.slice(),ready=new Set();
 const ping={cmpStatus:'loaded',signalStatus:'ready',cmpDisplayStatus:'hidden',applicableSections:[2]};
 let pending=[],count=0;
 window.__tcfapi=(command,version,callback)=>{
  if(command!=='addEventListener'||version!==2)throw Error('Unexpected TCF call');
  tcListeners.push(callback);callback(tc,true);
 };
 window.__gpp=(command,callback)=>{
  if(command!=='addEventListener')throw Error('Unexpected GPP call');
  gppListeners.push(callback);callback({eventName:'listenerRegistered',listenerId:gppListeners.length,data:true,pingData:ping},true);
 };
 fc.usstatesoptout={InitialUsStatesOptOutStatusEnum:{UNKNOWN:0,DOES_NOT_APPLY:1,NOT_OPTED_OUT:2,OPTED_OUT:3},getInitialUsStatesOptOutStatus:()=>1};
 fc.callbackQueue={push(entry){count++;for(const [key,callback] of Object.entries(entry)){if(ready.has(key))callback();else pending.push({key,callback});}return count;}};
 const fire=key=>{ready.add(key);const entries=pending;pending=[];for(const entry of entries){if(entry.key===key)entry.callback();else pending.push(entry);}};
 for(const entry of initial)fc.callbackQueue.push(entry);
 trace.changeTCF=value=>{tc={...tc,...value};for(const callback of tcListeners)callback(tc,true);};
 trace.fill=status=>{
  const ins=document.querySelector('ins.adsbygoogle');if(!ins)return;
  if(status==='filled'){
   ins.style.height='250px';const sample=document.createElement('div');sample.textContent='OFFLINE AD RESPONSE — TEST FIXTURE';
   sample.style.cssText='box-sizing:border-box;width:100%;height:250px;border:2px dashed #93b4d1;display:grid;place-items:center;padding:16px;background:#182238;color:#d6e8ff;font:14px system-ui;white-space:normal;text-align:center';
   ins.append(sample);
  }
  ins.setAttribute('data-ad-status',status);
 };
 fc.showRevocationMessage=()=>{
  trace.revocations++;trace.changeTCF({eventStatus:'cmpuishown'});
  fc.controlledMessagingFunction({proceed:allow=>{
   trace.revocationDecisions.push(allow);
   if(allow){const dialog=document.createElement('div');dialog.setAttribute('role','dialog');dialog.dataset.offlineConsent='true';dialog.textContent='OFFLINE PRIVACY DIALOG — TEST FIXTURE';document.body.append(dialog);}
  }});
 };
 window.adsbygoogle.push=()=>{
  const ins=document.querySelector('ins.adsbygoogle'),box=ins?.parentElement,caption=box?.querySelector('.vq-web-ad-caption');
  const style=box?getComputedStyle(box):null;
  trace.pushes.push({pause:window.adsbygoogle.pauseAdRequests,npa:window.adsbygoogle.requestNonPersonalizedAds,
   topGap:parseFloat(style?.marginTop||'0'),bottomGap:parseFloat(style?.marginBottom||'0'),
   labelVisible:!!caption&&getComputedStyle(caption).display!=='none',slot:ins?.getAttribute('data-ad-slot')});
  if(options.fill!=='pending')queueMicrotask(()=>trace.fill(options.fill||'filled'));
  return trace.pushes.length;
 };
 fc.controlledMessagingFunction({proceed:allow=>trace.automaticDecisions.push(allow)});
 fire('CONSENT_API_READY');fire('INITIAL_US_STATES_OPT_OUT_DATA_READY');
 }.toString()+')('+JSON.stringify(options)+');';}

async function fixture(options={}){
 const width=options.width||390,context=await browser.newContext({locale:options.locale||'en-AU',viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 contexts.add(context);const log={account:[],entitlements:[],googleTags:[],blocked:[],unexpected:[],errors:[]};
 const gate=options.delayRead?deferred():null;
 await context.addInitScript(({session,key})=>{
  if(key)sessionStorage.setItem(session,JSON.stringify({token:'OFFLINE-ACCESS-'+key,refresh:'OFFLINE-REFRESH-'+key}));
 },{session:SESSION,key:options.anonymous?null:'a'});
 const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.mp4':'video/mp4','.webmanifest':'application/manifest+json'};
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),method=request.method(),destination=url.origin+url.pathname;
  if(url.origin===API&&url.pathname==='/auth/v1/user'&&method==='GET'){
   const authorization=request.headers().authorization,key=authorization==='Bearer OFFLINE-ACCESS-a'?'a':authorization==='Bearer OFFLINE-ACCESS-b'?'b':null;
   log.account.push({identity:key,method,path:url.pathname});
   return route.fulfill({status:key?200:401,contentType:'application/json',body:JSON.stringify(key?fixtureIdentity(key):{error:'offline_fixture_only'})});
  }
  if(url.origin===API&&url.pathname==='/functions/v1/google-play-billing'&&method==='POST'){
   const body=request.postDataJSON(),index=log.entitlements.length+1;
   assert.deepEqual(body,{action:'ad_entitlement'});log.entitlements.push({index,method,path:url.pathname});
   if(gate&&index===options.delayRead)await gate.promise;
   if(options.entitlement==='offline')return route.abort();
   const value={...free(),...(typeof options.entitlement==='object'?options.entitlement:{})};
   try{return await route.fulfill({status:200,contentType:'application/json',headers:{'Cache-Control':'no-store'},body:JSON.stringify(value)});}catch(error){if(!/closed|handled|Invalid InterceptionId/i.test(String(error)))throw error;return;}
  }
  if(url.origin==='https://pagead2.googlesyndication.com'&&url.pathname==='/pagead/js/adsbygoogle.js'){
   log.googleTags.push({method,destination});
   assert.equal(url.searchParams.get('client'),'ca-pub-5562307363801558');
   return route.fulfill({status:200,contentType:'text/javascript',body:localGoogleBoundary(options)});
  }
  if(url.origin!==ORIGIN){log.blocked.push({method,destination});return route.abort();}
  if(!['GET','HEAD'].includes(method)){log.unexpected.push({method,destination});return route.abort();}
  if(url.pathname==='/monetization-config.json'){
   const config=structuredClone(original);
   if(options.enabled!==false)Object.assign(config.adsense,{enabled:true,site_approved:true,cmp_ready:true});
   return route.fulfill({status:200,contentType:'application/json',headers:{'Cache-Control':'no-store'},body:JSON.stringify(config)});
  }
  let file;try{file=path.resolve(ROOT,decodeURIComponent(url.pathname)==='/'?'index.html':decodeURIComponent(url.pathname).slice(1));}catch{return route.abort();}
  const relative=path.relative(ROOT,file);
  if(!file.startsWith(ROOT+path.sep)||relative.split(path.sep).some(part=>part.startsWith('.'))||!mime[path.extname(file)]||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
  return route.fulfill({status:200,contentType:mime[path.extname(file)],headers:{'Cache-Control':'no-store'},body:method==='HEAD'?Buffer.alloc(0):fs.readFileSync(file)});
 });
 const page=await context.newPage();activePage=page;page.on('pageerror',error=>log.errors.push(error.message));
 if(options.clock)await page.clock.install({time:new Date()});
 await page.goto(ORIGIN+(options.path||'/?lang=en'),{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.VQLocale&&document.documentElement.dataset.localeReady==='true');
 return {page,log,gate,context,async close(){assert.deepEqual(log.errors,[],checkpoint+' page errors');assert.deepEqual(log.unexpected,[]);await context.close();contexts.delete(context);}};
}
async function noAds(name,entitlement){
 checkpoint=name;const f=await fixture({entitlement});
 await f.page.waitForFunction(()=>window.VQWebAdvertising?.getState().stopped===true);
 assert.equal(f.log.entitlements.length,1);assert.equal(f.log.googleTags.length,0);
 assert.equal(await f.page.locator('.vq-web-ad').count(),0);
 await f.page.locator('button[data-game-key="memory"]').click();
 await f.page.waitForFunction(()=>mode==='extra');
  await f.page.locator('#app button[onclick="extraStart()"]').click();
  await f.page.waitForFunction(()=>mode==='extra'&&['show','input'].includes(phase));
  checks.push({scenario:name,google_tag_requests:0,ad_pushes:0,free_game_started:true});await f.close();
}
async function waitPush(f){await f.page.waitForFunction(()=>window.__offlineWebAds?.pushes.length===1);}
async function checkPrivacyPage(){
 const catalog={},sandbox={VQLocale:{register:(namespace,data)=>{catalog[namespace]=data;}}};sandbox.window=sandbox;
 for(const file of ['i18n-new-locales.js','question-feedback-copy.js','web-ads-privacy.js'])
  vm.runInNewContext(fs.readFileSync(path.join(ROOT,file),'utf8'),sandbox);
 const privacy=sandbox.VQNewLocales.extend('webAdsPrivacy',catalog.webAdsPrivacy);
 assert.equal(Object.keys(privacy).length,10);
 for(const [locale,copy] of Object.entries(privacy)){
  checkpoint='privacy page '+locale;const f=await fixture({anonymous:true,enabled:false,width:320,path:'/privacy.html?lang='+locale+'#web-advertising'});
  assert.equal(await f.page.locator('html').getAttribute('lang'),locale);
  const seen=await f.page.locator('[data-i18n^="webAdsPrivacy."]').evaluateAll(nodes=>Object.fromEntries(nodes.map(node=>[node.getAttribute('data-i18n').split('.')[1],node.textContent])));
  // The overall policy revision belongs to the most recently changed
  // disclosure. The ad section itself still uses the existing ad copy.
  const {updated,...section}=copy;
  assert.deepEqual(seen,section);
  const revised=catalog.questionFeedback[locale].privacyUpdated;
  assert.match(revised,/17/);
  assert.equal(await f.page.locator('[data-i18n="questionFeedback.privacyUpdated"]').textContent(),revised);
  assert(!await f.page.getByText(updated,{exact:true}).count(),locale+' shows a stale privacy date');
  assert.equal(await f.page.locator('#web-advertising').count(),1);
  const geometry=await f.page.locator('#web-advertising').evaluate(node=>({right:node.getBoundingClientRect().right,scroll:node.scrollWidth,width:node.clientWidth}));
  assert(geometry.right<=320.5&&geometry.scroll<=geometry.width+1,locale+' privacy section overflows: '+JSON.stringify(geometry));
  assert.equal(f.log.googleTags.length,0);assert.equal(f.log.entitlements.length,0);
  if(['en','zh-CN'].includes(locale))await f.page.locator('#web-advertising').screenshot({path:path.join(OUTPUT,'privacy-'+locale+'-320.png')});
  checks.push({scenario:'privacy_translation_and_layout',locale,width:320,google_tag_requests:0,ad_pushes:0});await f.close();
 }
}

(async()=>{
 for(const flag of ['enabled','site_approved','cmp_ready'])assert.equal(original.adsense[flag],false);
 browser=await chromium.launch({headless:true,...(process.env.VQ_BROWSER_EXECUTABLE?{executablePath:process.env.VQ_BROWSER_EXECUTABLE}:{}),args:['--no-sandbox']});
 checkpoint='shipped disabled configuration';let f=await fixture({enabled:false,anonymous:true});
 assert.equal(await f.page.locator('script[src*="web-advertising.js"]').count(),0);
 assert.equal(f.log.googleTags.length,0);assert.equal(f.log.entitlements.length,0);
 checks.push({scenario:checkpoint,controller_loads:0,google_tag_requests:0,ad_pushes:0});await f.close();

 for(const [name,entitlement] of [
  ['expired monthly purchase retains permanent ad removal',{isAdFree:true,reason:'permanent_monthly'}],
  ['expired annual purchase retains permanent ad removal',{isAdFree:true,reason:'permanent_annual'}],
  ['valid three day pass',{isAdFree:true,activeMembership:true,reason:'three_day',expiresAt:new Date(Date.now()+60000).toISOString()}],
  ['active membership',{activeMembership:true}],['unknown entitlement',{verified:false}],
  ['stale entitlement',{checkedAt:new Date(Date.now()-301000).toISOString()}],['test entitlement',{environment:'test'}],['offline authority','offline']
 ])await noAds(name,entitlement);

 for(const width of [320,768,1440]){
  checkpoint='eligible free account layout '+width;f=await fixture({width});await waitPush(f);
  await f.page.waitForSelector('.vq-web-ad.is-filled');
  const state=await f.page.evaluate(()=>({pushes:window.__offlineWebAds.pushes,rect:(()=>{const el=document.querySelector('.vq-web-ad'),r=el.getBoundingClientRect();return {left:r.left,right:r.right,scroll:el.scrollWidth,width:el.clientWidth};})()}));
  assert.deepEqual(state.pushes,[{pause:0,npa:1,topGap:160,bottomGap:160,labelVisible:true,slot:'3140285063'}]);
  assert(state.rect.left>=0&&state.rect.right<=width+1&&state.rect.scroll<=state.rect.width+1,'responsive ad must fit: '+JSON.stringify(state));
  assert.equal(f.log.entitlements.length,2);assert.equal(f.log.googleTags.length,1);
  await f.page.evaluate(()=>moneyAdMount());assert.equal(await f.page.evaluate(()=>window.__offlineWebAds.pushes.length),1);
  if(width===320)await f.page.locator('.vq-web-ad').screenshot({path:path.join(OUTPUT,'offline-ad-layout-320.png')});
  checks.push({scenario:'eligible_free_account_one_request',width,server_fixture_reads:2,google_tag_requests_intercepted:1,ad_pushes_to_fixture:1,spacing_before_push:160});await f.close();
 }

 checkpoint='real click enters a game and suppresses late CMP';f=await fixture();await waitPush(f);
 await f.page.locator('button[data-game-key="memory"]').click();await f.page.waitForFunction(()=>mode==='extra');
 await f.page.locator('#app button[onclick="extraStart()"]').click();
 await f.page.waitForFunction(()=>mode==='extra'&&['show','input'].includes(phase));
 assert.equal(await f.page.locator('.vq-web-ad').count(),0);assert.equal(await f.page.locator('.vq-ad-privacy').count(),0);
 const late=await f.page.evaluate(()=>{let allowed=null;googlefc.controlledMessagingFunction({proceed:value=>{allowed=value;}});return {allowed,paused:adsbygoogle.pauseAdRequests};});
 assert.deepEqual(late,{allowed:false,paused:1});
 await f.page.locator('#app button[onclick="home()"]').click();await f.page.waitForSelector('#hero-title');
 assert.equal(await f.page.locator('.vq-ad-privacy').count(),1);assert.equal(await f.page.locator('.vq-web-ad').count(),0);
 assert.equal(await f.page.evaluate(()=>window.__offlineWebAds.pushes.length),1);
 checks.push({scenario:checkpoint,free_game_started:true,late_cmp_permitted:false,ad_does_not_restart:true});await f.close();

 checkpoint='declining consent leaves games usable';f=await fixture({consent:'reject'});
 await f.page.waitForFunction(()=>window.__offlineWebAds&&window.VQWebAdvertising?.getState().tagLoaded);
 assert.equal(await f.page.evaluate(()=>window.__offlineWebAds.pushes.length),0);
 assert.equal(await f.page.evaluate(()=>adsbygoogle.pauseAdRequests),1);
 await f.page.locator('button[data-game-key="memory"]').click();await f.page.waitForFunction(()=>mode==='extra');
 await f.page.locator('#app button[onclick="extraStart()"]').click();
 await f.page.waitForFunction(()=>mode==='extra'&&['show','input'].includes(phase));
 checks.push({scenario:checkpoint,ad_pushes_to_fixture:0,free_game_started:true});await f.close();

 for(const status of ['unfilled','unfill-optimized']){
  checkpoint='collapse '+status;f=await fixture({fill:'pending'});await waitPush(f);
  await f.page.evaluate(status=>window.__offlineWebAds.fill(status),status);
  await f.page.waitForFunction(()=>document.querySelector('.vq-web-ad')===null);
  assert.equal(await f.page.evaluate(()=>adsbygoogle.pauseAdRequests),1);
  checks.push({scenario:checkpoint,remaining_ad_boxes:0,ad_does_not_restart:true});await f.close();
 }
 checkpoint='slow ad response collapses after deadline';f=await fixture({clock:true,fill:'pending'});await waitPush(f);
 await f.page.clock.fastForward(20001);await f.page.waitForFunction(()=>document.querySelector('.vq-web-ad')===null);
 checks.push({scenario:checkpoint,remaining_ad_boxes:0});await f.close();

 for(const mutation of ['expiry','signout','switch_account','gpc','tab_return']){
  checkpoint='privacy choice after '+mutation;f=await fixture({clock:mutation==='expiry'});await waitPush(f);
  if(mutation==='expiry')await f.page.clock.fastForward(300001);
  else if(mutation==='tab_return')await f.page.evaluate(()=>{
   Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});
   document.dispatchEvent(new Event('visibilitychange'));
   delete document.visibilityState;
   document.dispatchEvent(new Event('visibilitychange'));
  });
  else await f.page.evaluate(({mutation,session})=>{
   if(mutation==='signout')sessionStorage.removeItem(session);
   if(mutation==='switch_account')sessionStorage.setItem(session,JSON.stringify({token:'OFFLINE-ACCESS-b',refresh:'OFFLINE-REFRESH-b'}));
   if(mutation==='gpc')Object.defineProperty(navigator,'globalPrivacyControl',{value:true,configurable:true});
   else VQPlayer.forget();
  },{mutation,session:SESSION});
  await f.page.waitForFunction(()=>VQWebAdvertising.getState().stopped);
  assert.equal(await f.page.locator('.vq-web-ad').count(),0);
  const before=f.log.entitlements.length;await f.page.locator('.vq-ad-privacy').click();
  await f.page.waitForFunction(()=>window.__offlineWebAds.revocations===1);
  assert.deepEqual(await f.page.evaluate(()=>window.__offlineWebAds.revocationDecisions),[true]);
  assert.equal(f.log.entitlements.length,before);assert.equal(await f.page.evaluate(()=>adsbygoogle.pauseAdRequests),1);
  assert.equal(await f.page.evaluate(()=>window.__offlineWebAds.pushes.length),1);
  checks.push({scenario:checkpoint,withdrawal_available:true,new_entitlement_reads:0,new_ad_requests:0});await f.close();
 }

 for(const delayRead of [1,2]){
  checkpoint='account switch during authority read '+delayRead;f=await fixture({delayRead});
  await f.page.waitForFunction(({read})=>window.VQWebAdvertising?.getState().started&&(read===1||window.__offlineWebAds),{read:delayRead});
  const deadline=Date.now()+10000;
  while(f.log.entitlements.length<delayRead&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(f.log.entitlements.length,delayRead,'expected delayed authority request');
  await f.page.evaluate(session=>{sessionStorage.setItem(session,JSON.stringify({token:'OFFLINE-ACCESS-b',refresh:'OFFLINE-REFRESH-b'}));VQPlayer.forget();},SESSION);
  f.gate.resolve();await f.page.waitForFunction(()=>VQWebAdvertising.getState().stopped);
  assert.equal(await f.page.locator('.vq-web-ad').count(),0);
  assert.equal(await f.page.evaluate(()=>window.__offlineWebAds?.pushes.length||0),0);
  assert.equal(f.log.googleTags.length,delayRead===1?0:1);
  checks.push({scenario:checkpoint,late_ad_pushes:0,google_tag_requests_intercepted:delayRead===1?0:1});await f.close();
 }
 await checkPrivacyPage();
 const report={status:'PASS',source_sha:process.env.SOURCE_SHA||null,
  source_sha256:Object.fromEntries(['web-advertising.js','monetization.js','monetization-config.json','privacy.html','web-ads-privacy.js','question-feedback-copy.js','i18n-new-locales.js','tests/web_advertising_browser_test.cjs'].map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT,file))).digest('hex')])),
  scope:'Actual repository homepage, account client, ad controller and privacy page in Chromium. Every network request is intercepted; identity/entitlement/CMP/ad replies are local fixtures. No live consent, membership, serving or approval result is claimed.',checks,
  external_requests_sent:0,live_google_ad_requests:0,live_account_requests:0,live_consent_acceptance_verified:false,production_advertising_enabled:false};
 save('result.json',report);console.log(JSON.stringify(report));
})().catch(async error=>{
 save('result.json',{status:'FAIL',checkpoint,error:String(error),checks,external_requests_sent:0});
 if(activePage&&!activePage.isClosed()){try{await activePage.screenshot({path:path.join(OUTPUT,'failure.png'),fullPage:true,timeout:10000});}catch{}}
 console.error(error);process.exitCode=1;
}).finally(async()=>{
 for(const context of contexts)await context.close();if(browser)await browser.close();
});
