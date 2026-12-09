'use strict';
// Server-only Google Play RTDN authenticated Pub/Sub envelope reader.
// No HTTP listener, durable queue, grants, acknowledgement or deployment.
// References:
// https://cloud.google.com/pubsub/docs/authenticate-push-subscriptions
// https://developer.android.com/google/play/billing/rtdn-reference
const {createHash}=require('node:crypto');
const PACKAGE='com.playviralquiz.mobile';
const TOKEN=/^[A-Za-z0-9._~-]{8,4096}$/;
const JWT=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const order=/^GPA\.[A-Za-z0-9.-]{5,128}$/;
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const deny=reason=>Object.freeze({provider:'google_play',verified:false,reason,
  acknowledge:false,entitlementGranted:false,adultAccess:false});
const NEGATIVE=new Set([3,5,6,10,12,13,20]);
const SUB_TYPES=new Set([1,2,3,4,5,6,7,8,9,10,11,12,13,17,18,19,20,21,22]);
const kinds=['subscriptionNotification','oneTimeProductNotification',
  'voidedPurchaseNotification','testNotification','pendingRefundReviewNotification'];
function createReader({verifyIdToken,audience,serviceAccountEmail,serviceAccountSubject,subscription,clock=Date.now}={}){
 if(typeof verifyIdToken!=='function'||typeof clock!=='function'||
    typeof audience!=='string'||!audience.startsWith('https://')||audience.length>2048||
    typeof serviceAccountEmail!=='string'||!/^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/.test(serviceAccountEmail)||
    typeof serviceAccountSubject!=='string'||!/^\d{10,32}$/.test(serviceAccountSubject)||
    typeof subscription!=='string'||!/^projects\/[a-z0-9-]+\/subscriptions\/[A-Za-z0-9._~-]+$/.test(subscription))
  throw Error('missing_google_rtdn_server_configuration');
 return Object.freeze({async read({authorization,rawBody}={}){
  if(typeof authorization!=='string'||authorization.length>8192||
     !authorization.startsWith('Bearer ')||!JWT.test(authorization.slice(7))||
     typeof rawBody!=='string'||Buffer.byteLength(rawBody)>65536)
    return deny('invalid_push_request');
  let claims;
  try{claims=(await verifyIdToken({idToken:authorization.slice(7),audience})).getPayload()}
  catch{return deny('push_signature_verification_failed')}
  const now=clock();
  if(!Number.isSafeInteger(now)||!obj(claims)||
     !['accounts.google.com','https://accounts.google.com'].includes(claims.iss)||
     claims.aud!==audience||claims.email!==serviceAccountEmail||claims.email_verified!==true||
     claims.sub!==serviceAccountSubject||!Number.isSafeInteger(claims.exp)||
     !Number.isSafeInteger(claims.iat)||claims.exp*1000<=now||claims.iat*1000>now+300000||
     claims.exp<=claims.iat)
    return deny('push_identity_mismatch');
  let envelope,n;
  try{
   envelope=JSON.parse(rawBody);
   const m=envelope?.message;
   if(!obj(envelope)||envelope.subscription!==subscription||!obj(m)||
      typeof m.messageId!=='string'||!/^\d{1,64}$/.test(m.messageId)||
      (m.message_id!=null&&m.message_id!==m.messageId)||
      typeof m.data!=='string'||m.data.length>32768||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(m.data))
     return deny('invalid_pubsub_envelope');
   const decoded=Buffer.from(m.data,'base64');
   if(decoded.toString('base64')!==m.data)return deny('invalid_base64_encoding');
   n=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decoded));
  }catch{return deny('invalid_notification_json')}
  if(!obj(n)||n.version!=='1.0'||n.packageName!==PACKAGE||
     typeof n.eventTimeMillis!=='string'||!/^\d{1,16}$/.test(n.eventTimeMillis))
    return deny('notification_app_binding_mismatch');
  const eventTime=Number(n.eventTimeMillis);
  if(!Number.isSafeInteger(eventTime)||eventTime<=0||eventTime>now+300000)
    return deny('invalid_event_time');
  // Old genuine events must still be reconciled; no freshness cutoff on
  // event time. Idempotency uses the subscription + Pub/Sub message ID.
  const present=kinds.filter(k=>Object.hasOwn(n,k));
  if(present.length!==1||!obj(n[present[0]]))return deny('ambiguous_notification');
  const kind=present[0],v=n[kind];
  const base={provider:'google_play',verified:true,notificationKind:kind,
    notificationId:envelope.message.messageId,subscription,
    eventAt:new Date(eventTime).toISOString(),requiresDurableReconciliation:true,
    acknowledge:false,entitlementGranted:false,adultAccess:false};
  if(kind==='testNotification'){
    if(v.version!=='1.0')return deny('unsupported_notification_version');
    return Object.freeze({...base,action:'record_transport_test'});
  }
  // Chargeback review requests are not resolved automatically.
  if(kind==='pendingRefundReviewNotification'){
    if(v.version!=='1.0'||typeof v.orderId!=='string'||!order.test(v.orderId)||
       typeof v.pendingRefundToken!=='string'||!TOKEN.test(v.pendingRefundToken)||
       v.refundReason!==7)return deny('invalid_refund_review');
    return Object.freeze({...base,orderId:v.orderId,action:'manual_refund_review_required',
      requiresExistingOwnerBinding:true});
  }
  if(typeof v.purchaseToken!=='string'||!TOKEN.test(v.purchaseToken))return deny('invalid_purchase_token');
  const fingerprint=createHash('sha256').update(v.purchaseToken).digest('hex');
  const purchase={...base,tokenFingerprint:fingerprint,requiresExistingOwnerBinding:true};
  if(kind==='voidedPurchaseNotification'){
    if(typeof v.orderId!=='string'||!order.test(v.orderId)||
       ![1,2].includes(v.productType)||![1,2].includes(v.refundType)||
       (v.productType===1&&v.refundType===2))return deny('invalid_voided_purchase');
    return Object.freeze({...purchase,orderId:v.orderId,
      purchaseKind:v.productType===1?'subscription':'one_time',
      refundType:v.refundType,action:'priority_reconcile_exact_order'});
  }
  if(v.version!=='1.0')return deny('unsupported_notification_version');
  if(kind==='oneTimeProductNotification'){
    if(v.sku!=='general_pass_3d_google'||![1,2].includes(v.notificationType))
      return deny('unsupported_one_time_product');
    return Object.freeze({...purchase,productId:v.sku,notificationType:v.notificationType,
      action:v.notificationType===2?'priority_reconcile_purchase':'reconcile_purchase'});
  }
  if(!SUB_TYPES.has(v.notificationType))return deny('unsupported_subscription_event');
  // RTDN is not payment proof and does not assert which subscription SKU
  // was bought. Only the trusted subscriptionsv2 query may establish this.
  return Object.freeze({...purchase,notificationType:v.notificationType,
    action:NEGATIVE.has(v.notificationType)?'priority_reconcile_purchase':'reconcile_purchase'});
 }});
}
function createGoogleRtdnReader(config){
 const {OAuth2Client}=require('google-auth-library');
 const client=new OAuth2Client();
 return createReader({...config,verifyIdToken:args=>client.verifyIdToken(args)});
}
module.exports={createGoogleRtdnReader,_testOnlyCreateReader:createReader};
