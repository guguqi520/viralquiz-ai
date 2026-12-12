'use strict';
// Offline independent reviewer regressions. Every token, key and response is
// synthetic. All network access is replaced; no file or database is mutated.
const test=require('node:test'),assert=require('node:assert/strict');
const modules=Promise.all(['policy','crypto','runtime','worker'].map(name=>import('../supabase/functions/google-play-billing/'+name+'.ts')));
const NOW=Date.parse('2026-12-12T04:00:00Z'),iso=n=>new Date(n).toISOString();
const USER='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',OTHER='cccccccc-cccc-4ccc-cccc-cccccccccccc',LEASE='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const SECRET='12'.repeat(32),KEYRING=JSON.stringify({active:'fixture',keys:{fixture:'34'.repeat(32)}}),SEAL='ab'.repeat(32);
const TOKEN='review-synthetic-receipt:AO+/==',PRIOR='review-synthetic-prior-token:AO+/==';
const SUB='projects/fixture-project/subscriptions/play-events',ID='123456789';
const CATALOG={monthly:{productId:'general_premium_monthly_google',basePlanId:'monthly-fixture'},annual:{productId:'general_premium_annual_google',basePlanId:'annual-fixture'},three_day:{productId:'general_pass_3d_google',purchaseOptionId:'pass-fixture'}};

