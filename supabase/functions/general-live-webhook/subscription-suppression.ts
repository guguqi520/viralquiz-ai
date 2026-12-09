/** Ordinary Live subscription negative-event evidence, not an entitlement writer.
 * Accept only after direct account HMAC verification. All results remain retryable.
 * No metadata-only ownership, no checkout creation, no Stripe writes.
 */
import type Stripe from "npm:stripe@22.0.0";
import {directLiveEvent,LIVE_ACCOUNT} from "./transport.ts";
import type {PrivateInvoiceOwnership} from "./subscription-evidence.ts";

const catalog={
 general_premium_monthly:{price:"price_1Ukjbn6Y3OnFo1tHtILgD77t",product:"prod_VmIBKMsCRI59Iw",amount:999},
 general_premium_annual:{price:"price_1Ukjbp6Y3OnFo1tHLn93KS8w",product:"prod_VmICF9hA8gtdYN",amount:7999},
} as const;
type Plan=keyof typeof catalog;
type Row=Record<string,unknown>;
const row=(x:unknown):Row=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Row:{};
const oid=(x:unknown)=>typeof x==="string"?x:row(x).id;
const id=(x:unknown,p:string):x is string=>typeof x==="string"&&new RegExp("^"+p+"[A-Za-z0-9]+$").test(x);
const epoch=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>0&&x<253402041600;
const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const isPlan=(x:unknown):x is Plan=>typeof x==="string"&&Object.hasOwn(catalog,x);
const subId=(x:Row)=>row(x.parent).type==="subscription_details"?oid(row(row(x.parent).subscription_details).subscription):null;
const scope=(x:unknown,user:string)=>row(x).content_bank==="general_content"&&row(x).adult_access==="false"&&row(x).environment==="live"&&row(x).viralquiz_user_id===user;

export interface LiveSubscriptionNegativeReads {
 account():Promise<unknown>;
 subscription(id:string):Promise<unknown>;
 invoice(id:string):Promise<unknown>;
 customer(id:string):Promise<unknown>;
}
export function makeLiveSubscriptionNegativeReads(s:Stripe):LiveSubscriptionNegativeReads{
 return {account:()=>s.accounts.retrieve(null),subscription:id=>s.subscriptions.retrieve(id),
 invoice:id=>s.invoices.retrieve(id),customer:id=>s.customers.retrieve(id)};
}
type Args={p_event_id:string;p_event_type:"customer.subscription.deleted"|"invoice.payment_failed";
 p_created_at:string;p_user_id:string;p_customer:string;p_plan:null;p_price:null;p_checkout:null;
 p_subscription:string;p_invoice:null;p_start:null;p_end:null;p_reason:"cancellation"|"failed_renewal"};
type Decision={status:"blocked";reason:string;acknowledge:false;grantAccess:false;adultAccess:false}|
 {status:"suppression_evidence_only";args:Args;acknowledge:false;grantAccess:false;adultAccess:false};
const blocked=(reason:string):Decision=>({status:"blocked",reason,acknowledge:false,grantAccess:false,adultAccess:false});

/** Confirm still-current negative provider state before emitting a staging candidate.
 * A failed invoice subsequently paid, or superseded by another invoice, needs
 * separate recovery/reconciliation: never emit a permanent subscription-wide
 * suppression from a stale snapshot. Do not acknowledge those events either.
 * Cancellation-at-period-end is not deletion. Only a terminated subscription
 * qualifies here. Refund/dispute scopes belong to an independent charge verifier.
 */
