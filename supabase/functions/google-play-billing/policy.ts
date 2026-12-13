// Google Play receipt policy. No network, credentials, database or client grants.
export const PACKAGE = "com.playviralquiz.mobile";
export const PRODUCTS = Object.freeze({monthly:"general_premium_monthly_google",annual:"general_premium_annual_google",three_day:"general_pass_3d_google",remove_ads:"general_remove_ads_google"});
export const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
// Provider tokens are opaque and can contain ':' and base64 punctuation.
// They are length-bounded, never interpreted as URLs, and always URL-encoded.
export const TOKEN = /^[\x21-\x7e]{8,4096}$/;
export const HASH = /^[0-9a-f]{64}$/;
export const ORIGINS = new Set(["https://localhost","https://playviralquiz.com"]);
const ID = /^[a-z][a-z0-9-]{0,62}$/;
const ORDER = /^GPA\.[A-Za-z0-9.-]{5,128}$/;
export const object = (v:unknown):v is Record<string,any> => v!==null&&typeof v==="object"&&!Array.isArray(v);
export type Catalog = {monthly:{productId:string;basePlanId:string};annual:{productId:string;basePlanId:string};three_day:{productId:string;purchaseOptionId:string};remove_ads?:{productId:string;purchaseOptionId:string}};
export type Receipt = {decision:"verified"|"pending"|"revoked"|"denied";reason:string;productId:string;environment:"production"|"test";observedAt:string;orderId?:string;periodStart?:string;periodEnd?:string;acknowledged?:boolean;autoRenew?:boolean;linkedPurchaseToken?:string};
export function catalogFrom(value:unknown):Catalog|null {
 if(!object(value)||!["annual,monthly,three_day","annual,monthly,remove_ads,three_day"].includes(Object.keys(value).sort().join()))return null;
 for(const [plan,id] of Object.entries(PRODUCTS)){
  if(plan==="remove_ads"&&!Object.hasOwn(value,plan))continue;
  const p=value[plan],field=plan==="three_day"||plan==="remove_ads"?"purchaseOptionId":"basePlanId";
  if(!object(p)||Object.keys(p).sort().join()!==[field,"productId"].sort().join()||p.productId!==id||typeof p[field]!=="string"||!ID.test(p[field]))return null;
 }
 return value as Catalog;
}
export function planFor(productId:unknown):keyof Catalog|null {
 return typeof productId==="string"?(Object.keys(PRODUCTS) as Array<keyof Catalog>).find(k=>PRODUCTS[k]===productId)??null:null;
}
function instant(v:unknown):number {
 if(typeof v!=="string"||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(v))return NaN;
 return Date.parse(v);
}
function bindingEqual(actual:unknown,expected:string):boolean {
 if(typeof actual!=="string"||!HASH.test(actual)||!HASH.test(expected))return false;
 let diff=0;for(let i=0;i<64;i++)diff|=actual.charCodeAt(i)^expected.charCodeAt(i);return diff===0;
}
// Google supplies the old binding only until a Play Store resubscription is
// acknowledged. Never infer this identity from the app's request or a raw token.
export function providerAccount(body:unknown,productId:string):{binding:string;restoreOnAcknowledgement:boolean;expiredPurchaseToken?:string}|null {
 if(!object(body)||!planFor(productId))return null;
 if(productId===PRODUCTS.three_day||productId===PRODUCTS.remove_ads){const binding=body.obfuscatedExternalAccountId;return typeof binding==="string"&&HASH.test(binding)?{binding,restoreOnAcknowledgement:false}:null;}
 if(body.externalAccountIdentifiers!=null&&!object(body.externalAccountIdentifiers))return null;
 const direct=body.externalAccountIdentifiers?.obfuscatedExternalAccountId;
 if(object(body.externalAccountIdentifiers)&&Object.hasOwn(body.externalAccountIdentifiers,"obfuscatedExternalAccountId")&&(typeof direct!=="string"||!HASH.test(direct)))return null;
 const context=body.outOfAppPurchaseContext;
 if(context!=null){
  if(body.kind!=="androidpublisher#subscriptionPurchaseV2"||body.acknowledgementState!=="ACKNOWLEDGEMENT_STATE_PENDING"||!object(context)||!object(context.expiredExternalAccountIdentifiers)||typeof context.expiredPurchaseToken!=="string"||!TOKEN.test(context.expiredPurchaseToken)||body.linkedPurchaseToken!=null)return null;
  const expired=context.expiredExternalAccountIdentifiers.obfuscatedExternalAccountId;
  if(typeof expired!=="string"||!HASH.test(expired)||(direct!=null&&!bindingEqual(direct,expired)))return null;
  return {binding:expired,restoreOnAcknowledgement:true,expiredPurchaseToken:context.expiredPurchaseToken};
 }
 return typeof direct==="string"&&HASH.test(direct)?{binding:direct,restoreOnAcknowledgement:false}:null;
}
export function assessReceipt(body:unknown,productId:string,expectedAccount:string,catalog:Catalog,now:number):Receipt {
 const plan=planFor(productId),b=object(body)?body:null;
 const base={productId,environment:(b&&(b.testPurchase!=null||b.testPurchaseContext!=null)?"test":"production") as "test"|"production",observedAt:Number.isSafeInteger(now)?new Date(now).toISOString():""};
 const result=(decision:Receipt["decision"],reason:string,extra:Partial<Receipt>={}):Receipt=>({...base,decision,reason,...extra});
 if(!plan||!b||!Number.isSafeInteger(now)||!catalogFrom(catalog))return result("denied","malformed_provider_response");
 const account=providerAccount(b,productId);
 if(!account||!bindingEqual(account.binding,expectedAccount))return result("denied","account_binding_mismatch");
 const acknowledged=b.acknowledgementState==="ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED";
 if(!["ACKNOWLEDGEMENT_STATE_PENDING","ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED"].includes(b.acknowledgementState))return result("denied","unknown_acknowledgement_state");
 if(plan==="three_day"||plan==="remove_ads"){
  const oneTimeCatalog=catalog[plan];
  if(!oneTimeCatalog)return result("denied","unapproved_one_time_product");
  const state=b.purchaseStateContext?.purchaseState;
  if(!Array.isArray(b.productLineItem)||b.productLineItem.length!==1)return result("denied","malformed_pass");
  const item=b.productLineItem[0],offer=item?.productOfferDetails;
  if(item?.productId!==productId||!object(offer)||offer.purchaseOptionId!==oneTimeCatalog.purchaseOptionId||offer.offerId!=null||offer.rentOfferDetails!=null||offer.preorderOfferDetails!=null||offer.quantity!==1)return result("denied","unapproved_pass_offer_or_refund");
  if(state==="PENDING")return result("pending","payment_pending");
  if(state==="CANCELLED")return result("revoked","payment_cancelled",{orderId:typeof b.orderId==="string"&&ORDER.test(b.orderId)?b.orderId:undefined});
  if(state!=="PURCHASED")return result("denied","malformed_pass");
  if(item?.productId!==productId||!object(offer)||offer.purchaseOptionId!==oneTimeCatalog.purchaseOptionId||offer.offerId!=null||offer.rentOfferDetails!=null||offer.preorderOfferDetails!=null||offer.quantity!==1||![0,1].includes(offer.refundableQuantity)||offer.consumptionState!=="CONSUMPTION_STATE_YET_TO_BE_CONSUMED")return result("denied","unapproved_pass_offer_or_refund");
  if(typeof b.orderId!=="string"||!ORDER.test(b.orderId))return result("denied","missing_order");
  if(offer.refundableQuantity===0)return result("revoked",plan==="remove_ads"?"purchase_refunded":"pass_refunded",{orderId:b.orderId});
  const start=instant(b.purchaseCompletionTime),end=start+72*3600000;
  if(!Number.isFinite(start)||start>now)return result("denied","invalid_purchase_time");
  if(plan==="remove_ads")return result("verified","paid",{orderId:b.orderId,periodStart:new Date(start).toISOString(),acknowledged,autoRenew:false});
  if(end<=now)return result("revoked","period_expired",{orderId:b.orderId});
  return result("verified","paid",{orderId:b.orderId,periodStart:new Date(start).toISOString(),periodEnd:new Date(end).toISOString(),acknowledged,autoRenew:false});
 }
 if(b.kind!=="androidpublisher#subscriptionPurchaseV2")return result("denied","malformed_subscription");
 if(!Array.isArray(b.lineItems)||b.lineItems.length!==1)return result("denied","ambiguous_subscription_items");
 const item=b.lineItems[0];
 if(!object(item)||item.productId!==productId||!object(item.offerDetails)||item.offerDetails.basePlanId!==catalog[plan].basePlanId||item.offerDetails.offerId!=null||item.prepaidPlan!=null)return result("denied","unapproved_subscription_offer");
 const state=b.subscriptionState;
 if(state==="SUBSCRIPTION_STATE_PENDING")return result("pending","payment_pending");
 if(["SUBSCRIPTION_STATE_EXPIRED","SUBSCRIPTION_STATE_ON_HOLD","SUBSCRIPTION_STATE_PAUSED","SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED"].includes(state))return result("revoked","subscription_not_current");
 // Cancellation stops renewal; Google's future expiry still represents paid
 // access, including developer/system cancellations. Replacement is different:
 // its old token must not keep a second entitlement alive.
 const cancellation=b.canceledStateContext;
 const cancellationKind=object(cancellation)&&Object.keys(cancellation).length===1?Object.keys(cancellation)[0]:"";
 const canceledWithoutReplacement=state==="SUBSCRIPTION_STATE_CANCELED"&&["userInitiatedCancellation","systemInitiatedCancellation","developerInitiatedCancellation"].includes(cancellationKind)&&object(cancellation[cancellationKind]);
 if(!["SUBSCRIPTION_STATE_ACTIVE","SUBSCRIPTION_STATE_IN_GRACE_PERIOD"].includes(state)&&!canceledWithoutReplacement)return result("revoked","subscription_revoked_or_replaced");
 // Google may omit the default false boolean after cancellation. Normalize
 // only this recognized state with an actual plan; explicit invalid values
 // and an absent flag on active/grace-period subscriptions remain rejected.
 const autoRenew=canceledWithoutReplacement&&object(item.autoRenewingPlan)&&!Object.hasOwn(item.autoRenewingPlan,"autoRenewEnabled")?false:item.autoRenewingPlan?.autoRenewEnabled;
 if(!object(item)||item.productId!==productId||!object(item.autoRenewingPlan)||typeof autoRenew!=="boolean"||(canceledWithoutReplacement&&autoRenew)||item.prepaidPlan!=null||item.deferredItemReplacement!=null||item.deferredItemRemoval!=null||item.itemReplacement!=null||!object(item.offerDetails)||item.offerDetails.basePlanId!==catalog[plan].basePlanId||item.offerDetails.offerId!=null)return result("denied","unapproved_subscription_offer");
 if(typeof item.latestSuccessfulOrderId!=="string"||!ORDER.test(item.latestSuccessfulOrderId))return result("denied","missing_order");
 const start=instant(b.startTime),end=instant(item.expiryTime);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start>now||start>=end)return result("denied","invalid_subscription_period");
 if(end<=now)return result("revoked","period_expired",{orderId:item.latestSuccessfulOrderId});
 if(b.linkedPurchaseToken!=null&&(typeof b.linkedPurchaseToken!=="string"||!TOKEN.test(b.linkedPurchaseToken)))return result("denied","invalid_linked_token");
 return result("verified","paid",{orderId:item.latestSuccessfulOrderId,periodStart:new Date(start).toISOString(),periodEnd:new Date(end).toISOString(),acknowledged,autoRenew,...(b.linkedPurchaseToken?{linkedPurchaseToken:b.linkedPurchaseToken}:{})});
}
export async function sha256(value:string):Promise<string>{return [...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)))].map(x=>x.toString(16).padStart(2,"0")).join("");}
export async function accountBinding(userId:string,secret:string):Promise<string>{
 if(!UUID.test(userId)||!HASH.test(secret))throw Error("invalid_binding_configuration");
 const bytes=Uint8Array.from(secret.match(/../g)!,x=>parseInt(x,16));
 const key=await crypto.subtle.importKey("raw",bytes,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return [...new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode("viralquiz-google-account-v1:"+userId.toLowerCase())))].map(x=>x.toString(16).padStart(2,"0")).join("");
}
