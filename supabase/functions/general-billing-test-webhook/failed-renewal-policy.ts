/** Offline-testable Stripe TEST renewal-failure ownership and payment checks.
 * A failed *future* renewal is an audit record, never grounds to revoke
 * an earlier paid period. The SQL reader excludes this event from revocation.
 */
export interface FailedRenewalEvidence {
 eventId:string; invoiceId:string; invoiceLive:boolean; invoiceStatus:string|null;
 invoicePaid:boolean; reason:string|null; collection:string|null;
 currency:string; amountDue:number; amountPaid:number; remaining:number;
 customerId:string|null; subscriptionId:string|null;
 subscriptionLive:boolean; subscriptionStatus:string; subscriptionCustomer:string|null;
 subscriptionMetadata:Record<string,string>; itemPrice:string|null;
 itemProduct:string|null; quantity:number;
 customerLive:boolean; customerDeleted:boolean;
 customerMetadata:Record<string,string>;
 verifiedUser:string|null;
}
export type Decision={ok:boolean;reason:string;userId?:string;customerId?:string;subscriptionId?:string};
const rules:Record<string,{price:string;product:string;amount:number}>={
 general_premium_monthly:{price:"price_1UkMGB6Y3OnFo1tHOvAEd9sB",product:"prod_Vlu48jLEtwEKfp",amount:999},
 general_premium_annual:{price:"price_1UkMGD6Y3OnFo1tHq0iZDVBn",product:"prod_Vlu4V8z0z2f5Dm",amount:7999}
};
const id=(s:string|null,prefix:string)=>typeof s==="string"&&
 new RegExp("^"+prefix+"[A-Za-z0-9]+$").test(s);
const uuid=(s:unknown)=>typeof s==="string"&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s);
export function verifyFailedRenewal(e:FailedRenewalEvidence):Decision{
 const deny=(reason:string):Decision=>({ok:false,reason});
 if(!id(e.eventId,"evt_")||e.eventId.length<12||!id(e.invoiceId,"in_"))
  return deny("invalid_signed_event");
 if(e.invoiceLive!==false||e.invoiceStatus!=="open"||e.invoicePaid!==false||
    e.reason!=="subscription_cycle"||e.collection!=="charge_automatically"||
    e.currency!=="aud"||e.amountPaid!==0||e.remaining!==e.amountDue||
    !id(e.customerId,"cus_")||!id(e.subscriptionId,"sub_"))
  return deny("renewal_invoice_not_independently_unpaid");
 const plan=e.subscriptionMetadata.viralquiz_plan_id;
 const rule=rules[plan];
 if(!rule||e.amountDue!==rule.amount)return deny("renewal_wrong_plan_or_amount");
 if(e.subscriptionLive!==false||!["active","past_due","unpaid"].includes(e.subscriptionStatus)||
    e.subscriptionCustomer!==e.customerId||
    e.subscriptionMetadata.viralquiz_scope!=="general_audience_only"||
    e.subscriptionMetadata.adult_access!=="false"||
    e.itemPrice!==rule.price||e.itemProduct!==rule.product||e.quantity!==1)
  return deny("subscription_identity_or_plan_mismatch");
 if(e.customerLive!==false||e.customerDeleted!==false||
    e.customerMetadata.environment!=="test"||
    e.customerMetadata.viralquiz_scope!=="general_audience_only"||
    e.customerMetadata.adult_access!=="false"||
    !uuid(e.customerMetadata.viralquiz_user_id)||
    e.customerMetadata.viralquiz_user_id!==e.subscriptionMetadata.viralquiz_user_id||
    e.verifiedUser!==e.customerMetadata.viralquiz_user_id)
  return deny("customer_bound_user_not_verified");
 return {ok:true,reason:"verified_unpaid_renewal_only",userId:e.verifiedUser!,
         customerId:e.customerId!,subscriptionId:e.subscriptionId!};
}
