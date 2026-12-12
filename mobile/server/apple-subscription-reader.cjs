'use strict';
// Environment-bound, server-side App Store receipt evidence. No payment, route,
// database write, finishTransaction, membership grant or adult access.
// Official SDK: @apple/app-store-server-library 3.1.0 (Node 24).
const BUNDLE='com.playviralquiz.mobile';
const PRODUCTS=Object.freeze({monthly:'general_premium_monthly_apple',annual:'general_premium_annual_apple',three_day:'general_pass_3d_apple'});
const PASS_MS=72*60*60*1000;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID=/^[0-9]{1,30}$/;
const JWS=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const denied=reason=>Object.freeze({provider:'apple_storekit',verified:false,reason,entitlementGranted:false,adultAccess:false});
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const signed=x=>typeof x==='string'&&x.length<=65536&&JWS.test(x);
const validId=x=>typeof x==='string'&&ID.test(x);
const validTime=x=>Number.isSafeInteger(x)&&x>0&&x<8640000000000000;
const configuredScope=(environment,appAppleId)=>
 ['Production','Sandbox'].includes(environment)&&
 ((Number.isSafeInteger(appAppleId)&&appAppleId>0)||(environment==='Sandbox'&&appAppleId===undefined));
const appMatches=(value,appAppleId)=>appAppleId===undefined||value===appAppleId;
const owned=(t,user)=>typeof t.appAccountToken==='string'&&UUID.test(t.appAccountToken)&&t.appAccountToken.toLowerCase()===user.toLowerCase();
// Any refund/revocation indicator blocks evidence, including partial refunds.
const unrevoked=t=>t.revocationDate==null&&t.revocationReason==null&&
 t.revocationType==null&&t.revocationPercentage==null;
