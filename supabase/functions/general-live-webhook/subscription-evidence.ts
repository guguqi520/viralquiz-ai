/** Read-only ordinary LIVE invoice reconciliation. No grants or acknowledgements.
 * Only called with a direct-account HMAC-verified invoice.paid event.
 * Stripe v22 uses invoice.parent, pricing.price_details and invoicePayments.
 */
import type Stripe from "npm:stripe@22.0.0";
import {directLiveEvent,LIVE_ACCOUNT} from "./transport.ts";
const CATALOG={
 general_premium_monthly:{price:"price_1Ukjbn6Y3OnFo1tHtILgD77t",product:"prod_VmIBKMsCRI59Iw",amount:999,interval:"month"},
 general_premium_annual:{price:"price_1Ukjbp6Y3OnFo1tHLn93KS8w",product:"prod_VmICF9hA8gtdYN",amount:7999,interval:"year"},
} as const;
type Plan=keyof typeof CATALOG;
type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const id=(v:unknown,p:string):v is string=>typeof v==="string"&&new RegExp("^"+p+"[A-Za-z0-9]+$").test(v);
const oid=(v:unknown):unknown=>typeof v==="string"?v:row(v).id;
const epoch=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0&&v<253402041600;
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const plan=(v:unknown):v is Plan=>typeof v==="string"&&Object.hasOwn(CATALOG,v);
const scope=(v:unknown)=>row(v).content_bank==="general_content"&&row(v).adult_access==="false";
const planScope=(v:unknown,p:Plan)=>scope(v)&&row(v).viralquiz_plan_id===p;
const live=(v:Row)=>v.livemode===true;
const zeroAmounts=(v:unknown)=>Array.isArray(v)&&v.every(x=>row(x).amount===0);
const single=(v:unknown):Row=>{const r=row(v);return r.has_more===false&&Array.isArray(r.data)&&r.data.length===1?row(r.data[0]):{};};
const subscriptionId=(v:Row)=>row(v.parent).type==="subscription_details"?oid(row(row(v.parent).subscription_details).subscription):null;
const iso=(v:number)=>new Date(v*1000).toISOString();
export interface LiveInvoiceReads {
 account():Promise<unknown>;
 invoice(id:string):Promise<unknown>;
 lines(id:string):Promise<unknown>;
 payments(id:string):Promise<unknown>;
 subscription(id:string):Promise<unknown>;
 customer(id:string):Promise<unknown>;
 intent(id:string):Promise<unknown>;
 charge(id:string):Promise<unknown>;
 price(id:string):Promise<unknown>;
 product(id:string):Promise<unknown>;
}
export function makeLiveInvoiceReads(s:Stripe):LiveInvoiceReads{
 return {account:()=>s.accounts.retrieve(null),invoice:id=>s.invoices.retrieve(id),
 lines:id=>s.invoices.listLineItems(id,{limit:10}),payments:id=>s.invoicePayments.list({invoice:id,limit:10}),
 subscription:id=>s.subscriptions.retrieve(id),customer:id=>s.customers.retrieve(id),
 intent:id=>s.paymentIntents.retrieve(id),charge:id=>s.charges.retrieve(id),
 price:id=>s.prices.retrieve(id),product:id=>s.products.retrieve(id)};
}
export interface PrivateInvoiceOwnership {
 binding(customer:string):Promise<unknown>;
 // A private trusted linkage established through the original reserved checkout.
 // No provider metadata alone is sufficient. No implementation or DB grants yet.
 subscriptionBinding(subscription:string):Promise<unknown>;
}
type Args={p_event_id:string;p_event_type:"invoice.paid";p_created_at:string;p_user_id:string;
 p_customer:string;p_plan:Plan;p_price:string;p_checkout:null;p_subscription:string;
 p_invoice:string;p_start:string;p_end:string;p_reason:null};
type Decision={status:"blocked";reason:string;acknowledge:false;grantAccess:false;adultAccess:false}|
 {status:"evidence_only";args:Args;acknowledge:false;grantAccess:false;adultAccess:false};
const blocked=(reason:string):Decision=>({status:"blocked",reason,acknowledge:false,grantAccess:false,adultAccess:false});

