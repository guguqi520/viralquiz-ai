'use strict';
// Server-only Google Play subscription evidence reader. No HTTP route,
// database writes, purchase acknowledgement, entitlement or release switch.
// Never bundle this module or its server OAuth/HMAC credentials in the app.
// Google API: https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptionsv2/get
const {createHmac, timingSafeEqual, createHash}=require('node:crypto');
const PACKAGE='com.playviralquiz.mobile';
const PRODUCTS=Object.freeze({
  monthly:'general_premium_monthly_google',
  annual:'general_premium_annual_google'
});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN=/^[A-Za-z0-9._~-]{8,4096}$/;
const order=/^GPA\.[A-Za-z0-9.-]{5,128}$/;
const denied=(reason)=>Object.freeze({provider:'google_play',verified:false,
  reason,entitlementGranted:false,adultAccess:false});
function accountBinding(userId,secret){
  if(typeof userId!=='string'||!UUID.test(userId)||!Buffer.isBuffer(secret)||secret.length<32)
    throw Error('invalid_server_account_binding');
  return createHmac('sha256',secret).update('viralquiz-google-account-v1:'+userId.toLowerCase()).digest('hex');
}
function equalBinding(actual,expected){
  return typeof actual==='string'&&/^[0-9a-f]{64}$/.test(actual)&&
    timingSafeEqual(Buffer.from(actual,'hex'),Buffer.from(expected,'hex'));
}
function time(value){
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(value))return NaN;
  return Date.parse(value);
}
// Construct exclusively in trusted server code with a server-owned OAuth
// credential supplier (androidpublisher scope) and authenticated user UUID.
// Never accept these dependencies, identity, mode or package from request JSON.
function createGoogleSubscriptionReader({getAccessToken,bindingSecret,fetchImpl=globalThis.fetch,clock=Date.now}){
  if(typeof getAccessToken!=='function'||typeof fetchImpl!=='function'||
      typeof clock!=='function'||!Buffer.isBuffer(bindingSecret)||bindingSecret.length<32)
    throw Error('missing_server_configuration');
  const secret=Buffer.from(bindingSecret);
  return Object.freeze({
    accountBindingForAuthenticatedUser(userId){return accountBinding(userId,secret)},
    // Separate one-time product API. Expiry is anchored to Google's completed
    // payment time, never first app use or replay of the purchase token.
    // https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.productsv2
    async readPass({authenticatedUserId,token}={}){
      if(typeof token!=='string'||!TOKEN.test(token))return denied('invalid_request_or_unsupported_product');
      let expected;
      try{expected=accountBinding(authenticatedUserId,secret)}catch{return denied('invalid_authenticated_user')}
      let body;
      try{
        const oauth=await getAccessToken();
        if(typeof oauth!=='string'||!/^[A-Za-z0-9._~-]{10,8192}$/.test(oauth))return denied('provider_credentials_unavailable');
        const response=await fetchImpl(
          'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/'+
          PACKAGE+'/purchases/productsv2/tokens/'+encodeURIComponent(token),
          {method:'GET',headers:{Authorization:'Bearer '+oauth,Accept:'application/json'},
           redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
        if(!response||response.status!==200||!response.ok)return denied('provider_lookup_failed');
        body=await response.json();
      }catch{return denied('provider_lookup_failed')}
      const now=clock(),productId='general_pass_3d_google';
      if(!Number.isSafeInteger(now)||!body||typeof body!=='object'||Array.isArray(body))
        return denied('malformed_provider_response');
      if(body.testPurchaseContext!=null)return denied('test_purchase_not_production');
      if(!equalBinding(body.obfuscatedExternalAccountId,expected))return denied('account_binding_mismatch');
      if(body.purchaseStateContext?.purchaseState!=='PURCHASED')return denied('pass_not_paid');
      if(typeof body.orderId!=='string'||!order.test(body.orderId))return denied('missing_order');
      if(!Array.isArray(body.productLineItem)||body.productLineItem.length!==1)
        return denied('ambiguous_line_items');
      const item=body.productLineItem[0],offer=item?.productOfferDetails;
      // One pass per purchase; no stacking, rental, preorder or promotions.
      // Exact purchaseOptionId still requires merchant catalog verification.
      if(item?.productId!==productId||!offer||offer.quantity!==1||offer.refundableQuantity!==1||
         typeof offer.purchaseOptionId!=='string'||!offer.purchaseOptionId.trim()||
         offer.offerId!=null||offer.rentOfferDetails!=null||offer.preorderOfferDetails!=null)
        return denied('pass_product_quantity_or_refund_not_eligible');
      // Consumed tokens require a future durable ledger reconciliation;
      // they cannot create a new initial grant.
      if(offer.consumptionState!=='CONSUMPTION_STATE_YET_TO_BE_CONSUMED')
        return denied('pass_already_consumed_or_unknown');
      if(!['ACKNOWLEDGEMENT_STATE_PENDING','ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'].includes(body.acknowledgementState))
        return denied('unknown_acknowledgement_state');
      const start=time(body.purchaseCompletionTime),end=start+72*60*60*1000;
      if(!Number.isFinite(start)||!Number.isFinite(end)||!(start<=now&&now<end))
        return denied('pass_period_not_current');
      // No grant. Durable worker must bind unique order/token, reconcile
      // voids and RTDN, confirm catalog, persist before acknowledge/consume.
      return Object.freeze({provider:'google_play',verified:true,productId,plan:'three_day',
        purchaseOptionId:offer.purchaseOptionId,periodStart:new Date(start).toISOString(),
        periodEnd:new Date(end).toISOString(),autoRenewEnabled:false,
        acknowledged:body.acknowledgementState==='ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
        tokenFingerprint:createHash('sha256').update(token).digest('hex'),
        orderId:body.orderId,requiresDurableReconciliation:true,
        entitlementGranted:false,adultAccess:false});
    },
    async read({authenticatedUserId,plan,token}={}){
      if(typeof plan!=='string'||!Object.hasOwn(PRODUCTS,plan)||
         typeof token!=='string'||!TOKEN.test(token))return denied('invalid_request_or_unsupported_product');
      let expected;
      try{expected=accountBinding(authenticatedUserId,secret)}catch{return denied('invalid_authenticated_user')}
      // Exactly one read of the fixed Google host/package; no client URL,
      // query overrides, redirect following, token logging or POST.
      let body;
      try{
        const oauth=await getAccessToken();
        if(typeof oauth!=='string'||!/^[A-Za-z0-9._~-]{10,8192}$/.test(oauth))return denied('provider_credentials_unavailable');
        const response=await fetchImpl(
          'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/'+
          PACKAGE+'/purchases/subscriptionsv2/tokens/'+encodeURIComponent(token),
          {method:'GET',headers:{Authorization:'Bearer '+oauth,Accept:'application/json'},
           redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
        if(!response||response.status!==200||!response.ok)return denied('provider_lookup_failed');
        body=await response.json();
      }catch{return denied('provider_lookup_failed')}
      const now=clock();
      if(!Number.isSafeInteger(now)||!body||typeof body!=='object'||Array.isArray(body)||
         body.kind!=='androidpublisher#subscriptionPurchaseV2')return denied('malformed_provider_response');
      // Google sets testPurchase on license-tester purchases; never accept
      // them as ordinary paid production evidence.
      if(body.testPurchase!=null)return denied('test_purchase_not_production');
      if(!equalBinding(body.externalAccountIdentifiers?.obfuscatedExternalAccountId,expected))
        return denied('account_binding_mismatch');
      const state=body.subscriptionState;
      const canceledByUser=state==='SUBSCRIPTION_STATE_CANCELED'&&
         body.canceledStateContext?.userInitiatedCancellation!=null&&
         body.canceledStateContext?.systemInitiatedCancellation==null&&
         body.canceledStateContext?.developerInitiatedCancellation==null&&
         body.canceledStateContext?.replacementCancellation==null;
      if(state!=='SUBSCRIPTION_STATE_ACTIVE'&&!canceledByUser)return denied('subscription_state_not_eligible');
      if(!Array.isArray(body.lineItems)||body.lineItems.length!==1)return denied('ambiguous_line_items');
      const item=body.lineItems[0];
      if(!item||item.productId!==PRODUCTS[plan]||!item.autoRenewingPlan||
         typeof item.autoRenewingPlan.autoRenewEnabled!=='boolean'||
         (canceledByUser&&item.autoRenewingPlan.autoRenewEnabled!==false)||
         item.prepaidPlan!=null||item.deferredItemReplacement!=null||
         item.deferredItemRemoval!=null||item.itemReplacement!=null||
         typeof item.latestSuccessfulOrderId!=='string'||!order.test(item.latestSuccessfulOrderId))
        return denied('product_or_order_not_eligible');
      const start=time(body.startTime),end=time(item.expiryTime);
      if(!Number.isFinite(start)||!Number.isFinite(end)||!(start<=now&&now<end))
        return denied('subscription_period_not_current');
      if(!['ACKNOWLEDGEMENT_STATE_PENDING','ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'].includes(body.acknowledgementState))
        return denied('unknown_acknowledgement_state');
      // A successful provider lookup is NOT a grant. The durable worker still
      // must enforce token ownership, linked-token replacement, RTDN,
      // voided orders/refunds, offer/base-plan configuration and acknowledgement.
      // A user cancellation retains the already-current period, not renewal.
      return Object.freeze({provider:'google_play',verified:true,
        productId:item.productId,plan,periodStart: new Date(start).toISOString(),
        periodEnd:new Date(end).toISOString(),autoRenewEnabled:item.autoRenewingPlan.autoRenewEnabled,
        acknowledged:body.acknowledgementState==='ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
        tokenFingerprint:createHash('sha256').update(token).digest('hex'),
        orderId:item.latestSuccessfulOrderId,requiresDurableReconciliation:true,
        entitlementGranted:false,adultAccess:false});
    }
  });
}
module.exports={createGoogleSubscriptionReader};
