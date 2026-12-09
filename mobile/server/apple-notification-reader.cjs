'use strict';
// Verify ASSN V2 outer and nested JWS with Apple's official production SDK.
// This is a server-only parser, not an HTTP acknowledgement or entitlement
// processor. Persist UUID and reconcile authoritative provider state atomically
// before acknowledging delivery. Never grant or restore access from an event.
const BUNDLE='com.playviralquiz.mobile';
const PLANS=Object.freeze({
 general_premium_monthly_apple:'monthly',
 general_premium_annual_apple:'annual',
 general_pass_3d_apple:'three_day'
});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID=/^[0-9]{1,30}$/;
const JWS=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const signed=x=>typeof x==='string'&&x.length<=262144&&JWS.test(x);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const id=x=>typeof x==='string'&&ID.test(x);
const uuid=x=>typeof x==='string'&&UUID.test(x);
const time=x=>Number.isSafeInteger(x)&&x>0&&x<8640000000000000;
const deny=reason=>Object.freeze({verified:false,reason,entitlementGranted:false,adultAccess:false,acknowledge:false});
const NEGATIVE=new Set(['REFUND','REVOKE','EXPIRED','GRACE_PERIOD_EXPIRED','DID_FAIL_TO_RENEW']);
const RECHECK=new Set(['SUBSCRIBED','DID_RENEW','ONE_TIME_CHARGE','DID_CHANGE_RENEWAL_STATUS',
 'DID_CHANGE_RENEWAL_PREF','OFFER_REDEEMED','REFUND_REVERSED','REFUND_DECLINED',
 'RENEWAL_EXTENDED','PRICE_INCREASE']);
function createReader({verifier,appAppleId,clock=Date.now}={}){
 if(!verifier||typeof verifier.verifyAndDecodeNotification!=='function'||
    typeof verifier.verifyAndDecodeTransaction!=='function'||
    typeof verifier.verifyAndDecodeRenewalInfo!=='function'||
    !Number.isSafeInteger(appAppleId)||appAppleId<=0||typeof clock!=='function')
   throw Error('missing_apple_notification_configuration');
 return Object.freeze({async read(signedPayload){
   if(!signed(signedPayload))return deny('invalid_notification_jws');
   const now=clock();
   if(!time(now))return deny('invalid_server_clock');
   try{
    const n=await verifier.verifyAndDecodeNotification(signedPayload);
    if(!obj(n)||n.version!=='2.0'||!uuid(n.notificationUUID)||
       !time(n.signedDate)||n.signedDate>now+300000||
       typeof n.notificationType!=='string')return deny('invalid_notification_metadata');
    // No lower bound on signing time: genuine delayed retries/history must
    // survive outages. Persistent deduplication is required, not a time window.
    const d=n.data;
    if(!obj(d)||d.environment!=='Production'||d.bundleId!==BUNDLE||
       d.appAppleId!==appAppleId||n.summary!=null||n.externalPurchaseToken!=null||n.appData!=null)
       return deny('notification_app_binding_mismatch');
    const base={verified:true,provider:'apple_storekit',environment:'Production',
      notificationId:n.notificationUUID.toLowerCase(),notificationType:n.notificationType,
      signedAt:new Date(n.signedDate).toISOString(),
      requiresDurableReconciliation:true,entitlementGranted:false,adultAccess:false,acknowledge:false};
    if(n.notificationType==='TEST'&&d.signedTransactionInfo==null&&d.signedRenewalInfo==null)
       return Object.freeze({...base,action:'record_transport_test'});
    if(!NEGATIVE.has(n.notificationType)&&!RECHECK.has(n.notificationType))
       return deny('unsupported_notification_type');
    if(!signed(d.signedTransactionInfo))return deny('missing_signed_transaction');
    const t=await verifier.verifyAndDecodeTransaction(d.signedTransactionInfo);
    if(!obj(t)||t.environment!=='Production'||t.bundleId!==BUNDLE||
       typeof t.productId!=='string'||!Object.hasOwn(PLANS,t.productId)||
       !id(t.transactionId)||!id(t.originalTransactionId)||
       !time(t.signedDate)||t.signedDate>now+300000||
       !time(t.purchaseDate)||t.purchaseDate>now||
       t.inAppOwnershipType!=='PURCHASED'||
       (t.appAccountToken!=null&&!uuid(t.appAccountToken)))
       return deny('signed_transaction_binding_mismatch');
    const plan=PLANS[t.productId];
    if(plan==='three_day'?(t.type!=='Non-Renewing Subscription'||t.originalTransactionId!==t.transactionId):
      t.type!=='Auto-Renewable Subscription')return deny('signed_product_type_mismatch');
    // An absent appAccountToken can occur with legacy or refund events.
    // Resolve ownership from the already bound durable transaction chain,
    // never from an email, HTTP user, or an unverified notification.
    if(d.signedRenewalInfo!=null){
      if(plan==='three_day'||!signed(d.signedRenewalInfo))return deny('unexpected_signed_renewal');
      const r=await verifier.verifyAndDecodeRenewalInfo(d.signedRenewalInfo);
      if(!obj(r)||r.environment!=='Production'||r.originalTransactionId!==t.originalTransactionId||
         r.productId!==t.productId||!time(r.signedDate)||r.signedDate>now+300000)
        return deny('signed_renewal_binding_mismatch');
    }
    const hasRevocation=t.revocationDate!=null||t.revocationReason!=null||
       t.revocationType!=null||t.revocationPercentage!=null;
    // Do not directly revoke an entire user or even a whole subscription:
    // an older transaction's refund may coexist with a newer paid renewal.
    // Prioritize negative notifications for reconciliation of that exact chain.
    return Object.freeze({...base,action:NEGATIVE.has(n.notificationType)||hasRevocation?
      'priority_reconcile_transaction_chain':'reconcile_transaction_chain',
      productId:t.productId,plan,transactionId:t.transactionId,
      originalTransactionId:t.originalTransactionId,
      signedUserId:t.appAccountToken?.toLowerCase()??null,
      requiresExistingOwnerBinding:true});
   }catch{return deny('notification_signature_or_provider_verification_failed')}
 }});
}
function createAppleNotificationReader({appleRootCAs,appAppleId}={}){
 if(!Array.isArray(appleRootCAs)||!appleRootCAs.length||
    appleRootCAs.some(c=>!Buffer.isBuffer(c)||!c.length)||
    !Number.isSafeInteger(appAppleId)||appAppleId<=0)
   throw Error('missing_apple_notification_configuration');
 const {SignedDataVerifier,Environment}=require('@apple/app-store-server-library');
 const verifier=new SignedDataVerifier(appleRootCAs.map(c=>Buffer.from(c)),true,Environment.PRODUCTION,BUNDLE,appAppleId);
 return createReader({verifier,appAppleId});
}
module.exports={createAppleNotificationReader,_testOnlyCreateReader:createReader};
