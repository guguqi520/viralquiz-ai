'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const service=import('../supabase/functions/google-play-billing/service.ts');
const initialTime=Date.parse('2026-12-11T14:00:00.000Z');
const email='reconcile@fixture-project.iam.gserviceaccount.com';
const subject='234567890123456789012';
const pushEmail='push@fixture-project.iam.gserviceaccount.com';
const pushSubject='123456789012345678901';
const audience='https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/google-play-billing/reconcile';
const serverKey='sb_secret_fixture_reconcile_only';
const catalog={monthly:{productId:'general_premium_monthly_google',basePlanId:'monthly'},annual:{productId:'general_premium_annual_google',basePlanId:'annual'},three_day:{productId:'general_pass_3d_google',purchaseOptionId:'three-day'}};
const baseEnv={
 SUPABASE_SECRET_KEYS:JSON.stringify({default:serverKey}),
 GOOGLE_PLAY_SERVICE_ACCOUNT_JSON:JSON.stringify({type:'service_account',client_email:'billing@fixture-project.iam.gserviceaccount.com',private_key:'-----BEGIN PRIVATE KEY-----\nfixture-not-real\n-----END PRIVATE KEY-----'}),
 GOOGLE_PLAY_ACCOUNT_BINDING_SECRET:'12'.repeat(32),
 GOOGLE_PLAY_TOKEN_KEYRING_JSON:JSON.stringify({active:'fixture',keys:{fixture:'34'.repeat(32)}}),
 GOOGLE_PLAY_BILLING_ENABLED:'false',GOOGLE_PLAY_TEST_MODE:'false',
 GOOGLE_PLAY_RECONCILIATION_ENABLED:'true',
 GOOGLE_PLAY_RECONCILIATION_OIDC_ENABLED:'true',
 GOOGLE_PLAY_RECONCILIATION_SERVICE_ACCOUNT_EMAIL:email,
 GOOGLE_PLAY_RECONCILIATION_SERVICE_ACCOUNT_SUBJECT:subject,
 GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL:pushEmail,
 GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_SUBJECT:pushSubject
};
const keys=crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
async function signedToken(overrides={},header={}){
 const h={alg:'RS256',kid:'scheduler-fixture',...header};
 const claims={iss:'https://accounts.google.com',sub:subject,azp:subject,email,email_verified:true,aud:audience,iat:initialTime/1000-10,exp:initialTime/1000+3500,...overrides};
 const unsigned=Buffer.from(JSON.stringify(h)).toString('base64url')+'.'+Buffer.from(JSON.stringify(claims)).toString('base64url');
 const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',(await keys).privateKey,Buffer.from(unsigned));
 return unsigned+'.'+Buffer.from(signature).toString('base64url');
}
async function harness(options={}){
 const s=await service,calls=[],actions=[];let currentTime=initialTime;
 const env={...baseEnv,...options.env};
 const fetchImpl=async(url,init)=>{
  calls.push(url);
  if(url==='https://www.googleapis.com/oauth2/v3/certs'){
   assert.equal(init.redirect,'error');
   return Response.json({keys:[{...await crypto.subtle.exportKey('jwk',(await keys).publicKey),kid:'scheduler-fixture',use:'sig',alg:'RS256'}]},{headers:{'cache-control':'max-age=3600'}});
  }
  assert.ok(url.endsWith('/rest/v1/rpc/vq_google_play_worker_v1'));
  assert.equal(init.headers.apikey,serverKey);
  const body=JSON.parse(init.body);actions.push(body.p_action);
  switch(body.p_action){
   case 'context':return Response.json({ok:true,workerEnabled:options.workerEnabled??true,catalog,catalogHash:'ab'.repeat(32)});
   case 'scan_claim':return Response.json({ok:false,reason:'scan_busy'});
   case 'notification_claim':return Response.json({ok:true,notification:null});
   case 'due':return Response.json({ok:true,purchases:[]});
   default:throw Error('Unexpected ledger mutation: '+body.p_action);
  }
 };
 const handler=s.createReconcileHandler({env:k=>env[k],clock:()=>currentTime,fetchImpl,providerFactory:()=>({read:async()=>{throw Error('Unexpected provider read');}})});
 const request=async(options={})=>handler(new Request(options.url??audience,{
  method:options.method??'POST',
  headers:{'content-type':'application/json',Authorization:'Bearer '+(options.token??await signedToken()),...options.headers},
  ...((options.method??'POST')==='POST'?{body:JSON.stringify(options.body??{action:'run'})}:{})
 }));
 return {calls,actions,request,advance:ms=>{currentTime+=ms;}};
}