export async function reconcileLiveSubscriptionNegative(
 signed:unknown,api:LiveSubscriptionNegativeReads,owner:PrivateInvoiceOwnership,now:number
):Promise<Decision>{
 const e=row(signed),snap=row(row(e.data).object);
 const type=e.type;
 if(!directLiveEvent(signed)||!id(e.id,"evt_")||!epoch(e.created)||!epoch(now)||e.created>now||
    (type!=="customer.subscription.deleted"&&type!=="invoice.payment_failed")||snap.livemode!==true)
  return blocked("signed_event_mismatch");
 const cancelled=type==="customer.subscription.deleted";
 const customer=oid(snap.customer),subscription=cancelled?snap.id:subId(snap);
 if(!id(customer,"cus_")||!id(subscription,"sub_")||
    (cancelled?(snap.object!=="subscription"||snap.status!=="canceled"||!epoch(snap.ended_at)||snap.ended_at>e.created):
    (snap.object!=="invoice"||!id(snap.id,"in_")||snap.status!=="open")))
  return blocked("negative_event_shape");
 try{
  if(row(await api.account()).id!==LIVE_ACCOUNT)return blocked("merchant_mismatch");
  const [sRaw,cRaw,bRaw,sbRaw]=await Promise.all([
   api.subscription(subscription),api.customer(customer),owner.binding(customer),owner.subscriptionBinding(subscription)]);
  const s=row(sRaw),c=row(cRaw),b=row(bRaw),sb=row(sbRaw);
  const p=sb.plan_id,user=sb.user_id;
  if(!isPlan(p)||!uuid(user))return blocked("private_binding_missing");
  const rule=catalog[p];
  if(b.user_id!==user||b.stripe_customer_id!==customer||b.stripe_account_id!==LIVE_ACCOUNT||
    sb.stripe_customer_id!==customer||sb.stripe_subscription_id!==subscription||sb.stripe_price_id!==rule.price||
    sb.adult_access!==false||!id(sb.stripe_checkout_id,"cs_live_"))
   return blocked("private_binding_mismatch");
  if(s.id!==subscription||s.object!=="subscription"||s.livemode!==true||oid(s.customer)!==customer||
    !scope(s.metadata,user)||row(s.metadata).viralquiz_plan_id!==p||
    c.id!==customer||c.object!=="customer"||c.livemode!==true||c.deleted===true||!scope(c.metadata,user))
   return blocked("provider_owner_mismatch");
  const items=row(s.items);
  if(items.has_more!==false||!Array.isArray(items.data)||items.data.length!==1)
   return blocked("subscription_items_mismatch");
  const item=row(items.data[0]),price=row(item.price);
  if(price.id!==rule.price||oid(price.product)!==rule.product||item.quantity!==1)
   return blocked("subscription_catalog_mismatch");
  if(cancelled){
   if(s.status!=="canceled"||!epoch(s.ended_at)||s.ended_at!==snap.ended_at)
    return blocked("cancellation_not_confirmed");
  }else{
   // Never let an older failed payment poison a recovered/newer paid interval.
   if(!id(snap.id,"in_")||oid(s.latest_invoice)!==snap.id||!["past_due","unpaid"].includes(String(s.status)))
    return blocked("failed_invoice_stale_or_subscription_recovered");
   const inv=row(await api.invoice(snap.id));
   if(inv.id!==snap.id||inv.object!=="invoice"||inv.livemode!==true||oid(inv.customer)!==customer||
     subId(inv)!==subscription||inv.status!=="open"||inv.billing_reason!=="subscription_cycle"||
     inv.collection_method!=="charge_automatically"||inv.currency!=="aud"||inv.amount_due!==rule.amount||
     inv.amount_paid!==0||inv.amount_remaining!==rule.amount||inv.attempted!==true||
     typeof inv.attempt_count!=="number"||!Number.isSafeInteger(inv.attempt_count)||inv.attempt_count<1)
    return blocked("failed_invoice_not_current");
  }
  return {status:"suppression_evidence_only",acknowledge:false,grantAccess:false,adultAccess:false,args:{
   p_event_id:e.id,p_event_type:type,p_created_at:new Date(e.created*1000).toISOString(),p_user_id:user,
   p_customer:customer,p_plan:null,p_price:null,p_checkout:null,p_subscription:subscription,p_invoice:null,
   p_start:null,p_end:null,p_reason:cancelled?"cancellation":"failed_renewal"}};
 }catch{return blocked("provider_or_private_read_unavailable");}
}
