/** Verify a signed TEST subscription refund or dispute against fresh Stripe evidence.
 * This is deliberately separate from payment fulfillment and cannot grant access.
 */
export type NegativeEventType="charge.refunded"|"charge.dispute.created";
export interface SubscriptionNegativeEvidence{
 eventId:string;eventType:NegativeEventType;eventLive:boolean;
 chargeId:string;chargeLive:boolean;chargePaid:boolean;chargeStatus:string;
 chargeAmount:number;chargeCurrency:string;chargeRefundedAmount:number;
 chargeDisputed:boolean;chargeIntent:string|null;chargeCustomer:string|null;
 intentId:string;intentLive:boolean;intentStatus:string;
 intentAmount:number;intentCustomer:string|null;intentCharge:string|null;
 invoiceId:string;invoiceLive:boolean;invoiceStatus:string;
 invoiceAmountPaid:number;invoiceCurrency:string;invoiceCustomer:string|null;
 invoiceSubscription:string|null;invoicePaymentStatus:string;
 subscriptionId:string;subscriptionLive:boolean;subscriptionCustomer:string|null;
 subscriptionPrice:string;subscriptionProduct:string;subscriptionQuantity:number;
 subscriptionMetadata:Record<string,string>;
 customerId:string;customerLive:boolean;customerMetadata:Record<string,string>;
 boundUserId:string|null;priorVerifiedInvoice:boolean;
}
export type Result={ok:boolean;reason:string;userId?:string;sourceType?:string};
const rule:Record<string,{price:string;product:string;amount:number}>={
 general_premium_monthly:{price:"price_1UkMGB6Y3OnFo1tHOvAEd9sB",product:"prod_Vlu48jLEtwEKfp",amount:999},
 general_premium_annual:{price:"price_1UkMGD6Y3OnFo1tHq0iZDVBn",product:"prod_Vlu4V8z0z2f5Dm",amount:7999}
};
const match=(v:unknown,p:string)=>typeof v==="string"&&new RegExp("^"+p+"[A-Za-z0-9]+$").test(v);
const uuid=(v:unknown)=>typeof v==="string"&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
export function verifySubscriptionNegative(e:SubscriptionNegativeEvidence):Result{
 const no=(reason:string):Result=>({ok:false,reason});
 if(!match(e.eventId,"evt_")||e.eventId.length<12||
    !["charge.refunded","charge.dispute.created"].includes(e.eventType)||
    !match(e.chargeId,"ch_")||!match(e.invoiceId,"in_")||
    !match(e.subscriptionId,"sub_")||!match(e.customerId,"cus_")||
    !match(e.intentId,"pi_"))return no("invalid_event_locators");
 if(e.eventLive!==false||e.chargeLive!==false||e.intentLive!==false||
    e.invoiceLive!==false||e.subscriptionLive!==false||e.customerLive!==false)
    return no("live_mode_not_allowed");
 const r=rule[e.subscriptionMetadata.viralquiz_plan_id];
 if(!r||e.subscriptionPrice!==r.price||e.subscriptionProduct!==r.product||
    e.subscriptionQuantity!==1)return no("wrong_subscription_plan");
 if(e.chargeStatus!=="succeeded"||e.chargePaid!==true||
    e.chargeAmount!==r.amount||e.chargeCurrency!=="aud"||
    e.chargeIntent!==e.intentId||e.chargeCustomer!==e.customerId||
    e.intentStatus!=="succeeded"||e.intentAmount!==r.amount||
    e.intentCharge!==e.chargeId||e.intentCustomer!==e.customerId)
    return no("charge_or_intent_not_verified");
 if(e.eventType==="charge.refunded"&&
   (!Number.isSafeInteger(e.chargeRefundedAmount)||e.chargeRefundedAmount<=0||
     e.chargeRefundedAmount>r.amount))return no("refund_not_verified");
 if(e.eventType==="charge.dispute.created"&&e.chargeDisputed!==true)
   return no("dispute_not_verified");
 if(e.invoiceStatus!=="paid"||e.invoicePaymentStatus!=="paid"||
    e.invoiceAmountPaid!==r.amount||e.invoiceCurrency!=="aud"||
    e.invoiceCustomer!==e.customerId||e.invoiceSubscription!==e.subscriptionId||
    e.subscriptionCustomer!==e.customerId)
   return no("paid_invoice_not_verified");
 if(e.subscriptionMetadata.viralquiz_scope!=="general_audience_only"||
    e.subscriptionMetadata.adult_access!=="false"||
    e.customerMetadata.viralquiz_scope!=="general_audience_only"||
    e.customerMetadata.environment!=="test"||
    e.customerMetadata.adult_access!=="false"||
    !uuid(e.boundUserId)||e.boundUserId!==e.subscriptionMetadata.viralquiz_user_id||
    e.boundUserId!==e.customerMetadata.viralquiz_user_id||
    e.priorVerifiedInvoice!==true)
    return no("verified_account_or_receipt_missing");
 return {ok:true,reason:"verified_original_test_subscription_payment",
   userId:e.boundUserId!,sourceType:e.eventType==="charge.refunded"?"charge_refunded":"charge_disputed"};
}