test('scheduler OIDC is disabled without explicit approval and a separate complete identity',async()=>{
 for(const change of [
  {GOOGLE_PLAY_RECONCILIATION_OIDC_ENABLED:undefined},
  {GOOGLE_PLAY_RECONCILIATION_OIDC_ENABLED:'TRUE'},
  {GOOGLE_PLAY_RECONCILIATION_SERVICE_ACCOUNT_EMAIL:undefined},
  {GOOGLE_PLAY_RECONCILIATION_SERVICE_ACCOUNT_SUBJECT:undefined},
  {GOOGLE_PLAY_RECONCILIATION_SERVICE_ACCOUNT_EMAIL:'ordinary@example.com'},
  {GOOGLE_PLAY_RECONCILIATION_SERVICE_ACCOUNT_EMAIL:pushEmail},
  {GOOGLE_PLAY_RECONCILIATION_SERVICE_ACCOUNT_SUBJECT:pushSubject}
 ]){
  const h=await harness({env:change});assert.equal((await h.request()).status,401);assert.deepEqual(h.calls,[]);
 }
});

test('a verified scheduler identity reaches only existing reconciliation with purchase gates closed',async()=>{
 for(const url of [audience,audience.replace('/functions/v1','')]){
  const h=await harness(),response=await h.request({url});assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true,scannedPages:0,notifications:0,quarantinedNotifications:0,receipts:0,consumedPasses:0,failures:0});
  assert.deepEqual(h.actions,['context','scan_claim','notification_claim','due']);
  assert.equal(h.calls[0],'https://www.googleapis.com/oauth2/v3/certs');
 }
});

test('wrong issuer, audience, account, subject and invalid time claims fail before ledger calls',async()=>{
 for(const claims of [
  {iss:'https://evil.example'}, {aud:audience.replace('/reconcile','/rtdn')},
  {aud:[audience]}, {email:pushEmail}, {sub:pushSubject}, {azp:pushSubject},
  {email_verified:false}, {exp:initialTime/1000}, {iat:initialTime/1000+301},
  {iat:initialTime/1000-3901}, {nbf:initialTime/1000+301}, {exp:initialTime/1000+86400}
 ]){
  const h=await harness();assert.equal((await h.request({token:await signedToken(claims)})).status,401);assert.deepEqual(h.calls,[]);
 }
});

test('actual RSA signature verification rejects token tampering and unsupported JWT headers',async()=>{
 const h=await harness(),parts=(await signedToken()).split('.');parts[2]=(parts[2][0]==='A'?'B':'A')+parts[2].slice(1);
 assert.equal((await h.request({token:parts.join('.')})).status,401);assert.deepEqual(h.actions,[]);assert.equal(h.calls.length,1);
 for(const header of [{alg:'none'},{alg:'HS256'},{jku:'https://evil.example/keys'},{x5u:'https://evil.example/cert'},{crit:['unrecognized']}]){
  const denied=await harness();assert.equal((await denied.request({token:await signedToken({},header)})).status,401);assert.deepEqual(denied.calls,[]);
 }
});

test('server-key calls remain available while invalid supplied API keys cannot fall back to OIDC',async()=>{
 const manual=await harness({env:{GOOGLE_PLAY_RECONCILIATION_OIDC_ENABLED:undefined}});
 assert.equal((await manual.request({headers:{apikey:serverKey,Authorization:'Bearer '+serverKey}})).status,200);
 assert.ok(!manual.calls.includes('https://www.googleapis.com/oauth2/v3/certs'));
 for(const apikey of ['', 'public-key',serverKey]){
  const h=await harness();assert.equal((await h.request({headers:{apikey}})).status,401);assert.deepEqual(h.calls,[]);
 }
});

test('browser requests, query parameters, spoofed scheduler headers and arbitrary actions cannot execute work',async()=>{
 for(const request of [{headers:{origin:'https://localhost'}},{url:audience+'?action=run'},{method:'GET'}]){
  const h=await harness();assert.equal((await h.request(request)).status,400);assert.deepEqual(h.calls,[]);
 }
 const spoofed=await harness();assert.equal((await spoofed.request({token:'not.a.google-token',headers:{'X-CloudScheduler':'true','X-CloudScheduler-JobName':'authorized-job'}})).status,401);assert.deepEqual(spoofed.actions,[]);
 for(const body of [{action:'run',userId:'attacker'},{action:'enable'},{}]){
  const h=await harness();assert.equal((await h.request({body})).status,400);assert.deepEqual(h.actions,[]);
 }
});

test('valid scheduler identity cannot bypass the Edge or database worker switch',async()=>{
 const edgeClosed=await harness({env:{GOOGLE_PLAY_RECONCILIATION_ENABLED:'false'}});
 assert.equal((await edgeClosed.request()).status,503);assert.deepEqual(edgeClosed.actions,[]);
 const databaseClosed=await harness({workerEnabled:false});
 assert.equal((await databaseClosed.request()).status,503);assert.deepEqual(databaseClosed.actions,['context']);
});

test('valid ID token permits retry within its lifetime and is rejected after expiry',async()=>{
 const h=await harness(),token=await signedToken();
 assert.equal((await h.request({token})).status,200);assert.equal((await h.request({token})).status,200);
 assert.equal(h.calls.filter(url=>url==='https://www.googleapis.com/oauth2/v3/certs').length,1);
 assert.equal(h.actions.filter(action=>action==='scan_claim').length,2);
 const actionCount=h.actions.length;h.advance(3500000);
 assert.equal((await h.request({token})).status,401);assert.equal(h.actions.length,actionCount);
});
