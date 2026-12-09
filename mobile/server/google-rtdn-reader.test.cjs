'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {createGoogleRtdnReader,_testOnlyCreateReader}=require('./google-rtdn-reader.cjs');
const now=Date.parse('2026-12-10T00:00:00Z');
const config={audience:'https://example.invalid/rtdn',serviceAccountEmail:'play-push@fixture-project.iam.gserviceaccount.com',
 serviceAccountSubject:'123456789012345678901',subscription:'projects/fixture-project/subscriptions/play-rtdn',clock:()=>now};
const token='opaque-purchase-token-fixture',jwt='abc.def.ghi';
function fixture(){
 const claims={iss:'https://accounts.google.com',aud:config.audience,email:config.serviceAccountEmail,email_verified:true,
  sub:config.serviceAccountSubject,iat:now/1000-60,exp:now/1000+600};
 let calls=0;
 const reader=_testOnlyCreateReader({...config,verifyIdToken:async args=>{
  calls++;assert.deepEqual(args,{idToken:jwt,audience:config.audience});
  return {getPayload:()=>claims};
 }});
 const notification={version:'1.0',packageName:'com.playviralquiz.mobile',eventTimeMillis:String(now-5000),
  subscriptionNotification:{version:'1.0',notificationType:2,purchaseToken:token}};
 const envelope=()=>({subscription:config.subscription,message:{messageId:'123456789',data:Buffer.from(JSON.stringify(notification)).toString('base64')}});
 const read=(overrides={})=>reader.read({authorization:'Bearer '+jwt,rawBody:JSON.stringify(envelope()),...overrides});
 return {claims,reader,notification,envelope,read,calls:()=>calls};
}
test('authenticated subscription only schedules exact token reconciliation',async()=>{
 const f=fixture(),e=await f.read();assert.equal(e.verified,true);
 assert.equal(e.tokenFingerprint,createHash('sha256').update(token).digest('hex'));
 assert.equal(e.action,'reconcile_purchase');assert.equal(e.requiresExistingOwnerBinding,true);
 assert.equal(e.entitlementGranted,false);assert.equal(e.adultAccess,false);assert.equal(e.acknowledge,false);
 assert.ok(!JSON.stringify(e).includes(token));assert.ok(!JSON.stringify(e).includes(jwt));
 assert.deepEqual(await f.read(),e);assert.equal(f.calls(),2);
 f.notification.subscriptionNotification.notificationType=21;
 assert.equal((await f.read()).action,'reconcile_purchase');
});
test('rejects spoofed auth claims before accepting even correct payload',async()=>{
 const mutations=[c=>c.email='bad@example.invalid',c=>c.email_verified='true',c=>c.aud='wrong',c=>c.iss='wrong',
 c=>c.sub='999999999999999999999',c=>c.exp=now/1000,c=>c.iat=now/1000+301,c=>delete c.exp];
 for(const mutate of mutations){const f=fixture();mutate(f.claims);assert.equal((await f.read()).verified,false)}
 for(const auth of ['', 'Bearer bad','Basic '+jwt]){const f=fixture();assert.equal((await f.read({authorization:auth})).verified,false);assert.equal(f.calls(),0)}
 const r=_testOnlyCreateReader({...config,verifyIdToken:async()=>{throw Error(token)}});
 const e=await r.read({authorization:'Bearer '+jwt,rawBody:'{}'});
 assert.equal(e.reason,'push_signature_verification_failed');assert.ok(!JSON.stringify(e).includes(token));
});
test('rejects envelope spoofing, ambiguity, malformed data and foreign package',async()=>{
 for(const mutate of [e=>e.subscription='projects/evil/subscriptions/play',e=>e.message.messageId='abc',
 e=>e.message.message_id='999',e=>e.message.data='!!!!',e=>e.message.data='aGk',e=>delete e.message]){
  const f=fixture(),e=f.envelope();mutate(e);assert.equal((await f.read({rawBody:JSON.stringify(e)})).verified,false);
 }
 for(const mutate of [n=>n.packageName='other.app',n=>n.eventTimeMillis=String(now+300001),n=>n.version='2',
 n=>n.testNotification={version:'1.0'},n=>n.subscriptionNotification.purchaseToken='../bad',
 n=>n.subscriptionNotification.notificationType=999,n=>n.subscriptionNotification.notificationType='2']){
  const f=fixture();mutate(f.notification);assert.equal((await f.read()).verified,false);
 }
});
test('delayed subscription revocation and expiration are priority, never grants',async()=>{
 for(const type of [3,5,6,10,12,13,20]){
  const f=fixture();f.notification.subscriptionNotification.notificationType=type;
  f.notification.eventTimeMillis=String(now-86400000*30);
  const e=await f.read();assert.equal(e.verified,true);assert.equal(e.action,'priority_reconcile_purchase');assert.equal(e.acknowledge,false);
 }
});
test('one-time card cancellation and exact-order voided refunds',async()=>{
 const f=fixture();delete f.notification.subscriptionNotification;
 f.notification.oneTimeProductNotification={version:'1.0',notificationType:2,purchaseToken:token,sku:'general_pass_3d_google'};
 assert.equal((await f.read()).action,'priority_reconcile_purchase');
 f.notification.oneTimeProductNotification.sku='general_pass_3d_apple';assert.equal((await f.read()).verified,false);
 delete f.notification.oneTimeProductNotification;
 f.notification.voidedPurchaseNotification={purchaseToken:token,orderId:'GPA.1234-5678-9012-34567',productType:1,refundType:1};
 const e=await f.read();assert.equal(e.action,'priority_reconcile_exact_order');assert.equal(e.orderId,f.notification.voidedPurchaseNotification.orderId);
 f.notification.voidedPurchaseNotification.refundType=2;assert.equal((await f.read()).verified,false);
 f.notification.voidedPurchaseNotification.productType=2;assert.equal((await f.read()).verified,true);
});
test('transport test never grants and refund review requires manual handling',async()=>{
 const f=fixture();delete f.notification.subscriptionNotification;f.notification.testNotification={version:'1.0'};
 const e=await f.read();assert.equal(e.action,'record_transport_test');assert.equal(e.acknowledge,false);assert.equal(e.entitlementGranted,false);
 delete f.notification.testNotification;f.notification.pendingRefundReviewNotification={};
 assert.equal((await f.read()).reason,'invalid_refund_review');
 f.notification.pendingRefundReviewNotification={version:'1.0',pendingRefundToken:token,
  orderId:'GPA.1234-5678-9012-34567',refundReason:7};
 const review=await f.read();assert.equal(review.verified,true);
 assert.equal(review.action,'manual_refund_review_required');assert.equal(review.acknowledge,false);
 assert.ok(!JSON.stringify(review).includes(token));

});
test('production Google SDK rejects malformed signed token (no real credentials)',async()=>{
 const reader=createGoogleRtdnReader(config);
 const e=await reader.read({authorization:'Bearer '+jwt,rawBody:'{}'});
 assert.equal(e.verified,false);assert.equal(e.reason,'push_signature_verification_failed');
});
