/* Ordinary-only native app purchase verification CONTRACT.
 * This module does NOT talk to Google/Apple, sell anything or grant access.
 * Store purchase tokens must be verified on a trusted server against the
 * logged-in user and the provider's signed purchase state.
 */
(function(root){"use strict";
 const allowed=Object.freeze({
  android:Object.freeze({
   monthly:"general_premium_monthly_google",
   annual:"general_premium_annual_google",
   three_day:"general_pass_3d_google"
  }),
  ios:Object.freeze({
   monthly:"general_premium_monthly_apple",
   annual:"general_premium_annual_apple",
   three_day:"general_pass_3d_apple"
  })
 });
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 function describe(request){
  if(!request||typeof request!=="object"||Array.isArray(request))return null;
  const {platform,product,userId}=request;
  if(!Object.prototype.hasOwnProperty.call(allowed,platform))return null;
  if(!["monthly","annual","three_day"].includes(product)||typeof userId!=="string"||!uuid.test(userId))return null;
  // Must be registered independently with each store before enabling purchase.
  return Object.freeze({platform,storeProductId:allowed[platform][product],
   authenticatedUserId:userId,product,
   clientEntitlementGranted:false,adultEntitlementGranted:false,
   verificationRequired:"server_provider_receipt_validation"});
 }
 function assessServerResult(value,request){
  // A web client must NEVER turn a purchase acknowledgement into access.
  if(!describe(request)||!value||typeof value!=="object"||Array.isArray(value))return false;
  // Native receipt verification will replace this permanent false guard
  // only after both server and store product registrations pass review.
  return false;
 }
 const api=Object.freeze({describe,assessServerResult});
 root.VQStorePurchaseContract=api;
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