export async function reconcileLiveInvoice(signed:unknown,api:LiveInvoiceReads,owner:PrivateInvoiceOwnership,now:number):Promise<Decision>{
 const e=row(signed),snapshot=row(row(e.data).object);
 if(!directLiveEvent(signed)||!id(e.id,"evt_")||e.type!=="invoice.paid"||
 !epoch(e.created)||!epoch(now)||e.created>now||snapshot.object!=="invoice"||
 !live(snapshot)||snapshot.status!=="paid"||!id(snapshot.id,"in_"))
 return blocked("signed_invoice_mismatch");
 const customer=oid(snapshot.customer),subId=subscriptionId(snapshot);
 if(!id(customer,"cus_")||!id(subId,"sub_"))return blocked("missing_invoice_owner");
 try{
  if(row(await api.account()).id!==LIVE_ACCOUNT)return blocked("merchant_mismatch");
  const [invRaw,subRaw,cRaw,bRaw,sbRaw,lineRaw,payRaw]=await Promise.all([
   api.invoice(snapshot.id),api.subscription(subId),api.customer(customer),
   owner.binding(customer),owner.subscriptionBinding(subId),api.lines(snapshot.id),api.payments(snapshot.id)]);
  const inv=row(invRaw),sub=row(subRaw),c=row(cRaw),b=row(bRaw),sb=row(sbRaw),
   line=single(lineRaw),pay=single(payRaw),metadata=row(sub.metadata);
  const p=metadata.viralquiz_plan_id,user=metadata.viralquiz_user_id;
  if(!plan(p)||!uuid(user))return blocked("subscription_scope");
  const rule=CATALOG[p];
  if(b.user_id!==user||b.stripe_customer_id!==customer||b.stripe_account_id!==LIVE_ACCOUNT||
    sb.user_id!==user||sb.stripe_customer_id!==customer||sb.stripe_subscription_id!==subId||
    sb.stripe_price_id!==rule.price||sb.plan_id!==p||sb.adult_access!==false||
    !id(sb.stripe_checkout_id,"cs_live_"))return blocked("private_subscription_ownership");
  if(inv.id!==snapshot.id||inv.object!=="invoice"||!live(inv)||inv.status!=="paid"||
   oid(inv.customer)!==customer||subscriptionId(inv)!==subId||
   inv.collection_method!=="charge_automatically"||!["subscription_create","subscription_cycle"].includes(String(inv.billing_reason))||
   inv.currency!=="aud"||inv.amount_due!==rule.amount||inv.amount_paid!==rule.amount||
   inv.amount_remaining!==0||inv.amount_overpaid!==0||inv.subtotal!==rule.amount||inv.total!==rule.amount||
   !zeroAmounts(inv.total_taxes)||!zeroAmounts(inv.total_discount_amounts)||row(inv.automatic_tax).enabled!==false)
   return blocked("invoice_amount_or_shape");
  if(sub.id!==subId||!live(sub)||sub.status!=="active"||oid(sub.customer)!==customer||
   sub.canceled_at!==null||sub.cancel_at_period_end!==false||sub.pause_collection!==null||
   !planScope(metadata,p)||metadata.environment!=="live"||
   c.id!==customer||!live(c)||c.deleted===true||!scope(c.metadata)||
   row(c.metadata).environment!=="live"||row(c.metadata).viralquiz_user_id!==user)
   return blocked("subscription_or_customer_status");
  const item=single(sub.items),period=row(line.period),parent=row(line.parent),detail=row(parent.subscription_item_details);
  const prices=row(row(line.pricing).price_details),start=period.start,end=period.end;
  if(!epoch(start)||!epoch(end)||end<=start||start>now||
   end-start>(rule.interval==="month"?31:366)*86400||end-start<(rule.interval==="month"?28:365)*86400||
   parent.type!=="subscription_item_details"||oid(detail.subscription)!==subId||detail.proration!==false||
   !id(item.id,"si_")||oid(detail.subscription_item)!==item.id||line.livemode!==true||
   prices.price!==rule.price||prices.product!==rule.product||line.amount!==rule.amount||line.quantity!==1||line.currency!=="aud"||
   row(item.price).id!==rule.price||oid(row(item.price).product)!==rule.product||item.quantity!==1||
   item.current_period_start!==start||item.current_period_end!==end)
   return blocked("invoice_period_or_item_mismatch");
  const payIntent=row(pay.payment),intentId=oid(payIntent.payment_intent);
  if(!live(pay)||oid(pay.invoice)!==inv.id||pay.status!=="paid"||pay.amount_paid!==rule.amount||
   pay.currency!=="aud"||payIntent.type!=="payment_intent"||!id(intentId,"pi_"))return blocked("invoice_payment_mismatch");
  const [intentRaw,priceRaw,productRaw]=await Promise.all([api.intent(intentId),api.price(rule.price),api.product(rule.product)]);
  const intent=row(intentRaw),price=row(priceRaw),product=row(productRaw),rec=row(price.recurring),chargeId=oid(intent.latest_charge);
  if(price.id!==rule.price||!live(price)||oid(price.product)!==rule.product||price.type!=="recurring"||
   price.billing_scheme!=="per_unit"||price.currency!=="aud"||price.unit_amount!==rule.amount||
   price.tax_behavior!=="unspecified"||rec.interval!==rule.interval||rec.interval_count!==1||
   rec.usage_type!=="licensed"||!planScope(price.metadata,p)||product.id!==rule.product||
   !live(product)||!planScope(product.metadata,p))return blocked("catalog_mismatch");
  // Historical payments remain reconcilable after a price is archived.
  // A new checkout must independently require active prices.
  if(intent.id!==intentId||!live(intent)||intent.status!=="succeeded"||oid(intent.customer)!==customer||
   intent.capture_method!=="automatic"||intent.currency!=="aud"||intent.amount!==rule.amount||
   intent.amount_received!==rule.amount||!id(chargeId,"ch_"))return blocked("intent_mismatch");
  const charge=row(await api.charge(chargeId));
  if(charge.id!==chargeId||!live(charge)||charge.status!=="succeeded"||charge.paid!==true||
   charge.captured!==true||charge.refunded!==false||charge.disputed!==false||charge.amount_refunded!==0||
   charge.amount!==rule.amount||charge.amount_captured!==rule.amount||charge.currency!=="aud"||
   oid(charge.customer)!==customer||oid(charge.payment_intent)!==intentId||
   row(charge.payment_method_details).type!=="card"||!epoch(charge.created)||charge.created>e.created)
   return blocked("charge_or_suppression");
  return {status:"evidence_only",acknowledge:false,grantAccess:false,adultAccess:false,args:{
   p_event_id:e.id,p_event_type:"invoice.paid",p_created_at:iso(e.created),p_user_id:user,
   p_customer:customer,p_plan:p,p_price:rule.price,p_checkout:null,p_subscription:subId,
   p_invoice:snapshot.id,p_start:iso(start),p_end:iso(end),p_reason:null}};
 }catch{return blocked("provider_or_private_read_unavailable");}
}