async function harness(options={}){
 const [policy,crypt,runtimeModule,worker]=await modules;
 const binding=await policy.accountBinding(USER,SECRET),hash=await policy.sha256(TOKEN);
 const vault=crypt.createVault(KEYRING,SECRET),events=[],commits=[],rpcCalls=[];
 let claimed=false,readCount=0,acknowledged=!options.resubscription,testMode=options.testMode??false;
 const env={SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_synthetic_review_only'}),GOOGLE_PLAY_SERVICE_ACCOUNT_JSON:JSON.stringify({type:'service_account',client_email:'billing@fixture-project.iam.gserviceaccount.com',private_key:'-----BEGIN PRIVATE KEY-----\nsynthetic-not-a-real-key\n-----END PRIVATE KEY-----'}),GOOGLE_PLAY_ACCOUNT_BINDING_SECRET:SECRET,GOOGLE_PLAY_TOKEN_KEYRING_JSON:KEYRING,GOOGLE_PLAY_RECONCILIATION_ENABLED:'true'};
 const canonical=JSON.stringify({version:'1.0',packageName:'com.playviralquiz.mobile',eventTimeMillis:String(NOW-1000),subscriptionNotification:{version:'1.0',notificationType:options.expired?13:2,purchaseToken:TOKEN}});
 const notificationEnvelope=await vault.seal(canonical,crypt.notificationAAD(SUB,ID));
 const tokenEnvelope=await vault.seal(options.differentStoredToken?'different-synthetic-token:AO+/==':TOKEN,crypt.tokenAAD(hash,options.wrongEnvelopeOwner?OTHER:USER,CATALOG.monthly.productId,'test'));
 function receipt(){
  const value={kind:'androidpublisher#subscriptionPurchaseV2',testPurchase:{},subscriptionState:options.expired?'SUBSCRIPTION_STATE_EXPIRED':'SUBSCRIPTION_STATE_ACTIVE',startTime:iso(NOW-86400000),acknowledgementState:acknowledged?'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED':'ACKNOWLEDGEMENT_STATE_PENDING',externalAccountIdentifiers:{obfuscatedExternalAccountId:binding},lineItems:[{productId:CATALOG.monthly.productId,expiryTime:iso(options.expired?NOW-1000:NOW+86400000),latestSuccessfulOrderId:'GPA.synthetic-review-order',autoRenewingPlan:{autoRenewEnabled:!options.expired},offerDetails:{basePlanId:CATALOG.monthly.basePlanId}}]};
  if(options.resubscription&&!acknowledged){delete value.externalAccountIdentifiers;value.outOfAppPurchaseContext={expiredPurchaseToken:PRIOR,expiredExternalAccountIdentifiers:{obfuscatedExternalAccountId:binding}};}
  if(options.environmentChangesDuringRead&&readCount>1)delete value.testPurchase;
  if(options.malformedProvider)value.acknowledgementState='UNKNOWN_ACK';
  return value;
 }
 const provider={
  read:async()=>{events.push('provider_read');readCount++;if(options.providerFailure)throw Error('synthetic provider outage');return receipt();},
  acknowledge:async(product,token,restored)=>{events.push('provider_ack');assert.equal(product,CATALOG.monthly.productId);assert.equal(token,TOKEN);if(options.resubscription)assert.equal(restored,binding);acknowledged=true;},
  scanVoidedPage:async()=>{throw Error('scan_busy must prevent provider scan');}
 };
 const fetchImpl=async(url,init)=>{
  assert.ok(url.startsWith('https://trfnodkchvztuomvvtkm.supabase.co/rest/v1/rpc/'));
  const b=JSON.parse(init.body),action=b.p_action;rpcCalls.push(b);events.push(action);
  if(url.endsWith('/vq_google_play_worker_v1')){
   switch(action){
    case 'context':return Response.json({ok:true,workerEnabled:true,catalog:CATALOG,catalogHash:SEAL});
    case 'scan_claim':return Response.json({ok:false,reason:'scan_busy'});
    case 'notification_claim':
     if(claimed||options.dueOnly)return Response.json({ok:true,notification:null});
     claimed=true;return Response.json({ok:true,notification:{subscription:SUB,id:ID,digest:await policy.sha256(canonical),envelope:notificationEnvelope,leaseId:LEASE}});
    case 'resolve':
     if(options.resolveFailure)throw Error('synthetic database outage');
     if(options.closeAfterResolve)testMode=false;
     if(options.resolveReason)return Response.json({ok:false,reason:options.resolveReason});
     return Response.json({ok:true,userId:USER,maintenance:options.newAdmission?false:true,envelope:tokenEnvelope});
    case 'resolve_prior':
     assert.equal(b.p_payload.currentTokenHash,hash);assert.equal(b.p_payload.tokenHash,await policy.sha256(PRIOR));assert.equal(b.p_payload.testModeEnabled,false);
     return Response.json({ok:true,userId:USER,maintenance:true});
    case 'notification_review':
     assert.equal(b.p_payload.mode,'test');assert.equal(b.p_payload.tokenHash,hash);assert.equal(b.p_payload.accountBinding,binding);assert.equal(b.p_payload.leaseId,LEASE);
     assert.equal(b.p_payload.observedAt,iso(NOW));assert.equal(JSON.stringify(b).includes(TOKEN),false);
     if(options.reviewFailure)throw Error('synthetic review RPC outage');
     return Response.json(options.reviewRejected?{ok:false,reason:'notification_review_not_eligible'}:{ok:true,status:'manual_review'});
    case 'notification_done':case 'notification_fail':return Response.json({ok:true});
    case 'due':return Response.json({ok:true,purchases:options.dueOnly?[{userId:USER,tokenHash:hash,productId:CATALOG.monthly.productId,mode:'test',maintenance:!options.missingMaintenance,envelope:tokenEnvelope,periodEnd:iso(NOW+86400000),acknowledged:true}]:[]});
    case 'receipt_failed':return Response.json({ok:true});
    default:throw Error('unexpected worker action '+action);
   }
  }
  assert.ok(url.endsWith('/vq_google_play_billing_v1'));assert.equal(b.p_user_id,USER);
  switch(action){
   case 'worker_claim':
    assert.equal(b.p_receipt.environment,'test');assert.equal(b.p_receipt.testModeEnabled,testMode);
    return Response.json(options.claimRejected?{ok:false,reason:options.claimRejected}:{ok:true,leaseId:LEASE});
   case 'worker_commit':
    assert.equal(b.p_receipt.environment,'test');assert.equal(b.p_receipt.accountBinding,binding);assert.equal(b.p_token_hash,hash);assert.equal(b.p_lease_id,LEASE);
    assert.equal(await vault.open(b.p_receipt.tokenEnvelope,crypt.tokenAAD(hash,USER,CATALOG.monthly.productId,'test')),TOKEN);
    commits.push(b.p_receipt);return Response.json({ok:true,durablyCommitted:true,active:false});
   case 'worker_acknowledged':return Response.json({ok:true,active:false});
   case 'fail':return Response.json({ok:true});
   default:throw Error('unexpected billing action '+action);
  }
 };
 const runtime=runtimeModule.createRuntime({env:k=>k==='GOOGLE_PLAY_TEST_MODE'?String(testMode):env[k],clock:()=>NOW,fetchImpl,providerFactory:()=>provider});
 return {events,commits,rpcCalls,run:()=>worker.runReconciliation(runtime)};
}
function noGrantOrAck(h){assert.equal(h.commits.length,0);assert.ok(!h.events.includes('provider_ack'));assert.ok(!h.events.includes('worker_acknowledged'));}

for(const expired of [false,true])test('closed test mode maintains exact durable '+(expired?'expiry':'renewal')+' and finishes RTDN',async()=>{
 const h=await harness({expired});const r=await h.run();assert.equal(r.failures,0);assert.equal(r.notifications,1);assert.equal(r.quarantinedNotifications,0);
 assert.equal(h.commits.length,1);assert.equal(h.commits[0].decision,expired?'revoked':'verified');assert.ok(h.events.includes('notification_done'));assert.ok(!h.events.includes('notification_review'));
});
test('closed test due receipt is decrypted with exact AAD and maintained',async()=>{
 const h=await harness({dueOnly:true});const r=await h.run();assert.equal(r.receipts,1);assert.equal(r.failures,0);assert.equal(h.commits.length,1);assert.ok(!h.events.includes('receipt_failed'));
});
for(const options of [{wrongEnvelopeOwner:true},{differentStoredToken:true}])test('closed RTDN refuses invalid durable envelope '+Object.keys(options)[0],async()=>{
 const h=await harness(options),r=await h.run();assert.equal(r.failures,1);assert.equal(r.notifications,0);assert.ok(h.events.includes('notification_fail'));assert.ok(!h.events.includes('worker_claim'));assert.ok(!h.events.includes('notification_review'));noGrantOrAck(h);
});
for(const options of [{wrongEnvelopeOwner:true},{missingMaintenance:true}])test('due receipt fails closed without valid durable proof '+Object.keys(options)[0],async()=>{
 const h=await harness({dueOnly:true,...options}),r=await h.run();assert.equal(r.failures,1);assert.equal(r.receipts,0);assert.ok(h.events.includes('receipt_failed'));assert.ok(!h.events.includes('worker_claim'));noGrantOrAck(h);
});
for(const resubscription of [false,true])test('unknown closed test '+(resubscription?'resubscription':'purchase')+' is reviewed without owner claim or acknowledgment',async()=>{
 const h=await harness({resolveReason:'test_intake_closed',resubscription}),r=await h.run();assert.equal(r.failures,0);assert.equal(r.notifications,0);assert.equal(r.quarantinedNotifications,1);
 assert.ok(h.events.includes('notification_review'));assert.ok(!h.events.includes('notification_done'));assert.ok(!h.events.includes('notification_fail'));assert.ok(!h.events.includes('worker_claim'));assert.ok(!h.events.includes('resolve_prior'));noGrantOrAck(h);
});
test('already durable new resubscription token recovers lost acknowledgment after closure',async()=>{
 const h=await harness({resubscription:true}),r=await h.run();assert.equal(r.failures,0);assert.equal(r.notifications,1);assert.equal(r.quarantinedNotifications,0);assert.equal(h.commits.length,2);
 assert.equal(h.events.filter(x=>x==='provider_ack').length,1);assert.ok(h.events.indexOf('worker_commit')<h.events.indexOf('provider_ack'));assert.ok(h.events.lastIndexOf('worker_commit')>h.events.indexOf('provider_ack'));assert.ok(h.events.includes('resolve_prior'));
});
for(const options of [{providerFailure:true},{resolveFailure:true},{claimRejected:'verification_busy'},{resolveReason:'purchase_owner_mismatch'},{resolveReason:'native_billing_not_ready'},{malformedProvider:true},{environmentChangesDuringRead:true}])test('transient/invalid condition retries without quarantine '+Object.keys(options)[0]+':'+Object.values(options)[0],async()=>{
 const h=await harness(options),r=await h.run();assert.equal(r.failures,1);assert.equal(r.notifications,0);assert.equal(r.quarantinedNotifications,0);assert.ok(h.events.includes('notification_fail'));assert.ok(!h.events.includes('notification_review'));noGrantOrAck(h);
});
for(const options of [{reviewFailure:true},{reviewRejected:true}])test('failed or concurrent-invalidated review retains retry '+Object.keys(options)[0],async()=>{
 const h=await harness({resolveReason:'test_intake_closed',...options}),r=await h.run();assert.equal(r.failures,1);assert.equal(r.quarantinedNotifications,0);assert.ok(h.events.includes('notification_fail'));assert.ok(!h.events.includes('notification_done'));noGrantOrAck(h);
});
test('test mode closing immediately after unknown owner resolution cannot start verification',async()=>{
 const h=await harness({testMode:true,newAdmission:true,closeAfterResolve:true}),r=await h.run();assert.equal(r.failures,1);assert.ok(!h.events.includes('worker_claim'));assert.ok(!h.events.includes('notification_review'));noGrantOrAck(h);
});
test('SQL approval expiration at claim cannot be swallowed as successful processing',async()=>{
 const h=await harness({testMode:true,newAdmission:true,claimRejected:'test_intake_closed'}),r=await h.run();assert.equal(r.failures,1);assert.ok(h.events.includes('notification_fail'));assert.ok(!h.events.includes('notification_done'));assert.ok(!h.events.includes('notification_review'));noGrantOrAck(h);
});
