'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const modules=Promise.all(['policy','handler','runtime','worker','crypto','provider'].map(name=>import('../supabase/functions/google-play-billing/'+name+'.ts')));
const user='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',other='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',lease='cccccccc-cccc-4ccc-cccc-cccccccccccc';
const secret='12'.repeat(32),catalogHash='ab'.repeat(32),keyring=JSON.stringify({active:'fixture',keys:{fixture:'34'.repeat(32)}});
const now=Date.parse('2026-12-11T14:00:00Z'),iso=time=>new Date(time).toISOString();
const token='new-google-resubscription-private',previousToken='old-expired-google-purchase-private';
const product='general_premium_monthly_google';
const catalog={monthly:{productId:product,basePlanId:'monthly'},annual:{productId:'general_premium_annual_google',basePlanId:'annual'},three_day:{productId:'general_pass_3d_google',purchaseOptionId:'three-day'}};
const subscription='projects/fixture-project/subscriptions/rtdn',notificationId='123456789';
const env={SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_fixture_resubscription'}),GOOGLE_PLAY_ACCOUNT_BINDING_SECRET:secret,GOOGLE_PLAY_TOKEN_KEYRING_JSON:keyring,GOOGLE_PLAY_SERVICE_ACCOUNT_JSON:JSON.stringify({type:'service_account',client_email:'billing@fixture-project.iam.gserviceaccount.com',private_key:'-----BEGIN PRIVATE KEY-----\nfixture\n-----END PRIVATE KEY-----'}),GOOGLE_PLAY_BILLING_ENABLED:'true',GOOGLE_PLAY_RECONCILIATION_ENABLED:'true'};
async function resubscription(){
 const [p]=await modules;
 return {kind:'androidpublisher#subscriptionPurchaseV2',subscriptionState:'SUBSCRIPTION_STATE_ACTIVE',startTime:iso(now-3600000),acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',outOfAppPurchaseContext:{expiredPurchaseToken:previousToken,expiredExternalAccountIdentifiers:{obfuscatedExternalAccountId:await p.accountBinding(user,secret)}},lineItems:[{productId:product,latestSuccessfulOrderId:'GPA.fixture-resubscription-new',expiryTime:iso(now+30*86400000),autoRenewingPlan:{autoRenewEnabled:true},offerDetails:{basePlanId:'monthly'}}]};
}
async function harness(options={}){
 const [p,h,r,w,c]=await modules,binding=await p.accountBinding(user,secret),previousHash=await p.sha256(previousToken),tokenHash=await p.sha256(token);
 let receipt=options.receipt??await resubscription(),record=null,notificationClaimed=false,readFailureUsed=false;
 const events=[],rpcBodies=[],acknowledgments=[],vault=c.createVault(keyring,secret);
 const canonical=JSON.stringify({version:'1.0',packageName:p.PACKAGE,eventTimeMillis:String(now-1000),subscriptionNotification:{version:'1.0',notificationType:4,purchaseToken:token}});
 const provider={
  read:async(id,purchaseToken)=>{
   events.push('provider_read');assert.equal(id,product);assert.equal(purchaseToken,token);
   if(options.lostPostAckRead&&!readFailureUsed&&receipt.acknowledgementState==='ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'){readFailureUsed=true;throw Error('transient read failure');}
   return structuredClone(receipt);
  },
  acknowledge:async(id,purchaseToken,restoredBinding)=>{
   events.push('provider_ack');assert.equal(id,product);assert.equal(purchaseToken,token);assert.equal(restoredBinding,binding);acknowledgments.push(restoredBinding);
   assert.equal(record?.decision,'verified');assert.equal(record?.acknowledged,false);
   if(options.ackFailsWithoutSuccess)throw Error('provider unavailable');
   receipt={...receipt,acknowledgementState:'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',externalAccountIdentifiers:{obfuscatedExternalAccountId:restoredBinding}};delete receipt.outOfAppPurchaseContext;
   options.afterAck?.(receipt);
   if(options.lostAckResponse)throw Error('lost success response');
  }
 };
 const fetchImpl=async(url,init)=>{
  if(url.endsWith('/auth/v1/user')){events.push('authenticate');return Response.json({id:user,email_confirmed_at:iso(now-1000),is_anonymous:false});}
  const body=JSON.parse(init.body);rpcBodies.push(body);const action=body.p_action;events.push(action);
  if(url.endsWith('/rpc/vq_google_play_worker_v1')){
   const payload=body.p_payload;
   if(action==='context')return Response.json({ok:true,workerEnabled:true,catalog,catalogHash});
   if(action==='scan_claim')return Response.json({ok:false,reason:'scan_busy'});
   if(action==='notification_claim'){
    if(notificationClaimed)return Response.json({ok:true,notification:null});notificationClaimed=true;
    return Response.json({ok:true,notification:{subscription,id:notificationId,digest:await p.sha256(canonical),envelope:await vault.seal(canonical,c.notificationAAD(subscription,notificationId)),leaseId:lease}});
   }
   if(action==='resolve'){
    assert.equal(payload.accountBinding,binding);assert.equal(payload.productId,product);assert.equal(payload.mode,'production');
    assert.ok([previousHash,tokenHash].includes(payload.tokenHash));
    if(options.unboundOwner)return Response.json({ok:false,reason:'account_not_approved'});
    if(options.conflictingPreviousOwner&&payload.tokenHash===previousHash)return Response.json({ok:false,reason:'purchase_owner_mismatch'});
    return Response.json({ok:true,userId:options.wrongResolvedOwner?other:user});
   }
   if(['notification_done','notification_fail'].includes(action))return Response.json({ok:true});
   if(action==='due')return Response.json({ok:true,purchases:[]});
   throw Error('Unexpected worker action '+action);
  }
  assert.ok(url.endsWith('/rpc/vq_google_play_billing_v1'));assert.equal(body.p_user_id,user);
  const plain=action.replace(/^worker_/,'');
  if(plain==='context')return Response.json({ok:true,purchasesEnabled:true,catalog,catalogHash,mode:'production',active:false});
  if(plain==='bind')return Response.json({ok:!options.bindRejected});
  if(plain==='claim')return Response.json({ok:true,leaseId:lease});
  if(plain==='commit'){
   if(options.commitRejected)return Response.json({ok:false,reason:'receipt_suppressed'});
   record=structuredClone(body.p_receipt);return Response.json({ok:true,durablyCommitted:true});
  }
  if(plain==='acknowledged'){
   assert.equal(record?.decision,'verified');record.acknowledged=true;return Response.json({ok:true,active:Date.parse(record.periodEnd)>now});
  }
  if(plain==='fail')return Response.json({ok:true});
  throw Error('Unexpected billing action '+action);
 };
 const deps={env:key=>env[key],clock:()=>now,fetchImpl,providerFactory:()=>provider},handler=h.createHandler(deps);
 return {binding,events,rpcBodies,acknowledgments,record:()=>record,
  request:()=>handler(new Request('https://fixture.supabase.co/functions/v1/google-play-billing',{method:'POST',headers:{origin:'https://localhost',Authorization:'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmaXh0dXJlIn0.fixture-signature','content-type':'application/json'},body:JSON.stringify({action:'verify',productId:product,purchaseToken:token})})),
  reconcile:()=>w.runReconciliation(r.createRuntime(deps))};
}

test('Google unacknowledged resubscription context can identify the prior bound account without a current ID',async()=>{
 const [p]=await modules,body=await resubscription(),binding=await p.accountBinding(user,secret);
 const account=p.providerAccount(body,product);assert.equal(account.binding,binding);assert.equal(account.restoreOnAcknowledgement,true);
 const result=p.assessReceipt(body,product,binding,catalog,now);assert.equal(result.decision,'verified');assert.equal(result.acknowledged,false);assert.ok(!JSON.stringify(result).includes(previousToken));
 body.externalAccountIdentifiers={obfuscatedExternalAccountId:binding};assert.equal(p.assessReceipt(body,product,binding,catalog,now).decision,'verified');
});

test('wrong, conflicting, absent and malformed provider account evidence is rejected',async()=>{
 const [p]=await modules,binding=await p.accountBinding(user,secret),wrong=await p.accountBinding(other,secret);
 for(const mutate of [
  body=>body.outOfAppPurchaseContext.expiredExternalAccountIdentifiers.obfuscatedExternalAccountId=wrong,
  body=>body.externalAccountIdentifiers={obfuscatedExternalAccountId:wrong},
  body=>body.externalAccountIdentifiers={obfuscatedExternalAccountId:null},
  body=>delete body.outOfAppPurchaseContext.expiredExternalAccountIdentifiers,
  body=>body.outOfAppPurchaseContext.expiredExternalAccountIdentifiers={},
  body=>body.outOfAppPurchaseContext.expiredPurchaseToken='bad',
  body=>body.outOfAppPurchaseContext=[],
  body=>body.externalAccountIdentifiers='malformed',
  body=>body.acknowledgementState='ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
  body=>body.linkedPurchaseToken='conflicting-linked-token',
  body=>delete body.outOfAppPurchaseContext
 ]){
  const body=await resubscription();mutate(body);assert.equal(p.assessReceipt(body,product,binding,catalog,now).decision,'denied');
 }
});

test('authenticated restore binds first-seen token durably, restores Google identity, verifies again and replays without acknowledgment',async()=>{
 const h=await harness(),response=await h.request();assert.equal(response.status,200);assert.equal((await response.json()).active,true);
 assert.deepEqual(h.events,['authenticate','context','bind','claim','provider_read','resolve','commit','provider_ack','provider_read','commit','acknowledged']);
 assert.equal(h.record().accountBinding,h.binding);assert.equal(h.acknowledgments.length,1);
 const commits=h.rpcBodies.filter(body=>body.p_action==='commit');assert.equal(commits[0].p_receipt.acknowledged,false);assert.equal(commits[1].p_receipt.acknowledged,true);
 const replay=await h.request();assert.equal((await replay.json()).active,true);assert.equal(h.acknowledgments.length,1);
 assert.ok(!JSON.stringify(h.rpcBodies).includes(token));assert.ok(!JSON.stringify(h.rpcBodies).includes(previousToken));
});

test('lost acknowledgement response recovers from verified current Google identity without a second acknowledgement',async()=>{
 const h=await harness({lostAckResponse:true});assert.equal((await(await h.request()).json()).active,true);assert.equal((await(await h.request()).json()).active,true);assert.equal(h.acknowledgments.length,1);
});

test('lost post-ack read leaves access pending and the next restore uses durable ownership without acknowledging twice',async()=>{
 const h=await harness({lostPostAckRead:true}),first=await h.request();assert.equal(first.status,503);assert.equal((await first.json()).active,false);assert.equal(h.record().acknowledged,false);
 const second=await h.request();assert.equal((await second.json()).active,true);assert.equal(h.acknowledgments.length,1);
});

test('unbound or conflicting durable owners, self-linked tokens and suppressed receipts are never acknowledged',async()=>{
 for(const options of [{unboundOwner:true},{wrongResolvedOwner:true},{conflictingPreviousOwner:true},{bindRejected:true},{commitRejected:true}]){
  const h=await harness(options);assert.equal((await(await h.request()).json()).active??false,false);assert.equal(h.acknowledgments.length,0);
 }
 const receipt=await resubscription();receipt.outOfAppPurchaseContext.expiredPurchaseToken=token;
 const h=await harness({receipt});assert.equal((await(await h.request()).json()).reason,'invalid_resubscription_context');assert.equal(h.acknowledgments.length,0);
});

test('failed identity restoration or unacknowledged reread cannot report membership',async()=>{
 const [p]=await modules,wrong=await p.accountBinding(other,secret);
 for(const options of [{ackFailsWithoutSuccess:true},{afterAck:body=>delete body.externalAccountIdentifiers},{afterAck:body=>body.externalAccountIdentifiers.obfuscatedExternalAccountId=wrong}]){
  const h=await harness(options),response=await h.request();assert.equal(response.status,503);assert.equal((await response.json()).active,false);assert.equal(h.record().acknowledged,false);assert.ok(!h.events.includes('acknowledged'));
 }
});

test('expiry or revocation observed after acknowledgement is persisted before any access is reported',async()=>{
 for(const afterAck of [body=>{body.lineItems[0].expiryTime=iso(now);},body=>{body.subscriptionState='SUBSCRIPTION_STATE_EXPIRED';},body=>{body.subscriptionState='SUBSCRIPTION_STATE_ON_HOLD';}]){
  const h=await harness({afterAck}),response=await h.request();assert.equal((await response.json()).active,false);assert.equal(h.record().decision,'revoked');assert.ok(!h.events.includes('acknowledged'));
 }
 const receipt=await resubscription();receipt.subscriptionState='SUBSCRIPTION_STATE_EXPIRED';
 const h=await harness({receipt});assert.equal((await(await h.request()).json()).active,false);assert.equal(h.acknowledgments.length,0);
});

test('updated paid period/order from post-ack provider state replaces the first observation',async()=>{
 const h=await harness({afterAck:body=>{body.lineItems[0].expiryTime=iso(now+31*86400000);body.lineItems[0].latestSuccessfulOrderId='GPA.fixture-resubscription-renewal';}});
 assert.equal((await(await h.request()).json()).active,true);assert.equal(h.record().periodEnd,iso(now+31*86400000));assert.equal(h.record().orderId,'GPA.fixture-resubscription-renewal');
});

test('RTDN recovers first-seen out-of-app purchase through the same durable account and post-ack checks',async()=>{
 const h=await harness(),result=await h.reconcile();assert.equal(result.notifications,1);assert.equal(result.failures,0);assert.equal(h.acknowledgments.length,1);
 assert.equal(h.rpcBodies.filter(body=>body.p_action==='resolve').length,2);
 assert.ok(h.events.indexOf('worker_commit')<h.events.indexOf('provider_ack'));
 assert.ok(h.events.lastIndexOf('provider_read')<h.events.indexOf('worker_acknowledged'));
 assert.ok(h.events.indexOf('worker_acknowledged')<h.events.indexOf('notification_done'));
 assert.equal((await(await h.request()).json()).active,true);assert.equal(h.acknowledgments.length,1);
});

test('RTDN with an absent durable account mapping stays retryable and never acknowledges or grants',async()=>{
 const h=await harness({unboundOwner:true}),result=await h.reconcile();assert.equal(result.notifications,0);assert.equal(result.failures,1);assert.ok(h.events.includes('notification_fail'));assert.equal(h.acknowledgments.length,0);assert.equal(h.record(),null);
});

test('provider acknowledges resubscriptions with non-PII externalAccountIds only when requested',async()=>{
 const [p,,,,,providerModule]=await modules,keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const privateKey=Buffer.from(await crypto.subtle.exportKey('pkcs8',keys.privateKey)).toString('base64'),calls=[];
 const provider=providerModule.createGoogleProvider({client_email:'billing@fixture-project.iam.gserviceaccount.com',private_key:'-----BEGIN PRIVATE KEY-----\n'+privateKey+'\n-----END PRIVATE KEY-----'},async(url,init)=>{
  calls.push({url,init});return url==='https://oauth2.googleapis.com/token'?Response.json({access_token:'fixture-access-token',token_type:'Bearer',expires_in:3600}):new Response(null,{status:204});
 },()=>now);
 const binding=await p.accountBinding(user,secret);await provider.acknowledge(product,token,binding);
 assert.deepEqual(JSON.parse(calls.at(-1).init.body),{externalAccountIds:{obfuscatedAccountId:binding}});
 assert.ok(calls.at(-1).url.endsWith('/'+product+'/tokens/'+token+':acknowledge'));
 await provider.acknowledge(product,token);assert.deepEqual(JSON.parse(calls.at(-1).init.body),{});
 await assert.rejects(provider.acknowledge(catalog.three_day.productId,token,binding));await assert.rejects(provider.acknowledge(product,token,'customer@example.com'));
});