function transactionMatches(t,user,product,now,environment){
 return object(t)&&t.environment===environment&&t.bundleId===BUNDLE&&
  t.productId===product&&t.type==='Auto-Renewable Subscription'&&
  t.inAppOwnershipType==='PURCHASED'&&owned(t,user)&&
  validId(t.transactionId)&&validId(t.originalTransactionId)&&
  validTime(t.purchaseDate)&&validTime(t.expiresDate)&&
  t.purchaseDate<=now&&t.expiresDate>t.purchaseDate&&
  validTime(t.signedDate)&&t.signedDate<=now+300000&&
  unrevoked(t)&&t.isUpgraded!==true;
}
// A non-renewing subscription has an application-defined duration, not an
// Apple auto-renewable expiry. Use the original signed payment date only.
function readThreeDay(t,user,transactionId,now,environment){
 const product=PRODUCTS.three_day;
 if(!object(t)||t.environment!==environment||t.bundleId!==BUNDLE||
   t.productId!==product||t.type!=='Non-Renewing Subscription'||
   t.inAppOwnershipType!=='PURCHASED'||!owned(t,user)||
   t.transactionId!==transactionId||!validId(t.originalTransactionId)||
   t.originalTransactionId!==transactionId||
   t.transactionReason!=='PURCHASE'||
   !validTime(t.purchaseDate)||!validTime(t.originalPurchaseDate)||
   t.originalPurchaseDate!==t.purchaseDate||t.purchaseDate>now||
   !validTime(t.signedDate)||t.signedDate<t.purchaseDate||t.signedDate>now+300000||
   (t.quantity!=null&&t.quantity!==1)||t.expiresDate!=null||
   !unrevoked(t)||t.isUpgraded===true)
   return denied('nonrenewing_purchase_binding_mismatch');
 const end=t.purchaseDate+PASS_MS;
 if(!validTime(end)||now>=end)return denied('nonrenewing_pass_expired');
 return Object.freeze({provider:'apple_storekit',verified:true,environment,productId:product,plan:'three_day',
   transactionId:t.transactionId,originalTransactionId:t.originalTransactionId,
   periodStart:new Date(t.purchaseDate).toISOString(),periodEnd:new Date(end).toISOString(),
   autoRenewEnabled:false,requiresDurableReconciliation:true,
   entitlementGranted:false,adultAccess:false});
}
// Private dependency boundary for offline tests. Never construct from HTTP
// payloads. Each exported factory fixes one environment for both official SDKs
// and enables online certificate checks. The default preserves Production.
function createReader({client,verifier,appAppleId,environment='Production',clock=Date.now}){
 if(!client||typeof client.getTransactionInfo!=='function'||
   typeof client.getAllSubscriptionStatuses!=='function'||!verifier||
   typeof verifier.verifyAndDecodeTransaction!=='function'||
   typeof verifier.verifyAndDecodeRenewalInfo!=='function'||
    !configuredScope(environment,appAppleId)||typeof clock!=='function')
   throw Error('missing_apple_server_configuration');
 return Object.freeze({
  async read({authenticatedUserId,plan,transactionId}={}){
   if(typeof authenticatedUserId!=='string'||!UUID.test(authenticatedUserId)||
     typeof plan!=='string'||!Object.hasOwn(PRODUCTS,plan)||!validId(transactionId))
     return denied('invalid_request_or_unsupported_product');
   const product=PRODUCTS[plan],now=clock();
   if(!validTime(now))return denied('invalid_server_clock');
   try{
    // Always fetch the authoritative signed record. Never trust client JWS,
    // decoded JSON, client environment, renewal state or expiry.
    const original=await client.getTransactionInfo(transactionId);
    if(!object(original)||!signed(original.signedTransactionInfo))return denied('missing_signed_transaction');
    const seed=await verifier.verifyAndDecodeTransaction(original.signedTransactionInfo);
    if(plan==='three_day')return readThreeDay(seed,authenticatedUserId,transactionId,now,environment);
    // An older transaction may be used to locate current renewal status,
    // but cannot be used to authorize an expired/revoked purchase itself.
    if(!transactionMatches(seed,authenticatedUserId,product,now,environment)||seed.transactionId!==transactionId)
      return denied('transaction_binding_or_product_mismatch');
    const statuses=await client.getAllSubscriptionStatuses(seed.originalTransactionId);
    if(!object(statuses)||statuses.environment!==environment||statuses.bundleId!==BUNDLE||
       !appMatches(statuses.appAppleId,appAppleId)||!Array.isArray(statuses.data)||statuses.data.length>100)
      return denied('invalid_subscription_status_response');
    const matched=[];
    for(const group of statuses.data){
      if(!object(group)||!Array.isArray(group.lastTransactions)||group.lastTransactions.length>100)
        return denied('malformed_subscription_group');
      for(const item of group.lastTransactions){
        if(!object(item)||!validId(item.originalTransactionId))return denied('malformed_subscription_entry');
        if(item.originalTransactionId===seed.originalTransactionId)matched.push(item);
      }
    }
    // Do not filter API statuses to ACTIVE: that could hide revocations,
    // conflicting records or expired subscriptions.
    if(matched.length!==1||matched[0].status!==1)return denied('subscription_not_uniquely_active');
    const last=matched[0];
    if(!signed(last.signedTransactionInfo)||!signed(last.signedRenewalInfo))
      return denied('missing_signed_current_state');
    const current=await verifier.verifyAndDecodeTransaction(last.signedTransactionInfo);
    const renewal=await verifier.verifyAndDecodeRenewalInfo(last.signedRenewalInfo);
    if(!transactionMatches(current,authenticatedUserId,product,now,environment)||
       current.originalTransactionId!==seed.originalTransactionId||
       current.purchaseDate<seed.purchaseDate||now>=current.expiresDate||
       !object(renewal)||renewal.environment!==environment||
       renewal.originalTransactionId!==current.originalTransactionId||
       renewal.productId!==product||![0,1].includes(renewal.autoRenewStatus)||
       renewal.isInBillingRetryPeriod===true||!validTime(renewal.signedDate)||
       renewal.signedDate>now+300000)
       return denied('current_signed_state_not_eligible');
    return Object.freeze({provider:'apple_storekit',verified:true,environment,productId:product,plan,
      transactionId:current.transactionId,originalTransactionId:current.originalTransactionId,
      periodStart:new Date(current.purchaseDate).toISOString(),periodEnd:new Date(current.expiresDate).toISOString(),
      autoRenewEnabled:renewal.autoRenewStatus===1,requiresDurableReconciliation:true,
      entitlementGranted:false,adultAccess:false});
   }catch{return denied('provider_or_signature_verification_failed')}
  }
 });
}
function createConfiguredReader({signingKey,keyId,issuerId,appleRootCAs,appAppleId}={},environment){
 if(typeof signingKey!=='string'||!signingKey.includes('-----BEGIN PRIVATE KEY-----')||
   typeof keyId!=='string'||!/^[A-Z0-9]{10}$/.test(keyId)||
   typeof issuerId!=='string'||!UUID.test(issuerId)||
   !configuredScope(environment,appAppleId)||
   !Array.isArray(appleRootCAs)||!appleRootCAs.length||
   appleRootCAs.some(c=>!Buffer.isBuffer(c)||!c.length))
   throw Error('missing_apple_server_configuration');
 const {AppStoreServerAPIClient,SignedDataVerifier,Environment}=require('@apple/app-store-server-library');
 // Keys and preinstalled trusted Apple DER roots are exclusively server-owned.
 // No automatic fallback, client environment, or client-supplied certificates.
 // Apple's SDK permits an omitted appAppleId in Sandbox. An explicitly supplied
 // ID is still pinned in the authoritative status response by this reader.
 const sdkEnvironment=environment==='Sandbox'?Environment.SANDBOX:Environment.PRODUCTION;
 const client=new AppStoreServerAPIClient(signingKey,keyId,issuerId,BUNDLE,sdkEnvironment);
 const verifier=new SignedDataVerifier(appleRootCAs.map(c=>Buffer.from(c)),true,sdkEnvironment,BUNDLE,appAppleId);
 return createReader({client,verifier,appAppleId,environment});
}
function createAppleSubscriptionReader(config){return createConfiguredReader(config,'Production')}
function createAppleSandboxSubscriptionReader(config){return createConfiguredReader(config,'Sandbox')}
module.exports={createAppleSubscriptionReader,createAppleSandboxSubscriptionReader,_testOnlyCreateReader:createReader};
